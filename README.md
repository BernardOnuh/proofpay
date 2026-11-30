<img src="web/public/logo.svg" alt="ProofPay" height="48">

# ProofPay

**Payment-to-delivery verification on QIE.** A blockchain transaction proves money moved. ProofPay connects that payment to an order, the merchant's fulfillment claim and the customer's confirmation, creating a portable, independently verifiable proof-of-fulfillment receipt.

ProofPay records facts and signed claims. It does **not** guarantee delivery, check physical shipments, or refund disputed orders. Payments go straight to the merchant (no escrow), so ProofPay can never freeze or reverse a payment.

## Live on QIE Mainnet

| | |
|---|---|
| Contract | [`0x6b2F6F65af53Ba71229E76FAB8bED80e182d97f4`](https://mainnet.qie.digital/address/0x6b2F6F65af53Ba71229E76FAB8bED80e182d97f4) (source verified) |
| Network | QIE Mainnet, chain 1990 |
| Deploy transaction | [`0xb7c3b760…1b60a`](https://mainnet.qie.digital/tx/0xb7c3b760a5dffa84c064c3fa9a4a6b982b4ac1ace0434de7a3735f0113d1b60a), block 12278579 |
| Owner | `0x62FD79C6f66109ebcA618089Fc52387A91a089CA` |
| Accepted assets | native QIE, QUSDC `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` (6 decimals) |

Deployment record: [`contracts/deployments/qie.json`](contracts/deployments/qie.json).

## Frozen MVP (QIE Hackathon 3.0, due 30 Nov 2026)

1. **Create invoice.** The merchant sets the amount, the asset (native QIE or QUSDC), an optional customer wallet, and the order details. The details stay off-chain; only their hash (the *order commitment*) goes on-chain.
2. **Pay invoice.** The customer pays the exact amount on QIE, and it goes straight to the merchant.
3. **Submit fulfillment.** The merchant attests delivery with an evidence hash (shipment record, file hash).
4. **Confirm or dispute.** The customer, i.e. the wallet that paid, confirms delivery or disputes it. Both actions are signed by their wallets.
5. **Verify receipt.** A public page that needs no wallet shows the payment transaction, the invoice commitment, the fulfillment claim and the confirmation or dispute.

```
Created ──pay──▶ Paid ──fulfil──▶ Fulfilled ──confirm──▶ Completed
   │               │                  │
 cancel          dispute            dispute
   ▼               ▼                  ▼
Cancelled       Disputed           Disputed
```

Later, outside the hackathon: escrow and arbitration, logistics integrations, automated refunds, merchant identity verification, cross-chain payments, reporting API.

## Repository

| Folder | What |
|---|---|
| `contracts/` | `ProofPay.sol` (Solidity 0.8.24, OpenZeppelin 5), tests, deploy scripts |
| `web/` | Next.js 15 + TypeScript + Tailwind + wagmi/viem app, with API routes and PostgreSQL for private order details |
| `scripts/e2e.mjs` | End-to-end test in real Chrome: merchant and customer browsers through the full flow and a dispute |

## Run it locally (no QIE access needed)

```bash
cd contracts && npm install
npx hardhat node                                         # terminal 1: local chain
npx hardhat run scripts/dev-local.ts --network localhost # deploys ProofPay + a 6-decimal test QUSDC, writes web/.env.local
cd ../web && npm install && npm run dev                  # terminal 2: http://localhost:3000
node ../scripts/e2e.mjs                                  # optional: full flow in headless Chrome
```

Wallets connect through a RainbowKit modal (on wagmi), themed in ProofPay colours. Browser wallets (QIE Wallet, MetaMask, Rabby) work out of the box; set `NEXT_PUBLIC_WC_PROJECT_ID` (free at https://cloud.reown.com) to add WalletConnect, MetaMask mobile and Trust Wallet. On the local chain the modal also offers **Dev merchant** and **Dev customer** test wallets, so the whole flow works without a browser extension. On QIE they're hidden and real wallets (QIE Wallet, MetaMask) connect instead.

### Web app

| Page | Who | What |
|---|---|---|
| `/merchant` | merchant | Create invoices (details stored off-chain, commitment registered on-chain from the merchant's wallet), see every invoice's live status |
| `/merchant/PP-…` | merchant | Share the payment link, record fulfillment (evidence text, hash signed on-chain), cancel before payment |
| `/pay/PP-…` | customer | Pay (QIE, or approve + pay in QUSDC), then confirm delivery or dispute with a reason |
| `/r/PP-…` | anyone, no wallet | The receipt: on-chain history with transaction links, and checks that recompute every hash from the off-chain records |
| `/stats` | anyone | Live counts from the contract's events: merchants, invoices, payments, unique payers, confirmations, disputes, volume |

API: `POST /api/invoices` (draft → commitment), `POST /api/invoices/:ref/link` (server checks the createInvoice transaction on-chain), `POST /api/invoices/:ref/evidence` (text stored, hash returned, locked once on-chain), `GET /api/invoices/:ref`, `GET /api/invoices?merchant=`. Invoice status always comes from the chain, never from the database.

Settings (`web/.env.local`): `NEXT_PUBLIC_NETWORK` (`mainnet`, the default, or `local` | `testnet` for development), `NEXT_PUBLIC_PROOFPAY_ADDRESS`, `NEXT_PUBLIC_DEPLOY_BLOCK`, `NEXT_PUBLIC_STABLE_TOKEN` (`address:QUSDC:decimals`), optional `NEXT_PUBLIC_RPC_URL`, and `DATABASE_URL` for a Postgres server (without it, an embedded Postgres is stored in `web/data/`).

## Contract

```bash
cd contracts && npm install
npm test               # 22 tests: every state transition, authorization rule and payment check
npm run build
DEPLOYER_PRIVATE_KEY=0x… ACCEPTED_TOKENS=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 npm run deploy:mainnet   # QIE Mainnet, chain 1990
```

### Deploying on QIE Mainnet

ProofPay runs on **QIE Mainnet (chain 1990)**; the web app defaults to it. Two ways to deploy, both from a wallet holding a little QIE for gas (about 0.0014 QIE):

- **Script:** `bash deploy-mainnet.sh` asks for the deployer key without echoing it, checks the chain and balance, deploys, writes `contracts/deployments/qie.json` and points `web/.env.local` at the contract.
- **Hardhat:** the command above. The deployer becomes the contract owner.
- **Remix, no key export:** upload [`contracts/remix/ProofPay_flat.sol`](contracts/remix/ProofPay_flat.sol), compile with **0.8.24, optimization on (200 runs), EVM `paris`**, connect MetaMask or QIE Wallet on chain 1990 (Injected Provider) and deploy `ProofPay` with `initialOwner` = your address and `tokens` = `["0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5"]` (QUSDC).

Then point the app at it in `web/.env.local` (or the host's environment):

```
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_PROOFPAY_ADDRESS=0x…          # the deployed contract
NEXT_PUBLIC_DEPLOY_BLOCK=…                # its deployment block
NEXT_PUBLIC_STABLE_TOKEN=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5:QUSDC:6
DATABASE_URL=postgres://…                 # hosted Postgres for order details
```

Interface: `createInvoice(customer, token, amount, orderCommitment)`, `payInvoice(id)`, `submitFulfillment(id, evidenceHash)`, `confirmDelivery(id)`, `disputeDelivery(id, reasonHash)`, `cancelInvoice(id)`, `getInvoice(id)`.

### Security notes

- **Exact payment.** Native payments must equal the invoice amount. Token payments must send no QIE, and the merchant's balance must rise by exactly the amount, which rules out fee-on-transfer and rebasing tokens. Only tokens the owner accepts can be used.
- **No double payment.** The status changes to `Paid` before any transfer, so a second payment, including one attempted through reentrancy by a malicious merchant contract, is rejected. `payInvoice` is also `nonReentrant`.
- **Safe ERC-20 transfers** use OpenZeppelin `SafeERC20`.
- **Authorization:**
  - only the merchant can fulfil or cancel;
  - only the designated customer, if one is set, can pay;
  - the merchant can't pay their own invoice;
  - only the wallet that paid can confirm or dispute.
- **Fixed order of steps.** Steps can't be skipped (e.g. confirming before a fulfillment claim). Completed, Disputed and Cancelled are final.
- **No replays or duplicates.** Each merchant can register an order commitment only once.
- **No custody.** The contract never holds funds; the tests check its balance stays zero.
- **Privacy.** Names, addresses, phone numbers and documents stay off-chain; only hashes are stored.
- **Compatibility.** Compiled for the `paris` EVM target (no PUSH0), in case QIE's EVM version doesn't support newer opcodes.

Evidence and reason hashes are *attestations*: they prove who claimed what and when, not that an item physically arrived.

## QIE networks

ProofPay is deployed on **QIE Mainnet**. Testnet is listed for development only. From https://www.qie.digital/developers:

| | Chain ID | RPC | Explorer |
|---|---|---|---|
| Mainnet | 1990 | https://rpc1mainnet.qie.digital | https://mainnet.qie.digital |
| Testnet | 1983 | https://rpc1testnet.qie.digital | https://testnet.qie.digital (faucet: https://www.qie.digital/faucet) |

QUSDC (Mainnet): `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`, 6 decimals (read from the contract on chain).
