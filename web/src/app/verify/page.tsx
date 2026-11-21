"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Verify() {
  const router = useRouter();
  const [ref, setRef] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = ref.trim().match(/PP-\d+/i) || ref.trim().match(/[^/\s]+$/);
    if (m) router.push(`/r/${m[0].toUpperCase()}`);
  };
  return (
    <form onSubmit={go} className="card mx-auto max-w-md space-y-3">
      <h1 className="text-xl font-bold">Verify a receipt</h1>
      <p className="text-sm text-zinc-600">Enter an invoice reference like PP-1042, or paste a receipt link. No wallet needed.</p>
      <input className="input" value={ref} onChange={e => setRef(e.target.value)} placeholder="PP-1042" autoFocus />
      <button className="btn-primary w-full">Verify</button>
    </form>
  );
}
