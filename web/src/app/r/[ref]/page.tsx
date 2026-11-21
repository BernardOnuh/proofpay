// Public proof-of-fulfillment receipt. No wallet needed: everything is read from the chain on each visit and
// checked against the off-chain records, so a tampered record shows up as a failed check.
import type { Metadata } from "next";
import Link from "next/link";
import { getAddress } from "viem";
import { getEvidence, getInvoice } from "@/lib/db";
import { invoiceHistory, readInvoice } from "@/lib/server-chain";
import { evidenceHash, orderCommitment } from "@/lib/commitment";
import { chain, explorerAddress, explorerTx, proofPayAddress } from "@/lib/chain";
import { money, short, when } from "@/lib/format";
import { CopyPageLink, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }): Promise<Metadata> {
  return { title: `Receipt ${(await params).ref.toUpperCase()} · ProofPay` };
}

const ZERO = "0x" + "0".repeat(64);
const STEP_LABEL: Record<string, string> = {
  InvoiceCreated: "Invoice registered by the merchant",
  InvoicePaid: "Payment made on-chain",
  FulfillmentSubmitted: "Merchant submitted fulfillment claim",
  DeliveryConfirmed: "Customer confirmed delivery",
  DeliveryDisputed: "Customer disputed delivery",
  InvoiceCancelled: "Invoice cancelled by the merchant",
};

export default async function Receipt({ params }: { params: Promise<{ ref: string }> }) {
  const ref = (await params).ref.toUpperCase();
  const row = await getInvoice(ref);
  if (!row?.invoice_id) return <div className="card mx-auto max-w-lg"><h1 className="font-bold">No receipt for {ref}</h1><p className="mt-1 text-sm text-zinc-600">There's no on-chain invoice with this reference.</p></div>;

  const id = BigInt(row.invoice_id);
  const [inv, history, evidence] = await Promise.all([readInvoice(id), invoiceHistory(id), getEvidence(ref)]);
  if (!inv) return <p className="card">Couldn't read invoice #{row.invoice_id} from {chain.name}. Try again shortly.</p>;

  // Recompute every hash from the off-chain records and compare with what the chain holds.
  const commitment = orderCommitment({
    ref: row.ref, merchant: getAddress(row.merchant), merchantName: row.merchant_name, description: row.description, terms: row.terms,
    token: getAddress(row.token), amount: BigInt(row.amount), customer: getAddress(row.customer), salt: row.salt as `0x${string}`,
  });
  const fulfillment = evidence.find(e => e.kind === "fulfillment");
  const dispute = evidence.find(e => e.kind === "dispute");
  const checks = [
    { label: "Order details match the on-chain commitment", ok: commitment === inv.orderCommitment },
    { label: "Merchant wallet matches", ok: getAddress(row.merchant) === getAddress(inv.merchant) },
    { label: "Amount and asset match", ok: BigInt(row.amount) === inv.amount && getAddress(row.token) === getAddress(inv.token) },
    ...(inv.evidenceHash !== ZERO ? [{ label: "Fulfillment text matches the merchant's signed hash", ok: !!fulfillment && evidenceHash(ref, "fulfillment", fulfillment.body) === inv.evidenceHash }] : []),
    ...(inv.disputeReasonHash !== ZERO ? [{ label: "Dispute text matches the customer's signed hash", ok: !!dispute && evidenceHash(ref, "dispute", dispute.body) === inv.disputeReasonHash }] : []),
  ];
  const allOk = checks.every(c => c.ok);
  const paid = history.find(h => h.name === "InvoicePaid");

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">Proof-of-fulfillment receipt</p>
            <h1 className="mt-1 text-2xl font-extrabold">{ref}</h1>
          </div>
          <StatusBadge status={inv.status} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field k="Merchant" v={row.merchant_name} sub={short(inv.merchant)} />
          <Field k="Amount" v={money(inv.amount, inv.token)} sub={inv.token === "0x0000000000000000000000000000000000000000" ? "native QIE" : short(inv.token)} />
          <Field k="Order" v={row.description} sub={row.terms || undefined} />
          <Field k="Paid by" v={inv.payer === "0x0000000000000000000000000000000000000000" ? "Not paid yet" : short(inv.payer)} sub={paid ? when(paid.at) : undefined} />
        </div>
        <div className={`rounded-xl p-3 text-sm ${allOk ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"}`}>
          <p className="font-semibold">{allOk ? "Every check passed" : "Some checks failed: the off-chain record doesn't match the chain"}</p>
          <ul className="mt-1 space-y-0.5">{checks.map(c => <li key={c.label}>{c.ok ? "✓" : "✗"} {c.label}</li>)}</ul>
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold">On-chain history</h2>
        <ol className="mt-3 space-y-3 border-l-2 border-zinc-200 pl-4">
          {history.map(h => {
            const link = explorerTx(h.txHash);
            return (
              <li key={h.txHash + h.name} className="relative">
                <span className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full ${h.name === "DeliveryDisputed" ? "bg-rose-500" : "bg-brand"}`} />
                <p className="text-sm font-semibold">{STEP_LABEL[h.name] ?? h.name}</p>
                <p className="text-xs text-zinc-500">{when(h.at)} · block {h.blockNumber.toString()}</p>
                <p className="mono text-zinc-500">{link ? <a className="underline" href={link} target="_blank" rel="noreferrer">{h.txHash}</a> : h.txHash}</p>
              </li>
            );
          })}
        </ol>
      </div>

      {fulfillment && <Claim title="Merchant's fulfillment claim" body={fulfillment.body} hash={inv.evidenceHash} by={inv.merchant} />}
      {dispute && <Claim title="Customer's dispute" body={dispute.body} hash={inv.disputeReasonHash} by={inv.payer} tone="rose" />}
      {inv.status === "Disputed" && <p className="card border-rose-200 text-sm">This order is disputed. Both sides' signed records are preserved above for manual resolution. ProofPay can't reverse the payment.</p>}

      <div className="card space-y-2 text-sm">
        <h2 className="font-semibold">Verify it yourself</h2>
        <p className="text-zinc-600">Call <span className="mono">getInvoice({row.invoice_id})</span> on the ProofPay contract on {chain.name} (chain {chain.id}):</p>
        <p className="mono">{explorerAddress(proofPayAddress) ? <a className="underline" href={explorerAddress(proofPayAddress)!} target="_blank" rel="noreferrer">{proofPayAddress}</a> : proofPayAddress}</p>
        <p className="text-zinc-600">Its <span className="mono">orderCommitment</span> should equal <span className="mono">{inv.orderCommitment}</span>.</p>
        <p className="text-xs text-zinc-500">Fulfillment and dispute records are signed claims by each wallet. They show who said what and when, not that an item physically arrived.</p>
        <div className="flex gap-2 pt-1"><CopyPageLink label="Copy receipt link" /><Link className="btn-ghost !px-3 !py-1.5 text-xs" href="/verify">Verify another</Link></div>
      </div>
    </div>
  );
}

const Field = ({ k, v, sub }: { k: string; v: string; sub?: string }) => (
  <div className="rounded-xl bg-zinc-50 p-3">
    <p className="text-xs text-zinc-500">{k}</p>
    <p className="font-semibold">{v}</p>
    {sub && <p className="mono text-zinc-500">{sub}</p>}
  </div>
);

const Claim = ({ title, body, hash, by, tone }: { title: string; body: string; hash: string; by: string; tone?: "rose" }) => (
  <div className={`card ${tone === "rose" ? "border-rose-200 bg-rose-50/40" : ""}`}>
    <h2 className="font-semibold">{title}</h2>
    <p className="mt-1 text-sm">{body}</p>
    <p className="mono mt-2 text-zinc-500">Signed by {by} · hash {hash}</p>
  </div>
);
