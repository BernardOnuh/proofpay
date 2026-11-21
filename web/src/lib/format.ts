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
  Created: "bg-amber-100 text-amber-800",
  Paid: "bg-sky-100 text-sky-800",
  Fulfilled: "bg-indigo-100 text-indigo-800",
  Completed: "bg-emerald-100 text-emerald-800",
  Disputed: "bg-rose-100 text-rose-800",
  Cancelled: "bg-zinc-200 text-zinc-700",
  Draft: "bg-zinc-100 text-zinc-600",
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
