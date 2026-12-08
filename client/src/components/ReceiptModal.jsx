import React, { useEffect, useState } from 'react';
import { Printer, MessageCircle, Copy, Check, X } from 'lucide-react';
import { formatRupiah, formatDateTime, formatQty, normalizeWaPhone } from '../utils/format';

export default function ReceiptModal({ transaction, storeInfo, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (transaction && storeInfo?.receipt_auto_print) {
      const timer = setTimeout(() => {
        window.print();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [transaction, storeInfo]);

  if (!transaction) return null;

  const storeName = storeInfo?.store_name || 'Warung Berkah';
  const storeAddress = storeInfo?.store_address || '';
  const paperSize = storeInfo?.receipt_paper_size === '80mm' ? '80mm' : '58mm';
  const showLogo = storeInfo?.receipt_show_logo !== false && Boolean(storeInfo?.logo_url);
  const receiptHeader = storeInfo?.receipt_header || '';
  const receiptFooter = storeInfo?.receipt_footer || 'Terima kasih telah berbelanja!';
  const items = transaction.items || [];

  const buildPlainReceiptText = () => {
    const lines = [
      `*${storeName}*`,
      receiptHeader || null,
      storeAddress || null,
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
      receiptFooter,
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
      <div className="w-full max-w-md rounded-2xl border border-[#CBD0DD] bg-white p-5 shadow-xl">
        <div className="no-print mb-4 flex items-center justify-between border-b border-[#E3E6ED] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#141824]">Struk Transaksi</h3>
            <p className="text-[11px] text-[#6E7891]">Ukuran kertas thermal: {paperSize}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6E7891] hover:bg-[#F5F7FA] hover:text-[#141824]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Area Print Struk Thermal 58mm / 80mm */}
        <div
          style={{ maxWidth: paperSize === '80mm' ? '302px' : '220px' }}
          className="print-area mx-auto rounded-lg border border-dashed border-[#CBD0DD] bg-[#FAF8F5] p-3.5 font-mono text-xs text-[#1C1917]"
        >
          <div className="text-center">
            {showLogo && (
              <img
                src={storeInfo.logo_url}
                alt={storeName}
                className="mx-auto mb-1.5 h-10 w-10 rounded object-contain grayscale"
              />
            )}
            <div className="text-sm font-bold uppercase">{storeName}</div>
            {receiptHeader && <div className="mt-0.5 text-[10px] font-semibold">{receiptHeader}</div>}
            {storeAddress && <div className="mt-0.5 text-[10px] text-[#525B75]">{storeAddress}</div>}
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
          <div className="whitespace-pre-line text-center text-[11px]">
            {receiptFooter}
            {transaction.is_offline && <div className="mt-1 text-[10px]">[Tersimpan Lokal - Menunggu Sync]</div>}
          </div>
        </div>

        <div className="no-print mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1F5E4B] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#184A3B]"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={handleSendWa}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD0DD] bg-white px-3 py-2.5 text-sm font-semibold text-[#141824] hover:bg-[#F5F7FA]"
          >
            <MessageCircle className="h-4 w-4 text-[#1F5E4B]" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD0DD] bg-white px-3 py-2.5 text-sm font-semibold text-[#141824] hover:bg-[#F5F7FA]"
          >
            {copied ? <Check className="h-4 w-4 text-[#1F5E4B]" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
