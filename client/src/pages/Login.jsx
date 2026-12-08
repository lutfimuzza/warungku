import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, Lock, User, ArrowLeft, AlertCircle, WifiOff, BarChart3, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthSession } from '../utils/api';

export default function Login({ settings }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthSession(data.token, data.user);
      if (data.user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/pos', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa kembali username dan password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-4 sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white lg:grid-cols-12">
        {/* Sisi Kiri: Identitas & Ringkasan Sistem */}
        <div className="flex flex-col justify-between bg-[#1F5E4B] p-6 text-white sm:p-8 lg:col-span-5">
          <div>
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings?.store_name || 'Logo'}
                className="h-12 w-12 rounded-xl bg-white object-contain p-1"
              />
            ) : (
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
                <Store className="h-6 w-6" />
              </div>
            )}
            <h1 className="mt-5 font-serif text-3xl leading-tight tracking-tight">
              {settings?.store_name || 'WarungKu'}
            </h1>
            <p className="mt-2 text-sm text-white/80">
              Sistem Kasir POS Offline-First, Inventori, &amp; Pembukuan Keuangan Warung Terpadu.
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-white/15 pt-6 text-xs text-white/90">
            <div className="flex items-center gap-2.5">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Kasir tetap jalan &amp; cetak struk saat internet mati</span>
            </div>
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Laporan laba rugi, kasbon &amp; aset otomatis</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Sinkronisasi aman tanpa duplikasi data</span>
            </div>
          </div>
        </div>

        {/* Sisi Kanan: Form Login */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#1C1917]">Masuk ke Sistem</h2>
            <p className="mt-1 text-sm text-[#78716C]">
              Gunakan akun Admin atau Kasir untuk membuka POS &amp; Panel Pengelolaan.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#78716C]">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username (admin / kasir)"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-3 pl-10 pr-4 text-sm text-[#1C1917] transition-colors focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#78716C]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-3 pl-10 pr-4 text-sm text-[#1C1917] transition-colors focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-[#1F5E4B] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#184A3B] disabled:opacity-50"
            >
              {loading ? 'Memeriksa Akun...' : 'Masuk Sekarang'}
            </button>
          </form>

          {settings?.frontstore_enabled && (
            <div className="mt-6 border-t border-[#E7E5E4] pt-5">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F5E4B] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Halaman Belanja Online</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
