import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  if (totalItems === 0) return null;

  // Hitung maksimal 5 tombol halaman sekitar halaman aktif
  const pageNumbers = [];
  let startPage = Math.max(1, safePage - 2);
  let endPage = Math.min(totalPages, startPage + 4);
  if (endPage - startPage < 4) {
    startPage = Math.max(1, endPage - 4);
  }
  for (let i = startPage; i <= endPage; i++) {
    pageNumbers.push(i);
  }

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E6ED] bg-white px-4 py-3 text-xs text-[#6E7891]">
      <div className="flex items-center gap-2">
        <span className="tabular-nums">
          Menampilkan <strong className="text-[#141824]">{startIdx}</strong>–
          <strong className="text-[#141824]">{endIdx}</strong> dari{' '}
          <strong className="text-[#141824]">{totalItems}</strong> data
        </span>
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="rounded-md border border-[#CBD0DD] bg-[#F5F7FA] px-2 py-1 text-[11px] font-semibold text-[#141824]"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / hal
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#CBD0DD] bg-white text-[#31374A] hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        {pageNumbers.map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onPageChange(num)}
            className={`tabular-nums h-7 min-w-[28px] rounded-md border px-2 text-xs font-bold transition-colors ${
              num === safePage
                ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                : 'border-[#CBD0DD] bg-white text-[#31374A] hover:bg-[#F5F7FA]'
            }`}
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#CBD0DD] bg-white text-[#31374A] hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
