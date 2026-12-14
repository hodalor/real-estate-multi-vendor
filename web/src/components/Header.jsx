import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Heart, User, Menu, X, Truck, ShieldCheck, Phone, LogOut, Package, Gift, Tag, Clock, Sparkles, MapPin, Home,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useCompare } from '../context/CompareContext';
import { useSettings } from '../context/SettingsContext';
import { useCategories } from '../lib/useCategories';
import { isApprovedLister } from '../lib/lister';
import { parseListingSearch, searchToParams } from '../lib/searchQuery';
import CategoryIcon from './CategoryIcon';

const ICONS = {
  truck: Truck,
  shield: ShieldCheck,
  phone: Phone,
  gift: Gift,
  tag: Tag,
  clock: Clock,
  sparkles: Sparkles,
  map: MapPin,
};

export default function Header() {
  const { user, logout } = useAuth();
  const { settings, logo } = useSettings();
  const compare = useCompare();
  const { unread } = useChat();
  const categories = useCategories();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const announcements = settings.content.announcements?.length
    ? settings.content.announcements
    : [
        { icon: 'map', text: 'Browse homes for sale and rent across Ghana' },
        { icon: 'shield', text: 'Verified listers & moderated listings' },
        { icon: 'phone', text: `Talk to us: ${settings.content.footer.phone || '—'}` },
      ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    setMenuOpen(false);
    const parsed = parseListingSearch(q);
    const next = searchToParams(parsed);
    navigate(next.toString() ? `/listings?${next}` : '/listings');
  };

  return (
    <>
      <div className="topbar">
        <div className="container topbar-inner">
          {announcements.map((a, i) => {
            const Icon = ICONS[a.icon] || MapPin;
            return (
              <span key={i} className={i > 0 ? 'hide-sm' : undefined}>
                <Icon size={14} /> {a.text}
              </span>
            );
          })}
        </div>
      </div>

      <header className={`header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container header-inner">
          <button className="icon-btn show-md" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>

          <Link to="/" className="brand">
            <img src={logo} alt={settings.branding.siteName} />
            <span>{settings.branding.siteName}</span>
          </Link>

          <form className="search" onSubmit={submit}>
            <Search size={18} className="search-icon" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search homes…"
              aria-label="Search homes"
            />
            <button type="submit" className="btn btn-primary btn-sm">Search</button>
          </form>

          <nav className="header-actions">
            <Link to="/listings" className="header-link hide-sm">Browse</Link>
            <Link to="/map" className="header-link hide-sm">Map</Link>
            <Link to="/compare" className="header-link hide-sm">
              Compare{compare.count ? ` (${compare.count})` : ''}
            </Link>
            {isApprovedLister(user) ? (
              <Link to="/seller" className="header-link sell-link">Lister hub</Link>
            ) : (
              <Link to="/sell" className="header-link sell-link">{user ? 'Become a lister' : 'List property'}</Link>
            )}
            {user && (
              <Link to="/inbox" className="header-link icon-only cart-link" title="Messages" aria-label="Messages">
                <span className="cart-icon">
                  <MessageCircle size={20} />
                  {unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
                </span>
              </Link>
            )}
            {user ? (
              <div className="dropdown">
                <button className="header-link icon-only" title={user.name} aria-label="Account">
                  <User size={20} />
                </button>
                <div className="dropdown-menu">
                  <Link to="/inbox"><MessageCircle size={16} /> Messages</Link>
                  <Link to="/account"><Package size={16} /> My viewings</Link>
                  {isApprovedLister(user) ? (
                    <Link to="/seller"><Home size={16} /> Lister hub</Link>
                  ) : (
                    <Link to="/sell"><Home size={16} /> Become a lister</Link>
                  )}
                  <button onClick={logout}><LogOut size={16} /> Sign out</button>
                </div>
              </div>
            ) : (
              <Link to="/login" className="header-link icon-only" title="Sign in" aria-label="Sign in">
                <User size={20} />
              </Link>
            )}
            <Link to="/wishlist" className="header-link icon-only cart-link" title="Saved" aria-label="Saved">
              <span className="cart-icon">
                <Heart size={20} />
              </span>
            </Link>
          </nav>
        </div>

      </header>

      <div className={`drawer ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)}>
        <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-head">
            <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
              <img src={logo} alt={settings.branding.siteName} />
              <span>{settings.branding.siteName}</span>
            </Link>
            <button className="icon-btn" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              <X size={22} />
            </button>
          </div>
          <p className="drawer-title">Browse by type</p>
          {categories.map((c) => (
            <Link key={c._id} to={`/type/${c.slug}`} className="drawer-link" onClick={() => setMenuOpen(false)}>
              <span className="drawer-icon"><CategoryIcon name={c.icon} size={18} /></span>
              {c.name}
            </Link>
          ))}
          <Link to="/listings" className="drawer-link deals" onClick={() => setMenuOpen(false)}>
            All listings
          </Link>
          <Link to="/map" className="drawer-link" onClick={() => setMenuOpen(false)}>
            Map
          </Link>
          {isApprovedLister(user) ? (
            <Link to="/seller" className="drawer-link" onClick={() => setMenuOpen(false)}>Lister hub</Link>
          ) : (
            <Link to="/sell" className="drawer-link" onClick={() => setMenuOpen(false)}>
              {user ? 'Become a lister' : 'List property'}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
