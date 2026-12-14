import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import ProductForm from './pages/ProductForm';
import Categories from './pages/Categories';
import Viewings from './pages/Viewings';
import Reports from './pages/Reports';
import Customers from './pages/Customers';
import Settings from './pages/Settings';
import Vendors from './pages/Vendors';
import VendorDetail from './pages/VendorDetail';
import Moderation from './pages/Moderation';
import Boosts from './pages/Boosts';
import Users from './pages/Users';
import UserDetail from './pages/UserDetail';
import { NAV_PERMISSIONS, canAny } from './lib/permissions';

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="boot"><img src="/logo.png" alt="" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function Permit({ path, children }) {
  const { user } = useAuth();
  const needed = NAV_PERMISSIONS[path];
  if (needed && !canAny(user, needed)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Permit path="/"><Dashboard /></Permit>} />
        <Route path="products" element={<Permit path="/products"><Products /></Permit>} />
        <Route path="products/new" element={<Permit path="/products"><ProductForm /></Permit>} />
        <Route path="products/:id" element={<Permit path="/products"><ProductForm /></Permit>} />
        <Route path="categories" element={<Permit path="/categories"><Categories /></Permit>} />
        <Route path="moderation" element={<Permit path="/moderation"><Moderation /></Permit>} />
        <Route path="vendors" element={<Permit path="/vendors"><Vendors /></Permit>} />
        <Route path="vendors/:id" element={<Permit path="/vendors"><VendorDetail /></Permit>} />
        <Route path="boosts" element={<Permit path="/boosts"><Boosts /></Permit>} />
        <Route path="viewings" element={<Permit path="/viewings"><Viewings /></Permit>} />
        <Route path="reports" element={<Permit path="/reports"><Reports /></Permit>} />
        <Route path="customers" element={<Permit path="/customers"><Customers /></Permit>} />
        <Route path="users" element={<Permit path="/users"><Users /></Permit>} />
        <Route path="users/:id" element={<Permit path="/users"><UserDetail /></Permit>} />
        <Route path="settings" element={<Permit path="/settings"><Settings /></Permit>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
