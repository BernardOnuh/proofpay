"use client";
// Connecting a wallet, staying on the right network, and sending a transaction with clear progress.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAccount, useConnect, useDisconnect, usePublicClient, useSwitchChain } from "wagmi";
import { BaseError, type Hex } from "viem";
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
    return <button className="btn-primary !py-1.5" onClick={() => switchChain({ chainId: chain.id })}>Switch to {chain.name}</button>;
  }
  if (isConnected) {
    return (
      <div className="relative" ref={ref}>
        <button className="btn-ghost !py-1.5" onClick={() => setOpen(o => !o)}><span className="h-2 w-2 rounded-full bg-emerald-500" />{short(address)}</button>
        {open && (
          <div className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100" onClick={() => { navigator.clipboard?.writeText(address!); setOpen(false); }}>Copy address</button>
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50" onClick={() => { disconnect(); setOpen(false); }}>Disconnect</button>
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
      <button className={big ? "btn-primary w-full !py-3" : "btn-primary !py-1.5"} onClick={() => setOpen(o => !o)} disabled={isPending}>
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {open && (
        <div className={`z-20 mt-2 w-60 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg ${big ? "" : "absolute right-0"}`}>
          {connectors.map(c => (
            <button key={c.uid} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100" onClick={() => { connect({ connector: c, chainId: chain.id }); setOpen(false); }}>
              {c.id === "injected" ? "Browser wallet (QIE Wallet, MetaMask)" : c.name}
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
  if (!isConnected) return <div className="card mx-auto max-w-sm text-center"><p className="mb-4 text-sm text-zinc-600">{prompt}</p><ConnectMenu big /></div>;
  if (chainId !== chain.id) return <div className="card mx-auto max-w-sm text-center"><p className="mb-4 text-sm">Your wallet is on another network.</p><button className="btn-primary w-full" onClick={() => switchChain({ chainId: chain.id })}>Switch to {chain.name}</button></div>;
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
  return (
    <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${state.status === "error" ? "bg-rose-50 text-rose-800" : state.status === "done" ? "bg-emerald-50 text-emerald-800" : "bg-sky-50 text-sky-800"}`}>
      {text}
      {state.hash && <div className="mono mt-1 opacity-80">{link ? <a className="underline" href={link} target="_blank" rel="noreferrer">{state.hash}</a> : state.hash}</div>}
    </div>
  );
}
