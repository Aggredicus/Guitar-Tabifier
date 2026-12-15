// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { selfTest } from "../core.mjs";
test("synthetic pitch and tracker regression", () => {
  const r = selfTest();
  assert.deepEqual(r.failures, []);
  assert.equal(r.passed, r.total);
  assert.equal(r.checks, r.checkTotal);
});
