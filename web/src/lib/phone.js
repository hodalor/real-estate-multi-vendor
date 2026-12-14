/** Ghana numbers for tel: and wa.me */
export function digitsOnly(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function ghanaWhatsApp(phone) {
  let n = digitsOnly(phone);
  if (!n) return '';
  if (n.startsWith('0')) n = `233${n.slice(1)}`;
  if (n.startsWith('2330')) n = `233${n.slice(4)}`;
  return n;
}

export function telHref(phone) {
  const n = digitsOnly(phone);
  return n ? `tel:+${n.startsWith('0') ? `233${n.slice(1)}` : n}` : '';
}

export function whatsappHref(phone, text) {
  const n = ghanaWhatsApp(phone);
  if (!n) return '';
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${n}${q}`;
}

/** +233XXXXXXXXX or '' if not a Ghana mobile */
export function toE164Ghana(phone) {
  let n = digitsOnly(phone);
  if (!n) return '';
  if (n.startsWith('00')) n = n.slice(2);
  if (n.startsWith('0')) n = `233${n.slice(1)}`;
  if (n.length === 9) n = `233${n}`;
  if (!n.startsWith('233') || n.length !== 12) return '';
  return `+${n}`;
}

/** Digits after +233 for the local input (no leading 0) */
export function localGhanaDigits(phone) {
  const e164 = toE164Ghana(phone);
  if (e164) return e164.slice(4);
  return digitsOnly(phone).replace(/^233/, '').replace(/^0/, '').slice(0, 9);
}
