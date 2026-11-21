"use client";
// Customer checkout: pay the invoice from a wallet, then confirm or dispute once the merchant claims delivery.
import Link from "next/link";
import { use, useState } from "react";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import type { Hex } from "viem";
import { ArrowRight, CheckCircle2, Clock, Lock, PackageCheck, ShieldAlert, ShieldCheck } from "lucide-react";
import { erc20Abi, proofPayAbi } from "@/lib/abi";
import { NATIVE, proofPayAddress } from "@/lib/chain";
import { money, short } from "@/lib/format";
import { OrderSummary, useInvoice } from "@/components/invoice";
import { RequireWallet, TxStatus, useTxRunner } from "@/components/wallet";
import { Alert, EvidenceCard, Progress, StatusBadge } from "@/components/ui";

export default function Checkout({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const inv = useInvoice(ref);
  if (inv.error) return <div className="mx-auto max-w-md px-4 py-16"><Alert>{inv.error}</Alert></div>;
  if (!inv.details) return <p className="py-24 text-center text-sm text-mute">Loading invoice…</p>;
  const d = inv.details;
  const fulfillment = inv.evidence.find(e => e.kind === "fulfillment");
  const dispute = inv.evidence.find(e => e.kind === "dispute");
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="overflow-hidden rounded-[32px] border border-line bg-white shadow-card md:grid md:grid-cols-[1fr_1.05fr]">
        <aside className="relative overflow-hidden bg-night p-6 text-white sm:p-9">
          <div className="grid-bg absolute inset-0 opacity-60" />
          <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-proof/25 blur-3xl" />
          <div className="relative flex h-full flex-col gap-8">
            <OrderSummary d={d} dark />
            <div className="mt-auto space-y-3 text-[13px] text-white/60">
              <p className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0" /><span>Paid straight to <span className="font-mono text-white/80">{short(d.merchant)}</span>. ProofPay never holds your money.</span></p>
              <p className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /><span>You get a receipt anyone can verify, and you can confirm or dispute delivery.</span></p>
            </div>
          </div>
        </aside>
        <section className="space-y-6 p-5 sm:p-9">
          <div className="flex items-center justify-between gap-3">
            <p className="eyebrow text-proof">ProofPay checkout</p>
            <StatusBadge status={inv.status} />
          </div>
          <Progress status={inv.status} />
          {inv.status === "Draft" && <Alert tone="warn">The merchant hasn't put this invoice on-chain yet.</Alert>}
          {inv.status === "Created" && <PayBox inv={inv} />}
          {inv.status === "Paid" && (
            <div className="flex gap-3 rounded-2xl bg-sky-50 p-4 text-sky-900"><Clock className="h-5 w-5 shrink-0" />
              <p className="text-sm"><b>Payment received.</b> Waiting for {d.merchant_name} to record delivery. If it never arrives, you can dispute below.</p></div>
          )}
          {fulfillment && inv.status !== "Paid" && <EvidenceCard title={`${d.merchant_name}'s delivery claim`} e={fulfillment} />}
          {(inv.status === "Paid" || inv.status === "Fulfilled") && <ConfirmBox inv={inv} />}
          {inv.status === "Completed" && (
            <div className="flex gap-3 rounded-2xl bg-proof-soft p-4 text-proof-dark"><CheckCircle2 className="h-5 w-5 shrink-0" />
              <p className="text-sm"><b>Order complete.</b> You confirmed delivery. The receipt is final.</p></div>
          )}
          {dispute && inv.status === "Disputed" && <EvidenceCard title="Your dispute" e={dispute} tone="rose" />}
          {inv.status !== "Draft" && (
            <Link href={`/r/${d.ref}`} className="btn-ghost w-full">View the verifiable receipt <ArrowRight className="h-4 w-4" /></Link>
          )}
        </section>
      </div>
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
  const needsApproval = isToken && (allowance.data ?? 0n) < amount;
  const busy = tx.state.status === "signing" || tx.state.status === "confirming";

  async function pay() {
    const steps: (() => Promise<Hex>)[] = [];
    if (needsApproval) steps.push(() => writeContractAsync({ address: d.token, abi: erc20Abi, functionName: "approve", args: [proofPayAddress, amount] }));
    steps.push(() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "payInvoice", args: [inv.id!], value: isToken ? 0n : amount }));
    if (await tx.run(steps)) inv.refresh();
  }

  return (
    <RequireWallet prompt="Connect your wallet to pay this invoice.">
      {wrongWallet ? <Alert>This invoice can only be paid by {short(d.customer)}.</Alert>
        : isMerchant ? <Alert tone="warn">This is the merchant's own wallet. Pay from the customer's wallet.</Alert>
        : (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-sm">
              <span className="text-mute">Paying from</span><span className="font-mono font-medium">{short(address)}</span>
            </div>
            {isToken && balance.data !== undefined && (
              <div className="flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-sm">
                <span className="text-mute">Your balance</span><span className={`font-semibold ${balance.data < amount ? "text-rose-600" : ""}`}>{money(balance.data, d.token)}</span>
              </div>
            )}
            <button className="btn-primary w-full !py-4 text-base" onClick={pay} disabled={busy || (balance.data !== undefined && balance.data < amount)}>
              <Lock className="h-4 w-4" />{busy ? "Processing…" : `Pay ${money(d.amount, d.token)}`}
            </button>
            {needsApproval && <p className="text-center text-[12px] text-mute">Your wallet asks twice: once to allow exactly this amount, then to pay.</p>}
          </div>
        )}
      <TxStatus state={tx.state} />
    </RequireWallet>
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
    <div className="rounded-3xl border border-line p-5">
      <h2 className="flex items-center gap-2 font-bold">
        {inv.status === "Fulfilled" ? <><PackageCheck className="h-5 w-5 text-proof" />Did you receive it?</> : <><ShieldAlert className="h-5 w-5 text-rose-500" />Not delivered?</>}
      </h2>
      <div className="mt-4">
        <RequireWallet prompt="Connect the wallet you paid with.">
          {!isPayer ? <p className="text-sm text-mute">Only the wallet that paid ({short(inv.onchain?.payer)}) can confirm or dispute.</p> : mode === "dispute" ? (
            <div className="space-y-3">
              <textarea className="input resize-none" rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="What went wrong? e.g. The box arrived empty" />
              {error && <Alert>{error}</Alert>}
              <div className="flex gap-2">
                <button className="btn-ghost flex-1" onClick={() => setMode("")}>Back</button>
                <button className="btn-danger flex-1" disabled={reason.trim().length < 3} onClick={dispute}>Submit dispute</button>
              </div>
              <p className="text-[12px] text-mute">Recorded permanently with both sides' evidence. ProofPay can't refund the payment; resolve it with the merchant.</p>
            </div>
          ) : (
            <div className="flex gap-2">
              {inv.status === "Fulfilled" && <button className="btn-primary flex-1 !py-3.5" onClick={confirm}><CheckCircle2 className="h-4 w-4" />Yes, I received it</button>}
              <button className={`btn-danger !py-3.5 ${inv.status === "Fulfilled" ? "" : "flex-1"}`} onClick={() => setMode("dispute")}>{inv.status === "Fulfilled" ? "No, dispute" : "Dispute"}</button>
            </div>
          )}
          <TxStatus state={tx.state} />
        </RequireWallet>
      </div>
    </div>
  );
}
