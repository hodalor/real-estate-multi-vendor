/** Socket.IO origin (no /api). Empty VITE_API_URL uses the Vite proxy. */
export function resolveSocketUrl() {
  const raw = (import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || '').trim();
  if (!raw) return window.location.origin;
  return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
}
