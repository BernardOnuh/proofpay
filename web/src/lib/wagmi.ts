// Wallet connections through RainbowKit's wallet modal. Browser wallets (QIE Wallet, MetaMask, Rabby…) connect
// as injected wallets. Setting NEXT_PUBLIC_WC_PROJECT_ID (free from Reown) adds WalletConnect for phone wallets.
// On the local development chain, dev wallets sign with the local node's unlocked test accounts.
import { connectorsForWallets, type Wallet, type WalletList } from "@rainbow-me/rainbowkit";
import { coinbaseWallet, injectedWallet, metaMaskWallet, rabbyWallet, trustWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, createConnector, http } from "wagmi";
import { mock } from "wagmi/connectors";
import type { Address, Chain } from "viem";
import { chain, isLocal, rpcUrl } from "./chain";

const projectId = process.env.NEXT_PUBLIC_WC_PROJECT_ID || "";
const devAccounts = (process.env.NEXT_PUBLIC_DEV_ACCOUNTS || "").split(",").filter(Boolean) as Address[];
const DEV_NAMES = ["Dev merchant", "Dev customer", "Dev customer 2"];
const DEV_ICON = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="#F59E0B"/><path d="M9 10l-3 4 3 4M19 10l3 4-3 4M16 8l-4 12" stroke="#0B1020" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>');

/** A local test account as a RainbowKit wallet. It remembers being connected so it reconnects after a reload. */
const devWallet = (account: Address, i: number) => (): Wallet => ({
  id: `dev-${i}`,
  name: DEV_NAMES[i],
  iconUrl: DEV_ICON,
  iconBackground: "#F59E0B",
  createConnector: details => {
    const base = mock({ accounts: [account], features: { reconnect: true } });
    const key = "pp.devWallet";
    return createConnector(config => {
      const c = base(config);
      return {
        ...c, ...details.rkDetails, id: `dev-${i}`, name: DEV_NAMES[i],
        async connect(params) { const r = await c.connect(params); try { localStorage.setItem(key, `dev-${i}`); } catch {} return r; },
        async disconnect() { try { localStorage.removeItem(key); } catch {} return c.disconnect(); },
        async isAuthorized() { try { return localStorage.getItem(key) === `dev-${i}`; } catch { return false; } },
      } as typeof c;
    });
  },
});

const wallets: WalletList = [
  { groupName: "Browser wallets", wallets: projectId ? [injectedWallet, metaMaskWallet, rabbyWallet, coinbaseWallet] : [injectedWallet, rabbyWallet] },
  ...(projectId ? [{ groupName: "Phone wallets", wallets: [walletConnectWallet, trustWallet] }] : []),
  ...(isLocal && devAccounts.length ? [{ groupName: "Local test accounts", wallets: devAccounts.slice(0, 3).map((a, i) => devWallet(a, i)) }] : []),
];

const connectors = connectorsForWallets(wallets, {
  appName: "ProofPay",
  appDescription: "Payment-to-delivery verification on QIE",
  // WalletConnect wallets need a real project ID; without one only browser and dev wallets are offered.
  projectId: projectId || "proofpay-no-walletconnect",
});

// Typed as a plain Chain: which network it is gets decided by NEXT_PUBLIC_NETWORK at build time.
const activeChain: Chain = chain;

export const wagmiConfig = createConfig({
  chains: [activeChain],
  connectors,
  transports: { [activeChain.id]: http(rpcUrl) },
  ssr: true,
});
