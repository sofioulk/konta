import assert from "node:assert/strict";
import test from "node:test";
import { verifyServedFrontend } from "./live-test-safety.mjs";

const isolated = '"VITE_API_URL": "http://127.0.0.1:18000"';

test("accepts the isolated served API target", () => {
  assert.doesNotThrow(() => verifyServedFrontend(isolated, "http://127.0.0.1:18000"));
});

test("rejects a normal or missing API target in the served frontend", () => {
  assert.throws(() => verifyServedFrontend(
    '"VITE_API_URL": "http://localhost:8000"',
    "http://127.0.0.1:18000"), /Live tests refused/);
  assert.throws(() => verifyServedFrontend(
    'export const http = axios.create({})',
    "http://127.0.0.1:18000"), /Live tests refused/);
});
