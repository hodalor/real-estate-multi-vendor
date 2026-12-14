import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { LayoutDashboard, Package, CalendarCheck, Rocket, Store, MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

const NAV = [
  { to: '/seller', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/seller/products', label: 'Listings', icon: Package },
  { to: '/seller/viewings', label: 'Viewings', icon: CalendarCheck },
  { to: '/inbox', label: 'Messages', icon: MessageCircle },
  { to: '/seller/boosts', label: 'Boosts', icon: Rocket },
  { to: '/seller/profile', label: 'Profile', icon: Store },
];

function isApprovedLister(user, vendor) {
  if (user?.role === 'vendor') return true;
  if (user?.vendorProfile?.status === 'approved') return true;
  if (vendor?.status === 'approved') return true;
  return false;
}

export default function SellerLayout() {
  const { user, ready, refresh } = useAuth();
  const [vendor, setVendor] = useState(undefined);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!ready || !user) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await refresh?.();
        const d = await api('/vendors/me/profile');
        if (!cancelled) setVendor(d.vendor || null);
      } catch {
        if (!cancelled) setVendor(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, [ready, user?._id, refresh]);

  if (!ready || checking) return <div className="page-loader" />;
  if (!user) return <Navigate to="/login" replace state={{ from: '/seller' }} />;
  if (!isApprovedLister(user, vendor)) {
    return <Navigate to="/sell" replace />;
  }

  return (
    <div className="container seller-shell">
      <aside className="seller-nav card">
        <strong>Lister hub</strong>
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="seller-nav-link">
            <Icon size={17} /> {label}
          </NavLink>
        ))}
      </aside>
      <div className="seller-main">
        <Outlet />
      </div>
    </div>
  );
}
