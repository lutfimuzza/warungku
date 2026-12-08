import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ScanBarcode,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  LayoutDashboard,
  Clock,
  CheckCircle2,
  Package,
  Banknote,
  CreditCard,
  BookOpen,
  Store,
  X,
} from 'lucide-react';
import { apiFetch, clearAuthSession, getAuthUser } from '../utils/api';
import { formatRupiah, formatQty } from '../utils/format';
import {
  offlineDb,
  saveLocalProducts,
  saveLocalAccounts,
  saveLocalCategories,
  decrementLocalProductStock,
} from '../db/offlineDb';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ReceiptModal from '../components/ReceiptModal';

export default function POS({ settings }) {
  const navigate = useNavigate();
  const user = getAuthUser();
  const searchInputRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [mobileTab, setMobileTab] = useState('catalog');

  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [nonCashType, setNonCashType] = useState('bank');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const [scannerOpen, setScannerOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState(null);

  const [currentShift, setCurrentShift] = useState(null);
  const [shiftModalMode, setShiftModalMode] = useState(null);
  const [openingCashInput, setOpeningCashInput] = useState('200000');
  const [actualCashInput, setActualCashInput] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [shiftSummary, setShiftSummary] = useState(null);

  const refreshPendingCount = useCallback(async () => {
    const cnt = await offlineDb.sync_queue.count();
    setPendingSyncCount(cnt);
    return cnt;
  }, []);

  const loadMasterData = useCallback(async () => {
    try {
      const [prodRes, catRes, accRes] = await Promise.all([
        apiFetch('/api/products'),
        apiFetch('/api/categories'),
        apiFetch('/api/accounts'),
      ]);
      const prods = prodRes.products || [];
      const cats = catRes.categories || [];
      const accs = accRes.accounts || [];

      setProducts(prods);
      setCategories(cats);
      setAccounts(accs);
      setIsOnline(true);

      await Promise.all([
        saveLocalProducts(prods),
        saveLocalCategories(cats),
        saveLocalAccounts(accs),
      ]);
    } catch {
      const [localProds, localCats, localAccs] = await Promise.all([
        offlineDb.local_products.toArray(),
        offlineDb.local_categories.toArray(),
        offlineDb.local_accounts.toArray(),
      ]);
      setProducts(localProds.filter((p) => p.is_active !== false));
      setCategories(localCats);
      setAccounts(localAccs.filter((a) => a.is_active !== false));
    }
  }, []);

  const loadCurrentShift = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await apiFetch('/api/pos/shifts/current');
      setCurrentShift(res.shift);
    } catch {
      // ignore if offline
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (isSyncing) return;
    const queue = await offlineDb.sync_queue.orderBy('created_at').toArray();
    if (queue.length === 0) {
      setPendingSyncCount(0);
      return;
    }

    setIsSyncing(true);
    try {
      const res = await apiFetch('/api/sync/transactions', {
        method: 'POST',
        body: JSON.stringify({ transactions: queue }),
      });

      const results = res.results || [];
      for (const r of results) {
        if (r.status === 'synced' || r.status === 'already_synced') {
          await offlineDb.sync_queue.delete(r.client_uuid);
        }
      }
      setIsOnline(true);
      await refreshPendingCount();
      await loadMasterData();
    } catch (err) {
      console.warn('Sinkronisasi offline tertunda:', err.message);
      setIsOnline(false);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, loadMasterData, refreshPendingCount]);

  useEffect(() => {
    loadMasterData();
    loadCurrentShift();
    refreshPendingCount();
  }, [loadMasterData, loadCurrentShift, refreshPendingCount]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          setIsOnline(true);
          const cnt = await offlineDb.sync_queue.count();
          if (cnt > 0) syncOfflineQueue();
        } else {
          setIsOnline(false);
        }
      } catch {
        setIsOnline(false);
      }
    }, 15000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [syncOfflineQueue]);

  const cashAccounts = useMemo(() => accounts.filter((a) => a.type === 'cash'), [accounts]);
  const bankAccounts = useMemo(() => accounts.filter((a) => a.type === 'bank'), [accounts]);
  const nonBankAccounts = useMemo(() => accounts.filter((a) => a.type === 'non_bank'), [accounts]);

  useEffect(() => {
    if (paymentMethod === 'cash' && cashAccounts.length > 0) {
      const valid = cashAccounts.some((a) => String(a.id) === String(selectedAccountId));
      if (!valid) setSelectedAccountId(String(cashAccounts[0].id));
    } else if (paymentMethod === 'non_cash') {
      const list = nonCashType === 'bank' ? bankAccounts : nonBankAccounts;
      if (list.length > 0) {
        const valid = list.some((a) => String(a.id) === String(selectedAccountId));
        if (!valid) setSelectedAccountId(String(list[0].id));
      } else {
        setSelectedAccountId('');
      }
    }
  }, [paymentMethod, nonCashType, cashAccounts, bankAccounts, nonBankAccounts, selectedAccountId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'all' || String(p.category_id) === String(selectedCategory);
      const matchQ =
        !q || p.name.toLowerCase().includes(q) || (p.sku_barcode && p.sku_barcode.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [products, selectedCategory, searchQuery]);

  const cartQtyMap = useMemo(() => {
    const map = {};
    for (const c of cart) map[c.id] = c.qty;
    return map;
  }, [cart]);

  const addToCart = useCallback((product) => {
    if (Number(product.stock) <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.id === product.id);
      if (existing) {
        return prev.map((c) => (c.id === product.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { ...product, qty: 1 }];
    });
  }, []);

  const updateQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === productId ? { ...c, qty: Math.max(0, c.qty + delta) } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleBarcodeMatch = useCallback(
    (code) => {
      const clean = String(code || '').trim().toLowerCase();
      if (!clean) return;
      const found = products.find((p) => p.sku_barcode && p.sku_barcode.toLowerCase() === clean);
      if (found) {
        addToCart(found);
        setSearchQuery('');
      } else {
        setSearchQuery(code);
      }
    },
    [products, addToCart]
  );

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      const clean = searchQuery.trim().toLowerCase();
      const exactBarcode = products.find((p) => p.sku_barcode && p.sku_barcode.toLowerCase() === clean);
      if (exactBarcode) {
        e.preventDefault();
        addToCart(exactBarcode);
        setSearchQuery('');
      } else if (filteredProducts.length === 1) {
        e.preventDefault();
        addToCart(filteredProducts[0]);
        setSearchQuery('');
      }
    }
  };

  const subtotal = useMemo(() => cart.reduce((acc, item) => acc + Number(item.sell_price) * item.qty, 0), [cart]);
  const cleanDiscount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - cleanDiscount);
  const numericPaid = Number(amountPaid) || 0;
  const changeAmount = paymentMethod === 'cash' ? Math.max(0, numericPaid - total) : 0;

  const generateOfflineInvoice = () => {
    const now = new Date();
    const d = `${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `POS-${d}-OFF-${rand}`;
  };

  const handleCheckout = async () => {
    setCheckoutError('');
    if (cart.length === 0) {
      setCheckoutError('Keranjang masih kosong.');
      return;
    }
    if (paymentMethod === 'kasbon' && (!customerName.trim() || !customerPhone.trim())) {
      setCheckoutError('Pembayaran Kasbon wajib mengisi Nama & No. HP pelanggan.');
      return;
    }
    if (paymentMethod === 'cash' && numericPaid < total) {
      setCheckoutError('Nominal uang tunai yang dibayarkan kurang dari total tagihan.');
      return;
    }
    if (paymentMethod !== 'kasbon' && !selectedAccountId) {
      setCheckoutError('Pilih akun pembayaran terlebih dahulu.');
      return;
    }

    const clientUuid = crypto.randomUUID ? crypto.randomUUID() : `uuid-${Date.now()}-${Math.random()}`;
    const payload = {
      client_uuid: clientUuid,
      items: cart.map((c) => ({
        product_id: c.id,
        product_name: c.name,
        qty: c.qty,
        cost_price_snapshot: Number(c.cost_price),
        sell_price_snapshot: Number(c.sell_price),
        subtotal: Number(c.sell_price) * c.qty,
      })),
      payment_method: paymentMethod,
      payment_account_id: paymentMethod === 'kasbon' ? null : Number(selectedAccountId),
      discount: cleanDiscount,
      amount_paid: paymentMethod === 'cash' ? numericPaid : paymentMethod === 'kasbon' ? 0 : total,
      customer_name: customerName.trim() || null,
      customer_phone: customerPhone.trim() || null,
      created_at: new Date().toISOString(),
    };

    const resetCartForm = () => {
      setCart([]);
      setDiscount('');
      setAmountPaid('');
      setCustomerName('');
      setCustomerPhone('');
      setMobileTab('catalog');
    };

    const saveOfflineFallback = async () => {
      const offlineInvoice = generateOfflineInvoice();
      const offlineRecord = {
        ...payload,
        invoice_number: offlineInvoice,
        subtotal,
        total,
        change_amount: changeAmount,
        is_offline: true,
      };
      await offlineDb.sync_queue.put(offlineRecord);
      await decrementLocalProductStock(payload.items);
      const updatedLocal = await offlineDb.local_products.toArray();
      setProducts(updatedLocal.filter((p) => p.is_active !== false));
      await refreshPendingCount();
      setIsOnline(false);
      setReceiptTx(offlineRecord);
      resetCartForm();
    };

    setCheckoutLoading(true);
    try {
      if (!isOnline) {
        await saveOfflineFallback();
        return;
      }

      const res = await apiFetch('/api/pos/checkout', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setReceiptTx(res.transaction);
      resetCartForm();
      loadMasterData();
      loadCurrentShift();
    } catch (err) {
      if (!err.status) {
        await saveOfflineFallback();
      } else {
        setCheckoutError(err.message || 'Gagal memproses transaksi.');
      }
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleOpenShift = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/pos/shifts/open', {
        method: 'POST',
        body: JSON.stringify({ opening_cash: Number(openingCashInput) || 0 }),
      });
      setCurrentShift(res.shift);
      setShiftModalMode(null);
      loadCurrentShift();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/pos/shifts/close', {
        method: 'POST',
        body: JSON.stringify({ actual_cash: Number(actualCashInput) || 0, notes: shiftNotes }),
      });
      setShiftSummary(res.summary);
      setCurrentShift(null);
      setShiftNotes('');
      setActualCashInput('');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    navigate('/login', { replace: true });
  };

  const totalItemsInCart = cart.reduce((acc, c) => acc + c.qty, 0);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#FAF8F5] text-[#1C1917]">
      {/* Header POS Ramping & Responsif HP/Tablet/Desktop */}
      <header className="flex shrink-0 flex-col gap-2 border-b border-[#E7E5E4] bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings?.store_name || 'Logo'}
                className="h-9 w-9 shrink-0 rounded-xl border border-[#E7E5E4] bg-white object-contain p-0.5"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1F5E4B] text-white">
                <Store className="h-4.5 w-4.5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold leading-tight text-[#1C1917] sm:text-base">
                {settings?.store_name || 'WarungKu'} <span className="font-normal text-[#78716C]">/ POS</span>
              </h1>
              <p className="truncate text-[11px] text-[#78716C]">Kasir: {user?.name}</p>
            </div>
          </div>

          {/* Indikator Koneksi */}
          <div className="shrink-0">
            {isSyncing || pendingSyncCount > 0 ? (
              <button
                type="button"
                onClick={syncOfflineQueue}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? `Sync ${pendingSyncCount}...` : `${pendingSyncCount} Sync`}</span>
              </button>
            ) : isOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1F5E4B]/25 bg-[#1F5E4B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#1F5E4B]">
                <Wifi className="h-3 w-3" />
                <span>Online</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={syncOfflineQueue}
                className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700"
              >
                <WifiOff className="h-3 w-3" />
                <span>Offline</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setShiftSummary(null);
              setShiftModalMode(currentShift ? 'close' : 'open');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
              currentShift
                ? 'border-[#1F5E4B]/40 bg-[#1F5E4B]/10 text-[#1F5E4B]'
                : 'border-[#B45309]/40 bg-amber-50 text-[#B45309]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{currentShift ? 'Tutup Kasir' : 'Buka Kasir'}</span>
          </button>

          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
              <span>Admin</span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-2.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 ${
              user?.role !== 'admin' ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="grid grid-cols-2 border-b border-[#E7E5E4] bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className={`py-2.5 text-sm font-bold ${
            mobileTab === 'catalog' ? 'border-b-2 border-[#1F5E4B] text-[#1F5E4B]' : 'text-[#78716C]'
          }`}
        >
          Katalog Produk
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`py-2.5 text-sm font-bold ${
            mobileTab === 'cart' ? 'border-b-2 border-[#1F5E4B] text-[#1F5E4B]' : 'text-[#78716C]'
          }`}
        >
          Keranjang ({totalItemsInCart})
        </button>
      </div>

      {/* Main Split-Screen Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Kiri: Katalog & Pencarian */}
        <section
          className={`flex-1 flex-col overflow-hidden p-3.5 sm:p-5 ${
            mobileTab === 'catalog' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Cari barang atau scan barcode USB lalu Enter..."
                className="w-full rounded-xl border border-[#E7E5E4] bg-white py-2.5 pl-10 pr-9 text-sm focus:border-[#1F5E4B] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#78716C]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1F5E4B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#184A3B]"
            >
              <ScanBarcode className="h-4 w-4" />
              <span className="hidden sm:inline">Scan Kamera</span>
            </button>
          </div>

          {/* Filter Kategori */}
          <div className="no-scrollbar mb-3.5 flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === 'all'
                  ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                  : 'border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#1F5E4B]/40'
              }`}
            >
              Semua
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  String(selectedCategory) === String(cat.id)
                    ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                    : 'border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#1F5E4B]/40'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Grid Kartu Produk POS */}
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const stock = Number(product.stock);
                const isOut = stock <= 0;
                const qtySelected = cartQtyMap[product.id] || 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => addToCart(product)}
                    className={`relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors active:bg-[#FAF8F5] disabled:cursor-not-allowed disabled:opacity-45 ${
                      qtySelected > 0
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/[0.03]'
                        : 'border-[#E7E5E4] bg-white hover:border-[#1F5E4B]/40'
                    }`}
                  >
                    {qtySelected > 0 && (
                      <span className="tabular-nums absolute right-2.5 top-2.5 rounded-full bg-[#1F5E4B] px-2 py-0.5 text-[11px] font-bold text-white">
                        {qtySelected}x
                      </span>
                    )}

                    <div className="pr-7">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-[#1C1917]">
                        {product.name}
                      </span>
                      {product.sku_barcode && (
                        <p className="mt-1 text-[11px] text-[#78716C]">{product.sku_barcode}</p>
                      )}
                    </div>

                    <div className="mt-4 flex items-end justify-between border-t border-[#E7E5E4] pt-2.5">
                      <span className="tabular-nums text-sm font-bold text-[#1F5E4B]">
                        {formatRupiah(product.sell_price)}
                      </span>
                      <span
                        className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                          isOut
                            ? 'bg-red-50 text-red-600'
                            : stock <= Number(product.min_stock)
                            ? 'bg-amber-50 text-[#B45309]'
                            : 'bg-[#FAF8F5] text-[#78716C]'
                        }`}
                      >
                        {formatQty(stock)} {product.unit}
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredProducts.length === 0 && (
                <div className="col-span-full py-16 text-center text-sm text-[#78716C]">
                  <Package className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  Produk tidak ditemukan.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Kanan: Keranjang & Pembayaran Kasir */}
        <aside
          className={`w-full flex-col border-l border-[#E7E5E4] bg-white lg:w-[420px] xl:w-[450px] ${
            mobileTab === 'cart' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E4] px-4 py-3.5">
            <div className="flex items-center gap-2 font-bold text-[#1C1917]">
              <ShoppingCart className="h-4 w-4 text-[#1F5E4B]" />
              <span>Keranjang Kasir ({totalItemsInCart})</span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {cart.length === 0 ? (
              <div className="py-20 text-center text-sm text-[#78716C]">
                <ShoppingCart className="mx-auto mb-2 h-8 w-8 opacity-30" />
                Pilih produk di sebelah kiri atau scan barcode.
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5]/70 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1C1917]">{item.name}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs tabular-nums">
                      <span className="text-[#78716C]">
                        {formatRupiah(item.sell_price)} / {item.unit}
                      </span>
                      <span className="font-bold text-[#1F5E4B]">
                        = {formatRupiah(Number(item.sell_price) * item.qty)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white hover:bg-[#FAF8F5]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="tabular-nums w-7 text-center text-sm font-bold">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white hover:bg-[#FAF8F5]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, -item.qty)}
                      className="ml-0.5 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Panel Pembayaran */}
          <div className="space-y-3 border-t border-[#E7E5E4] bg-[#FAF8F5] p-4">
            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-[#78716C]">
                <span>Subtotal</span>
                <span>{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-[#78716C]">
                <span>Diskon (Rp)</span>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0"
                  className="w-28 rounded-lg border border-[#E7E5E4] bg-white px-2.5 py-1 text-right text-xs font-semibold text-[#1C1917] focus:border-[#1F5E4B] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between border-t border-[#E7E5E4] pt-2 text-base font-bold text-[#1C1917]">
                <span>Total Bayar</span>
                <span className="text-xl text-[#1F5E4B]">{formatRupiah(total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                  paymentMethod === 'cash'
                    ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                    : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                }`}
              >
                <Banknote className="h-3.5 w-3.5" />
                <span>Tunai</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('non_cash')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                  paymentMethod === 'non_cash'
                    ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                    : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Non-Tunai</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('kasbon')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                  paymentMethod === 'kasbon'
                    ? 'border-[#B45309] bg-[#B45309] text-white'
                    : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Kasbon</span>
              </button>
            </div>

            {paymentMethod === 'cash' && (
              <div className="space-y-2">
                {cashAccounts.length > 1 && (
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-medium"
                  >
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAmountPaid(String(total))}
                    className="rounded-lg border border-[#1F5E4B]/30 bg-[#1F5E4B]/10 py-1.5 text-[11px] font-bold text-[#1F5E4B]"
                  >
                    Pas
                  </button>
                  {[10000, 20000, 50000, 100000].map((nom) => (
                    <button
                      key={nom}
                      type="button"
                      onClick={() => setAmountPaid(String(nom))}
                      className="tabular-nums rounded-lg border border-[#E7E5E4] bg-white py-1.5 text-[11px] font-semibold hover:bg-[#FAF8F5]"
                    >
                      {nom / 1000}rb
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="Nominal uang diterima..."
                  className="tabular-nums w-full rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2.5 text-sm font-bold focus:border-[#1F5E4B] focus:outline-none"
                />
                {numericPaid >= total && total > 0 && (
                  <div className="flex justify-between rounded-xl bg-[#1F5E4B]/10 px-3.5 py-2 text-xs font-bold text-[#1F5E4B] tabular-nums">
                    <span>Kembalian</span>
                    <span>{formatRupiah(changeAmount)}</span>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'non_cash' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNonCashType('bank')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      nonCashType === 'bank'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white'
                    }`}
                  >
                    Transfer Bank
                  </button>
                  <button
                    type="button"
                    onClick={() => setNonCashType('non_bank')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      nonCashType === 'non_bank'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white'
                    }`}
                  >
                    QRIS / Non-Bank
                  </button>
                </div>
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2.5 text-sm font-medium focus:border-[#1F5E4B] focus:outline-none"
                >
                  {(nonCashType === 'bank' ? bankAccounts : nonBankAccounts).map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} {acc.account_number ? `(${acc.account_number})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {paymentMethod === 'kasbon' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nama Pelanggan *"
                  className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2.5 text-xs focus:border-[#B45309] focus:outline-none"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="No. HP / WA *"
                  className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2.5 text-xs focus:border-[#B45309] focus:outline-none"
                />
              </div>
            )}

            {checkoutError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{checkoutError}</p>
            )}

            <button
              type="button"
              disabled={checkoutLoading || cart.length === 0}
              onClick={handleCheckout}
              className="w-full rounded-xl bg-[#1F5E4B] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#184A3B] disabled:cursor-not-allowed disabled:bg-[#E7E5E4] disabled:text-[#78716C]"
            >
              {checkoutLoading ? 'Menyimpan...' : `Bayar & Cetak Struk (${formatRupiah(total)})`}
            </button>
          </div>
        </aside>
      </div>

      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeMatch}
      />

      <ReceiptModal
        transaction={receiptTx}
        storeInfo={settings}
        onClose={() => setReceiptTx(null)}
      />

      {/* Modal Shift Buka / Tutup Kasir */}
      {shiftModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            {shiftSummary ? (
              <div className="space-y-4 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#1F5E4B]" />
                <h3 className="text-lg font-bold">Shift Kasir Ditutup</h3>
                <div className="space-y-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5 text-left text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#78716C]">Modal Awal Laci:</span>
                    <span className="font-semibold">{formatRupiah(shiftSummary.opening_cash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#78716C]">Penjualan Tunai:</span>
                    <span className="font-semibold">{formatRupiah(shiftSummary.total_cash_sales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#78716C]">Uang Sistem Seharusnya:</span>
                    <span className="font-bold">{formatRupiah(shiftSummary.expected_cash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#78716C]">Uang Fisik di Laci:</span>
                    <span className="font-bold">{formatRupiah(shiftSummary.actual_cash)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E7E5E4] pt-1.5 font-bold">
                    <span>Selisih:</span>
                    <span className={shiftSummary.difference < 0 ? 'text-red-600' : 'text-[#1F5E4B]'}>
                      {formatRupiah(shiftSummary.difference)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShiftSummary(null);
                    setShiftModalMode(null);
                  }}
                  className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white"
                >
                  Selesai
                </button>
              </div>
            ) : shiftModalMode === 'open' ? (
              <form onSubmit={handleOpenShift} className="space-y-4">
                <h3 className="text-lg font-bold text-[#1C1917]">Buka Shift Kasir</h3>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Modal Awal Uang Tunai di Laci (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-bold focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShiftModalMode(null)}
                    className="flex-1 rounded-xl border border-[#E7E5E4] py-2.5 text-sm font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-[#1F5E4B] py-2.5 text-sm font-bold text-white"
                  >
                    Buka Kasir
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCloseShift} className="space-y-4">
                <h3 className="text-lg font-bold text-[#1C1917]">Tutup Shift Kasir</h3>
                {currentShift && (
                  <div className="space-y-1 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#78716C]">Modal Awal:</span>
                      <span className="font-semibold">{formatRupiah(currentShift.opening_cash)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#78716C]">Penjualan Tunai Shift Ini:</span>
                      <span className="font-semibold">{formatRupiah(currentShift.total_cash_sales)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#E7E5E4] pt-1.5 font-bold text-[#1C1917]">
                      <span>Estimasi Uang di Laci:</span>
                      <span>{formatRupiah(currentShift.expected_cash)}</span>
                    </div>
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Hitung Uang Fisik Aktual di Laci (Rp) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    placeholder="Masukkan jumlah uang fisik..."
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-bold focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Catatan (Opsional)</label>
                  <input
                    type="text"
                    value={shiftNotes}
                    onChange={(e) => setShiftNotes(e.target.value)}
                    placeholder="Keterangan jika ada selisih..."
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShiftModalMode(null)}
                    className="flex-1 rounded-xl border border-[#E7E5E4] py-2.5 text-sm font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-[#B45309] py-2.5 text-sm font-bold text-white"
                  >
                    Tutup Shift Sekarang
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
