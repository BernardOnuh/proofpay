"use client";
// Merchant dashboard: create invoices (details off-chain, commitment on-chain) and see every invoice's status.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import type { Hex } from "viem";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress, tokens } from "@/lib/chain";
import { money } from "@/lib/format";
import { RequireWallet, TxStatus, useTxRunner } from "@/components/wallet";
import { CopyButton, StatusBadge } from "@/components/ui";

type Row = { ref: string; description: string; amount: string; token: string; status: string; created_at: string; customer: string };

export default function MerchantPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Merchant dashboard</h1>
      <p className="mt-1 text-sm text-zinc-600">Create an invoice, share its payment link, then record fulfillment.</p>
      <div className="mt-6"><RequireWallet prompt="Connect the wallet you want to be paid in."><Dashboard /></RequireWallet></div>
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
  const counts = (rows ?? []).reduce<Record<string, number>>((n, r) => ({ ...n, [r.status]: (n[r.status] ?? 0) + 1 }), {});
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <NewInvoice onCreated={load} />
      <section>
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          {["Created", "Paid", "Fulfilled", "Completed", "Disputed"].map(s => <span key={s} className="rounded-full bg-white px-2.5 py-1 ring-1 ring-zinc-200">{s}: <b>{counts[s] ?? 0}</b></span>)}
        </div>
        <div className="card !p-0 overflow-hidden">
          <div className="border-b border-zinc-200 px-5 py-3 font-semibold">Your invoices</div>
          {rows === null ? <p className="p-5 text-sm text-zinc-500">Loading…</p> : rows.length === 0 ? <p className="p-5 text-sm text-zinc-500">No invoices yet. Create your first one.</p> : (
            <ul className="divide-y divide-zinc-100">
              {rows.map(r => (
                <li key={r.ref}>
                  <Link href={`/merchant/${r.ref}`} className="flex items-center gap-3 px-5 py-3 hover:bg-zinc-50">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{r.ref} <span className="font-normal text-zinc-500">· {money(r.amount, r.token)}</span></p>
                      <p className="truncate text-sm text-zinc-600">{r.description}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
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
  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold">New invoice</h2>
      <div><label className="label">Your business name</label><input className="input" value={form.merchantName} onChange={set("merchantName")} placeholder="Demo Electronics" required /></div>
      <div><label className="label">What is the customer buying?</label><textarea className="input" rows={2} value={form.description} onChange={set("description")} placeholder="Laptop, 14-inch, 16 GB RAM" required /></div>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div><label className="label">Amount</label><input className="input" inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="100" required /></div>
        <div><label className="label">Asset</label>
          <select className="input" value={form.token} onChange={set("token")}>{tokens.map(t => <option key={t.address} value={t.address}>{t.symbol}</option>)}</select>
        </div>
      </div>
      <div><label className="label">Fulfillment terms <span className="font-normal text-zinc-400">(optional)</span></label><input className="input" value={form.terms} onChange={set("terms")} placeholder="Ships within 2 days by courier" /></div>
      <div><label className="label">Customer wallet <span className="font-normal text-zinc-400">(optional: only this wallet can pay)</span></label><input className="input mono" value={form.customer} onChange={set("customer")} placeholder="0x…" /></div>
      {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      <button className="btn-primary w-full !py-3" disabled={tx.state.status === "signing" || tx.state.status === "confirming"}>Create invoice on-chain</button>
      <TxStatus state={tx.state} />
      {created && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm">
          <p className="font-semibold text-emerald-900">Invoice {created} is live. Send this link to your customer:</p>
          <p className="mono mt-1">{payLink}</p>
          <div className="mt-2 flex gap-2"><CopyButton text={payLink} label="Copy link" /><Link className="btn-ghost !px-3 !py-1.5 text-xs" href={`/merchant/${created}`}>Manage</Link></div>
        </div>
      )}
    </form>
  );
}
