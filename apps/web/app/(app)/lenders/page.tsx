import type { Metadata } from "next";
import { DepthCheck } from "@/components/app/depth-check";
import { Integrate } from "@/components/app/integrate";
import { LoanDemo } from "@/components/app/lend";

export const metadata: Metadata = { title: "For lenders: who would buy the collateral right now? | Ebb Finance" };

export default function LendersPage() {
  return (
    <div className="flex w-full flex-col gap-5">
      <DepthCheck />
      <LoanDemo />
      <Integrate />
    </div>
  );
}
