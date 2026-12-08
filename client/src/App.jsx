import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Frontstore from './pages/Frontstore';
import Login from './pages/Login';
import POS from './pages/POS';
import Admin from './pages/Admin';
import ProtectedRoute from './components/ProtectedRoute';

const SETTINGS_CACHE_KEY = 'warungku_public_settings';

function applyBrandingToDocument(settings) {
  if (!settings) return;
  if (settings.store_name) {
    document.title = `${settings.store_name} — POS & Toko Modern`;
  }
  if (settings.favicon_url) {
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = settings.favicon_url;
  }
}

export default function App() {
  const [settings, setSettings] = useState(() => {
    try {
      const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [paymentAccounts, setPaymentAccounts] = useState([]);
  const [loading, setLoading] = useState(!settings);

  useEffect(() => {
    applyBrandingToDocument(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    async function fetchPublicSettings() {
      try {
        const res = await fetch('/api/settings/public', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (!active) return;
          setSettings(data.settings);
          setPaymentAccounts(data.paymentAccounts || []);
          localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(data.settings));
        }
      } catch {
        // Jika offline dan ada cache, tetap lanjutkan
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchPublicSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSettingsUpdated = (updated) => {
    setSettings(updated);
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(updated));
    applyBrandingToDocument(updated);
  };

  if (loading && !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm font-medium text-[#78716C]">
        Memuat WarungKu...
      </div>
    );
  }

  const frontstoreEnabled = settings ? Boolean(settings.frontstore_enabled) : true;

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            frontstoreEnabled ? (
              <Frontstore settings={settings} paymentAccounts={paymentAccounts} />
            ) : (
              <Login settings={settings} />
            )
          }
        />
        <Route path="/login" element={<Login settings={settings} />} />
        <Route
          path="/pos"
          element={
            <ProtectedRoute allowedRoles={['admin', 'kasir']}>
              <POS settings={settings} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']} allowIfHasAnyAdminPerm={true}>
              <Admin globalSettings={settings} onSettingsUpdated={handleSettingsUpdated} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
