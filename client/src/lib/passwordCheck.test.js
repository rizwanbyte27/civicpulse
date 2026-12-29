// Run with:  npm test   (uses Node's built-in test runner, no extra packages)
import assert from "node:assert/strict";
import { test } from "node:test";

import { checkLeakedPassword, leakedPasswordMessage } from "./passwordCheck.js";

// SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const PASSWORD_PREFIX = "5BAA6";
const PASSWORD_SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

function fakeFetch(body, { ok = true, calls = [] } = {}) {
  return async (url, options) => {
    calls.push({ url, options });
    return { ok, text: async () => body };
  };
}

test("sends only the first 5 characters of the hash, with padding", async () => {
  const calls = [];
  await checkLeakedPassword("password", { fetchImpl: fakeFetch("", { calls }) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://api.pwnedpasswords.com/range/${PASSWORD_PREFIX}`);
  assert.equal(calls[0].options.headers["Add-Padding"], "true");
  // Nothing after the 5-character prefix is sent
  assert.ok(calls[0].url.endsWith(`/range/${PASSWORD_PREFIX}`));
  assert.ok(!calls[0].url.includes(PASSWORD_SUFFIX));
});

test("finds a leaked password", async () => {
  const body = `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${PASSWORD_SUFFIX}:10434004\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2`;
  const result = await checkLeakedPassword("password", { fetchImpl: fakeFetch(body) });
  assert.deepEqual(result, { checked: true, leaked: true, count: 10434004 });
});

test("matches hash suffixes in lower case too", async () => {
  const body = `${PASSWORD_SUFFIX.toLowerCase()}:3`;
  const result = await checkLeakedPassword("password", { fetchImpl: fakeFetch(body) });
  assert.equal(result.leaked, true);
});

test("a password that isn't in the list is allowed", async () => {
  const body = "0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2";
  const result = await checkLeakedPassword("password", { fetchImpl: fakeFetch(body) });
  assert.deepEqual(result, { checked: true, leaked: false, count: 0 });
});

test("padding lines (count 0) never count as leaked", async () => {
  const body = `${PASSWORD_SUFFIX}:0`;
  const result = await checkLeakedPassword("password", { fetchImpl: fakeFetch(body) });
  assert.equal(result.leaked, false);
});

test("if the service errors, the person isn't blocked", async () => {
  const result = await checkLeakedPassword("password", { fetchImpl: fakeFetch("", { ok: false }) });
  assert.deepEqual(result, { checked: false, leaked: false, count: 0 });
});

test("if the network fails, the person isn't blocked", async () => {
  const failing = async () => {
    throw new TypeError("Failed to fetch");
  };
  const result = await checkLeakedPassword("password", { fetchImpl: failing });
  assert.deepEqual(result, { checked: false, leaked: false, count: 0 });
});

test("gives up after the timeout", async () => {
  const neverAnswers = (url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const started = Date.now();
  const result = await checkLeakedPassword("password", { fetchImpl: neverAnswers, timeoutMs: 50 });
  assert.equal(result.checked, false);
  assert.ok(Date.now() - started < 1000);
});

test("the message says how often the password was seen", () => {
  assert.match(leakedPasswordMessage(1), /once/);
  assert.match(leakedPasswordMessage(10434004), /1,04,34,004 times/);
});
