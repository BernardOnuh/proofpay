import { ShieldCheck } from "lucide-react";

export const Logo = ({ light = false }: { light?: boolean }) => (
  <span className="flex items-center gap-2.5">
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-proof to-emerald-400 text-night shadow-[0_6px_16px_-6px_rgb(18_183_106/0.8)]">
      <ShieldCheck className="h-5 w-5" strokeWidth={2.5} />
    </span>
    <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-ink"}`}>Proof<span className="text-proof">Pay</span></span>
  </span>
);
