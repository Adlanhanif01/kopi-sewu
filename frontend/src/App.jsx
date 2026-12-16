import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth.jsx";
import Login from "./pages/Login.jsx";
import AdminLayout from "./layouts/AdminLayout.jsx";
import Dashboard from "./pages/admin/Dashboard.jsx";
import Fleet from "./pages/admin/Fleet.jsx";
import Reports from "./pages/admin/Reports.jsx";
import Integrasi from "./pages/admin/Integrasi.jsx";
import Transactions from "./pages/admin/Transactions.jsx";
import MenuAdmin from "./pages/admin/MenuAdmin.jsx";
import StaffPortal from "./pages/Staff.jsx";
import DevicePreview from "./pages/DevicePreview.jsx";
import CustomerHome from "./pages/CustomerHome.jsx";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </AuthProvider>
  );
}
