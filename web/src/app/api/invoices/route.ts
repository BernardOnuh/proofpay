// POST: a merchant drafts an invoice. The private details are stored here and their commitment is returned;
// the merchant then registers that commitment on-chain with createInvoice and links the transaction.
// GET ?merchant=0x…: the merchant's invoices.
import { NextResponse } from "next/server";
import { getAddress, isAddress, parseUnits, toHex } from "viem";
import { randomBytes, randomInt } from "node:crypto";
import { db, type InvoiceRow } from "@/lib/db";
import { NATIVE, tokens } from "@/lib/chain";
import { orderCommitment } from "@/lib/commitment";
import { readInvoice } from "@/lib/server-chain";

const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return fail("Send a JSON body");
  const merchantName = String(b.merchantName ?? "").trim();
  const description = String(b.description ?? "").trim();
  const terms = String(b.terms ?? "").trim();
  if (!isAddress(String(b.merchant))) return fail("Connect your wallet first");
  if (merchantName.length < 2 || merchantName.length > 80) return fail("Business name: 2 to 80 characters");
  if (description.length < 2 || description.length > 500) return fail("Describe the order (2 to 500 characters)");
  if (terms.length > 300) return fail("Fulfillment terms: up to 300 characters");
  const token = tokens.find(t => t.address.toLowerCase() === String(b.token ?? NATIVE).toLowerCase());
  if (!token) return fail("That payment asset isn't accepted");
  let amount: bigint;
  try { amount = parseUnits(String(b.amount ?? "").trim(), token.decimals); } catch { return fail("Enter a valid amount"); }
  if (amount <= 0n) return fail("Amount must be more than zero");
  const customer = b.customer ? String(b.customer).trim() : "";
  if (customer && !isAddress(customer)) return fail("Customer wallet isn't a valid address");

  const merchant = getAddress(String(b.merchant));
  const d = await db();
  let ref = "";
  for (;;) {
    ref = `PP-${randomInt(1000, 1_000_000)}`;
    if (!(await d.query("SELECT 1 FROM invoices WHERE ref = $1", [ref])).length) break;
  }
  const salt = toHex(randomBytes(32));
  const details = { ref, merchant, merchantName, description, terms, token: token.address, amount, customer: customer ? getAddress(customer) : NATIVE, salt };
  const commitment = orderCommitment(details);
  await d.query(
    `INSERT INTO invoices (ref, merchant, merchant_name, description, terms, token, amount, customer, salt, commitment)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [ref, merchant, merchantName, description, terms, token.address, amount.toString(), details.customer, salt, commitment],
  );
  return NextResponse.json({ ref, commitment, token: token.address, amount: amount.toString(), customer: details.customer }, { status: 201 });
}

export async function GET(req: Request) {
  const merchant = new URL(req.url).searchParams.get("merchant") || "";
  if (!isAddress(merchant)) return fail("Pass ?merchant=<wallet address>");
  const rows = await (await db()).query<InvoiceRow>("SELECT * FROM invoices WHERE merchant = $1 ORDER BY created_at DESC LIMIT 200", [getAddress(merchant)]);
  // Status always comes from the chain, never from our database.
  const invoices = await Promise.all(rows.map(async ({ salt, ...r }) => {
    const onchain = r.invoice_id ? await readInvoice(BigInt(r.invoice_id)) : null;
    return { ...r, status: onchain?.status ?? "Draft" };
  }));
  return NextResponse.json({ invoices });
}
