// Real activity, counted straight from the contract's events: no figures typed in by hand.
import { formatUnits } from "viem";
import { proofPayAbi } from "@/lib/abi";
import { chain, deployBlock, isLocal, proofPayAddress, tokenFor } from "@/lib/chain";
import { publicClient } from "@/lib/server-chain";
import { BadgeCheck, Coins, FileText, PackageCheck, ShieldAlert, Store, Users, Wallet } from "lucide-react";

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
    { k: "Merchants", v: merchants.size, Icon: Store },
    { k: "Invoices", v: created.length, Icon: FileText },
    { k: "Paid", v: paid.length, Icon: Wallet },
    { k: "Unique payers", v: payers.size, Icon: Users },
    { k: "Delivery claims", v: fulfilled.length, Icon: PackageCheck },
    { k: "Confirmed deliveries", v: confirmed.length, Icon: BadgeCheck },
    { k: "Disputes", v: disputed.length, Icon: ShieldAlert },
  ];
  const rate = paid.length ? Math.round((confirmed.length / paid.length) * 100) : 0;
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="eyebrow text-proof">Traction</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Live activity</h1>
        <p className="mt-1.5 text-mute">Counted from the ProofPay contract's events on {chain.name}, never typed in by hand.{isLocal && " This is a local test chain, so these are test transactions."}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(({ k, v, Icon }) => (
            <div key={k} className="card !p-5">
              <Icon className="h-5 w-5 text-mute" />
              <p className="mt-4 text-3xl font-extrabold">{v}</p>
              <p className="text-[13px] text-mute">{k}</p>
            </div>
          ))}
          <div className="card !p-5">
            <Coins className="h-5 w-5 text-mute" />
            {[...volume].length ? [...volume].map(([t, a]) => <p key={t} className="mt-4 text-2xl font-extrabold">{Number(formatUnits(a, tokenFor(t).decimals)).toLocaleString()} <span className="text-base text-mute">{tokenFor(t).symbol}</span></p>) : <p className="mt-4 text-3xl font-extrabold">0</p>}
            <p className="text-[13px] text-mute">Volume paid</p>
          </div>
        </div>
        <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white">
          <div className="grid-bg absolute inset-0 opacity-60" />
          <div className="relative">
            <p className="eyebrow text-glow">Completion rate</p>
            <p className="mt-3 text-6xl font-extrabold">{rate}%</p>
            <p className="mt-2 text-sm text-white/60">of paid invoices confirmed by the customer</p>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-proof to-glow" style={{ width: `${rate}%` }} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
