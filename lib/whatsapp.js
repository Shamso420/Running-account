// Helpers for WhatsApp "click to chat" links (https://wa.me/...).
// Nothing is sent by the app itself: the link opens WhatsApp with the text
// filled in, and the shop owner presses send.

// Turns a phone number as people type it in Lebanon ("03 123 456",
// "+961 71 234 567", "0096176123456") into the digits wa.me expects.
export function waDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('961')) return d;
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length <= 8) return '961' + d;
  return d;
}

export function waLink(phone, text) {
  const digits = waDigits(phone);
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  return digits ? `https://wa.me/${digits}${q}` : `https://wa.me/${q}`;
}

// The number shown on the home page. Set NEXT_PUBLIC_CONTACT_WHATSAPP in
// Vercel; the button stays hidden until it is set.
export const CONTACT_WHATSAPP = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || '';
