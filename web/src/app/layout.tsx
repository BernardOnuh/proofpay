import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/wallet";
import { Logo } from "@/components/brand";
import { chain, isLocal } from "@/lib/chain";

export const metadata: Metadata = {
  title: "ProofPay · Payment-to-delivery verification on QIE",
  description: "Link a QIE payment to an order, the merchant's fulfillment claim and the buyer's confirmation, in one receipt anyone can verify.",
};

const NAV = [["/merchant", "Merchant"], ["/verify", "Verify"], ["/stats", "Stats"]] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen">
        <Providers>
          <header className="sticky top-0 z-30 border-b border-white/10 bg-night/95 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-3">
                <Logo light />
                <span className="hidden items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/70 sm:flex">
                  <span className={`h-1.5 w-1.5 rounded-full ${isLocal ? "bg-amber-400" : "bg-glow"}`} />{chain.name}
                </span>
              </Link>
              <nav className="flex items-center gap-1 text-sm font-semibold text-white/75">
                {NAV.map(([href, label]) => <Link key={href} href={href} className="hidden rounded-xl px-3 py-2 hover:bg-white/10 hover:text-white sm:block">{label}</Link>)}
                <span className="ml-2"><WalletButton /></span>
              </nav>
            </div>
            {/* Phones: the page links get their own row so the wallet button fits. */}
            <nav className="flex justify-around border-t border-white/10 text-[13px] font-semibold text-white/75 sm:hidden">
              {NAV.map(([href, label]) => <Link key={href} href={href} className="px-3 py-2.5 hover:text-white">{label}</Link>)}
            </nav>
          </header>
          {isLocal && <div className="bg-amber-50 px-4 py-1.5 text-center text-[12px] font-semibold text-amber-800">Local test chain · test funds only, nothing here is real money</div>}
          <main>{children}</main>
          <footer className="border-t border-line bg-white">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-[13px] text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <Logo />
              <p className="max-w-xl">ProofPay records payments and signed claims. It doesn't guarantee delivery, check physical shipments, or refund payments.</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
