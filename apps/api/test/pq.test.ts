import assert from "node:assert/strict";
import { verify, createPublicKey } from "node:crypto";
import { test } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import { navKey, navSigner, signBoth } from "../src/keys.ts";

const key = (n: number) => navKey(Keypair.fromRawEd25519Seed(Buffer.alloc(32, n)), Buffer.alloc(32, n));

test("one message gets two signatures of the sizes the contract expects", () => {
  const k = key(1);
  const message = Buffer.from("a price");
  const { sig, pq_sig } = signBoth(k, message);
  assert.deepEqual([k.pqPublic.length, sig.length, pq_sig.length, navSigner(k).pq_hash.length], [1952, 64, 3309, 32]);
  assert.ok(k.ed.verify(message, sig));
  const pub = createPublicKey(k.pq);
  const holds = (text: string, context: string) => verify(null, Buffer.from(text), { key: pub, context: Buffer.from(context) }, pq_sig);
  assert.deepEqual([holds("a price", "ebb-nav-v1"), holds("another price", "ebb-nav-v1"), holds("a price", "")], [true, false, false]);
});

test("a seed always gives the same key, and another seed another one", () => {
  assert.deepEqual(key(1).pqPublic, key(1).pqPublic);
  assert.notDeepEqual(key(1).pqPublic, key(2).pqPublic);
  assert.throws(() => navKey(Keypair.random(), Buffer.alloc(31)));
});
