import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  X,
  Store,
  Clock,
  MapPin,
  MessageCircle,
  CheckCircle2,
  LogIn,
  Package,
  Truck,
  ShieldCheck,
  Wallet,
  Sparkles,
  ChevronRight,
  ArrowDown,
  Phone,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { formatRupiah, normalizeWaPhone } from '../utils/format';

export default function Frontstore({ settings, paymentAccounts = [] }) {
  const catalogRef = useRef(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [logoError, setLogoError] = useState(false);

  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Checkout form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('pickup');
  const [customerAddress, setCustomerAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const [prodRes, catRes] = await Promise.all([
          apiFetch('/api/products'),
          apiFetch('/api/categories'),
        ]);
        if (!active) return;
        setProducts(prodRes.products || []);
        setCategories(catRes.categories || []);
      } catch (err) {
        console.error('Gagal memuat katalog:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const nonCashAccounts = useMemo(
    () => paymentAccounts.filter((a) => a.type === 'bank' || a.type === 'non_bank'),
    [paymentAccounts]
  );

  useEffect(() => {
    if (paymentMethod === 'non_cash' && nonCashAccounts.length > 0 && !selectedAccountId) {
      setSelectedAccountId(String(nonCashAccounts[0].id));
    }
  }, [paymentMethod, nonCashAccounts, selectedAccountId]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const p of products) {
      if (p.category_id) {
        counts[p.category_id] = (counts[p.category_id] || 0) + 1;
      }
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === 'all' || String(p.category_id) === String(selectedCategory);
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q || p.name.toLowerCase().includes(q) || (p.sku_barcode && p.sku_barcode.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.qty, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((acc, item) => acc + item.sell_price * item.qty, 0), [cart]);
  const deliveryFee = fulfillmentType === 'delivery' ? Number(settings?.delivery_fee || 0) : 0;
  const grandTotal = cartSubtotal + deliveryFee;

  const getCartQty = (productId) => {
    const found = cart.find((c) => c.id === productId);
    return found ? found.qty : 0;
  };

  const addToCart = (product) => {
    if (Number(product.stock) <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        if (existing.qty >= Number(product.stock)) return prev;
        return prev.map((item) => (item.id === product.id ? { ...item, qty: item.qty + 1 } : item));
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== productId) return item;
          const next = item.qty + delta;
          if (next > Number(item.stock)) return item;
          return { ...item, qty: next };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.id !== productId));
  };

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    setCheckoutError('');

    if (!settings?.is_open) {
      setCheckoutError('Maaf, warung sedang tutup dan belum menerima pesanan saat ini.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_address: fulfillmentType === 'delivery' ? customerAddress : '',
        fulfillment_type: fulfillmentType,
        payment_method: paymentMethod,
        payment_account_id: paymentMethod === 'non_cash' ? Number(selectedAccountId) : null,
        notes,
        items: cart.map((c) => ({ product_id: c.id, qty: c.qty })),
      };

      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setOrderSuccess({
        ...res.order,
        customer_name: customerName,
        fulfillment_type: fulfillmentType,
        payment_method: paymentMethod,
      });
      setCart([]);
      setCheckoutOpen(false);
      setCartOpen(false);
    } catch (err) {
      setCheckoutError(err.message || 'Gagal mengirim pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOrderWa = () => {
    if (!orderSuccess) return;
    const waTarget = normalizeWaPhone(settings?.whatsapp_number || '');
    const lines = [
      `Halo *${settings?.store_name || 'Warung'}*, saya baru saja membuat pesanan:`,
      `No. Invoice: *${orderSuccess.invoice_number}*`,
      `Nama: ${orderSuccess.customer_name}`,
      `Pengambilan: ${orderSuccess.fulfillment_type === 'delivery' ? 'Antar ke Rumah' : 'Ambil di Warung'}`,
      `Total: *${formatRupiah(orderSuccess.total)}*`,
      '',
      'Detail:',
      ...(orderSuccess.items || []).map((i) => `- ${i.product_name} (${i.qty}x)`),
    ];
    const url = `https://wa.me/${waTarget}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const selectedBankInfo = nonCashAccounts.find((a) => String(a.id) === String(selectedAccountId));
  const waAdminUrl = settings?.whatsapp_number
    ? `https://wa.me/${normalizeWaPhone(settings.whatsapp_number)}`
    : null;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex flex-col">
      {/* Top Announcement Bar */}
      <div className="bg-[#152923] text-white/90 text-[11px] sm:text-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              Buka: {settings?.open_hours || '07:00 - 21:00 WIB'}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-amber-300" />
              Antar Lokal {formatRupiah(settings?.delivery_fee || 0)}
            </span>
          </div>
          {waAdminUrl && (
            <a
              href={waAdminUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline"
            >
              <Phone className="h-3 w-3" />
              <span>Chat Warung</span>
            </a>
          )}
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5E4] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 shrink-0">
            {settings?.logo_url && !logoError ? (
              <img
                src={settings.logo_url}
                alt={settings?.store_name || 'Logo'}
                onError={() => setLogoError(true)}
                className="h-10 w-10 rounded-xl border border-[#E7E5E4] bg-white object-contain p-0.5"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F5E4B] text-white">
                <Store className="h-5 w-5" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-xl sm:text-2xl tracking-tight text-[#1C1917]">
                  {settings?.store_name || 'Warung Berkah'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    settings?.is_open ? 'bg-emerald-50 text-[#1F5E4B]' : 'bg-red-50 text-red-700'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${settings?.is_open ? 'bg-[#1F5E4B]' : 'bg-red-600'}`} />
                  {settings?.is_open ? 'Buka' : 'Tutup'}
                </span>
              </div>
            </div>
          </div>

          {/* Search Bar Tengah (Desktop) */}
          <div className="hidden max-w-md flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sembako, minuman, bumbu dapur..."
                className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-2.5 pl-10 pr-9 text-sm text-[#1C1917] placeholder-[#78716C] focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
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
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-3 py-2.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
            >
              <LogIn className="h-4 w-4 text-[#78716C]" />
              <span className="hidden sm:inline">Kasir / Admin</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1F5E4B] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#184A3B]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="tabular-nums hidden sm:inline">
                {cartCount > 0 ? formatRupiah(cartSubtotal) : 'Keranjang'}
              </span>
              {cartCount > 0 && (
                <span className="tabular-nums rounded-full bg-[#B45309] px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Editorial & Service Card */}
      <section className="border-b border-[#E7E5E4] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-12">
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-1 text-[11px] sm:text-xs font-semibold text-[#1F5E4B]">
                <Sparkles className="h-3.5 w-3.5 text-[#B45309]" />
                <span>{settings?.hero_badge || 'Belanja Harian Cepat & Terpercaya'}</span>
              </div>

              <h1 className="mt-3 font-serif text-3xl leading-[1.12] tracking-tight text-[#1C1917] sm:mt-4 sm:text-5xl">
                {settings?.hero_title || 'Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar.'}
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#78716C] sm:mt-4 sm:text-base">
                {settings?.hero_subtitle ||
                  `Pesan langsung dari katalog ${settings?.store_name || 'Warung Berkah'} tanpa antre. Stok selalu terpantau, harga transparan, dan bisa bayar di tempat atau transfer.`}
              </p>

              <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <button
                  type="button"
                  onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F5E4B] px-5 py-3 text-sm font-bold text-white hover:bg-[#184A3B] sm:w-auto"
                >
                  <span>Mulai Belanja</span>
                  <ArrowDown className="h-4 w-4" />
                </button>
                {waAdminUrl && (
                  <a
                    href={waAdminUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-5 py-3 text-sm font-bold text-[#1C1917] hover:bg-white sm:w-auto"
                  >
                    <MessageCircle className="h-4 w-4 text-[#1F5E4B]" />
                    <span>Tanya via WhatsApp</span>
                  </a>
                )}
              </div>
            </div>

            {/* Kartu Informasi Layanan Warung */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E7E5E4] bg-[#FAF8F5] p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#78716C]">Informasi Warung</p>
                    <h2 className="mt-0.5 text-lg font-bold text-[#1C1917]">
                      {settings?.store_name || 'Warung Berkah'}
                    </h2>
                  </div>
                  <span
                    className={`rounded-xl px-3 py-1 text-xs font-bold ${
                      settings?.is_open ? 'bg-[#1F5E4B] text-white' : 'bg-red-600 text-white'
                    }`}
                  >
                    {settings?.is_open ? 'Sedang Buka' : 'Sedang Tutup'}
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1F5E4B]" />
                    <div>
                      <p className="font-semibold text-[#1C1917]">Alamat Toko</p>
                      <p className="text-xs text-[#78716C]">{settings?.store_address || 'Lokasi warung lokal'}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                    <div>
                      <p className="font-semibold text-[#1C1917]">Ambil Sendiri atau Antar Lokal</p>
                      <p className="text-xs text-[#78716C]">
                        Ambil di warung gratis, atau antar ke rumah ongkir flat{' '}
                        <strong className="text-[#1C1917]">{formatRupiah(settings?.delivery_fee || 0)}</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#1F5E4B]" />
                    <div>
                      <p className="font-semibold text-[#1C1917]">Metode Pembayaran Lengkap</p>
                      <p className="text-xs text-[#78716C]">
                        Tunai saat ambil / COD, Transfer Bank, maupun QRIS / E-Wallet.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Keunggulan Strip */}
          <div className="mt-8 grid grid-cols-2 gap-3 border-t border-[#E7E5E4] pt-6 lg:grid-cols-4">
            {[
              { icon: Package, title: 'Stok Real-Time', desc: 'Ketersediaan barang selalu akurat' },
              { icon: Truck, title: 'Antar Cepat Lokal', desc: 'Langsung diantar ke sekitar warung' },
              { icon: Wallet, title: 'Bayar Fleksibel', desc: 'COD, Transfer Bank, atau QRIS' },
              { icon: ShieldCheck, title: 'Harga Terjangkau', desc: 'Harga warung jujur & transparan' },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={idx} className="flex items-center gap-3 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5]/60 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E7E5E4] text-[#1F5E4B]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#1C1917] sm:text-sm">{item.title}</p>
                    <p className="truncate text-[11px] text-[#78716C]">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Katalog Produk */}
      <main ref={catalogRef} className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-28 sm:px-6 sm:pb-12">
        {!settings?.is_open && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Warung sedang tutup saat ini. Anda tetap dapat melihat katalog produk, namun pemesanan online baru dibuka kembali pada jam operasional ({settings?.open_hours}).
          </div>
        )}

        {/* Mobile Search Bar */}
        <div className="mb-4 md:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari beras, minyak, kopi..."
              className="w-full rounded-xl border border-[#E7E5E4] bg-white py-2.5 pl-10 pr-9 text-sm focus:border-[#1F5E4B] focus:outline-none"
            />
          </div>
        </div>

        {/* Header Katalog + Filter Kategori */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-2xl text-[#1C1917] sm:text-3xl">Katalog Produk</h2>
            <p className="text-xs text-[#78716C]">Menampilkan {filteredProducts.length} produk tersedia</p>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                selectedCategory === 'all'
                  ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                  : 'border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#1F5E4B]/40'
              }`}
            >
              Semua ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                  String(selectedCategory) === String(cat.id)
                    ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                    : 'border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#1F5E4B]/40'
                }`}
              >
                {cat.name} ({categoryCounts[cat.id] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Grid Produk */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl border border-[#E7E5E4] bg-white p-3" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E5E4] bg-white py-16 text-center">
            <Package className="mx-auto h-10 w-10 text-[#A8A29E]" />
            <p className="mt-3 font-semibold text-[#1C1917]">Produk tidak ditemukan</p>
            <p className="mt-1 text-sm text-[#78716C]">Coba ubah kata kunci pencarian atau pilih kategori lain.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
            {filteredProducts.map((product) => {
              const qtyInCart = getCartQty(product.id);
              const stock = Number(product.stock);
              const minStock = Number(product.min_stock);
              const isOut = stock <= 0;
              const isLow = !isOut && stock <= minStock;

              return (
                <article
                  key={product.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white transition-colors hover:border-[#1F5E4B]/50"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F2EC]">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#A8A29E]">
                          <Package className="h-10 w-10 stroke-[1.4]" />
                        </div>
                      )}
                      <span
                        className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isOut
                            ? 'bg-red-600 text-white'
                            : isLow
                            ? 'bg-[#B45309] text-white'
                            : 'border border-[#E7E5E4] bg-white/95 text-[#1F5E4B]'
                        }`}
                      >
                        {isOut ? 'Habis' : isLow ? `Sisa ${stock}` : 'Tersedia'}
                      </span>
                    </div>

                    <div className="p-3.5 sm:p-4">
                      {product.category_name && (
                        <span className="inline-block rounded-md bg-[#FAF8F5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                          {product.category_name}
                        </span>
                      )}
                      <h3 className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm font-bold leading-snug text-[#1C1917] sm:text-[15px]">
                        {product.name}
                      </h3>
                      <div className="mt-2.5 flex items-baseline gap-1">
                        <span className="tabular-nums text-base font-bold text-[#1F5E4B] sm:text-lg">
                          {formatRupiah(product.sell_price)}
                        </span>
                        <span className="text-xs text-[#78716C]">/ {product.unit}</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#E7E5E4] bg-[#FAF8F5]/40 p-3 sm:px-4">
                    {qtyInCart > 0 ? (
                      <div className="flex items-center justify-between rounded-xl border border-[#1F5E4B] bg-[#1F5E4B]/5 p-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white text-[#1C1917]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-nums text-sm font-bold text-[#1F5E4B]">{qtyInCart}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, 1)}
                          disabled={qtyInCart >= stock}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F5E4B] text-white disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isOut || !settings?.is_open}
                        onClick={() => addToCart(product)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1F5E4B] py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#184A3B] disabled:cursor-not-allowed disabled:bg-[#E7E5E4] disabled:text-[#78716C]"
                      >
                        <Plus className="h-4 w-4 shrink-0" />
                        <span className="sm:hidden">{isOut ? 'Habis' : 'Tambah'}</span>
                        <span className="hidden sm:inline">{isOut ? 'Stok Habis' : 'Tambah ke Keranjang'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Cart Bar Mobile */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-4 right-4 z-30 sm:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#1F5E4B] px-4 py-3.5 text-white shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <span className="tabular-nums flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-xs font-bold">
                {cartCount}
              </span>
              <span className="text-sm font-semibold">Lihat Keranjang</span>
            </div>
            <div className="flex items-center gap-1 font-bold tabular-nums text-sm">
              <span>{formatRupiah(cartSubtotal)}</span>
              <ChevronRight className="h-4 w-4" />
            </div>
          </button>
        </div>
      )}

      {/* Footer Lengkap */}
      <footer className="border-t border-[#E7E5E4] bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="font-serif text-xl text-[#1C1917]">{settings?.store_name || 'Warung Berkah'}</p>
            {settings?.store_address && <p className="mt-1 text-xs text-[#78716C]">{settings.store_address}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#78716C]">
            <span>Jam Buka: {settings?.open_hours || '07:00 - 21:00 WIB'}</span>
            <Link to="/login" className="text-[#1F5E4B] hover:underline">
              Portal Kasir &amp; Admin
            </Link>
          </div>
        </div>
      </footer>

      {/* Slide-over Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/45">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E4] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F5E4B]/10 text-[#1F5E4B]">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <h2 className="text-base font-bold text-[#1C1917]">Keranjang ({cartCount})</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#FAF8F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cart.length === 0 ? (
                <div className="py-20 text-center text-[#78716C]">
                  <ShoppingBag className="mx-auto h-10 w-10 opacity-35" />
                  <p className="mt-3 text-sm font-medium">Keranjang Anda masih kosong.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] bg-[#FAF8F5]/60 p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1C1917]">{item.name}</p>
                        <p className="tabular-nums text-xs text-[#78716C]">
                          {formatRupiah(item.sell_price)} / {item.unit}
                        </p>
                        <p className="tabular-nums mt-1 text-sm font-bold text-[#1F5E4B]">
                          {formatRupiah(item.sell_price * item.qty)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-nums w-7 text-center text-sm font-bold">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          disabled={item.qty >= Number(item.stock)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="ml-1 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-[#E7E5E4] bg-[#FAF8F5] p-5">
                <div className="mb-3.5 flex items-center justify-between">
                  <span className="text-sm text-[#78716C]">Subtotal Belanja</span>
                  <span className="tabular-nums text-lg font-bold text-[#1C1917]">{formatRupiah(cartSubtotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="w-full rounded-xl bg-[#1F5E4B] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#184A3B]"
                >
                  Lanjut ke Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Checkout Ringkas */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
              <h3 className="text-lg font-bold text-[#1C1917]">Checkout Pesanan</h3>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#FAF8F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {checkoutError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {checkoutError}
              </div>
            )}

            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Ibu Sari"
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">No. WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="08123456789"
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Metode Pengambilan</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFulfillmentType('pickup')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      fulfillmentType === 'pickup'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                    }`}
                  >
                    Ambil di Warung
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentType('delivery')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      fulfillmentType === 'delivery'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                    }`}
                  >
                    Antar (+{formatRupiah(settings?.delivery_fee || 0)})
                  </button>
                </div>
              </div>

              {fulfillmentType === 'delivery' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Alamat Pengantaran *</label>
                  <textarea
                    required
                    rows={2}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Masukkan alamat lengkap / patokan rumah..."
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:border-[#1F5E4B] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Pembayaran</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      paymentMethod === 'cash'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                    }`}
                  >
                    Tunai saat Ambil / COD
                  </button>
                  <button
                    type="button"
                    disabled={nonCashAccounts.length === 0}
                    onClick={() => setPaymentMethod('non_cash')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40 ${
                      paymentMethod === 'non_cash'
                        ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                        : 'border-[#E7E5E4] bg-white text-[#1C1917]'
                    }`}
                  >
                    Transfer / QRIS
                  </button>
                </div>

                {paymentMethod === 'non_cash' && nonCashAccounts.length > 0 && (
                  <div className="mt-2.5 space-y-2 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3">
                    <select
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="w-full rounded-lg border border-[#E7E5E4] bg-white px-3 py-2 text-sm focus:border-[#1F5E4B] focus:outline-none"
                    >
                      {nonCashAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.type === 'bank' ? 'Transfer Bank' : 'QRIS / E-Wallet'})
                        </option>
                      ))}
                    </select>
                    {selectedBankInfo?.account_number && (
                      <p className="text-xs text-[#1C1917]">
                        Tujuan Transfer/ID: <strong className="select-all">{selectedBankInfo.account_number}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: Tolong pilih telur yang besar"
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:border-[#1F5E4B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-4 text-sm tabular-nums">
                <div className="flex justify-between text-[#78716C]">
                  <span>Subtotal ({cartCount} item)</span>
                  <span>{formatRupiah(cartSubtotal)}</span>
                </div>
                {deliveryFee > 0 && (
                  <div className="flex justify-between text-[#78716C]">
                    <span>Ongkos Kirim Lokal</span>
                    <span>{formatRupiah(deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E7E5E4] pt-2 text-base font-bold text-[#1C1917]">
                  <span>Total Tagihan</span>
                  <span className="text-[#1F5E4B]">{formatRupiah(grandTotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#1F5E4B] py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#184A3B] disabled:opacity-50"
              >
                {submitting ? 'Memproses Pesanan...' : 'Kirim Pesanan Sekarang'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Sukses Pesanan */}
      {orderSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 text-center shadow-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1F5E4B]/10 text-[#1F5E4B]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="mt-3 text-lg font-bold text-[#1C1917]">Pesanan Berhasil Diterima!</h3>
            <p className="mt-1 text-sm text-[#78716C]">
              Nomor Invoice Anda: <strong className="text-[#1C1917]">{orderSuccess.invoice_number}</strong>
            </p>
            <div className="my-4 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5 text-sm tabular-nums">
              Total Tagihan: <strong className="text-[#1F5E4B]">{formatRupiah(orderSuccess.total)}</strong>
            </div>

            <div className="flex flex-col gap-2">
              {settings?.whatsapp_number && (
                <button
                  type="button"
                  onClick={handleSendOrderWa}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white hover:bg-[#184A3B]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Kirim Konfirmasi ke WhatsApp Warung</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOrderSuccess(null)}
                className="w-full rounded-xl border border-[#E7E5E4] py-2.5 text-sm font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
              >
                Tutup &amp; Lanjut Belanja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
