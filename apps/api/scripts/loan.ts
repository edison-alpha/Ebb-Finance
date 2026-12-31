import { borrow, borrowLimit, type Ebb, isHealthy, liquidate, type Signer } from "@ebb/sdk";

type Step = <T>(name: string, job: () => Promise<T>) => Promise<T>;
const plain: Step = (_, job) => job();

/** Borrows almost all that 100 shares allow, waits until the interest makes the loan bad, and has it liquidated. */
export async function loanGoneBad(ebb: Ebb, me: Signer, step = plain) {
  const opened = await step("borrow USDC against 100 shares", async () => borrow(ebb, me, 100, Math.floor((await borrowLimit(ebb, 100)) * 99) / 100));
  const end = await step("wait until the loan is bad, then have it liquidated", async () => {
    for (const start = Date.now(); await isHealthy(ebb, opened.value); ) {
      if (Date.now() - start > 240_000) throw new Error("the loan is still good after four minutes");
      await new Promise((r) => setTimeout(r, 3_000));
    }
    const { value: liquidation, ...sent } = await liquidate(ebb, me, opened.value);
    return { ...sent, liquidation };
  });
  return { opened, end };
}
