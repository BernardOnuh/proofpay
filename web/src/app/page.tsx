import Link from "next/link";
import { ArrowRight, BadgeCheck, ExternalLink, FileText, Lock, PackageCheck, ScanSearch, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { chain, explorerAddress, isLocal, proofPayAddress } from "@/lib/chain";
import { EXAMPLES } from "@/lib/examples";

const STEPS = [
  { icon: FileText, t: "Create invoice", d: "Order, amount and terms. Details stay private; only their fingerprint goes on-chain." },
  { icon: Wallet, t: "Pay on QIE", d: "The customer pays the exact amount, straight to the merchant's wallet." },
  { icon: PackageCheck, t: "Submit fulfillment", d: "The merchant signs a delivery claim with evidence like a waybill." },
  { icon: BadgeCheck, t: "Confirm or dispute", d: "The buyer confirms or disputes, signed by the wallet that paid." },
  { icon: ScanSearch, t: "Verify anywhere", d: "Anyone with the link checks every step. No wallet, no login." },
];

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-night text-white">
        <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <div className="absolute -top-40 right-0 h-[480px] w-[480px] rounded-full bg-proof/25 blur-[120px]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.15fr_1fr] md:py-24">
          <div>
            <span className="eyebrow inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 !text-[10px] text-glow sm:!text-[12px]">
              <span className="h-1.5 w-1.5 rounded-full bg-glow" /> Payment-to-delivery verification on QIE
            </span>
            <h1 className="mt-6 text-[34px] font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              A transaction proves money moved.<br />
              <span className="bg-gradient-to-r from-glow to-proof bg-clip-text text-transparent">ProofPay proves what it was for.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
              One receipt that ties a QIE payment to the order, the seller's fulfillment claim and the buyer's confirmation. Portable, tamper-evident, verifiable by anyone.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/merchant" className="btn-primary !px-6 !py-3.5 text-base">Create an invoice <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/verify" className="btn !border !border-white/20 !px-6 !py-3.5 text-base text-white hover:bg-white/10">Verify a receipt</Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-white/55">
              <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> No escrow, never holds funds</span>
              <span className="flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5" /> Signed by both wallets</span>
              <span className="flex items-center gap-1.5"><ScanSearch className="h-3.5 w-3.5" /> Verifiable on-chain</span>
            </div>
          </div>
          <TicketMock />
        </div>
      </section>

      {!isLocal && <LiveStrip />}

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="eyebrow text-proof">How it works</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Five steps, one verifiable record</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-5">
          {STEPS.map(({ icon: Icon, t, d }, i) => (
            <li key={t} className="card relative !p-5">
              <span className="absolute right-5 top-5 font-mono text-xs font-medium text-zinc-300">0{i + 1}</span>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-proof-soft text-proof-dark"><Icon className="h-5 w-5" /></span>
              <p className="mt-4 font-bold">{t}</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-mute">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <UseCases />

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card">
            <p className="eyebrow text-proof">What ProofPay records</p>
            <ul className="mt-4 space-y-3 text-[15px]">
              {["Which order a payment was for", "Who claimed delivery, and when, signed by their wallet", "Whether the buyer confirmed or disputed", "Both sides' evidence when something goes wrong"].map(x => (
                <li key={x} className="flex gap-3"><BadgeCheck className="h-5 w-5 shrink-0 text-proof" />{x}</li>
              ))}
            </ul>
          </div>
          <div className="card">
            <p className="eyebrow text-mute">What it doesn't claim</p>
            <ul className="mt-4 space-y-3 text-[15px] text-mute">
              {["It doesn't guarantee or physically check delivery", "It can't refund, freeze or reverse a payment", "Evidence is a signed claim, not objective proof"].map(x => (
                <li key={x} className="flex gap-3"><XCircle className="h-5 w-5 shrink-0 text-zinc-300" />{x}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

function TicketMock() {
  const rows = [
    ["Invoice", "Laptop · 100 QUSDC", "commitment ✓"],
    ["Payment", "0x8a3f…91c2 → merchant", "tx confirmed ✓"],
    ["Fulfillment", "Courier waybill GIG-55821", "merchant signed ✓"],
    ["Confirmation", "Delivery confirmed", "buyer signed ✓"],
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm rotate-[1.5deg]">
      <div className="absolute -inset-4 rounded-[36px] bg-proof/20 blur-2xl" />
      <div className="relative overflow-hidden rounded-[28px] bg-white text-ink shadow-lift">
        <div className="bg-gradient-to-br from-night-2 to-night-3 px-6 pb-6 pt-5 text-white">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-white/60">Receipt</span>
            <span className="rounded-full bg-glow/20 px-2.5 py-1 text-[11px] font-bold text-glow">COMPLETED</span>
          </div>
          <p className="mt-3 font-mono text-sm text-white/60">PP-1042 · Demo Electronics</p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight">100 <span className="text-2xl text-white/70">QUSDC</span></p>
        </div>
        <div className="space-y-4 px-6 py-5">
          {rows.map(([k, v, s]) => (
            <div key={k} className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-proof text-white"><BadgeCheck className="h-3.5 w-3.5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2"><p className="text-sm font-bold">{k}</p><p className="text-[11px] font-semibold text-proof-dark">{s}</p></div>
                <p className="truncate text-[13px] text-mute">{v}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="border-t-2 border-dashed border-line px-6 py-4">
          <p className="font-mono text-[10px] leading-relaxed text-zinc-400">orderCommitment 0x7e67ed22…849b8ea13<br />contract getInvoice(2) on QIE</p>
        </div>
      </div>
    </div>
  );
}

function LiveStrip() {
  const url = explorerAddress(proofPayAddress);
  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-[14px] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2 font-semibold">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-proof opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-proof" /></span>
          Live on {chain.name}
          <span className="hidden items-center gap-1 rounded-full bg-proof-soft px-2 py-0.5 text-[12px] font-bold text-proof-dark sm:inline-flex"><ShieldCheck className="h-3.5 w-3.5" />Source verified</span>
        </p>
        {url && (
          <a href={url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 font-mono text-[12px] text-mute hover:text-ink">
            <span className="truncate">Contract {proofPayAddress}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        )}
      </div>
    </div>
  );
}

function UseCases() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <p className="eyebrow text-proof">Who it's for</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Real trades where trust breaks down</h2>
      <p className="mt-2 max-w-2xl text-mute">Pick a scenario. The form fills in a realistic order so you can see the whole flow in a minute.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {EXAMPLES.map(x => (
          <article key={x.id} className="card group flex flex-col !p-6 transition hover:-translate-y-0.5 hover:shadow-lift">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-paper text-2xl">{x.emoji}</span>
              <div className="min-w-0">
                <p className="eyebrow !text-[11px] text-mute">{x.who}</p>
                <h3 className="mt-1 text-lg font-bold leading-snug">{x.title}</h3>
              </div>
            </div>
            <p className="mt-4 text-[15px] leading-relaxed text-ink/80">{x.story}</p>
            <div className="mt-4 rounded-2xl bg-proof-soft px-4 py-3 text-[14px] leading-relaxed text-ink/80">
              <span className="font-bold text-proof-dark">The receipt shows: </span>{x.proof}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <span className="font-mono text-[13px] text-mute">{x.invoice.amount} {x.invoice.token} · {x.invoice.merchantName}</span>
              <Link href={`/merchant?example=${x.id}`} className="btn-dark !rounded-xl !px-4 !py-2 text-[13px]">Try this example <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
