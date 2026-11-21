"use client";
// Loading one invoice: the off-chain details from our API and the live state straight from the contract.
import { useCallback, useEffect, useState } from "react";
import { useReadContract } from "wagmi";
import type { Address, Hex } from "viem";
import { Store } from "lucide-react";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress, STATUS, tokenFor } from "@/lib/chain";
import { money } from "@/lib/format";

export type Details = {
  ref: string; merchant: Address; merchant_name: string; description: string; terms: string; token: Address; amount: string;
  customer: Address; commitment: Hex; invoice_id: string | null; create_tx: string | null;
};
export type Evidence = { kind: "fulfillment" | "dispute"; body: string; hash: Hex };

export function useInvoice(ref: string) {
  const [details, setDetails] = useState<Details | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [error, setError] = useState("");
  const loadDetails = useCallback(() => {
    fetch(`/api/invoices/${ref}`).then(async r => {
      const d = await r.json();
      if (!r.ok) return setError(d.error);
      setDetails(d.invoice); setEvidence(d.evidence);
    });
  }, [ref]);
  useEffect(loadDetails, [loadDetails]);

  const id = details?.invoice_id ? BigInt(details.invoice_id) : undefined;
  const chainRead = useReadContract({
    address: proofPayAddress, abi: proofPayAbi, functionName: "getInvoice", args: id ? [id] : undefined,
    query: { enabled: id !== undefined, refetchInterval: 8000 },
  });
  const onchain = chainRead.data;
  const status = !details ? "" : !details.invoice_id ? "Draft" : onchain ? STATUS[onchain.status] : "";
  const refresh = () => { loadDetails(); chainRead.refetch(); };
  return { details, evidence, onchain, status, error, refresh, id };
}

/** The order as the customer sees it: on a dark panel, amount first. */
export function OrderSummary({ d, dark = false }: { d: Details; dark?: boolean }) {
  const [whole, unit] = money(d.amount, d.token).split(" ");
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 place-items-center rounded-2xl ${dark ? "bg-white/10 text-white" : "bg-paper text-ink"}`}><Store className="h-5 w-5" /></span>
        <div>
          <p className={`font-bold ${dark ? "text-white" : ""}`}>{d.merchant_name}</p>
          <p className={`font-mono text-[12px] ${dark ? "text-white/50" : "text-mute"}`}>Invoice {d.ref}</p>
        </div>
      </div>
      <div>
        <p className={`text-[13px] ${dark ? "text-white/60" : "text-mute"}`}>Amount due</p>
        <p className={`text-5xl font-extrabold tracking-tight ${dark ? "text-white" : ""}`}>{whole} <span className={`text-2xl font-bold ${dark ? "text-white/60" : "text-mute"}`}>{unit ?? tokenFor(d.token).symbol}</span></p>
      </div>
      <div className={`space-y-2 rounded-2xl p-4 ${dark ? "bg-white/5 ring-1 ring-white/10" : "bg-paper"}`}>
        <Line k="Item" v={d.description} dark={dark} />
        {d.terms && <Line k="Terms" v={d.terms} dark={dark} />}
      </div>
    </div>
  );
}

const Line = ({ k, v, dark }: { k: string; v: string; dark: boolean }) => (
  <div className="flex gap-4 text-[14px]">
    <span className={`w-14 shrink-0 ${dark ? "text-white/50" : "text-mute"}`}>{k}</span>
    <span className={`font-medium ${dark ? "text-white" : ""}`}>{v}</span>
  </div>
);
