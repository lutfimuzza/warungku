import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera, Keyboard } from 'lucide-react';

export default function BarcodeScannerModal({ isOpen, onClose, onScan }) {
  const [error, setError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const scannerRef = useRef(null);
  const regionId = 'warungku-barcode-reader';

  const safeStopScanner = async (instance) => {
    if (!instance) return;
    try {
      // State 2 = SCANNING, 3 = PAUSED
      const state = typeof instance.getState === 'function' ? instance.getState() : 0;
      if (state === 2 || state === 3) {
        await instance.stop();
      }
    } catch {
      // Abaikan jika scanner belum berjalan atau sudah berhenti
    }
    try {
      instance.clear();
    } catch {
      // Abaikan error pembersihan DOM
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError('');
    setManualCode('');

    const html5QrCode = new Html5Qrcode(regionId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 150 } },
        (decodedText) => {
          if (!active) return;
          active = false;
          safeStopScanner(html5QrCode).finally(() => {
            onScan(decodedText);
            onClose();
          });
        },
        () => {}
      )
      .then(() => {
        // Jika modal sudah keburu ditutup sebelum kamera selesai inisialisasi
        if (!active) {
          safeStopScanner(html5QrCode);
        }
      })
      .catch((err) => {
        if (active) {
          setError('Kamera tidak tersedia atau izin ditolak. Gunakan input kode manual di bawah atau scanner USB.');
          console.warn('Camera scanner error:', err);
        }
      });

    return () => {
      active = false;
      const current = scannerRef.current;
      scannerRef.current = null;
      safeStopScanner(current);
    };
  }, [isOpen, onClose, onScan]);

  if (!isOpen) return null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onScan(manualCode.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
          <div className="flex items-center gap-2 font-bold text-[#1C1917]">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F5E4B]/10 text-[#1F5E4B]">
              <Camera className="h-4 w-4" />
            </div>
            <span>Scan Barcode Produk</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#FAF8F5] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div id={regionId} className="min-h-[240px] w-full overflow-hidden rounded-xl bg-[#1C1917]" />

        {error ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{error}</p>
        ) : (
          <p className="mt-3 text-center text-xs text-[#78716C]">
            Arahkan kamera ke barcode kemasan produk. Pemindaian otomatis aktif.
          </p>
        )}

        <form onSubmit={handleManualSubmit} className="mt-4 flex gap-2 border-t border-[#E7E5E4] pt-3">
          <div className="relative flex-1">
            <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Atau ketik kode barcode..."
              className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-2 pl-9 pr-3 text-xs focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#184A3B]"
          >
            Cari
          </button>
        </form>
      </div>
    </div>
  );
}
