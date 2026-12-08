import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, Lock, User, ArrowLeft, AlertCircle } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F5] p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E7E5E4] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#1F5E4B] text-white">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#1C1917]">{settings?.store_name || 'WarungKu'}</h1>
            <p className="text-xs text-[#78716C]">Masuk ke Panel Kasir (POS) atau Admin Warung</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#1C1917]">Username</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin atau kasir"
                className="w-full rounded-lg border border-[#E7E5E4] bg-white py-3 pl-10 pr-4 text-sm text-[#1C1917] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#1C1917]">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-lg border border-[#E7E5E4] bg-white py-3 pl-10 pr-4 text-sm text-[#1C1917] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#1F5E4B] py-3.5 text-sm font-bold text-white hover:bg-[#184A3B] disabled:opacity-50"
          >
            {loading ? 'Memeriksa Akun...' : 'Masuk Sekarang'}
          </button>
        </form>

        {settings?.frontstore_enabled && (
          <div className="mt-5 border-t border-[#E7E5E4] pt-4 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F5E4B] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Halaman Belanja Online</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
