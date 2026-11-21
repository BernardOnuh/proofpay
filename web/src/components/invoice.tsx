"use client";
// Loading one invoice: the off-chain details from our API and the live state straight from the contract.
import { useCallback, useEffect, useState } from "react";
import { useReadContract } from "wagmi";
import type { Address, Hex } from "viem";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress, STATUS } from "@/lib/chain";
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

export function OrderSummary({ d }: { d: Details }) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-zinc-500">{d.merchant_name}</p>
        <p className="font-mono text-xs text-zinc-500">{d.ref}</p>
      </div>
      <p className="text-lg font-semibold">{d.description}</p>
      <p className="text-3xl font-extrabold tracking-tight">{money(d.amount, d.token)}</p>
      {d.terms && <p className="text-sm text-zinc-600"><span className="font-medium">Terms:</span> {d.terms}</p>}
    </div>
  );
}
