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
import { CopyButton, CopyPageLink } from "@/components/ui";
import { BadgeCheck, CheckCircle2, Clock, ExternalLink, FileText, PackageCheck, ScanSearch, ShieldAlert, ShieldCheck, ShieldX, Wallet, XCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }): Promise<Metadata> {
  return { title: `Receipt ${(await params).ref.toUpperCase()} · ProofPay` };
}

const ZERO = "0x" + "0".repeat(64);
export default async function Receipt({ params }: { params: Promise<{ ref: string }> }) {
  const ref = (await params).ref.toUpperCase();
  const row = await getInvoice(ref);
  if (!row?.invoice_id) return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white shadow-card"><ShieldX className="h-6 w-6 text-mute" /></span>
      <h1 className="mt-4 text-xl font-extrabold">No receipt for {ref}</h1>
      <p className="mt-1 text-mute">There's no on-chain invoice with this reference. Check it and try again.</p>
      <Link href="/verify" className="btn-ghost mt-6">Try another reference</Link>
    </div>
  );

  const id = BigInt(row.invoice_id);
  const [inv, history, evidence] = await Promise.all([readInvoice(id), invoiceHistory(id), getEvidence(ref)]);
  if (!inv) return <p className="mx-auto max-w-lg px-4 py-20 text-center text-mute">Couldn't read invoice #{row.invoice_id} from {chain.name}. Try again shortly.</p>;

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

  const unpaid = inv.payer === "0x0000000000000000000000000000000000000000";
  const [amountWhole, amountUnit] = money(inv.amount, inv.token).split(" ");
  const seal = inv.status === "Completed" ? { text: "Delivery confirmed", tone: "from-proof to-emerald-400", Icon: BadgeCheck }
    : inv.status === "Disputed" ? { text: "Disputed", tone: "from-rose-500 to-rose-400", Icon: ShieldAlert }
    : { text: inv.status === "Cancelled" ? "Cancelled" : "In progress", tone: "from-sky-500 to-indigo-400", Icon: Clock };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <article className="overflow-hidden rounded-[32px] border border-line bg-white shadow-card">
        <header className="relative overflow-hidden bg-night px-5 sm:px-7 pb-8 pt-7 text-white sm:px-10">
          <div className="grid-bg absolute inset-0 opacity-60" />
          <div className={`absolute -right-20 -top-20 h-60 w-60 rounded-full bg-gradient-to-br ${seal.tone} opacity-30 blur-3xl`} />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-glow">Proof-of-fulfillment receipt</p>
              <h1 className="mt-2 font-mono text-2xl font-medium tracking-tight">{ref}</h1>
              <p className="mt-1 text-white/60">{row.merchant_name}</p>
            </div>
            <div className={`flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r ${seal.tone} px-3 py-1.5 text-[12px] font-bold text-white shadow-lg sm:gap-2 sm:px-4 sm:py-2 sm:text-sm`}>
              <seal.Icon className="h-4 w-4" />{seal.text}
            </div>
          </div>
          <div className="relative mt-8 flex flex-wrap items-end justify-between gap-4">
            <p className="text-4xl font-extrabold tracking-tight sm:text-5xl">{amountWhole} <span className="text-2xl font-bold text-white/60">{amountUnit}</span></p>
            <p className="text-sm text-white/60">{unpaid ? "Not paid yet" : <>Paid {paid ? when(paid.at) : ""}</>}</p>
          </div>
        </header>

        <div className="px-5 sm:px-7 py-7 sm:px-10">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field k="Order" v={row.description} sub={row.terms || undefined} />
            <Field k="Merchant wallet" v={short(inv.merchant)} mono copy={inv.merchant} />
            <Field k="Paid by" v={unpaid ? "–" : short(inv.payer)} mono copy={unpaid ? undefined : inv.payer} />
            <Field k="Asset" v={inv.token === "0x0000000000000000000000000000000000000000" ? "QIE (native)" : `${amountUnit} · ${short(inv.token)}`} />
          </div>

          <div className={`mt-6 rounded-3xl p-5 ${allOk ? "bg-proof-soft" : "bg-rose-50"}`}>
            <p className={`flex items-center gap-2 font-bold ${allOk ? "text-proof-dark" : "text-rose-700"}`}>
              {allOk ? <ShieldCheck className="h-5 w-5" /> : <ShieldX className="h-5 w-5" />}
              {allOk ? `All ${checks.length} checks passed` : "Some checks failed: the off-chain record doesn't match the chain"}
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {checks.map(c => (
                <li key={c.label} className="flex items-start gap-2 text-[14px]">
                  {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-proof" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}{c.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="ticket-cut mx-5 sm:mx-7 sm:mx-10" />

        <section className="px-5 sm:px-7 py-7 sm:px-10">
          <h2 className="eyebrow text-mute">On-chain history</h2>
          <ol className="mt-5">
            {history.map((h, i) => {
              const { label, Icon, bad } = STEP[h.name] ?? { label: h.name, Icon: Clock, bad: false };
              const link = explorerTx(h.txHash);
              return (
                <li key={h.txHash + h.name} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < history.length - 1 && <span className="absolute left-[17px] top-10 h-[calc(100%-2.5rem)] w-0.5 bg-line" />}
                  <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ${bad ? "bg-rose-500" : "bg-proof"} text-white`}><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1 pt-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-bold">{label}</p>
                      <p className="text-[12px] text-mute">{when(h.at)} · block {h.blockNumber.toString()}</p>
                    </div>
                    <p className="mono mt-1 text-mute">{link ? <a className="inline-flex items-center gap-1 hover:text-ink hover:underline" href={link} target="_blank" rel="noreferrer">{h.txHash}<ExternalLink className="h-3 w-3" /></a> : h.txHash}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {(fulfillment || dispute) && (
          <section className="grid gap-4 px-5 sm:px-7 pb-7 sm:px-10 md:grid-cols-2">
            {fulfillment && <Claim title="Merchant's delivery claim" body={fulfillment.body} hash={inv.evidenceHash} by={inv.merchant} />}
            {dispute && <Claim title="Customer's dispute" body={dispute.body} hash={inv.disputeReasonHash} by={inv.payer} tone="rose" />}
          </section>
        )}
        {inv.status === "Disputed" && (
          <p className="mx-5 sm:mx-7 mb-7 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-900 sm:mx-10">
            <ShieldAlert className="h-5 w-5 shrink-0" />Both sides' signed records are preserved for manual resolution. ProofPay can't reverse the payment.
          </p>
        )}
      </article>

      <section className="card mt-6 space-y-4">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-night text-white"><ScanSearch className="h-5 w-5" /></span>
          <div><h2 className="font-bold">Verify it yourself</h2><p className="text-[13px] text-mute">Don't trust this page. Check the chain directly.</p></div></div>
        <ol className="space-y-3 text-[14px]">
          <li className="flex gap-3"><Num n={1} /><div className="min-w-0">Open the ProofPay contract on {chain.name} (chain {chain.id}):
            <p className="mono mt-1 flex items-center gap-1 rounded-xl bg-paper px-3 py-2">{explorerAddress(proofPayAddress) ? <a className="hover:underline" href={explorerAddress(proofPayAddress)!} target="_blank" rel="noreferrer">{proofPayAddress}</a> : proofPayAddress}</p></div></li>
          <li className="flex gap-3"><Num n={2} /><div>Call <span className="mono rounded bg-paper px-1.5 py-0.5">getInvoice({row.invoice_id})</span>.</div></li>
          <li className="flex gap-3"><Num n={3} /><div className="min-w-0">Its <span className="mono">orderCommitment</span> should equal:
            <p className="mono mt-1 rounded-xl bg-paper px-3 py-2">{inv.orderCommitment}</p></div></li>
        </ol>
        <p className="text-[12px] text-mute">Delivery claims and disputes are signed statements by each wallet. They show who said what and when, not that an item physically arrived.</p>
        <div className="flex flex-wrap gap-2"><CopyPageLink label="Copy receipt link" /><Link className="btn-ghost !rounded-xl !px-3.5 !py-2 text-[13px]" href="/verify">Verify another</Link></div>
      </section>
    </div>
  );
}

const STEP: Record<string, { label: string; Icon: typeof Clock; bad: boolean }> = {
  InvoiceCreated: { label: "Invoice registered by the merchant", Icon: FileText, bad: false },
  InvoicePaid: { label: "Payment made on-chain", Icon: Wallet, bad: false },
  FulfillmentSubmitted: { label: "Merchant submitted delivery claim", Icon: PackageCheck, bad: false },
  DeliveryConfirmed: { label: "Customer confirmed delivery", Icon: BadgeCheck, bad: false },
  DeliveryDisputed: { label: "Customer disputed delivery", Icon: ShieldAlert, bad: true },
  InvoiceCancelled: { label: "Invoice cancelled by the merchant", Icon: XCircle, bad: true },
};

const Num = ({ n }: { n: number }) => <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-[12px] font-bold">{n}</span>;

const Field = ({ k, v, sub, mono, copy }: { k: string; v: string; sub?: string; mono?: boolean; copy?: string }) => (
  <div className="rounded-2xl bg-paper p-4">
    <p className="text-[12px] font-semibold text-mute">{k}</p>
    <div className="mt-0.5 flex items-center justify-between gap-2">
      <p className={`font-bold ${mono ? "font-mono text-[14px] font-medium" : ""}`}>{v}</p>
      {copy && <CopyButton text={copy} label="" small />}
    </div>
    {sub && <p className="mt-0.5 text-[13px] text-mute">{sub}</p>}
  </div>
);

const Claim = ({ title, body, hash, by, tone }: { title: string; body: string; hash: string; by: string; tone?: "rose" }) => (
  <div className={`rounded-3xl border p-5 ${tone === "rose" ? "border-rose-200 bg-rose-50/50" : "border-line bg-paper/60"}`}>
    <p className={`eyebrow ${tone === "rose" ? "text-rose-600" : "text-proof"}`}>{title}</p>
    <p className="mt-2 text-[15px] font-medium">{body}</p>
    <p className="mono mt-3 text-mute">signed by {short(by)}</p>
    <p className="mono text-mute">hash {hash}</p>
  </div>
);
