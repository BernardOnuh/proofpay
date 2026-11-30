"use client";
// Merchant dashboard: create invoices (details off-chain, commitment on-chain) and see every invoice's status.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import type { Hex } from "viem";
import { ArrowUpRight, CheckCircle2, FileText, PackageCheck, Plus, ShieldAlert, Sparkles, Wallet, X } from "lucide-react";
import { EXAMPLES, exampleById, type Example } from "@/lib/examples";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress, tokens } from "@/lib/chain";
import { money } from "@/lib/format";
import { RequireWallet, TxStatus, useTxRunner } from "@/components/wallet";
import { Alert, CopyButton, PageHead, StatusBadge } from "@/components/ui";

type Row = { ref: string; description: string; amount: string; token: string; status: string; created_at: string; customer: string };

export default function MerchantPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <PageHead eyebrow="Merchant" title="Your invoices" sub="Create an invoice, share its payment link, then record fulfillment." />
      <RequireWallet prompt="Connect the wallet you want to be paid in. That wallet signs your invoices and fulfillment claims."><Dashboard /></RequireWallet>
    </div>
  );
}

function Dashboard() {
  const { address } = useAccount();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(() => {
    fetch(`/api/invoices?merchant=${address}`).then(r => r.json()).then(d => setRows(d.invoices ?? []));
  }, [address]);
  useEffect(load, [load]);
  const count = (...s: string[]) => (rows ?? []).filter(r => s.includes(r.status)).length;
  const tiles = [
    { label: "Awaiting payment", n: count("Created"), icon: FileText, tone: "text-amber-600 bg-amber-50" },
    { label: "To fulfil", n: count("Paid"), icon: PackageCheck, tone: "text-sky-600 bg-sky-50" },
    { label: "Awaiting customer", n: count("Fulfilled"), icon: Wallet, tone: "text-violet-600 bg-violet-50" },
    { label: "Completed", n: count("Completed"), icon: CheckCircle2, tone: "text-proof-dark bg-proof-soft" },
    { label: "Disputed", n: count("Disputed"), icon: ShieldAlert, tone: "text-rose-600 bg-rose-50" },
  ];
  return (
    <div className="space-y-6">
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {tiles.map(({ label, n, icon: Icon, tone }) => (
          <div key={label} className="card w-36 shrink-0 snap-start !p-4 sm:w-auto">
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon className="h-4.5 w-4.5" /></span>
            <p className="mt-3 text-2xl font-extrabold">{rows ? n : "–"}</p>
            <p className="text-[13px] text-mute">{label}</p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <NewInvoice onCreated={load} />
        <section className="card !p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-6">
            <h2 className="font-bold">All invoices</h2>
            <span className="text-[13px] text-mute">{rows?.length ?? 0} total</span>
          </div>
          {rows === null ? <p className="p-6 text-sm text-mute">Loading…</p> : rows.length === 0 ? (
            <div className="p-10 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-paper"><FileText className="h-5 w-5 text-mute" /></span>
              <p className="mt-3 font-semibold">No invoices yet</p>
              <p className="text-sm text-mute">Your first one takes under a minute.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map(r => (
                <li key={r.ref}>
                  <Link href={`/merchant/${r.ref}`} className="group flex items-center gap-4 px-4 py-4 transition hover:bg-paper sm:px-6">
                    <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper font-mono text-[11px] font-medium text-mute group-hover:bg-white sm:grid">{r.ref.slice(3, 6)}</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate font-semibold">{r.description}</p>
                        <span className="shrink-0 font-bold">{money(r.amount, r.token)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate font-mono text-[12px] text-mute">{r.ref} · {new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                    <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-zinc-300 transition group-hover:text-ink sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function NewInvoice({ onCreated }: { onCreated: () => void }) {
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxRunner();
  const [form, setForm] = useState({ merchantName: "", description: "", amount: "", token: tokens[tokens.length - 1].address as string, customer: "", terms: "" });
  const [error, setError] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));
  useEffect(() => { try { const n = localStorage.getItem("pp.merchantName"); if (n) setForm(f => ({ ...f, merchantName: n })); } catch {} }, []);
  const busy = tx.state.status === "signing" || tx.state.status === "confirming";
  // On phones the form starts folded into a button so the invoice list is visible; on wide screens it's always open.
  const [open, setOpen] = useState(true);
  useEffect(() => { if (window.matchMedia("(max-width: 1023px)").matches) setOpen(false); }, []);
  const [picked, setPicked] = useState<string | null>(null);
  const applyExample = useCallback((x: Example) => {
    const t = tokens.find(k => k.symbol === x.invoice.token) ?? tokens[0];
    setForm(f => ({ ...f, merchantName: x.invoice.merchantName, description: x.invoice.description, amount: x.invoice.amount, token: t.address, terms: x.invoice.terms }));
    setPicked(x.id); setOpen(true);
  }, []);
  // Arriving from a "Try this example" link on the home page.
  useEffect(() => { const x = exampleById(new URLSearchParams(window.location.search).get("example")); if (x) applyExample(x); }, [applyExample]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setCreated(null); tx.reset();
    try { localStorage.setItem("pp.merchantName", form.merchantName); } catch {}
    // 1. Store the private details and get their commitment.
    const res = await fetch("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, merchant: address }) });
    const draft = await res.json();
    if (!res.ok) return setError(draft.error);
    // 2. Register the commitment on-chain from the merchant's wallet.
    const hash = await tx.run([() => writeContractAsync({
      address: proofPayAddress, abi: proofPayAbi, functionName: "createInvoice",
      args: [draft.customer, draft.token, BigInt(draft.amount), draft.commitment as Hex],
    })]);
    if (!hash) return;
    // 3. Link the transaction; the server checks it on-chain.
    const link = await fetch(`/api/invoices/${draft.ref}/link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txHash: hash }) });
    if (!link.ok) return setError((await link.json()).error);
    setCreated(draft.ref);
    setForm(f => ({ ...f, description: "", amount: "", customer: "", terms: "" }));
    onCreated();
  }

  const payLink = created && typeof window !== "undefined" ? `${window.location.origin}/pay/${created}` : "";
  const token = tokens.find(t => t.address === form.token);
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="btn-primary w-full !py-4 text-[15px] lg:hidden">
      <Plus className="h-5 w-5" />New invoice
    </button>
  );
  return (
    <form onSubmit={submit} className="card space-y-5 !p-5 sm:!p-6 lg:sticky lg:top-24">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-night text-white"><Plus className="h-5 w-5" /></span>
        <div className="flex-1"><h2 className="font-bold">New invoice</h2><p className="text-[13px] text-mute">Details stay private. Only a fingerprint goes on-chain.</p></div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-mute hover:bg-paper lg:hidden" aria-label="Close"><X className="h-5 w-5" /></button>
      </div>
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-mute"><Sparkles className="h-3.5 w-3.5 text-proof" />Start from an example</p>
        <div className="-mx-1 flex flex-wrap gap-1.5">
          {EXAMPLES.map(x => (
            <button type="button" key={x.id} onClick={() => applyExample(x)}
              className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${picked === x.id ? "border-night bg-night text-white" : "border-line bg-white text-ink hover:border-zinc-300 hover:bg-paper"}`}>
              <span className="mr-1">{x.emoji}</span>{x.title.split(" ").slice(0, 2).join(" ")}
            </button>
          ))}
        </div>
        {picked && <p className="mt-2 rounded-xl bg-paper px-3 py-2 text-[12px] text-mute">Tip: after payment, record fulfillment with something like “{exampleById(picked)?.evidence}”.</p>}
      </div>
      <div><label className="label">Business name</label><input className="input" value={form.merchantName} onChange={set("merchantName")} placeholder="Demo Electronics" required /></div>
      <div><label className="label">What's being sold</label><textarea className="input resize-none" rows={2} value={form.description} onChange={set("description")} placeholder="Laptop, 14-inch, 16 GB RAM" required /></div>
      <div>
        <label className="label">Amount</label>
        <div className="flex rounded-2xl border border-line bg-white focus-within:border-proof focus-within:ring-4 focus-within:ring-proof/15">
          <input className="w-full rounded-l-2xl bg-transparent px-4 py-3 text-lg font-bold outline-none" inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="100" required />
          <div className="flex gap-1 p-1.5">
            {tokens.map(t => (
              <button type="button" key={t.address} onClick={() => setForm(f => ({ ...f, token: t.address }))}
                className={`rounded-xl px-3 text-[13px] font-bold transition ${form.token === t.address ? "bg-night text-white" : "text-mute hover:bg-paper"}`}>{t.symbol}</button>
            ))}
          </div>
        </div>
      </div>
      <div><label className="label">Fulfillment terms <span className="font-normal text-mute">· optional</span></label><input className="input" value={form.terms} onChange={set("terms")} placeholder="Ships within 2 days by courier" /></div>
      <div><label className="label">Customer wallet <span className="font-normal text-mute">· optional, only this wallet can pay</span></label><input className="input font-mono !text-[13px]" value={form.customer} onChange={set("customer")} placeholder="0x…" /></div>
      {error && <Alert>{error}</Alert>}
      <button className="btn-primary w-full !py-3.5 text-[15px]" disabled={busy}>{busy ? "Creating…" : `Create invoice${form.amount ? ` for ${form.amount} ${token?.symbol}` : ""}`}</button>
      <TxStatus state={tx.state} />
      {created && (
        <div className="rounded-2xl border border-emerald-200 bg-proof-soft p-4">
          <p className="flex items-center gap-2 font-bold text-proof-dark"><CheckCircle2 className="h-4 w-4" />Invoice {created} is live</p>
          <p className="mt-1 text-[13px] text-ink/70">Send this link to your customer:</p>
          <p className="mono mt-2 rounded-xl bg-white px-3 py-2">{payLink}</p>
          <div className="mt-3 flex gap-2"><CopyButton text={payLink} label="Copy link" /><Link className="btn-ghost !rounded-xl !px-3.5 !py-2 text-[13px]" href={`/merchant/${created}`}>Manage</Link></div>
        </div>
      )}
    </form>
  );
}
