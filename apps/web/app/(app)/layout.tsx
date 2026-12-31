import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/shell";
import { EbbProvider } from "@/lib/app/store";

export const metadata: Metadata = { title: "Ebb Finance app" };
export const viewport: Viewport = { themeColor: "#0d0d0d" };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <EbbProvider>
      <AppShell>{children}</AppShell>
    </EbbProvider>
  );
}
