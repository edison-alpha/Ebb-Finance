import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/shell";
import { EbbProvider } from "@/lib/app/store";
import { PricesProvider } from "@/lib/use-prices";

export const metadata: Metadata = { title: "Ebb Finance app" };
export const viewport: Viewport = { themeColor: "#131313" };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <EbbProvider>
      <PricesProvider><AppShell>{children}</AppShell></PricesProvider>
    </EbbProvider>
  );
}
