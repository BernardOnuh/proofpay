// After the merchant's createInvoice transaction, link it: the server reads the transaction from the chain
// itself and only accepts it if it created an invoice with this exact commitment, from this merchant.
import { NextResponse } from "next/server";
import { decodeEventLog, getAddress, type Hex } from "viem";
import { db, getInvoice } from "@/lib/db";
import { proofPayAbi } from "@/lib/abi";
import { proofPayAddress } from "@/lib/chain";
import { publicClient } from "@/lib/server-chain";

export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const inv = await getInvoice((await params).ref);
  if (!inv) return NextResponse.json({ error: "No invoice with this reference" }, { status: 404 });
  if (inv.invoice_id) return NextResponse.json({ invoiceId: inv.invoice_id });
  const { txHash } = await req.json().catch(() => ({}));
  if (!/^0x[0-9a-fA-F]{64}$/.test(String(txHash))) return NextResponse.json({ error: "Send the transaction hash" }, { status: 422 });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash as Hex, timeout: 60_000 }).catch(() => null);
  if (!receipt || receipt.status !== "success") return NextResponse.json({ error: "Transaction not found or failed" }, { status: 422 });
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== proofPayAddress.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: proofPayAbi, data: log.data, topics: log.topics });
      if (ev.eventName !== "InvoiceCreated") continue;
      if (ev.args.orderCommitment.toLowerCase() !== inv.commitment.toLowerCase()) continue;
      if (getAddress(ev.args.merchant) !== getAddress(inv.merchant)) continue;
      const invoiceId = ev.args.invoiceId.toString();
      await (await db()).query("UPDATE invoices SET invoice_id = $1, create_tx = $2 WHERE ref = $3", [invoiceId, txHash, inv.ref]);
      return NextResponse.json({ invoiceId });
    } catch { /* not a ProofPay event */ }
  }
  return NextResponse.json({ error: "That transaction didn't create this invoice" }, { status: 422 });
}
