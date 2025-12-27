import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import NightVisionSite from "./NightVisionSite.jsx";
import ShopPage from "./shop/ShopPage.jsx";

import AdminLayout from "./admin/AdminLayout.jsx";
import AdminLogin from "./admin/AdminLogin.jsx";
import RequireAdmin from "./admin/RequireAdmin.jsx";
import AdminDashboard from "./admin/AdminDashboard.jsx";
import AdminProducts from "./admin/AdminProducts.jsx";
import AdminOrders from "./admin/AdminOrders.jsx";

import AdminInvoice from "./admin/AdminInvoice.jsx";

import LegalCGV from "./pages/LegalCGV.jsx";
import LegalMentions from "./pages/LegalMentions.jsx";
import LegalPrivacy from "./pages/LegalPrivacy.jsx";
import ThankYou from "./pages/ThankYou.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<NightVisionSite />} />
        <Route path="/eshop" element={<ShopPage />} />
        <Route path="/shop" element={<Navigate to="/eshop" replace />} />

        {/* Pages légales */}
        <Route path="/cgv" element={<LegalCGV />} />
        <Route path="/mentions-legales" element={<LegalMentions />} />
        <Route path="/confidentialite" element={<LegalPrivacy />} />

        {/* Page de confirmation commande */}
        <Route path="/merci" element={<ThankYou />} />

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="invoice/:id" element={<AdminInvoice />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
