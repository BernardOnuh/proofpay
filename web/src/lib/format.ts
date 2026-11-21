import { formatUnits } from "viem";
import { tokenFor } from "./chain";

export const short = (a?: string | null) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export function money(amount: bigint | string, token: string) {
  const t = tokenFor(token);
  const n = Number(formatUnits(BigInt(amount), t.decimals));
  return `${n.toLocaleString("en-US", { maximumFractionDigits: t.decimals > 6 ? 6 : t.decimals })} ${t.symbol}`;
}

export const when = (seconds: bigint | number | string) =>
  new Date(Number(seconds) * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const STATUS_STYLE: Record<string, string> = {
  Created: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  Paid: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  Fulfilled: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
  Completed: "bg-proof-soft text-proof-dark ring-1 ring-emerald-200",
  Disputed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  Cancelled: "bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200",
  Draft: "bg-zinc-100 text-zinc-500 ring-1 ring-zinc-200",
};

export const STATUS_LABEL: Record<string, string> = {
  Created: "Awaiting payment",
  Paid: "Paid · awaiting fulfillment",
  Fulfilled: "Fulfilled · awaiting customer",
  Completed: "Completed",
  Disputed: "Disputed",
  Cancelled: "Cancelled",
  Draft: "Not on-chain yet",
};
