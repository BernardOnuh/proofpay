// The off-chain details of one invoice (never the salt), plus its evidence.
import { NextResponse } from "next/server";
import { getEvidence, getInvoice } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const inv = await getInvoice((await params).ref);
  if (!inv) return NextResponse.json({ error: "No invoice with this reference" }, { status: 404 });
  const { salt, ...rest } = inv;
  return NextResponse.json({ invoice: rest, evidence: await getEvidence(inv.ref) });
}
