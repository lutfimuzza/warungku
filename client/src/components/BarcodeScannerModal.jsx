import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

export default function BarcodeScannerModal({ isOpen, onClose, onScan }) {
  const [error, setError] = useState('');
  const scannerRef = useRef(null);
  const regionId = 'warungku-barcode-reader';

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError('');

    const html5QrCode = new Html5Qrcode(regionId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 150 } },
        (decodedText) => {
          if (!active) return;
          active = false;
          html5QrCode
            .stop()
            .catch(() => {})
            .finally(() => {
              onScan(decodedText);
              onClose();
            });
        },
        () => {}
      )
      .catch((err) => {
        if (active) {
          setError('Kamera tidak dapat diakses. Pastikan izin kamera aktif atau gunakan scanner USB.');
          console.warn('Camera scanner error:', err);
        }
      });

    return () => {
      active = false;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [isOpen, onClose, onScan]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E7E5E4] bg-white p-4">
        <div className="mb-3 flex items-center justify-between border-b border-[#E7E5E4] pb-2">
          <div className="flex items-center gap-2 font-semibold text-[#1C1917]">
            <Camera className="h-5 w-5 text-[#1F5E4B]" />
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

        <div id={regionId} className="min-h-[240px] w-full overflow-hidden rounded-lg bg-[#1C1917]" />

        {error ? (
          <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>
        ) : (
          <p className="mt-3 text-center text-xs text-[#78716C]">
            Arahkan kamera ke barcode kemasan produk. Pemindaian otomatis aktif.
          </p>
        )}
      </div>
    </div>
  );
}
