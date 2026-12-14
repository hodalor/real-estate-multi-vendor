import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Toast from './components/Toast';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail } from './pages/Auth';
import Account from './pages/Account';
import Wishlist from './pages/Wishlist';
import { FaqPage, PolicyPage } from './pages/ContentPage';
import NotFound from './pages/NotFound';
import Sell from './pages/Sell';
import VendorShop from './pages/VendorShop';
import SellerLayout from './pages/seller/SellerLayout';
import SellerDashboard from './pages/seller/SellerDashboard';
import SellerProducts from './pages/seller/SellerProducts';
import SellerOrders from './pages/seller/SellerOrders';
import SellerBoosts from './pages/seller/SellerBoosts';
import SellerProfile from './pages/seller/SellerProfile';
import MapBrowse from './pages/MapBrowse';
import Compare from './pages/Compare';
import Inbox from './pages/Inbox';
import { useAuth } from './context/AuthContext';
import { useSettings } from './context/SettingsContext';

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="page-loader" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function LegacyListingRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/listing/${slug}`} replace />;
}

function LegacyTypeRedirect() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const q = params.toString();
  return <Navigate to={`/type/${slug}${q ? `?${q}` : ''}`} replace />;
}

export default function App() {
  const { pathname } = useLocation();
  const { logo, settings } = useSettings();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = logo;
  }, [logo]);

  const catalog = settings.store?.catalog || {};
  const catalogStyle = {
    '--grid-cols': String(catalog.gridColumnsDesktop || 5),
    '--card-title-size': `${catalog.cardTitleSizePx || 13.5}px`,
  };

  return (
    <div className="app" style={catalogStyle}>
      <Header />
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/listings" element={<Shop />} />
          <Route path="/type/:slug" element={<Shop />} />
          <Route path="/listing/:slug" element={<ProductDetail />} />
          <Route path="/map" element={<MapBrowse />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/shop" element={<Navigate to="/listings" replace />} />
          <Route path="/c/:slug" element={<LegacyTypeRedirect />} />
          <Route path="/p/:slug" element={<LegacyListingRedirect />} />
          <Route path="/cart" element={<Navigate to="/wishlist" replace />} />
          <Route path="/checkout" element={<Navigate to="/listings" replace />} />
          <Route path="/vendors/:slug" element={<VendorShop />} />
          <Route path="/sell" element={<Sell />} />
          <Route path="/seller" element={<RequireAuth><SellerLayout /></RequireAuth>}>
            <Route index element={<SellerDashboard />} />
            <Route path="products" element={<SellerProducts />} />
            <Route path="viewings" element={<SellerOrders />} />
            <Route path="orders" element={<Navigate to="/seller/viewings" replace />} />
            <Route path="boosts" element={<SellerBoosts />} />
            <Route path="profile" element={<SellerProfile />} />
          </Route>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/inbox/:id" element={<RequireAuth><Inbox /></RequireAuth>} />
          <Route path="/inbox" element={<RequireAuth><Inbox /></RequireAuth>} />
          <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="/wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/pages/:slug" element={<PolicyPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <Toast />
      {settings.apps?.maintenanceMode && (
        <div className="maintenance-banner">{settings.apps.maintenanceMessage}</div>
      )}
    </div>
  );
}
