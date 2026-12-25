/**
 * Expand phone / WhatsApp ID values into normalized lookup variants
 * so incoming Meta webhook IDs (e.g. "919993307810") match dashboard
 * phone numbers (e.g. "9993307810" or "+919993307810").
 */
export function expandPhoneVariants(...values) {
  const variants = new Set();
  for (const val of values) {
    if (!val || typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (!trimmed) continue;
    variants.add(trimmed);
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) continue;
    variants.add(digits);
    if (digits.length >= 10) {
      const last10 = digits.slice(-10);
      variants.add(last10);
      variants.add(`91${last10}`);
      variants.add(`+91${last10}`);
    }
  }
  return Array.from(variants);
}
