// Deploys ProofPay with the deployer as owner. Accepted tokens come from ACCEPTED_TOKENS (comma-separated).
// QUSDC on QIE Mainnet: 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 (6 decimals).
//   DEPLOYER_PRIVATE_KEY=0x... ACCEPTED_TOKENS=0x... npm run deploy:mainnet
// Or run ../deploy-mainnet.sh, which asks for the key without echoing it.
// Writes the result to deployments/<network>.json.
import hre from "hardhat";
import fs from "node:fs";
import path from "node:path";
import { defineChain, formatEther, type Chain } from "viem";

// viem doesn't ship QIE, so describe it here; Hardhat refuses unknown chain ids otherwise.
const QIE_CHAINS: Record<string, Chain> = {
  qie: defineChain({
    id: 1990, name: "QIE Mainnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
    rpcUrls: { default: { http: ["https://rpc1mainnet.qie.digital"] } },
    blockExplorers: { default: { name: "QIE Explorer", url: "https://mainnet.qie.digital" } },
  }),
  qieTestnet: defineChain({
    id: 1983, name: "QIE Testnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
    rpcUrls: { default: { http: ["https://rpc1testnet.qie.digital"] } },
    blockExplorers: { default: { name: "QIE Testnet Explorer", url: "https://testnet.qie.digital" } },
    testnet: true,
  }),
};

const EXPECTED_CHAIN: Record<string, number> = { qie: 1990, qieTestnet: 1983 };
const MIN_BALANCE = 3_000_000_000_000_000n; // 0.003 QIE; the deploy costs about 0.0014

async function main() {
  const chain = QIE_CHAINS[hre.network.name];
  const opts = chain ? { chain } : undefined;
  const [deployer] = await hre.viem.getWalletClients(opts);
  if (!deployer) throw new Error("Set DEPLOYER_PRIVATE_KEY (a wallet funded with QIE for gas)");
  const tokens = (process.env.ACCEPTED_TOKENS || "").split(",").map(s => s.trim()).filter(Boolean) as `0x${string}`[];
  const publicClient = await hre.viem.getPublicClient(opts);
  const chainId = await publicClient.getChainId();
  const owner = deployer.account.address;

  const expected = EXPECTED_CHAIN[hre.network.name];
  if (expected && chainId !== expected) throw new Error(`RPC reports chain ${chainId}, expected ${expected}. Aborting.`);

  const balance = await publicClient.getBalance({ address: owner });
  console.log(`Network   ${hre.network.name} (chain ${chainId})`);
  console.log(`Deployer  ${owner}`);
  console.log(`Balance   ${formatEther(balance)} QIE`);
  if (expected && balance < MIN_BALANCE) throw new Error(`Not enough QIE for gas: need at least ${formatEther(MIN_BALANCE)} QIE.`);

  const { contract, deploymentTransaction } = await hre.viem.sendDeploymentTransaction("ProofPay", [owner, tokens], {
    client: { public: publicClient, wallet: deployer },
  });
  console.log(`Sent      ${deploymentTransaction.hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash: deploymentTransaction.hash });
  if (receipt.status !== "success") throw new Error(`Deployment reverted in tx ${deploymentTransaction.hash}`);

  const result = {
    network: hre.network.name,
    chainId,
    address: contract.address,
    owner,
    txHash: deploymentTransaction.hash,
    blockNumber: Number(receipt.blockNumber),
    acceptedTokens: tokens,
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${hre.network.name}.json`), JSON.stringify(result, null, 2) + "\n");

  console.log(`ProofPay deployed at ${contract.address}`);
  console.log(`Block     ${receipt.blockNumber}`);
  console.log(`Accepted  native QIE${tokens.length ? ", " + tokens.join(", ") : ""}`);
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
