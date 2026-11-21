// Reading the ProofPay contract from the server: invoice state and the transactions behind each step.
import "server-only";
import { createPublicClient, http, type Address, type Hex } from "viem";
import { proofPayAbi } from "./abi";
import { chain, deployBlock, proofPayAddress, rpcUrl, STATUS, type StatusName } from "./chain";

export const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });

export type OnchainInvoice = {
  merchant: Address; customer: Address; token: Address; amount: bigint; orderCommitment: Hex; payer: Address;
  evidenceHash: Hex; disputeReasonHash: Hex; createdAt: bigint; paidAt: bigint; fulfilledAt: bigint; closedAt: bigint;
  status: StatusName;
};

export async function readInvoice(invoiceId: bigint): Promise<OnchainInvoice | null> {
  try {
    const inv = await publicClient.readContract({ address: proofPayAddress, abi: proofPayAbi, functionName: "getInvoice", args: [invoiceId] });
    return { ...inv, status: STATUS[inv.status] };
  } catch {
    return null;
  }
}

export type Step = { name: string; txHash: Hex; blockNumber: bigint; at: bigint };

/** Every transaction that moved this invoice, oldest first, with the block time. */
export async function invoiceHistory(invoiceId: bigint): Promise<Step[]> {
  const names = ["InvoiceCreated", "InvoicePaid", "FulfillmentSubmitted", "DeliveryConfirmed", "DeliveryDisputed", "InvoiceCancelled"] as const;
  const logs = (await Promise.all(names.map(eventName =>
    publicClient.getContractEvents({ address: proofPayAddress, abi: proofPayAbi, eventName, args: { invoiceId } as never, fromBlock: deployBlock, toBlock: "latest" }),
  ))).flat();
  logs.sort((a, b) => Number(a.blockNumber - b.blockNumber) || (a.logIndex ?? 0) - (b.logIndex ?? 0));
  const times = new Map<bigint, bigint>();
  for (const l of logs) if (!times.has(l.blockNumber!)) times.set(l.blockNumber!, (await publicClient.getBlock({ blockNumber: l.blockNumber! })).timestamp);
  return logs.map(l => ({ name: l.eventName, txHash: l.transactionHash!, blockNumber: l.blockNumber!, at: times.get(l.blockNumber!)! }));
}
