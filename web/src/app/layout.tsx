import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/wallet";
import { chain, isLocal } from "@/lib/chain";

export const metadata: Metadata = {
  title: "ProofPay",
  description: "Payment-to-delivery verification on QIE: link a payment to an order, the merchant's fulfillment claim and the buyer's confirmation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Providers>
          {isLocal && <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">Local development chain: test funds only, nothing here is real</div>}
          <header className="border-b border-zinc-200 bg-white">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
              <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">✓</span>
                ProofPay <span className="hidden rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand sm:inline">{chain.name}</span>
              </Link>
              <nav className="flex items-center gap-1 text-sm font-medium sm:gap-3">
                <Link href="/merchant" className="rounded-lg px-2 py-1.5 hover:bg-zinc-100">Merchant</Link>
                <Link href="/verify" className="rounded-lg px-2 py-1.5 hover:bg-zinc-100">Verify</Link>
                <Link href="/stats" className="hidden rounded-lg px-2 py-1.5 hover:bg-zinc-100 sm:inline">Stats</Link>
                <WalletButton />
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
          <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-zinc-500">
            ProofPay records payments and signed claims. It does not guarantee delivery, check physical shipments, or refund payments.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
