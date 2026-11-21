"use client";
// Site navigation: inline links on wide screens, a menu button with a drop-down panel on phones.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ChevronRight, Home, Menu, ScanSearch, Store, X } from "lucide-react";
import { WalletButton } from "./wallet";
import { Logo } from "./brand";

const LINKS = [
  { href: "/", label: "Home", Icon: Home, sub: "What ProofPay does" },
  { href: "/merchant", label: "Merchant", Icon: Store, sub: "Create and manage invoices" },
  { href: "/verify", label: "Verify", Icon: ScanSearch, sub: "Check any receipt, no wallet" },
  { href: "/stats", label: "Stats", Icon: BarChart3, sub: "Live on-chain activity" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function SiteNav({ network, local }: { network: string; local: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-night/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <Logo light size={32} />
          <span className="hidden items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/70 md:flex">
            <span className={`h-1.5 w-1.5 rounded-full ${local ? "bg-amber-400" : "bg-glow"}`} />{network}
          </span>
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-semibold md:flex">
          {LINKS.slice(1).map(({ href, label }) => (
            <Link key={href} href={href}
              className={`rounded-xl px-3 py-2 transition ${isActive(path, href) ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>{label}</Link>
          ))}
          <span className="ml-2"><WalletButton /></span>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <WalletButton />
          <button onClick={() => setOpen(o => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-white active:bg-white/10">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 md:hidden">
          <button className="absolute inset-0 bg-night/60 backdrop-blur-sm" aria-label="Close menu" onClick={() => setOpen(false)} />
          <nav className="relative border-b border-white/10 bg-night px-4 pb-5 pt-2 shadow-lift">
            <ul className="space-y-1">
              {LINKS.map(({ href, label, Icon, sub }) => {
                const on = isActive(path, href);
                return (
                  <li key={href}>
                    <Link href={href} className={`flex items-center gap-3 rounded-2xl px-3 py-3 transition ${on ? "bg-white/10" : "active:bg-white/5"}`}>
                      <span className={`grid h-10 w-10 place-items-center rounded-xl ${on ? "bg-proof text-white" : "bg-white/5 text-white/80"}`}><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-white">{label}</span>
                        <span className="block text-[13px] text-white/55">{sub}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-white/30" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 flex items-center gap-2 px-3 text-[12px] text-white/50">
              <span className={`h-1.5 w-1.5 rounded-full ${local ? "bg-amber-400" : "bg-glow"}`} />Connected to {network}
            </p>
          </nav>
        </div>
      )}
    </header>
  );
}
