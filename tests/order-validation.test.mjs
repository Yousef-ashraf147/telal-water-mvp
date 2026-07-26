import assert from "node:assert/strict";
import test from "node:test";
import {
  isValidSaudiMobile,
  normalizeSaudiPhone,
  sanitizeSaudiPhoneInput,
} from "../app/lib/order-validation.ts";

test("accepts common Saudi mobile formats including +966", () => {
  for (const phone of ["0501118354", "501118354", "+966501118354", "+966 50 111 8354", "00966501118354"]) {
    assert.equal(isValidSaudiMobile(phone), true, phone);
  }
});

test("rejects incomplete and non-Saudi mobile numbers", () => {
  for (const phone of ["", "+96656078", "+201001234567", "0112345678", "+966660782897"]) {
    assert.equal(isValidSaudiMobile(phone), false, phone);
  }
});

test("sanitizes and normalizes accepted formats", () => {
  assert.equal(sanitizeSaudiPhoneInput("+966 (50) 111-8354"), "+966501118354");
  assert.equal(normalizeSaudiPhone("0501118354"), "+966501118354");
  assert.equal(normalizeSaudiPhone("00966 50 111 8354"), "+966501118354");
});
