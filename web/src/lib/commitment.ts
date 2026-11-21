// How private order details and evidence become the hashes stored on-chain. The receipt page recomputes
// them from the off-chain records, so anyone can check the two still match.
import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";

export type OrderDetails = {
  ref: string; // e.g. PP-1042
  merchant: Address;
  merchantName: string;
  description: string;
  terms: string; // fulfillment terms, e.g. "Ships within 2 days by courier"
  token: Address;
  amount: bigint;
  customer: Address; // zero address: anyone may pay
  salt: Hex; // random, so nobody can guess the details from the hash
};

export function orderCommitment(o: OrderDetails): Hex {
  return keccak256(encodeAbiParameters(
    [
      { type: "string" }, { type: "address" }, { type: "string" }, { type: "string" }, { type: "string" },
      { type: "address" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" },
    ],
    [o.ref, o.merchant, o.merchantName, o.description, o.terms, o.token, o.amount, o.customer, o.salt],
  ));
}

/** The hash a merchant (fulfillment) or customer (dispute) signs on-chain for their written evidence. */
export function evidenceHash(ref: string, kind: "fulfillment" | "dispute", text: string): Hex {
  return keccak256(encodeAbiParameters([{ type: "string" }, { type: "string" }, { type: "string" }], [ref, kind, text]));
}
