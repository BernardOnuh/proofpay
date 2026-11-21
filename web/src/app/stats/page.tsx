// Real activity, counted straight from the contract's events: no figures typed in by hand.
import { formatUnits } from "viem";
import { proofPayAbi } from "@/lib/abi";
import { chain, deployBlock, isLocal, proofPayAddress, tokenFor } from "@/lib/chain";
import { publicClient } from "@/lib/server-chain";

export const dynamic = "force-dynamic";

export default async function Stats() {
  const ev = (eventName: "InvoiceCreated" | "InvoicePaid" | "DeliveryConfirmed" | "DeliveryDisputed" | "FulfillmentSubmitted") =>
    publicClient.getContractEvents({ address: proofPayAddress, abi: proofPayAbi, eventName, fromBlock: deployBlock, toBlock: "latest" }).catch(() => []);
  const [created, paid, fulfilled, confirmed, disputed] = await Promise.all([ev("InvoiceCreated"), ev("InvoicePaid"), ev("FulfillmentSubmitted"), ev("DeliveryConfirmed"), ev("DeliveryDisputed")]);
  const merchants = new Set(created.map(e => (e.args as { merchant: string }).merchant.toLowerCase()));
  const payers = new Set(paid.map(e => (e.args as { payer: string }).payer.toLowerCase()));
  const volume = new Map<string, bigint>();
  for (const e of paid) {
    const a = e.args as { token: string; amount: bigint };
    volume.set(a.token, (volume.get(a.token) ?? 0n) + a.amount);
  }
  const tiles = [
    ["Merchants", merchants.size], ["Invoices", created.length], ["Paid", paid.length], ["Unique payers", payers.size],
    ["Fulfillment claims", fulfilled.length], ["Confirmed deliveries", confirmed.length], ["Disputes", disputed.length],
  ] as const;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Live activity</h1>
        <p className="mt-1 text-sm text-zinc-600">Counted from the ProofPay contract's events on {chain.name}. {isLocal && "This is a local test chain, so these are test transactions."}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([k, v]) => <div key={k} className="card !p-4"><p className="text-xs text-zinc-500">{k}</p><p className="text-2xl font-extrabold">{v}</p></div>)}
        <div className="card !p-4"><p className="text-xs text-zinc-500">Volume paid</p>
          {[...volume].length ? [...volume].map(([t, a]) => <p key={t} className="text-lg font-extrabold">{Number(formatUnits(a, tokenFor(t).decimals)).toLocaleString()} {tokenFor(t).symbol}</p>) : <p className="text-2xl font-extrabold">0</p>}
        </div>
      </div>
      <p className="text-xs text-zinc-500">Completion rate: {paid.length ? Math.round((confirmed.length / paid.length) * 100) : 0}% of paid invoices confirmed by the customer.</p>
    </div>
  );
}
