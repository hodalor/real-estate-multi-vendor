/** Ghana E.164 (+233XXXXXXXXX) from local 0XX / 24X / +233 forms. */
export function toE164Ghana(input) {
  let n = String(input || '').replace(/\D/g, '');
  if (!n) return '';
  if (n.startsWith('00')) n = n.slice(2);
  if (n.startsWith('0')) n = `233${n.slice(1)}`;
  if (n.length === 9) n = `233${n}`;
  if (!n.startsWith('233')) return '';
  return `+${n}`;
}

export function isGhanaMobile(e164) {
  return /^\+233\d{9}$/.test(String(e164 || ''));
}

export function normalizeEmail(input) {
  return String(input || '').trim().toLowerCase();
}
