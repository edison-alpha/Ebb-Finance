import { Keypair } from "@stellar/stellar-sdk";

/** The testnet accounts we run. Each secret sits in .env as EBB_KEY_<NAME>. */
export const roles = ["admin", "treasury", "investor", "firm_a", "firm_b", "buyer", "seller", "lab", "stranger", "nav_1", "nav_2", "nav_3"] as const;
export type Role = (typeof roles)[number];

export const envName = (role: Role) => `EBB_KEY_${role.toUpperCase()}`;

export function secretOf(role: Role): string {
  const secret = process.env[envName(role)];
  if (!secret) throw new Error(`${envName(role)} is not set. Run "npm run deploy -w @ebb/api" to create the accounts.`);
  return secret;
}

export const keyOf = (role: Role) => Keypair.fromSecret(secretOf(role));
