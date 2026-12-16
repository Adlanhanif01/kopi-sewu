import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth.jsx";
import CustomerHome from "./pages/CustomerHome.jsx";

const Login = lazy(() => import("./pages/Login.jsx"));
const AdminLayout = lazy(() => import("./layouts/AdminLayout.jsx"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard.jsx"));
const Fleet = lazy(() => import("./pages/admin/Fleet.jsx"));
const Reports = lazy(() => import("./pages/admin/Reports.jsx"));
const Integrasi = lazy(() => import("./pages/admin/Integrasi.jsx"));
const Transactions = lazy(() => import("./pages/admin/Transactions.jsx"));
const MenuAdmin = lazy(() => import("./pages/admin/MenuAdmin.jsx"));
const StaffPortal = lazy(() => import("./pages/Staff.jsx"));
const DevicePreview = lazy(() => import("./pages/DevicePreview.jsx"));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<p style={{ padding: 24 }}>Memuat…</p>}>
          <Routes>
            <Route path="/" element={<CustomerHome />} />
            <Route path="/login" element={<Login />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="gerobak" element={<Fleet />} />
              <Route path="menu" element={<MenuAdmin />} />
              <Route path="transaksi" element={<Transactions />} />
              <Route path="laporan" element={<Reports />} />
              <Route path="integrasi" element={<Integrasi />} />
            </Route>
            <Route path="/staf" element={<StaffPortal />} />
            <Route path="/pratinjau" element={<DevicePreview />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
