import { BadgeCheck, Award, Trees } from 'lucide-react';

const META = {
  verified: { label: 'Verified', className: 'badge-verified', Icon: BadgeCheck },
  gold: { label: 'Gold seller', className: 'badge-gold', Icon: Award },
  forest: { label: 'Forest elite', className: 'badge-forest', Icon: Trees },
};

export default function VendorBadge({ badge, size = 14 }) {
  const meta = META[badge];
  if (!meta) return null;
  const { Icon, label, className } = meta;
  return (
    <span className={`vendor-badge ${className}`} title={label}>
      <Icon size={size} /> {label}
    </span>
  );
}
