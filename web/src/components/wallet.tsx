"use client";
// Connecting a wallet, staying on the right network, and sending a transaction with clear progress.
import { useState, type ReactNode } from "react";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, usePublicClient, useSwitchChain } from "wagmi";
import { BaseError, type Hex } from "viem";
import { CheckCircle2, ExternalLink, Loader2, Wallet as WalletIcon, XCircle } from "lucide-react";
import { chain, explorerTx } from "@/lib/chain";

/** Header button: opens RainbowKit's wallet modal; once connected, shows the account (and a network fix if needed). */
export function WalletButton() {
  return (
    <ConnectButton.Custom>
      {({ account, chain: current, openConnectModal, openAccountModal, openChainModal, mounted }) => {
        if (!mounted) return <span className="inline-block h-9 w-24" />;
        if (!account) return (
          <button className="btn-primary !h-10 !rounded-xl !px-3.5 !py-0 sm:!px-4" onClick={openConnectModal}>
            <WalletIcon className="h-4 w-4" /><span>Connect<span className="hidden sm:inline"> wallet</span></span>
          </button>
        );
        if (current?.unsupported) return <button className="btn !rounded-xl !bg-amber-400 !px-4 !py-2 text-night" onClick={openChainModal}>Switch to {chain.name}</button>;
        return (
          <button className="btn !h-10 !rounded-xl !border !border-white/15 !bg-white/5 !px-3 !py-0 font-mono !text-[13px] !font-medium text-white hover:!bg-white/10 sm:!px-3.5" onClick={openAccountModal}>
            <span className="h-2 w-2 rounded-full bg-glow shadow-[0_0_8px] shadow-glow" />{account.displayName}
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}

/** Shows a connect prompt until a wallet on the right network is connected. */
export function RequireWallet({ children, prompt }: { children: ReactNode; prompt: string }) {
  const { isConnected, chainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { switchChain } = useSwitchChain();
  if (!isConnected) return (
    <div className="rounded-3xl border border-dashed border-zinc-300 bg-paper/60 p-6 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-ink shadow-card"><WalletIcon className="h-5 w-5" /></span>
      <p className="mx-auto mb-4 mt-3 max-w-xs text-sm text-mute">{prompt}</p>
      <button className="btn-primary mx-auto w-full max-w-xs !py-3.5" onClick={openConnectModal}>Connect wallet</button>
    </div>
  );
  if (chainId !== chain.id) return (
    <div className="rounded-3xl border border-dashed border-amber-300 bg-amber-50/60 p-6 text-center">
      <p className="mb-4 text-sm">Your wallet is on another network.</p>
      <button className="btn-primary w-full" onClick={() => switchChain({ chainId: chain.id })}>Switch to {chain.name}</button>
    </div>
  );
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
