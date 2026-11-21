// Wallet connections. Real wallets (QIE Wallet, MetaMask) connect through the injected connector. On the local
// development chain, dev wallets sign with the local node's unlocked test accounts so the flow can be tried
// without a browser extension.
import { createConfig, createConnector, http } from "wagmi";
import { injected, mock } from "wagmi/connectors";
import type { Address, Chain } from "viem";
import { chain, isLocal, rpcUrl } from "./chain";

const devAccounts = (process.env.NEXT_PUBLIC_DEV_ACCOUNTS || "").split(",").filter(Boolean) as Address[];
const DEV_NAMES = ["Dev merchant", "Dev customer", "Dev customer 2"];

const devConnectors = isLocal
  ? devAccounts.slice(0, 3).map((account, i) => {
      const base = mock({ accounts: [account], features: { reconnect: true } });
      const id = `dev-${i}`;
      // The mock connector forgets it was connected when the page reloads; remember it so dev wallets
      // reconnect like a real browser wallet does.
      const key = "pp.devWallet";
      return createConnector(config => {
        const c = base(config);
        return {
          ...c, id, name: DEV_NAMES[i],
          async connect(params) { const r = await c.connect(params); try { localStorage.setItem(key, id); } catch {} return r; },
          async disconnect() { try { localStorage.removeItem(key); } catch {} return c.disconnect(); },
          async isAuthorized() { try { return localStorage.getItem(key) === id; } catch { return false; } },
        } as typeof c;
      });
    })
  : [];

// Typed as a plain Chain: which network it is gets decided by NEXT_PUBLIC_NETWORK at build time.
const activeChain: Chain = chain;

export const wagmiConfig = createConfig({
  chains: [activeChain],
  connectors: [injected(), ...devConnectors],
  transports: { [activeChain.id]: http(rpcUrl) },
  ssr: true,
});
