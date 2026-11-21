// Local development setup: deploys ProofPay and a test stablecoin to the local Hardhat node, gives the test
// customers some of it, and writes ../web/.env.local so the web app points at them.
//   npx hardhat node   (in one terminal)
//   npx hardhat run scripts/dev-local.ts --network localhost
import hre from "hardhat";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

async function main() {
  const [owner, merchant, customer, customer2] = await hre.viem.getWalletClients();
  const publicClient = await hre.viem.getPublicClient();
  const block = await publicClient.getBlockNumber();
  const stable = await hre.viem.deployContract("MockStable");
  const pp = await hre.viem.deployContract("ProofPay", [owner.account.address, [stable.address]]);
  for (const c of [customer, customer2]) await stable.write.mint([c.account.address, 10_000n * 10n ** 6n]);

  const env = [
    "NEXT_PUBLIC_NETWORK=local",
    "NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545",
    `NEXT_PUBLIC_PROOFPAY_ADDRESS=${pp.address}`,
    `NEXT_PUBLIC_DEPLOY_BLOCK=${block}`,
    `NEXT_PUBLIC_STABLE_TOKEN=${stable.address}:QUSDC:6`,
    `NEXT_PUBLIC_DEV_ACCOUNTS=${[merchant, customer, customer2].map(w => w.account.address).join(",")}`,
    "",
  ].join("\n");
  writeFileSync(join(__dirname, "../../web/.env.local"), env);
  console.log(`ProofPay ${pp.address}\nTest QUSDC ${stable.address}\nWrote web/.env.local`);
}

main().catch(e => { console.error(e); process.exit(1); });
