import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Toast from './components/Toast';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail } from './pages/Auth';
import Account from './pages/Account';
import Wishlist from './pages/Wishlist';
import OrderDetail from './pages/OrderDetail';
import PaymentCallback from './pages/PaymentCallback';
import { FaqPage, PolicyPage } from './pages/ContentPage';
import NotFound from './pages/NotFound';
import Sell from './pages/Sell';
import VendorShop from './pages/VendorShop';
import SellerLayout from './pages/seller/SellerLayout';
import SellerDashboard from './pages/seller/SellerDashboard';
import SellerProducts from './pages/seller/SellerProducts';
import SellerOrders from './pages/seller/SellerOrders';
import SellerFinance from './pages/seller/SellerFinance';
import SellerBoosts from './pages/seller/SellerBoosts';
import SellerProfile from './pages/seller/SellerProfile';
import { useAuth } from './context/AuthContext';
import { useSettings } from './context/SettingsContext';

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="page-loader" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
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
          <Route path="/shop" element={<Shop />} />
          <Route path="/c/:slug" element={<Shop />} />
          <Route path="/p/:slug" element={<ProductDetail />} />
          <Route path="/vendors/:slug" element={<VendorShop />} />
          <Route path="/sell" element={<Sell />} />
          <Route path="/seller" element={<RequireAuth><SellerLayout /></RequireAuth>}>
            <Route index element={<SellerDashboard />} />
            <Route path="products" element={<SellerProducts />} />
            <Route path="orders" element={<SellerOrders />} />
            <Route path="finance" element={<SellerFinance />} />
            <Route path="boosts" element={<SellerBoosts />} />
            <Route path="profile" element={<SellerProfile />} />
          </Route>
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="/wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
          <Route path="/orders/:id" element={<RequireAuth><OrderDetail /></RequireAuth>} />
          <Route path="/payment/callback" element={<RequireAuth><PaymentCallback /></RequireAuth>} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/pages/:slug" element={<PolicyPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <Toast />
      {settings.apps?.maintenanceMode && pathname !== '/checkout' && (
        <div className="maintenance-banner">{settings.apps.maintenanceMessage}</div>
      )}
    </div>
  );
}
