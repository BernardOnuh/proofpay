"use client";
// Connecting a wallet, staying on the right network, and sending a transaction with clear progress.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAccount, useConnect, useDisconnect, usePublicClient, useSwitchChain } from "wagmi";
import { BaseError, type Hex } from "viem";
import { CheckCircle2, ExternalLink, Loader2, Wallet as WalletIcon, XCircle } from "lucide-react";
import { chain, explorerTx } from "@/lib/chain";
import { short } from "@/lib/format";

export function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (isConnected && chainId !== chain.id) {
    return <button className="btn-primary !rounded-xl !px-4 !py-2" onClick={() => switchChain({ chainId: chain.id })}>Switch to {chain.name}</button>;
  }
  if (isConnected) {
    return (
      <div className="relative" ref={ref}>
        <button className="btn !rounded-xl !border !border-white/15 !bg-white/5 !px-3.5 !py-2 font-mono !text-[13px] !font-medium text-white hover:!bg-white/10" onClick={() => setOpen(o => !o)}><span className="h-2 w-2 rounded-full bg-glow shadow-[0_0_8px] shadow-glow" />{short(address)}</button>
        {open && (
          <div className="absolute right-0 z-40 mt-2 w-52 rounded-2xl border border-line bg-white p-1.5 text-ink shadow-lift">
            <button className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-paper" onClick={() => { navigator.clipboard?.writeText(address!); setOpen(false); }}>Copy address</button>
            <button className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50" onClick={() => { disconnect(); setOpen(false); }}>Disconnect</button>
          </div>
        )}
      </div>
    );
  }
  return <ConnectMenu />;
}

export function ConnectMenu({ big = false }: { big?: boolean }) {
  const { connectors, connect, isPending, error } = useConnect();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className={big ? "btn-primary w-full !py-3.5" : "btn-primary !rounded-xl !px-4 !py-2"} onClick={() => setOpen(o => !o)} disabled={isPending}>
        {isPending ? "Connecting…" : big ? "Connect wallet" : <>Connect<span className="hidden sm:inline">&nbsp;wallet</span></>}
      </button>
      {open && (
        <div className={`z-40 mt-2 w-72 rounded-2xl border border-line bg-white p-1.5 text-left text-ink shadow-lift ${big ? "absolute left-1/2 -translate-x-1/2" : "absolute right-0"}`}>
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-mute">Choose a wallet</p>
          {connectors.map(c => (
            <button key={c.uid} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-paper" onClick={() => { connect({ connector: c, chainId: chain.id }); setOpen(false); }}>
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${c.id === "injected" ? "bg-night text-white" : "bg-amber-100 text-amber-800"}`}><WalletIcon className="h-4 w-4" /></span>
              <span>{c.id === "injected" ? "Browser wallet" : c.name}<span className="block text-[12px] font-normal text-mute">{c.id === "injected" ? "QIE Wallet, MetaMask" : "Local test account"}</span></span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-rose-700">{error.message.split("\n")[0]}</p>}
    </div>
  );
}

/** Shows connect options until a wallet on the right network is connected. */
export function RequireWallet({ children, prompt }: { children: ReactNode; prompt: string }) {
  const { isConnected, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  if (!isConnected) return <div className="rounded-3xl border border-dashed border-zinc-300 bg-paper/60 p-6 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-ink shadow-card"><WalletIcon className="h-5 w-5" /></span><p className="mx-auto mb-4 mt-3 max-w-xs text-sm text-mute">{prompt}</p><div className="relative mx-auto max-w-xs"><ConnectMenu big /></div></div>;
  if (chainId !== chain.id) return <div className="rounded-3xl border border-dashed border-amber-300 bg-amber-50/60 p-6 text-center"><p className="mb-4 text-sm">Your wallet is on another network.</p><button className="btn-primary w-full" onClick={() => switchChain({ chainId: chain.id })}>Switch to {chain.name}</button></div>;
  return <>{children}</>;
}

export type TxState = { status: "idle" | "signing" | "confirming" | "done" | "error"; hash?: Hex; error?: string };

/** Runs one or more wallet transactions in order and waits for each to be mined. */
export function useTxRunner() {
  const client = usePublicClient();
  const [state, setState] = useState<TxState>({ status: "idle" });
  async function run(steps: (() => Promise<Hex>)[]): Promise<Hex | null> {
    let last: Hex | null = null;
    try {
      for (const step of steps) {
        setState({ status: "signing" });
        const hash = await step();
        setState({ status: "confirming", hash });
        const receipt = await client!.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("The transaction was reverted");
        last = hash;
      }
      setState({ status: "done", hash: last ?? undefined });
      return last;
    } catch (e) {
      const msg = e instanceof BaseError ? e.shortMessage : e instanceof Error ? e.message : String(e);
      setState({ status: "error", error: msg });
      return null;
    }
  }
  return { state, run, reset: () => setState({ status: "idle" }) };
}

export function TxStatus({ state }: { state: TxState }) {
  if (state.status === "idle") return null;
  const link = state.hash ? explorerTx(state.hash) : null;
  const text = { signing: "Confirm in your wallet…", confirming: "Waiting for the network…", done: "Confirmed on-chain", error: state.error, idle: "" }[state.status];
  const Icon = state.status === "error" ? XCircle : state.status === "done" ? CheckCircle2 : Loader2;
  return (
    <div className={`mt-3 flex gap-3 rounded-2xl px-4 py-3 text-sm ${state.status === "error" ? "bg-rose-50 text-rose-800" : state.status === "done" ? "bg-proof-soft text-proof-dark" : "bg-sky-50 text-sky-800"}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${state.status === "signing" || state.status === "confirming" ? "animate-spin" : ""}`} />
      <div className="min-w-0">
        <p className="font-semibold">{text}</p>
        {state.hash && <p className="mono mt-0.5 opacity-80">{link ? <a className="inline-flex items-center gap-1 underline" href={link} target="_blank" rel="noreferrer">{state.hash}<ExternalLink className="h-3 w-3" /></a> : state.hash}</p>}
      </div>
    </div>
  );
}
