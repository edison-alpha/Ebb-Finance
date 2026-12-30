import assert from "node:assert/strict";
import { test } from "node:test";
import { lastClose } from "../src/nav.ts";
import { Store } from "../src/store.ts";

const at = (iso: string) => Date.parse(iso) / 1000;

test("the price belongs to the last working day's close", () => {
  const friday = at("2027-01-01T17:00:00+07:00");
  assert.equal(lastClose(friday), friday);
  assert.equal(lastClose(friday - 1), at("2026-12-31T17:00:00+07:00"));
  assert.equal(lastClose(at("2027-01-03T12:00:00+07:00")), friday);
  assert.equal(lastClose(at("2027-01-04T16:59:59+07:00")), friday);
  assert.equal(lastClose(at("2027-01-04T17:00:00+07:00")), at("2027-01-04T17:00:00+07:00"));
});

test("events are kept once, in order, and whole transactions come back", () => {
  const store = new Store(":memory:");
  const e = (id: string, tx: string, data: Record<string, string>) => ({ id, tx, at: 1, name: "filled", data });
  store.add("B", [e("2", "t1", { buyer: "me" }), e("1", "t1", { seller: "x" }), e("3", "t2", { buyer: "y" })], "c1");
  store.add("B", [e("3", "t2", { buyer: "y" })], "c2");
  assert.equal(store.cursor("B"), "c2");
  assert.deepEqual(store.events("B").map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(store.events("B", "me").map((x) => x.id), ["1", "2"]);
  assert.deepEqual(store.events("other"), []);
  store.close();
});
