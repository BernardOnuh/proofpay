"use client";
import "@rainbow-me/rainbowkit/styles.css";
import { darkTheme, RainbowKitProvider, type Theme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";

// RainbowKit's dark theme in ProofPay's colours.
const base = darkTheme({ accentColor: "#12b76a", accentColorForeground: "#ffffff", borderRadius: "large", fontStack: "system", overlayBlur: "small" });
const theme: Theme = {
  ...base,
  colors: { ...base.colors, modalBackground: "#0e1530", modalBorder: "rgba(255,255,255,0.08)", generalBorder: "rgba(255,255,255,0.08)", menuItemBackground: "#1a2347", profileForeground: "#0e1530" },
  fonts: { body: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
};

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={client}>
        <RainbowKitProvider theme={theme} modalSize="compact" appInfo={{ appName: "ProofPay", learnMoreUrl: "https://www.qie.digital/developers" }}>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
