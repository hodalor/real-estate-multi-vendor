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
