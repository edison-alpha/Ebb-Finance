import { createHash, createPrivateKey, createPublicKey, type KeyObject, sign } from "node:crypto";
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

/** The price sources. Each has an Ed25519 key above, and an ML-DSA-65 seed of 32 bytes in .env as EBB_PQ_<NAME>. */
export const sources = ["nav_1", "nav_2", "nav_3"] as const;
export const pqEnvName = (source: (typeof sources)[number]) => `EBB_PQ_${source.toUpperCase()}`;

export type NavKey = { ed: Keypair; pq: KeyObject; /** The raw ML-DSA-65 public key, 1,952 bytes. */ pqPublic: Buffer };

/** PKCS #8 around an ML-DSA-65 seed. */
const PKCS8 = Buffer.from("3034020100300b060960864801650304031204228020", "hex");

export function navKey(ed: Keypair, seed: Buffer): NavKey {
  if (seed.length !== 32) throw new Error("An ML-DSA-65 seed has 32 bytes.");
  const pq = createPrivateKey({ key: Buffer.concat([PKCS8, seed]), format: "der", type: "pkcs8" });
  return { ed, pq, pqPublic: createPublicKey(pq).export({ format: "der", type: "spki" }).subarray(-1952) };
}

export const navKeys = () =>
  sources.map((source) => {
    const seed = process.env[pqEnvName(source)];
    if (!seed) throw new Error(`${pqEnvName(source)} is not set. Run "npm run deploy -w @ebb/api" to create the keys.`);
    return navKey(keyOf(source), Buffer.from(seed, "hex"));
  });

/** How `nav_guard` knows a price source. */
export const navSigner = (k: NavKey) => ({ key: k.ed.rawPublicKey(), pq_hash: createHash("sha256").update(k.pqPublic).digest() });

/** One message, signed both ways. */
export const signBoth = (k: NavKey, message: Uint8Array) => ({
  sig: k.ed.sign(message),
  pq_sig: sign(null, message, { key: k.pq, context: Buffer.from("ebb-nav-v1") }),
});
