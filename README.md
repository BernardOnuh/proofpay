# ProofPay

**Payment-to-delivery verification on QIE.** A blockchain transaction proves money moved. ProofPay connects that payment to an order, the merchant's fulfillment claim and the customer's confirmation, creating a portable, independently verifiable proof-of-fulfillment receipt.

ProofPay records facts and signed claims. It does **not** guarantee delivery, check physical shipments, or refund disputed orders. Payments go straight to the merchant (no escrow), so ProofPay can never freeze or reverse a payment.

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
| `contracts/` | `ProofPay.sol` (Solidity 0.8.24, OpenZeppelin 5), tests, deploy script |

## Contract

```bash
cd contracts && npm install
npm test               # 22 tests: every state transition, authorization rule and payment check
npm run build
DEPLOYER_PRIVATE_KEY=0x… ACCEPTED_TOKENS=0x… npm run deploy:testnet   # QIE Testnet, chain 1983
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

From https://www.qie.digital/developers:

| | Chain ID | RPC | Explorer |
|---|---|---|---|
| Mainnet | 1990 | https://rpc1mainnet.qie.digital | https://mainnet.qie.digital |
| Testnet | 1983 | https://rpc1testnet.qie.digital | https://testnet.qie.digital (faucet: https://www.qie.digital/faucet) |

QUSDC (Mainnet): `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`. Confirm its decimals and liquidity before pricing invoices in it.
