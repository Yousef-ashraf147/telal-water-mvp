import assert from "node:assert/strict";
import test from "node:test";
import {
  TURNSTILE_ACTION,
  verifyTurnstile,
} from "../app/lib/turnstile.ts";

test("Turnstile verification accepts only a successful response with the expected action", async () => {
  const originalFetch = globalThis.fetch;
  const originalSecret = process.env.TURNSTILE_SECRET;
  process.env.TURNSTILE_SECRET = "test-secret";
  try {
    globalThis.fetch = async (_url, init) => {
      assert.equal(init.method, "POST");
      assert.match(String(init.body), /secret=test-secret/);
      return Response.json({
        success: true,
        action: TURNSTILE_ACTION,
        hostname: "localhost",
      });
    };
    const result = await verifyTurnstile(
      new Request("http://localhost/api/orders", {
        headers: { "cf-connecting-ip": "127.0.0.1" },
      }),
      "a-valid-looking-test-token",
    );
    assert.deepEqual(result, { ok: true });

    globalThis.fetch = async () =>
      Response.json({ success: true, action: "wrong-action", hostname: "localhost" });
    const wrongAction = await verifyTurnstile(
      new Request("http://localhost/api/orders"),
      "a-valid-looking-test-token",
    );
    assert.equal(wrongAction.ok, false);
    assert.equal(wrongAction.status, 403);

    globalThis.fetch = async () =>
      Response.json({
        success: false,
        action: TURNSTILE_ACTION,
        hostname: "localhost",
        "error-codes": ["timeout-or-duplicate"],
      });
    const expired = await verifyTurnstile(
      new Request("http://localhost/api/auth/sign-up/email"),
      "an-expired-looking-test-token",
    );
    assert.equal(expired.ok, false);
    assert.match(expired.error, /expired|already used/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalSecret === undefined) delete process.env.TURNSTILE_SECRET;
    else process.env.TURNSTILE_SECRET = originalSecret;
  }
});
