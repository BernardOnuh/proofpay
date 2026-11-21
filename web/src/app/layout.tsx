import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { SiteNav } from "@/components/nav";
import { Logo } from "@/components/brand";
import { chain, isLocal } from "@/lib/chain";

export const metadata: Metadata = {
  title: "ProofPay · Payment-to-delivery verification on QIE",
  description: "Link a QIE payment to an order, the merchant's fulfillment claim and the buyer's confirmation, in one receipt anyone can verify.",
};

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
          <SiteNav network={chain.name} local={isLocal} />
          {isLocal && <div className="bg-amber-50 px-4 py-1 text-center text-[11px] font-semibold text-amber-800 sm:py-1.5 sm:text-[12px]">Local test chain<span className="hidden sm:inline"> · test funds only, nothing here is real money</span><span className="sm:hidden"> · test funds only</span></div>}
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
