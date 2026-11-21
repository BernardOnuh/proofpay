"use client";
import { useState, type ReactNode } from "react";
import { Ban, Check, CircleDashed, Copy, FileText, PackageCheck, ShieldAlert, Wallet } from "lucide-react";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/format";

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-bold ${STATUS_STYLE[status] ?? "bg-zinc-100"}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{STATUS_LABEL[status] ?? status}
  </span>
);

export function CopyButton({ text, label = "Copy", small = false }: { text: string; label?: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={small ? "inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-mute hover:bg-paper hover:text-ink" : "btn-ghost !rounded-xl !px-3.5 !py-2 text-[13px]"}
      onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? <Check className="h-3.5 w-3.5 text-proof" /> : <Copy className="h-3.5 w-3.5" />}{done ? "Copied" : label}
    </button>
  );
}

/** Copies the full address of the current page, so it works on any domain. */
export function CopyPageLink({ label = "Copy link" }: { label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-ghost !rounded-xl !px-3.5 !py-2 text-[13px]" onClick={() => { navigator.clipboard?.writeText(window.location.href); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? <Check className="h-3.5 w-3.5 text-proof" /> : <Copy className="h-3.5 w-3.5" />}{done ? "Copied" : label}
    </button>
  );
}

const STEP_ICONS = { Created: FileText, Paid: Wallet, Fulfilled: PackageCheck, Completed: Check, Disputed: ShieldAlert };

/** Created → Paid → Fulfilled → Completed (or Disputed). */
export function Progress({ status }: { status: string }) {
  if (status === "Cancelled") return <p className="flex items-center gap-2 rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-700"><Ban className="h-4 w-4" />Cancelled before payment.</p>;
  const steps = ["Created", "Paid", "Fulfilled", status === "Disputed" ? "Disputed" : "Completed"] as const;
  const reached = status === "Disputed" ? 3 : status === "Draft" ? -1 : steps.indexOf(status as (typeof steps)[number]);
  return (
    <ol className="flex items-center">
      {steps.map((s, i) => {
        const Icon = STEP_ICONS[s];
        const done = i <= reached;
        const bad = s === "Disputed";
        return (
          <li key={s} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <span className={`grid h-9 w-9 place-items-center rounded-full border-2 transition ${done ? (bad ? "border-rose-500 bg-rose-500 text-white" : "border-proof bg-proof text-white") : "border-line bg-white text-zinc-300"}`}>
                {done ? <Icon className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
              </span>
              <span className={`text-[11px] font-semibold ${i === reached ? "text-ink" : "text-mute"}`}>{s}</span>
            </div>
            {i < steps.length - 1 && <div className={`mx-1 mb-5 h-0.5 flex-1 rounded-full ${i < reached ? "bg-proof" : "bg-line"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

export function EvidenceCard({ title, e, tone = "zinc" }: { title: string; e: { body: string; hash: string }; tone?: "zinc" | "rose" }) {
  return (
    <div className={`card !p-5 ${tone === "rose" ? "!border-rose-200 !bg-rose-50/50" : ""}`}>
      <p className={`eyebrow ${tone === "rose" ? "text-rose-600" : "text-proof"}`}>{title}</p>
      <p className="mt-2 text-[15px] font-medium">{e.body}</p>
      <p className="mono mt-3 rounded-xl bg-paper px-3 py-2 text-mute">hash {e.hash}</p>
    </div>
  );
}

export const Alert = ({ tone = "error", children }: { tone?: "error" | "info" | "warn"; children: ReactNode }) => (
  <p className={`rounded-2xl px-4 py-3 text-sm ${tone === "error" ? "bg-rose-50 text-rose-800" : tone === "warn" ? "bg-amber-50 text-amber-900" : "bg-sky-50 text-sky-900"}`}>{children}</p>
);

export const PageHead = ({ eyebrow, title, sub, children }: { eyebrow?: string; title: string; sub?: string; children?: ReactNode }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div>
      {eyebrow && <p className="eyebrow text-proof">{eyebrow}</p>}
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{title}</h1>
      {sub && <p className="mt-1.5 text-mute">{sub}</p>}
    </div>
    {children}
  </div>
);
