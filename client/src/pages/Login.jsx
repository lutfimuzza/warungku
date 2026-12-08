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
  const [logoError, setLogoError] = useState(false);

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
    <div className="flex min-h-[100dvh] items-start justify-center bg-[#FAF8F5] p-3.5 pt-6 sm:items-center sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white lg:grid-cols-12">
        {/* Sisi Kiri (Desktop) / Header Ringkas (HP): Identitas Warung */}
        <div className="flex flex-col justify-between bg-[#1F5E4B] p-4 text-white sm:p-7 lg:col-span-5 lg:p-8">
          <div className="flex items-center gap-3 lg:block">
            {settings?.logo_url && !logoError ? (
              <img
                src={settings.logo_url}
                alt={settings?.store_name || 'Logo'}
                onError={() => setLogoError(true)}
                className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain p-1 lg:h-12 lg:w-12"
              />
            ) : (
              <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Store className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0 lg:mt-5">
              <h1 className="truncate font-serif text-2xl leading-tight tracking-tight lg:text-3xl">
                {settings?.store_name || 'WarungKu'}
              </h1>
              <p className="mt-0.5 text-xs text-white/80 lg:mt-2 lg:text-sm">
                POS Kasir Offline-First &amp; Manajemen Warung
              </p>
            </div>
          </div>

          {/* Fitur Ringkas: hanya tampil di Desktop agar HP langsung fokus ke form login */}
          <div className="mt-8 hidden space-y-3 border-t border-white/15 pt-6 text-xs text-white/90 lg:block">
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
        <div className="flex flex-col justify-center p-5 sm:p-8 lg:col-span-7 lg:p-10">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-[#1C1917] sm:text-xl">Masuk ke Sistem</h2>
            <p className="mt-0.5 text-xs text-[#78716C] sm:text-sm">
              Gunakan akun Admin atau Kasir untuk membuka POS &amp; Pengelolaan.
            </p>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 sm:text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#78716C]">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username (admin / kasir)"
                  className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#1C1917] transition-colors focus:border-[#1F5E4B] focus:bg-white focus:outline-none sm:py-3"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#78716C]">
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
                  className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#1C1917] transition-colors focus:border-[#1F5E4B] focus:bg-white focus:outline-none sm:py-3"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white transition-colors hover:bg-[#184A3B] disabled:opacity-50 sm:py-3.5"
            >
              {loading ? 'Memeriksa Akun...' : 'Masuk Sekarang'}
            </button>
          </form>

          {settings?.frontstore_enabled && (
            <div className="mt-5 border-t border-[#E7E5E4] pt-4">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F5E4B] hover:underline sm:text-sm"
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
