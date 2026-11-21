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
import { Alert, CopyButton, EvidenceCard, Progress, StatusBadge } from "@/components/ui";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Link as LinkIcon, PackageCheck } from "lucide-react";

export default function MerchantInvoice({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const inv = useInvoice(ref);
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxRunner();
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");

  if (inv.error) return <div className="mx-auto max-w-md px-4 py-16"><Alert>{inv.error}</Alert></div>;
  if (!inv.details) return <p className="py-24 text-center text-sm text-mute">Loading…</p>;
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
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <Link href="/merchant" className="inline-flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink"><ArrowLeft className="h-4 w-4" />All invoices</Link>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card space-y-6">
          <div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-extrabold tracking-tight">Invoice {d.ref}</h1><StatusBadge status={inv.status} /></div>
          <OrderSummary d={d} />
          <Progress status={inv.status} />
          {inv.onchain && inv.onchain.payer !== "0x0000000000000000000000000000000000000000" && (
            <div className="flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-sm"><span className="text-mute">Paid by</span><span className="font-mono font-medium">{short(inv.onchain.payer)}</span></div>
          )}
        </div>

        <div className="space-y-5">
          {inv.status === "Created" && (
            <div className="card space-y-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-600"><LinkIcon className="h-5 w-5" /></span>
                <div><h2 className="font-bold">Share the payment link</h2><p className="text-[13px] text-mute">Your customer opens it and pays from their wallet.</p></div></div>
              <p className="mono rounded-2xl bg-paper p-3">{origin}/pay/{d.ref}</p>
              <div className="flex flex-wrap gap-2"><CopyButton text={`${origin}/pay/${d.ref}`} label="Copy link" />{isMerchant && <button className="btn-danger !rounded-xl !px-3.5 !py-2 text-[13px]" onClick={cancel}>Cancel invoice</button>}</div>
            </div>
          )}

          {inv.status === "Paid" && (
            <div className="card space-y-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-600"><PackageCheck className="h-5 w-5" /></span>
                <div><h2 className="font-bold">Record fulfillment</h2><p className="text-[13px] text-mute">Paid. Tell the customer how you delivered.</p></div></div>
              <p className="text-sm text-mute">Courier and waybill, a download link, or a file's hash. Its fingerprint is signed on-chain by your wallet and can't be changed afterwards.</p>
              <RequireWallet prompt="Connect the merchant wallet to record fulfillment.">
                {isMerchant ? (
                  <div className="space-y-3">
                    <textarea className="input resize-none" rows={3} value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="Shipped via GIG Logistics, waybill GIG-55821, 22 Nov" />
                    {error && <Alert>{error}</Alert>}
                    <button className="btn-primary w-full !py-3.5" disabled={evidence.trim().length < 3 || tx.state.status === "signing" || tx.state.status === "confirming"} onClick={fulfil}>Submit fulfillment claim</button>
                  </div>
                ) : <Alert>This wallet isn't the merchant for this invoice.</Alert>}
              </RequireWallet>
            </div>
          )}

          {inv.status === "Fulfilled" && <div className="flex gap-3 rounded-2xl bg-violet-50 p-4 text-violet-900"><Clock className="h-5 w-5 shrink-0" /><p className="text-sm"><b>Claim recorded.</b> Waiting for the customer to confirm delivery.</p></div>}
          {inv.status === "Completed" && <div className="flex gap-3 rounded-2xl bg-proof-soft p-4 text-proof-dark"><CheckCircle2 className="h-5 w-5 shrink-0" /><p className="text-sm"><b>Completed.</b> The customer confirmed delivery.</p></div>}
          {fulfillment && inv.status !== "Paid" && <EvidenceCard title="Your fulfillment claim" e={fulfillment} />}
          {dispute && inv.status === "Disputed" && <EvidenceCard title="Customer's dispute" e={dispute} tone="rose" />}
          <TxStatus state={tx.state} />
          {inv.status && inv.status !== "Draft" && <Link href={`/r/${d.ref}`} className="btn-dark w-full">Open the public receipt <ArrowRight className="h-4 w-4" /></Link>}
        </div>
      </div>
    </div>
  );
}
