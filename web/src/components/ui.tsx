"use client";
import { useState } from "react";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/format";

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[status] ?? "bg-zinc-100"}`}>{STATUS_LABEL[status] ?? status}</span>
);

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copied" : label}
    </button>
  );
}

/** Created → Paid → Fulfilled → Completed, with Disputed and Cancelled as end states. */
export function Progress({ status }: { status: string }) {
  if (status === "Cancelled") return <p className="rounded-xl bg-zinc-100 px-3 py-2 text-sm text-zinc-700">This invoice was cancelled before payment.</p>;
  const steps = ["Created", "Paid", "Fulfilled", status === "Disputed" ? "Disputed" : "Completed"];
  const reached = status === "Disputed" ? 3 : Math.max(0, steps.indexOf(status));
  return (
    <ol className="grid grid-cols-4 gap-2">
      {steps.map((s, i) => (
        <li key={s} className="text-center">
          <div className={`mx-auto h-1.5 rounded-full ${i <= reached ? (s === "Disputed" ? "bg-rose-500" : "bg-brand") : "bg-zinc-200"}`} />
          <span className={`mt-1.5 block text-xs ${i === reached ? "font-semibold" : "text-zinc-500"}`}>{s === "Fulfilled" ? "Fulfilled" : s}</span>
        </li>
      ))}
    </ol>
  );
}

export function EvidenceCard({ title, e, tone = "zinc" }: { title: string; e: { body: string; hash: string }; tone?: "zinc" | "rose" }) {
  return (
    <div className={`card ${tone === "rose" ? "border-rose-200 bg-rose-50/40" : ""}`}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm">{e.body}</p>
      <p className="mono mt-2 text-zinc-500">Signed hash {e.hash}</p>
    </div>
  );
}

/** Copies the full address of the page it's on (works on any domain, no configuration). */
export function CopyPageLink({ label = "Copy link" }: { label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { navigator.clipboard?.writeText(window.location.href); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copied" : label}
    </button>
  );
}
