import React, { useState } from 'react';
import { Printer, MessageCircle, Copy, Check, X } from 'lucide-react';
import { formatRupiah, formatDateTime, formatQty, normalizeWaPhone } from '../utils/format';

export default function ReceiptModal({ transaction, storeInfo, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!transaction) return null;

  const storeName = storeInfo?.store_name || 'Warung Berkah';
  const storeAddress = storeInfo?.store_address || '';
  const items = transaction.items || [];

  const buildPlainReceiptText = () => {
    const lines = [
      `*${storeName}*`,
      storeAddress ? storeAddress : null,
      '------------------------',
      `No: ${transaction.invoice_number}`,
      `Tgl: ${formatDateTime(transaction.created_at)}`,
      transaction.customer_name ? `Plg: ${transaction.customer_name}` : null,
      '------------------------',
      ...items.map(
        (it) =>
          `${it.product_name}\n  ${formatQty(it.qty)} x ${formatRupiah(it.sell_price_snapshot)} = ${formatRupiah(it.subtotal)}`
      ),
      '------------------------',
      `Subtotal: ${formatRupiah(transaction.subtotal)}`,
      Number(transaction.discount) > 0 ? `Diskon: -${formatRupiah(transaction.discount)}` : null,
      `TOTAL: *${formatRupiah(transaction.total)}*`,
      `Metode: ${
        transaction.payment_method === 'cash'
          ? 'Tunai'
          : transaction.payment_method === 'kasbon'
          ? 'Kasbon/Hutang'
          : 'Non-Tunai'
      }`,
      transaction.payment_method === 'cash'
        ? `Bayar: ${formatRupiah(transaction.amount_paid)}\nKembali: ${formatRupiah(transaction.change_amount)}`
        : null,
      '------------------------',
      'Terima kasih telah berbelanja!',
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainReceiptText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSendWa = () => {
    const phone = normalizeWaPhone(transaction.customer_phone || '');
    const text = encodeURIComponent(buildPlainReceiptText());
    const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E7E5E4] bg-white p-5">
        <div className="no-print mb-4 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
          <h3 className="text-base font-bold text-[#1C1917]">Struk Transaksi</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#FAF8F5] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Area Print Struk Thermal 58mm/80mm */}
        <div className="print-area mx-auto max-w-[300px] rounded-lg border border-dashed border-[#E7E5E4] bg-[#FAF8F5] p-4 font-mono text-xs text-[#1C1917]">
          <div className="text-center">
            <div className="text-sm font-bold uppercase">{storeName}</div>
            {storeAddress && <div className="mt-0.5 text-[11px] text-[#78716C]">{storeAddress}</div>}
          </div>

          <div className="my-2 border-t border-dashed border-[#A8A29E]" />
          <div className="space-y-0.5 text-[11px]">
            <div className="flex justify-between">
              <span>No:</span>
              <span className="font-semibold">{transaction.invoice_number}</span>
            </div>
            <div className="flex justify-between">
              <span>Tgl:</span>
              <span>{formatDateTime(transaction.created_at)}</span>
            </div>
            {transaction.customer_name && (
              <div className="flex justify-between">
                <span>Plg:</span>
                <span>{transaction.customer_name}</span>
              </div>
            )}
          </div>

          <div className="my-2 border-t border-dashed border-[#A8A29E]" />
          <div className="space-y-1.5">
            {items.map((it, idx) => (
              <div key={idx}>
                <div className="font-medium">{it.product_name}</div>
                <div className="flex justify-between tabular-nums text-[11px]">
                  <span>
                    {formatQty(it.qty)} x {formatRupiah(it.sell_price_snapshot)}
                  </span>
                  <span>{formatRupiah(it.subtotal)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="my-2 border-t border-dashed border-[#A8A29E]" />
          <div className="space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRupiah(transaction.subtotal)}</span>
            </div>
            {Number(transaction.discount) > 0 && (
              <div className="flex justify-between">
                <span>Diskon</span>
                <span>-{formatRupiah(transaction.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold">
              <span>TOTAL</span>
              <span>{formatRupiah(transaction.total)}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span>Metode</span>
              <span className="uppercase">
                {transaction.payment_method === 'cash'
                  ? 'Tunai'
                  : transaction.payment_method === 'kasbon'
                  ? 'Kasbon'
                  : 'Non-Tunai'}
              </span>
            </div>
            {transaction.payment_method === 'cash' && (
              <>
                <div className="flex justify-between text-[11px]">
                  <span>Bayar</span>
                  <span>{formatRupiah(transaction.amount_paid)}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span>Kembali</span>
                  <span>{formatRupiah(transaction.change_amount)}</span>
                </div>
              </>
            )}
          </div>

          <div className="my-2 border-t border-dashed border-[#A8A29E]" />
          <div className="text-center text-[11px]">
            Terima kasih telah berbelanja!
            {transaction.is_offline && <div className="mt-1 text-[10px]">[Tersimpan Lokal - Menunggu Sync]</div>}
          </div>
        </div>

        <div className="no-print mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#1F5E4B] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#184A3B]"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={handleSendWa}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-white px-3 py-2.5 text-sm font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
          >
            <MessageCircle className="h-4 w-4 text-[#1F5E4B]" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-white px-3 py-2.5 text-sm font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
          >
            {copied ? <Check className="h-4 w-4 text-[#1F5E4B]" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
