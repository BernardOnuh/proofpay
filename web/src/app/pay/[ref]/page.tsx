"use client";
// Customer checkout: pay the invoice from a wallet, then confirm or dispute once the merchant claims delivery.
import Link from "next/link";
import { use, useState } from "react";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import type { Hex } from "viem";
import { erc20Abi, proofPayAbi } from "@/lib/abi";
import { NATIVE, proofPayAddress } from "@/lib/chain";
import { money, short } from "@/lib/format";
import { OrderSummary, useInvoice } from "@/components/invoice";
import { RequireWallet, TxStatus, useTxRunner } from "@/components/wallet";
import { EvidenceCard, Progress, StatusBadge } from "@/components/ui";

export default function Checkout({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const inv = useInvoice(ref);
  if (inv.error) return <p className="card mx-auto max-w-md text-rose-800">{inv.error}</p>;
  if (!inv.details) return <p className="text-center text-sm text-zinc-500">Loading invoice…</p>;
  const d = inv.details;
  const fulfillment = inv.evidence.find(e => e.kind === "fulfillment");
  const dispute = inv.evidence.find(e => e.kind === "dispute");
  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="card space-y-5">
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-brand">Pay with ProofPay</span><StatusBadge status={inv.status} /></div>
        <OrderSummary d={d} />
        <Progress status={inv.status} />
        <p className="text-xs text-zinc-500">Paid to <span className="mono">{d.merchant}</span>. The payment goes straight to the merchant; ProofPay never holds it and can't refund it.</p>
      </div>
      {inv.status === "Draft" && <p className="card text-sm">The merchant hasn't put this invoice on-chain yet.</p>}
      {inv.status === "Created" && <PayBox inv={inv} />}
      {inv.status === "Paid" && <p className="card text-sm">Paid. Waiting for {d.merchant_name} to record delivery. You can still dispute if it never arrives.</p>}
      {fulfillment && inv.status !== "Paid" && <EvidenceCard title={`${d.merchant_name}'s fulfillment claim`} e={fulfillment} />}
      {(inv.status === "Paid" || inv.status === "Fulfilled") && <ConfirmBox inv={inv} />}
      {dispute && inv.status === "Disputed" && <EvidenceCard title="Your dispute" e={dispute} tone="rose" />}
      {inv.status !== "Draft" && <Link href={`/r/${d.ref}`} className="btn-ghost w-full">View the verifiable receipt</Link>}
    </div>
  );
}

function PayBox({ inv }: { inv: ReturnType<typeof useInvoice> }) {
  const d = inv.details!;
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxRunner();
  const isToken = d.token !== NATIVE;
  const allowance = useReadContract({
    address: d.token, abi: erc20Abi, functionName: "allowance", args: address ? [address, proofPayAddress] : undefined,
    query: { enabled: isToken && !!address },
  });
  const balance = useReadContract({ address: d.token, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, query: { enabled: isToken && !!address } });
  const amount = BigInt(d.amount);
  const wrongWallet = d.customer !== NATIVE && address && address.toLowerCase() !== d.customer.toLowerCase();
  const isMerchant = address?.toLowerCase() === d.merchant.toLowerCase();

  async function pay() {
    const steps: (() => Promise<Hex>)[] = [];
    if (isToken && (allowance.data ?? 0n) < amount) {
      steps.push(() => writeContractAsync({ address: d.token, abi: erc20Abi, functionName: "approve", args: [proofPayAddress, amount] }));
    }
    steps.push(() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "payInvoice", args: [inv.id!], value: isToken ? 0n : amount }));
    if (await tx.run(steps)) inv.refresh();
  }

  return (
    <div className="card">
      <RequireWallet prompt="Connect your wallet to pay this invoice.">
        {wrongWallet ? <p className="text-sm text-rose-700">This invoice can only be paid by {short(d.customer)}.</p>
          : isMerchant ? <p className="text-sm text-rose-700">This is the merchant's own wallet. Pay from the customer's wallet.</p>
          : (
            <>
              {isToken && balance.data !== undefined && balance.data < amount && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Your balance is {money(balance.data, d.token)}, less than the invoice.</p>}
              <button className="btn-primary w-full !py-3" onClick={pay} disabled={tx.state.status === "signing" || tx.state.status === "confirming"}>
                Pay {money(d.amount, d.token)}
              </button>
              {isToken && (allowance.data ?? 0n) < amount && <p className="mt-2 text-center text-xs text-zinc-500">Your wallet asks twice: once to allow the exact amount, once to pay.</p>}
            </>
          )}
        <TxStatus state={tx.state} />
      </RequireWallet>
    </div>
  );
}

function ConfirmBox({ inv }: { inv: ReturnType<typeof useInvoice> }) {
  const d = inv.details!;
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxRunner();
  const [mode, setMode] = useState<"" | "dispute">("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const isPayer = !!inv.onchain && address?.toLowerCase() === inv.onchain.payer.toLowerCase();

  async function confirm() {
    if (await tx.run([() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "confirmDelivery", args: [inv.id!] })])) inv.refresh();
  }
  async function dispute() {
    setError("");
    const r = await fetch(`/api/invoices/${d.ref}/evidence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "dispute", text: reason }) });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    if (await tx.run([() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "disputeDelivery", args: [inv.id!, j.hash as Hex] })])) inv.refresh();
  }

  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">{inv.status === "Fulfilled" ? "Did you receive it?" : "Not delivered?"}</h2>
      <RequireWallet prompt="Connect the wallet you paid with.">
        {!isPayer ? <p className="text-sm text-zinc-600">Only the wallet that paid ({short(inv.onchain?.payer)}) can confirm or dispute.</p> : mode === "dispute" ? (
          <>
            <textarea className="input" rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="What went wrong? e.g. The box arrived empty" />
            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" onClick={() => setMode("")}>Back</button>
              <button className="btn-danger flex-1" disabled={reason.trim().length < 3} onClick={dispute}>Submit dispute</button>
            </div>
            <p className="text-xs text-zinc-500">A dispute is recorded permanently with both sides' evidence. ProofPay can't refund the payment; resolve it with the merchant.</p>
          </>
        ) : (
          <div className="flex gap-2">
            {inv.status === "Fulfilled" && <button className="btn-primary flex-1" onClick={confirm}>Yes, I received it</button>}
            <button className="btn-danger flex-1" onClick={() => setMode("dispute")}>{inv.status === "Fulfilled" ? "No, dispute" : "Dispute"}</button>
          </div>
        )}
        <TxStatus state={tx.state} />
      </RequireWallet>
    </div>
  );
}
