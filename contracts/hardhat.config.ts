import type { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox-viem";

// The deployer's key comes from the environment and is never committed. Fund it from the testnet faucet first.
const accounts = process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [];

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    // "paris" avoids newer opcodes (e.g. PUSH0) in case QIE's EVM doesn't support them yet.
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris" },
  },
  networks: {
    // From https://www.qie.digital/developers
    qieTestnet: { url: "https://rpc1testnet.qie.digital", chainId: 1983, accounts },
    qie: { url: "https://rpc1mainnet.qie.digital", chainId: 1990, accounts },
  },
};

export default config;
