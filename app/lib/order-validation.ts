// Keep Saudi mobile validation in one place so checkout and the order API accept
// exactly the same user-friendly formats.
const SAUDI_MOBILE_PATTERN = /^(?:(?:\+|00)?966|0)?5\d{8}$/;

export function sanitizeSaudiPhoneInput(phone: string) {
  return phone.trim().replace(/[\s()-]/g, "");
}

export function isValidSaudiMobile(phone: string) {
  return SAUDI_MOBILE_PATTERN.test(sanitizeSaudiPhoneInput(phone));
}

export function normalizeSaudiPhone(phone: string) {
  const sanitized = sanitizeSaudiPhoneInput(phone);
  const digits = sanitized.replace(/\D/g, "");

  if (digits.startsWith("00966")) return `+${digits.slice(2)}`;
  if (digits.startsWith("966")) return `+${digits}`;
  if (digits.startsWith("0")) return `+966${digits.slice(1)}`;
  return `+966${digits}`;
}
