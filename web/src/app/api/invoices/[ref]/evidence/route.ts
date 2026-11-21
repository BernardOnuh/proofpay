// The written evidence behind a fulfillment claim (merchant) or a dispute (customer). The text is stored here;
// its hash is what the wallet signs on-chain. It can only be replaced until that hash is on-chain.
import { NextResponse } from "next/server";
import { db, getInvoice } from "@/lib/db";
import { evidenceHash } from "@/lib/commitment";
import { readInvoice } from "@/lib/server-chain";

const ZERO = "0x" + "0".repeat(64);

export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const inv = await getInvoice((await params).ref);
  if (!inv?.invoice_id) return NextResponse.json({ error: "No on-chain invoice with this reference" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "dispute" ? "dispute" : b.kind === "fulfillment" ? "fulfillment" : null;
  const body = String(b.text ?? "").trim();
  if (!kind) return NextResponse.json({ error: "kind must be fulfillment or dispute" }, { status: 422 });
  if (body.length < 3 || body.length > 1000) return NextResponse.json({ error: "Write 3 to 1000 characters" }, { status: 422 });

  const onchain = await readInvoice(BigInt(inv.invoice_id));
  const already = kind === "fulfillment" ? onchain?.evidenceHash : onchain?.disputeReasonHash;
  if (already && already !== ZERO) return NextResponse.json({ error: "This evidence is already on-chain and can't change" }, { status: 409 });

  const hash = evidenceHash(inv.ref, kind, body);
  await (await db()).query(
    `INSERT INTO evidence (ref, kind, body, hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT (ref, kind) DO UPDATE SET body = EXCLUDED.body, hash = EXCLUDED.hash, created_at = now()`,
    [inv.ref, kind, body, hash],
  );
  return NextResponse.json({ hash });
}
