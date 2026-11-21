"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, ScanSearch } from "lucide-react";

export default function Verify() {
  const router = useRouter();
  const [ref, setRef] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = ref.trim().match(/PP-\d+/i) || ref.trim().match(/[^/\s]+$/);
    if (m) router.push(`/r/${m[0].toUpperCase()}`);
  };
  return (
    <section className="relative overflow-hidden bg-night px-4 py-20 text-white">
      <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <form onSubmit={go} className="relative mx-auto max-w-xl text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-proof to-emerald-400 text-night"><ScanSearch className="h-6 w-6" /></span>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight">Verify a receipt</h1>
        <p className="mt-3 text-white/65">Enter an invoice reference or paste a receipt link. No wallet, no login: checks run against the chain.</p>
        <div className="mt-8 flex gap-2 rounded-3xl bg-white p-2 shadow-lift">
          <input className="w-full rounded-2xl px-4 py-3 font-mono text-lg text-ink outline-none placeholder:text-zinc-400" value={ref} onChange={e => setRef(e.target.value)} placeholder="PP-1042" autoFocus />
          <button className="btn-primary shrink-0 !px-6">Verify <ArrowRight className="h-4 w-4" /></button>
        </div>
      </form>
    </section>
  );
}
