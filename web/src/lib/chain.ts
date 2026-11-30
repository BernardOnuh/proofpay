// Which network ProofPay runs on, and the contract and tokens on it. All set through environment variables,
// QIE Mainnet is the default; set NEXT_PUBLIC_NETWORK=local (or testnet) only for development.
import { defineChain, type Address } from "viem";

export type Token = { address: Address; symbol: string; decimals: number };

export const NATIVE: Address = "0x0000000000000000000000000000000000000000";

export const qieMainnet = defineChain({
  id: 1990,
  name: "QIE Mainnet",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc1mainnet.qie.digital"] } },
  blockExplorers: { default: { name: "QIE Explorer", url: "https://mainnet.qie.digital" } },
});

export const qieTestnet = defineChain({
  id: 1983,
  name: "QIE Testnet",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc1testnet.qie.digital"] } },
  blockExplorers: { default: { name: "QIE Testnet Explorer", url: "https://testnet.qie.digital" } },
  testnet: true,
});

export const localChain = defineChain({
  id: 31337,
  name: "Local chain",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

const NETWORK = process.env.NEXT_PUBLIC_NETWORK || "mainnet";
export const chain = NETWORK === "mainnet" ? qieMainnet : NETWORK === "testnet" ? qieTestnet : localChain;
export const isLocal = chain.id === localChain.id;

/** RPC used by the server (and by the browser for reading). */
export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || chain.rpcUrls.default.http[0];

/** The live deployment (contracts/deployments/qie.json). Used on mainnet when no environment variable overrides it. */
export const MAINNET_DEPLOYMENT = {
  address: "0x6b2F6F65af53Ba71229E76FAB8bED80e182d97f4" as Address,
  deployBlock: "12278579",
  stableToken: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5:QUSDC:6",
};
const onMainnet = chain.id === qieMainnet.id;

export const proofPayAddress = (process.env.NEXT_PUBLIC_PROOFPAY_ADDRESS || (onMainnet ? MAINNET_DEPLOYMENT.address : NATIVE)) as Address;
/** Block the contract was deployed in, so event searches don't scan the whole chain. */
export const deployBlock = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK || (onMainnet ? MAINNET_DEPLOYMENT.deployBlock : "0"));

/** Stablecoin accepted besides native QIE, e.g. QUSDC. "address:symbol:decimals". */
const stable = process.env.NEXT_PUBLIC_STABLE_TOKEN || (onMainnet ? MAINNET_DEPLOYMENT.stableToken : undefined);
export const tokens: Token[] = [
  { address: NATIVE, symbol: "QIE", decimals: 18 },
  ...(stable ? [(([a, s, d]) => ({ address: a as Address, symbol: s, decimals: Number(d) }))(stable.split(":"))] : []),
];

export const tokenFor = (address: string): Token =>
  tokens.find(t => t.address.toLowerCase() === address.toLowerCase()) ?? { address: address as Address, symbol: "TOKEN", decimals: 18 };

export const explorerTx = (hash: string) => (chain.blockExplorers ? `${chain.blockExplorers.default.url}/tx/${hash}` : null);
export const explorerAddress = (address: string) => (chain.blockExplorers ? `${chain.blockExplorers.default.url}/address/${address}` : null);

export const STATUS = ["None", "Created", "Paid", "Fulfilled", "Completed", "Disputed", "Cancelled"] as const;
export type StatusName = (typeof STATUS)[number];
