// Deploys ProofPay with the deployer as owner. Accepted tokens come from ACCEPTED_TOKENS (comma-separated).
// QUSDC on QIE Mainnet is listed on https://www.qie.digital/developers; check its decimals on the explorer first.
//   DEPLOYER_PRIVATE_KEY=0x... ACCEPTED_TOKENS=0x... npm run deploy:testnet
import hre from "hardhat";

async function main() {
  const [deployer] = await hre.viem.getWalletClients();
  if (!deployer) throw new Error("Set DEPLOYER_PRIVATE_KEY (a wallet funded with QIE for gas)");
  const tokens = (process.env.ACCEPTED_TOKENS || "").split(",").map(s => s.trim()).filter(Boolean) as `0x${string}`[];
  const publicClient = await hre.viem.getPublicClient();
  console.log(`Network ${hre.network.name} (chain ${await publicClient.getChainId()}), deployer ${deployer.account.address}`);
  const pp = await hre.viem.deployContract("ProofPay", [deployer.account.address, tokens]);
  console.log(`ProofPay deployed at ${pp.address}`);
  console.log(`Accepted tokens: native QIE${tokens.length ? ", " + tokens.join(", ") : ""}`);
}

main().catch(e => { console.error(e); process.exit(1); });
