import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/shell";
import { DemoProvider } from "@/lib/app/store";

export const metadata: Metadata = { title: "Ebb Finance app" };
export const viewport: Viewport = { themeColor: "#f3f2fa" };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DemoProvider>
      <AppShell>{children}</AppShell>
    </DemoProvider>
  );
}
