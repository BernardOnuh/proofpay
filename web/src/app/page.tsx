import Link from "next/link";

const STEPS = [
  ["Create invoice", "The merchant enters the order, amount and terms. Details stay private; only their fingerprint goes on-chain."],
  ["Pay on QIE", "The customer pays the exact amount from their wallet, straight to the merchant."],
  ["Submit fulfillment", "The merchant signs a delivery claim referencing evidence such as a waybill or file hash."],
  ["Confirm or dispute", "The customer confirms delivery or disputes it. Both are signed by their wallet."],
  ["Verify the receipt", "Anyone with the link checks payment, claim and confirmation, no wallet needed."],
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand">Payment-to-delivery verification on QIE</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">A transaction proves money moved. ProofPay proves what it was for.</h1>
          <p className="mt-4 text-lg text-zinc-600">
            ProofPay connects a QIE payment to an order, the seller's fulfillment claim and the buyer's confirmation, into one receipt anyone can verify.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/merchant" className="btn-primary !px-5 !py-3">Create an invoice</Link>
            <Link href="/verify" className="btn-ghost !px-5 !py-3">Verify a receipt</Link>
          </div>
        </div>
        <div className="card space-y-3">
          <div className="flex items-center justify-between"><span className="font-semibold">Receipt PP-1042</span><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Completed</span></div>
          {[["Invoice", "Laptop · 100 QUSDC", "commitment matches ✓"], ["Payment", "0x8a3f…91c2 → merchant", "tx on QIE ✓"], ["Fulfillment", "Shipped by courier", "signed by merchant ✓"], ["Confirmation", "Delivery confirmed", "signed by buyer ✓"]].map(([k, v, s]) => (
            <div key={k} className="flex items-start gap-3 rounded-xl bg-zinc-50 p-3">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-[10px] text-white">✓</span>
              <div className="min-w-0"><p className="text-sm font-semibold">{k}</p><p className="text-sm text-zinc-600">{v}</p><p className="text-xs text-emerald-700">{s}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold">How it works</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-5">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="card !p-4">
              <span className="text-xs font-bold text-brand">STEP {i + 1}</span>
              <p className="mt-1 font-semibold">{t}</p>
              <p className="mt-1 text-sm text-zinc-600">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card bg-brand-soft/60">
        <h2 className="font-bold">What ProofPay does and doesn't do</h2>
        <ul className="mt-2 grid gap-1 text-sm text-zinc-700 md:grid-cols-2">
          <li>✓ Links a payment to one specific order</li>
          <li>✓ Records who claimed what, and when, signed by their wallet</li>
          <li>✓ Preserves both sides' evidence when an order is disputed</li>
          <li>✓ Never holds funds: payments go straight to the merchant</li>
          <li>✗ Doesn't guarantee or physically check delivery</li>
          <li>✗ Can't refund, freeze or reverse a payment</li>
        </ul>
      </section>
    </div>
  );
}
