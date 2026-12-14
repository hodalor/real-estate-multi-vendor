import { CheckCircle2 } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function Toast() {
  const cart = useCart();
  const toast = cart?.toast;
  if (!toast) return null;
  return (
    <div className="toast show" role="status" aria-live="polite">
      <CheckCircle2 size={18} />
      <span>{toast}</span>
    </div>
  );
}
