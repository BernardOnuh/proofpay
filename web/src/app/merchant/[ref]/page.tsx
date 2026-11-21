"use client";
// One invoice from the merchant's side: share the payment link, record fulfillment, or cancel before payment.
import Link from "next/link";
import { use, useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import type { Hex } from "viem";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress } from "@/lib/chain";
import { short } from "@/lib/format";
import { OrderSummary, useInvoice } from "@/components/invoice";
import { RequireWallet, TxStatus, useTxRunner } from "@/components/wallet";
import { CopyButton, EvidenceCard, Progress, StatusBadge } from "@/components/ui";

export default function MerchantInvoice({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const inv = useInvoice(ref);
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxRunner();
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");

  if (inv.error) return <p className="card text-rose-800">{inv.error}</p>;
  if (!inv.details) return <p className="text-sm text-zinc-500">Loading…</p>;
  const d = inv.details;
  const isMerchant = address?.toLowerCase() === d.merchant.toLowerCase();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fulfillment = inv.evidence.find(e => e.kind === "fulfillment");
  const dispute = inv.evidence.find(e => e.kind === "dispute");

  async function fulfil() {
    setError("");
    const r = await fetch(`/api/invoices/${d.ref}/evidence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "fulfillment", text: evidence }) });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    if (await tx.run([() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "submitFulfillment", args: [inv.id!, j.hash as Hex] })])) inv.refresh();
  }
  async function cancel() {
    if (await tx.run([() => writeContractAsync({ address: proofPayAddress, abi: proofPayAbi, functionName: "cancelInvoice", args: [inv.id!] })])) inv.refresh();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/merchant" className="text-sm text-zinc-600 hover:underline">← All invoices</Link>
      <div className="card space-y-5">
        <div className="flex items-center justify-between"><h1 className="text-xl font-bold">Invoice {d.ref}</h1><StatusBadge status={inv.status} /></div>
        <OrderSummary d={d} />
        <Progress status={inv.status} />
        {inv.onchain && inv.onchain.payer !== "0x0000000000000000000000000000000000000000" && <p className="text-sm text-zinc-600">Paid by <span className="mono">{short(inv.onchain.payer)}</span></p>}
      </div>

      {inv.status === "Created" && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Payment link</h2>
          <p className="mono rounded-xl bg-zinc-50 p-3">{origin}/pay/{d.ref}</p>
          <div className="flex gap-2"><CopyButton text={`${origin}/pay/${d.ref}`} label="Copy link" />{isMerchant && <button className="btn-danger !px-3 !py-1.5 text-xs" onClick={cancel}>Cancel invoice</button>}</div>
        </div>
      )}

      {inv.status === "Paid" && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Record fulfillment</h2>
          <p className="text-sm text-zinc-600">Describe how you delivered: courier and waybill, a download link, or a file's hash. Its fingerprint is signed on-chain by your wallet and can't be changed afterwards.</p>
          <RequireWallet prompt="Connect the merchant wallet to record fulfillment.">
            {isMerchant ? (
              <>
                <textarea className="input" rows={3} value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="Shipped via GIG Logistics, waybill GIG-55821, 22 Nov" />
                {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
                <button className="btn-primary w-full" disabled={evidence.trim().length < 3 || tx.state.status === "signing" || tx.state.status === "confirming"} onClick={fulfil}>Submit fulfillment claim</button>
              </>
            ) : <p className="text-sm text-rose-700">This wallet isn't the merchant for this invoice.</p>}
          </RequireWallet>
        </div>
      )}

      {fulfillment && inv.status !== "Paid" && <EvidenceCard title="Your fulfillment claim" e={fulfillment} />}
      {dispute && inv.status === "Disputed" && <EvidenceCard title="Customer's dispute" e={dispute} tone="rose" />}
      <TxStatus state={tx.state} />
      {inv.status && inv.status !== "Draft" && <Link href={`/r/${d.ref}`} className="btn-ghost w-full">Open the public receipt</Link>}
    </div>
  );
}
