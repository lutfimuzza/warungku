import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Wallet,
  BarChart3,
  Settings as SettingsIcon,
  LogOut,
  MonitorSmartphone,
  Plus,
  Edit3,
  RefreshCw,
  AlertTriangle,
  CalendarClock,
  Download,
  Printer,
  Check,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  Store,
  TrendingUp,
  Search,
  BookOpen,
  Receipt,
  ChevronRight,
  Shield,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch, clearAuthSession, getAuthUser } from '../utils/api';
import { formatRupiah, formatDateTime, formatDateOnly, formatQty, exportToCsv } from '../utils/format';
import Pagination from '../components/Pagination';

const PERMISSION_OPTIONS = [
  { id: 'pos', label: 'POS Kasir' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'orders', label: 'Pesanan Online' },
  { id: 'inventory', label: 'Inventori & Produk' },
  { id: 'finance', label: 'Keuangan & Kasbon' },
  { id: 'reports', label: 'Laporan' },
  { id: 'settings', label: 'Pengaturan' },
];

const SIDEBAR_GROUPS = [
  {
    group: 'UTAMA',
    items: [
      { id: 'dashboard', label: 'Dashboard', desc: 'Ringkasan performa warung & analitik 7 hari', icon: LayoutDashboard },
      { id: 'orders', label: 'Pesanan Online', desc: 'Kelola pesanan masuk dari Frontstore', icon: ShoppingBag },
    ],
  },
  {
    group: 'OPERASIONAL',
    items: [
      { id: 'inventory', label: 'Inventori & Produk', desc: 'Katalog barang, harga modal/jual, & stock opname', icon: Package },
      { id: 'finance', label: 'Keuangan & Kasbon', desc: 'Saldo akun pembayaran, arus kas, & piutang pelanggan', icon: Wallet },
    ],
  },
  {
    group: 'ANALISIS & SISTEM',
    items: [
      { id: 'reports', label: 'Laporan', desc: 'Analisis laba rugi, mutasi stok, aset, & shift kasir', icon: BarChart3 },
      { id: 'settings', label: 'Pengaturan', desc: 'Profil warung, toggle Frontstore, & akun kasir', icon: SettingsIcon },
    ],
  },
];

const SETTINGS_SUB_MENUS = [
  { id: 'store', label: 'Profil & Branding', desc: 'Logo, favicon, info warung, & toggle Frontstore', icon: Store },
  { id: 'receipt', label: 'Print & Nota Struk', desc: 'Ukuran kertas thermal, header/footer, & preview struk', icon: Printer },
  { id: 'users', label: 'Akun & Hak Akses', desc: 'Kelola user Admin/Kasir dan izin akses menu', icon: Shield },
];
const VALID_SETTINGS_SUBS = new Set(SETTINGS_SUB_MENUS.map((s) => s.id));

const ALL_TABS = SIDEBAR_GROUPS.flatMap((g) => g.items);
const VALID_TAB_IDS = new Set(ALL_TABS.map((t) => t.id));

export default function Admin({ globalSettings, onSettingsUpdated }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = getAuthUser();
  const userPermissions = useMemo(() => {
    if (user?.role === 'admin') return PERMISSION_OPTIONS.map((p) => p.id);
    return Array.isArray(user?.permissions) ? user.permissions : ['pos', 'orders'];
  }, [user]);

  const allowedAdminTabs = useMemo(
    () => ALL_TABS.filter((t) => userPermissions.includes(t.id)),
    [userPermissions]
  );

  const tabFromUrl = searchParams.get('tab');
  const fallbackTab = allowedAdminTabs[0]?.id || 'dashboard';
  const activeTab =
    VALID_TAB_IDS.has(tabFromUrl) && userPermissions.includes(tabFromUrl) ? tabFromUrl : fallbackTab;

  const subFromUrl = searchParams.get('sub');
  const activeSettingsSub = VALID_SETTINGS_SUBS.has(subFromUrl) ? subFromUrl : 'store';

  const setActiveTab = (tabId, subId = null) => {
    if (tabId === 'settings') {
      setSearchParams({ tab: 'settings', sub: subId || activeSettingsSub }, { replace: true });
    } else {
      setSearchParams({ tab: tabId }, { replace: true });
    }
  };

  const setSettingsSub = (subId) => {
    setSearchParams({ tab: 'settings', sub: subId }, { replace: true });
  };

  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Dashboard
  const [dashboard, setDashboard] = useState(null);

  // Orders
  const [orders, setOrders] = useState([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  // Inventory
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [invSearch, setInvSearch] = useState('');
  const [invCategory, setInvCategory] = useState('all');
  const [invPage, setInvPage] = useState(1);
  const [invPageSize, setInvPageSize] = useState(10);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersPageSize, setOrdersPageSize] = useState(10);
  const [cfPage, setCfPage] = useState(1);
  const [kasbonPage, setKasbonPage] = useState(1);
  const [stockMovPage, setStockMovPage] = useState(1);
  const [shiftsPage, setShiftsPage] = useState(1);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState({
    name: '',
    category_id: '',
    sku_barcode: '',
    unit: 'pcs',
    cost_price: '',
    sell_price: '',
    stock: '',
    min_stock: '5',
    expiry_date: '',
    is_active: true,
    imageFile: null,
  });
  const [newCategoryName, setNewCategoryName] = useState('');

  const [adjustModalProduct, setAdjustModalProduct] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    type: 'in',
    qty_change: '',
    new_stock: '',
    notes: '',
    payment_account_id: '',
    restock_cost: '',
  });

  // Finance & Kasbon
  const [accounts, setAccounts] = useState([]);
  const [cashFlows, setCashFlows] = useState([]);
  const [kasbons, setKasbons] = useState([]);
  const [kasbonFilter, setKasbonFilter] = useState('open');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountForm, setAccountForm] = useState({ name: '', type: 'bank', account_number: '', balance: '0' });
  const [cashFlowForm, setCashFlowForm] = useState({
    payment_account_id: '',
    type: 'out',
    category: 'operational',
    amount: '',
    description: '',
  });
  const [payKasbonTarget, setPayKasbonTarget] = useState(null);
  const [payKasbonForm, setPayKasbonForm] = useState({ payment_account_id: '', amount: '', notes: '' });

  // Reports
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstDayStr = new Date(new Date().setDate(1)).toISOString().slice(0, 10);
  const [reportStart, setReportStart] = useState(firstDayStr);
  const [reportEnd, setReportEnd] = useState(todayStr);
  const [reportSubTab, setReportSubTab] = useState('profit');
  const [profitReport, setProfitReport] = useState(null);
  const [stockReport, setStockReport] = useState(null);
  const [assetsReport, setAssetsReport] = useState(null);
  const [shiftsReport, setShiftsReport] = useState([]);

  // Settings & Branding
  const [storeSettings, setStoreSettings] = useState(null);
  const [brandingFiles, setBrandingFiles] = useState({ logo: null, favicon: null });
  const [uploadingBranding, setUploadingBranding] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'kasir',
    permissions: ['pos', 'orders'],
  });
  const [editingUserPerms, setEditingUserPerms] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch('/api/reports/dashboard');
      setDashboard(res);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/orders?status=${orderStatusFilter}`);
      setOrders(res.orders || []);
    } catch (err) {
      console.error(err);
    }
  }, [orderStatusFilter]);

  const loadInventory = useCallback(async () => {
    try {
      const [pRes, cRes, aRes] = await Promise.all([
        apiFetch('/api/products?include_inactive=true'),
        apiFetch('/api/categories'),
        apiFetch('/api/accounts'),
      ]);
      setProducts(pRes.products || []);
      setCategories(cRes.categories || []);
      setAccounts(aRes.accounts || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadFinance = useCallback(async () => {
    try {
      const [aRes, cfRes, kRes] = await Promise.all([
        apiFetch('/api/accounts?include_inactive=true'),
        apiFetch('/api/accounts/cash-flows'),
        apiFetch(`/api/accounts/kasbon?status=${kasbonFilter}`),
      ]);
      const accs = aRes.accounts || [];
      setAccounts(accs);
      setCashFlows(cfRes.cashFlows || []);
      setKasbons(kRes.kasbons || []);
      if (accs.length > 0 && !cashFlowForm.payment_account_id) {
        setCashFlowForm((prev) => ({ ...prev, payment_account_id: String(accs[0].id) }));
      }
    } catch (err) {
      console.error(err);
    }
  }, [kasbonFilter, cashFlowForm.payment_account_id]);

  const loadReports = useCallback(async () => {
    try {
      const [pRes, sRes, aRes, shRes] = await Promise.all([
        apiFetch(`/api/reports/profit-loss?start=${reportStart}&end=${reportEnd}`),
        apiFetch(`/api/reports/stock?start=${reportStart}&end=${reportEnd}`),
        apiFetch('/api/reports/assets'),
        apiFetch('/api/pos/shifts'),
      ]);
      setProfitReport(pRes);
      setStockReport(sRes);
      setAssetsReport(aRes);
      setShiftsReport(shRes.shifts || []);
    } catch (err) {
      console.error(err);
    }
  }, [reportStart, reportEnd]);

  const loadSettingsAndUsers = useCallback(async () => {
    try {
      const [sRes, uRes] = await Promise.all([apiFetch('/api/settings'), apiFetch('/api/auth/users')]);
      setStoreSettings(sRes.settings);
      setUsersList(uRes.users || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshActiveTab = useCallback(async () => {
    setRefreshing(true);
    try {
      if (activeTab === 'dashboard') await loadDashboard();
      if (activeTab === 'orders') await loadOrders();
      if (activeTab === 'inventory') await loadInventory();
      if (activeTab === 'finance') await loadFinance();
      if (activeTab === 'reports') await loadReports();
      if (activeTab === 'settings') await loadSettingsAndUsers();
    } finally {
      setRefreshing(false);
    }
  }, [activeTab, loadDashboard, loadOrders, loadInventory, loadFinance, loadReports, loadSettingsAndUsers]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'orders') loadOrders();
    if (activeTab === 'inventory') loadInventory();
    if (activeTab === 'finance') loadFinance();
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'settings') loadSettingsAndUsers();
  }, [activeTab, loadDashboard, loadOrders, loadInventory, loadFinance, loadReports, loadSettingsAndUsers]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = invCategory === 'all' || String(p.category_id) === String(invCategory);
      const matchQ =
        !q || p.name.toLowerCase().includes(q) || (p.sku_barcode && p.sku_barcode.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [products, invSearch, invCategory]);

  useEffect(() => {
    setInvPage(1);
  }, [invSearch, invCategory]);

  useEffect(() => {
    setOrdersPage(1);
  }, [orderStatusFilter]);

  useEffect(() => {
    setKasbonPage(1);
  }, [kasbonFilter]);

  const paginatedInventory = useMemo(() => {
    const start = (invPage - 1) * invPageSize;
    return filteredInventory.slice(start, start + invPageSize);
  }, [filteredInventory, invPage, invPageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (ordersPage - 1) * ordersPageSize;
    return orders.slice(start, start + ordersPageSize);
  }, [orders, ordersPage, ordersPageSize]);

  const paginatedCashFlows = useMemo(() => {
    const start = (cfPage - 1) * 8;
    return cashFlows.slice(start, start + 8);
  }, [cashFlows, cfPage]);

  const paginatedKasbons = useMemo(() => {
    const start = (kasbonPage - 1) * 8;
    return kasbons.slice(start, start + 8);
  }, [kasbons, kasbonPage]);

  const paginatedMovements = useMemo(() => {
    const list = stockReport?.movements || [];
    const start = (stockMovPage - 1) * 15;
    return list.slice(start, start + 15);
  }, [stockReport, stockMovPage]);

  const paginatedShifts = useMemo(() => {
    const start = (shiftsPage - 1) * 10;
    return shiftsReport.slice(start, start + 10);
  }, [shiftsReport, shiftsPage]);

  const totalAllAccountsBalance = useMemo(
    () => accounts.reduce((acc, a) => acc + Number(a.balance || 0), 0),
    [accounts]
  );

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    if (invSearch.trim()) {
      setActiveTab('inventory');
    }
  };

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`Status pesanan diubah menjadi ${nextStatus}.`);
      loadOrders();
      loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  const openProductModal = (prod = null) => {
    if (prod) {
      setEditingProduct(prod);
      setProductForm({
        name: prod.name,
        category_id: prod.category_id ? String(prod.category_id) : '',
        sku_barcode: prod.sku_barcode || '',
        unit: prod.unit || 'pcs',
        cost_price: String(prod.cost_price),
        sell_price: String(prod.sell_price),
        stock: String(prod.stock),
        min_stock: String(prod.min_stock),
        expiry_date: prod.expiry_date ? String(prod.expiry_date).slice(0, 10) : '',
        is_active: Boolean(prod.is_active),
        imageFile: null,
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        name: '',
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        sku_barcode: '',
        unit: 'pcs',
        cost_price: '',
        sell_price: '',
        stock: '0',
        min_stock: '5',
        expiry_date: '',
        is_active: true,
        imageFile: null,
      });
    }
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('name', productForm.name);
      if (productForm.category_id) fd.append('category_id', productForm.category_id);
      fd.append('sku_barcode', productForm.sku_barcode);
      fd.append('unit', productForm.unit);
      fd.append('cost_price', productForm.cost_price || '0');
      fd.append('sell_price', productForm.sell_price || '0');
      if (!editingProduct) fd.append('stock', productForm.stock || '0');
      fd.append('min_stock', productForm.min_stock || '5');
      fd.append('expiry_date', productForm.expiry_date || '');
      fd.append('is_active', String(productForm.is_active));
      if (productForm.imageFile) fd.append('image', productForm.imageFile);

      if (editingProduct) {
        await apiFetch(`/api/products/${editingProduct.id}`, { method: 'PUT', body: fd });
        showToast('Produk berhasil diperbarui.');
      } else {
        await apiFetch('/api/products', { method: 'POST', body: fd });
        showToast('Produk baru berhasil ditambahkan.');
      }
      setProductModalOpen(false);
      loadInventory();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName }),
      });
      setNewCategoryName('');
      showToast('Kategori baru ditambahkan.');
      loadInventory();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    if (!adjustModalProduct) return;
    try {
      await apiFetch(`/api/products/${adjustModalProduct.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify(adjustForm),
      });
      setAdjustModalProduct(null);
      setAdjustForm({ type: 'in', qty_change: '', new_stock: '', notes: '', payment_account_id: '', restock_cost: '' });
      showToast('Stok produk berhasil disesuaikan.');
      loadInventory();
      loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/accounts', { method: 'POST', body: JSON.stringify(accountForm) });
      setAccountModalOpen(false);
      setAccountForm({ name: '', type: 'bank', account_number: '', balance: '0' });
      showToast('Akun pembayaran ditambahkan.');
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCashFlow = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/accounts/cash-flows', { method: 'POST', body: JSON.stringify(cashFlowForm) });
      setCashFlowForm((prev) => ({ ...prev, amount: '', description: '' }));
      showToast('Arus kas berhasil dicatat.');
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePayKasbon = async (e) => {
    e.preventDefault();
    if (!payKasbonTarget) return;
    try {
      const res = await apiFetch(`/api/accounts/kasbon/${payKasbonTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify(payKasbonForm),
      });
      setPayKasbonTarget(null);
      setPayKasbonForm({ payment_account_id: '', amount: '', notes: '' });
      showToast(res.message);
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(storeSettings),
      });
      setStoreSettings(res.settings);
      if (onSettingsUpdated) onSettingsUpdated(res.settings);
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/users', { method: 'POST', body: JSON.stringify(newUserForm) });
      setNewUserForm({ name: '', username: '', password: '', role: 'kasir', permissions: ['pos', 'orders'] });
      showToast('Akun pengguna berhasil dibuat.');
      loadSettingsAndUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleUploadBranding = async (e) => {
    e.preventDefault();
    if (!brandingFiles.logo && !brandingFiles.favicon) {
      alert('Pilih file Logo atau Favicon terlebih dahulu.');
      return;
    }
    setUploadingBranding(true);
    try {
      const fd = new FormData();
      if (brandingFiles.logo) fd.append('logo', brandingFiles.logo);
      if (brandingFiles.favicon) fd.append('favicon', brandingFiles.favicon);
      const res = await apiFetch('/api/settings/branding', { method: 'POST', body: fd });
      setStoreSettings(res.settings);
      setBrandingFiles({ logo: null, favicon: null });
      if (onSettingsUpdated) onSettingsUpdated(res.settings);
      showToast('Logo & Favicon berhasil diperbarui.');
    } catch (err) {
      alert(err.message);
    } finally {
      setUploadingBranding(false);
    }
  };

  const handleUpdateUserPerms = async (e) => {
    e.preventDefault();
    if (!editingUserPerms) return;
    try {
      await apiFetch(`/api/auth/users/${editingUserPerms.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          role: editingUserPerms.role,
          permissions: editingUserPerms.permissions,
        }),
      });
      setEditingUserPerms(null);
      showToast('Hak akses pengguna diperbarui.');
      loadSettingsAndUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm('Yakin ingin menghapus akun pengguna ini?')) return;
    try {
      await apiFetch(`/api/auth/users/${id}`, { method: 'DELETE' });
      showToast('Pengguna dihapus.');
      loadSettingsAndUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleExportReportCsv = () => {
    if (reportSubTab === 'profit' && profitReport) {
      exportToCsv(
        `laporan-laba-rugi-${reportStart}-${reportEnd}.csv`,
        ['Keterangan', 'Nilai (Rp)'],
        [
          ['Periode', `${reportStart} s/d ${reportEnd}`],
          ['Jumlah Transaksi', profitReport.summary.tx_count],
          ['Omset Kotor', profitReport.summary.gross_revenue],
          ['Total HPP / Modal', profitReport.summary.total_hpp],
          ['Laba Kotor', profitReport.summary.gross_profit],
          ['Biaya Operasional', profitReport.summary.operational_cost],
          ['Laba Bersih', profitReport.summary.net_profit],
        ]
      );
    } else if (reportSubTab === 'stock' && stockReport) {
      exportToCsv(
        `laporan-mutasi-stok-${reportStart}-${reportEnd}.csv`,
        ['Tanggal', 'Produk', 'Tipe', 'Perubahan', 'Stok Akhir', 'Catatan'],
        stockReport.movements.map((m) => [
          formatDateTime(m.created_at),
          m.product_name,
          m.type,
          m.qty_change,
          m.stock_after,
          m.notes || '',
        ])
      );
    } else if (reportSubTab === 'assets' && assetsReport) {
      exportToCsv(
        `laporan-aset-warung-${todayStr}.csv`,
        ['Komponen Aset', 'Nilai (Rp)'],
        [
          ['Nilai Modal Stok di Rak', assetsReport.inventory_cost_value],
          ['Saldo Kas Tunai', assetsReport.cash_balance],
          ['Saldo Bank', assetsReport.bank_balance],
          ['Saldo Non-Bank / QRIS', assetsReport.non_bank_balance],
          ['Piutang Kasbon Pelanggan', assetsReport.kasbon_receivable],
          ['TOTAL ASET WARUNG', assetsReport.total_assets],
        ]
      );
    } else if (reportSubTab === 'shifts') {
      exportToCsv(
        `laporan-shift-kasir-${todayStr}.csv`,
        ['Kasir', 'Buka', 'Tutup', 'Modal Awal', 'Sistem', 'Fisik', 'Selisih', 'Status'],
        shiftsReport.map((s) => [
          s.user_name,
          formatDateTime(s.opened_at),
          s.closed_at ? formatDateTime(s.closed_at) : '-',
          s.opening_cash,
          s.expected_cash,
          s.actual_cash ?? '-',
          s.difference ?? '-',
          s.status,
        ])
      );
    }
  };

  const activeTabMeta = ALL_TABS.find((t) => t.id === activeTab);
  const pendingCount = dashboard?.pending_online_count || 0;
  const todayRevenue = dashboard?.today?.revenue || 0;
  const todayProfit = dashboard?.today?.net_profit || 0;
  const marginPct = todayRevenue > 0 ? Math.round((todayProfit / todayRevenue) * 100) : 0;
  const chart7d = dashboard?.chart_7d || [];
  const total7dRevenue = chart7d.reduce((acc, d) => acc + d.revenue, 0);
  const maxChartVal = Math.max(1, ...chart7d.map((d) => d.revenue));

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#F5F7FA] text-[#141824]">
      {/* Phoenix-Style Top Global Navbar (Fixed/Diam di atas) */}
      <header className="no-print z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[#CBD0DD] bg-white px-3.5 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5 lg:w-60 shrink-0">
          {(storeSettings?.logo_url || globalSettings?.logo_url) ? (
            <img
              src={storeSettings?.logo_url || globalSettings?.logo_url}
              alt="Logo"
              className="h-9 w-9 shrink-0 rounded-xl border border-[#CBD0DD] bg-white object-contain p-0.5"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1F5E4B] text-white">
              <Store className="h-5 w-5" />
            </div>
          )}
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-tight text-[#141824] sm:text-base">
              {storeSettings?.store_name || globalSettings?.store_name || 'WarungKu'}
            </span>
            <span className="hidden rounded bg-[#E5EDEB] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#1F5E4B] sm:inline-block">
              {user?.role}
            </span>
          </div>
        </div>

        {/* Global Search Bar */}
        <form onSubmit={handleGlobalSearchSubmit} className="hidden max-w-md flex-1 md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7891]" />
            <input
              type="text"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="Cari produk atau barcode lalu tekan Enter..."
              className="w-full rounded-full border border-[#CBD0DD] bg-[#F5F7FA] py-2 pl-10 pr-4 text-xs text-[#141824] placeholder-[#6E7891] focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={refreshActiveTab}
            title="Segarkan Data"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD0DD] bg-white px-3 py-2 text-xs font-semibold text-[#31374A] hover:bg-[#F5F7FA]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#184A3B]"
          >
            <MonitorSmartphone className="h-3.5 w-3.5" />
            <span>Buka POS</span>
          </Link>

          <div className="hidden h-6 w-px bg-[#CBD0DD] sm:block" />

          <div className="hidden items-center gap-2 sm:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1F5E4B]/10 text-xs font-bold text-[#1F5E4B]">
              {(user?.name || 'A').charAt(0).toUpperCase()}
            </div>
            <span className="text-xs font-semibold text-[#31374A]">{user?.name}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              clearAuthSession();
              navigate('/login', { replace: true });
            }}
            title="Keluar"
            className="rounded-lg border border-[#CBD0DD] p-2 text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Navigation Bar (Diam di atas) */}
      <div className="no-print shrink-0 border-b border-[#CBD0DD] bg-white px-4 py-2.5 lg:hidden">
        <nav className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {allowedAdminTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  active
                    ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                    : 'border-[#CBD0DD] bg-[#F5F7FA] text-[#31374A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.id === 'orders' && pendingCount > 0 && (
                  <span className="rounded-full bg-[#B45309] px-1.5 text-[10px] text-white">{pendingCount}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Body Wrapper: Sidebar Diam + Main Workspace yang Scroll */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Desktop - Diam & scroll internal saja */}
        <aside className="no-print hidden w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-[#CBD0DD] bg-white lg:flex">
          <div className="space-y-5 p-4">
            {SIDEBAR_GROUPS.map((grp) => {
              const visibleItems = grp.items.filter((t) => userPermissions.includes(t.id));
              if (visibleItems.length === 0) return null;
              return (
                <div key={grp.group}>
                  <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-[#6E7891]">
                    {grp.group}
                  </p>
                  <nav className="space-y-1">
                    {visibleItems.map((t) => {
                      const Icon = t.icon;
                      const active = activeTab === t.id;
                      return (
                        <div key={t.id}>
                          <button
                            type="button"
                            onClick={() => setActiveTab(t.id)}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] transition-colors ${
                              active
                                ? 'bg-[#1F5E4B]/10 font-bold text-[#1F5E4B]'
                                : 'font-medium text-[#525B75] hover:bg-[#F5F7FA] hover:text-[#141824]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <Icon className={`h-4 w-4 ${active ? 'text-[#1F5E4B]' : 'text-[#6E7891]'}`} />
                              <span>{t.label}</span>
                            </span>
                            {t.id === 'orders' && pendingCount > 0 && (
                              <span className="tabular-nums rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                                {pendingCount}
                              </span>
                            )}
                          </button>

                          {/* Sub-Menu Pengaturan di Sidebar */}
                          {t.id === 'settings' && (
                            <div className="ml-5 mt-1 space-y-0.5 border-l border-[#CBD0DD] pl-2.5">
                              {SETTINGS_SUB_MENUS.map((sub) => {
                                const SubIcon = sub.icon;
                                const subActive = active && activeSettingsSub === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => setActiveTab('settings', sub.id)}
                                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                                      subActive
                                        ? 'bg-[#1F5E4B] font-bold text-white'
                                        : 'font-medium text-[#6E7891] hover:bg-[#F5F7FA] hover:text-[#141824]'
                                    }`}
                                  >
                                    <SubIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{sub.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </nav>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#CBD0DD] p-4 text-xs text-[#6E7891]">
            <p className="font-semibold text-[#31374A]">Role: {user?.role === 'admin' ? 'Administrator (Penuh)' : 'Kasir'}</p>
            <p className="mt-0.5">Single-Server Unified Mode</p>
          </div>
        </aside>

        {/* Main Workspace - Hanya area ini yang scroll */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7">
          {toast && (
            <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-[#141824] px-4 py-3 text-sm font-semibold text-white shadow-lg">
              <Check className="h-4 w-4 text-emerald-400" />
              <span>{toast}</span>
            </div>
          )}

          {/* Phoenix Breadcrumb & Page Title */}
          <div className="no-print mb-6">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E7891]">
              <span>WarungKu</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Admin</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-[#1F5E4B]">{activeTabMeta?.label}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#141824]">{activeTabMeta?.label}</h1>
                <p className="text-xs text-[#6E7891] sm:text-sm">{activeTabMeta?.desc}</p>
              </div>
            </div>
          </div>

          {/* ================= 1. DASHBOARD ================= */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#6E7891]">Omset Hari Ini</span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      {dashboard?.today?.tx_count || 0} Nota
                    </span>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#141824]">{formatRupiah(todayRevenue)}</p>
                  <p className="mt-1 text-xs text-[#6E7891]">Total penjualan POS &amp; online selesai</p>
                </div>

                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#6E7891]">Laba Bersih</span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      Margin {marginPct}%
                    </span>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#1F5E4B]">{formatRupiah(todayProfit)}</p>
                  <p className="mt-1 text-xs text-[#6E7891]">Setelah dikurangi HPP &amp; operasional</p>
                </div>

                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#6E7891]">Piutang Kasbon</span>
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-[#B45309]">
                      {dashboard?.kasbon_open?.count || 0} Aktif
                    </span>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#B45309]">
                    {formatRupiah(dashboard?.kasbon_open?.total_receivable || 0)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('finance')}
                    className="mt-1 text-xs font-semibold text-[#1F5E4B] hover:underline"
                  >
                    Kelola piutang kasbon &rarr;
                  </button>
                </div>

                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#6E7891]">Order Online</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        pendingCount > 0 ? 'bg-orange-100 text-orange-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {pendingCount > 0 ? 'Perlu Proses' : 'Aman'}
                    </span>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#141824]">{pendingCount}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="mt-1 text-xs font-semibold text-[#1F5E4B] hover:underline"
                  >
                    Buka daftar pesanan &rarr;
                  </button>
                </div>
              </div>

              {/* Split 8 / 4 Columns ala Phoenix Deal Details */}
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Kiri: Chart 7 Hari + Tabel Transaksi Terbaru */}
                <div className="space-y-6 lg:col-span-8">
                  <div className="rounded-xl border border-[#CBD0DD] bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E6ED] px-5 py-4">
                      <div>
                        <h3 className="text-sm font-bold text-[#141824]">Performa Penjualan 7 Hari Terakhir</h3>
                        <p className="text-xs text-[#6E7891]">Akumulasi omset mingguan</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="text-xs text-[#6E7891]">Total 7 Hari: </span>
                        <strong className="text-sm font-bold text-[#1F5E4B]">{formatRupiah(total7dRevenue)}</strong>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="flex h-44 items-end gap-1.5 border-b border-[#E3E6ED] pb-2 sm:h-52 sm:gap-3">
                        {chart7d.map((item) => {
                          const heightPct = Math.max(5, Math.round((item.revenue / maxChartVal) * 100));
                          return (
                            <div key={item.day} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                              <div className="pointer-events-none mb-1.5 hidden rounded-md bg-[#141824] px-2 py-1 text-[10px] font-bold text-white group-hover:block tabular-nums whitespace-nowrap">
                                {formatRupiah(item.revenue)} ({item.tx_count}x)
                              </div>
                              <div
                                style={{ height: `${heightPct}%` }}
                                className={`w-full max-w-[36px] rounded-t-md transition-colors sm:max-w-[42px] ${
                                  item.revenue > 0 ? 'bg-[#1F5E4B] group-hover:bg-[#B45309]' : 'bg-[#E3E6ED]'
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex gap-1.5 text-center text-[10px] font-semibold text-[#6E7891] sm:gap-3 sm:text-[11px]">
                        {chart7d.map((item) => (
                          <div key={item.day} className="flex-1 truncate">
                            {item.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Tabel Transaksi Terbaru */}
                  <div className="rounded-xl border border-[#CBD0DD] bg-white">
                    <div className="flex items-center justify-between border-b border-[#E3E6ED] px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-[#1F5E4B]" />
                        <h3 className="text-sm font-bold text-[#141824]">Transaksi Terbaru</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className="text-xs font-bold text-[#1F5E4B] hover:underline"
                      >
                        Lihat Semua Laporan &rarr;
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E3E6ED] bg-[#F5F7FA] font-bold uppercase text-[#6E7891]">
                          <tr>
                            <th className="px-5 py-3">Invoice</th>
                            <th className="px-4 py-3">Sumber</th>
                            <th className="px-4 py-3">Metode</th>
                            <th className="px-4 py-3">Waktu</th>
                            <th className="px-5 py-3 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E6ED]">
                          {!dashboard?.recent_transactions?.length ? (
                            <tr>
                              <td colSpan={5} className="px-5 py-8 text-center text-[#6E7891]">
                                Belum ada transaksi tercatat.
                              </td>
                            </tr>
                          ) : (
                            dashboard.recent_transactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-[#F5F7FA]/60">
                                <td className="px-5 py-3 font-bold text-[#141824]">{tx.invoice_number}</td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                      tx.source === 'online'
                                        ? 'bg-blue-50 text-blue-700'
                                        : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    {tx.source}
                                  </span>
                                </td>
                                <td className="px-4 py-3 uppercase text-[#525B75]">{tx.payment_method}</td>
                                <td className="px-4 py-3 text-[#6E7891]">{formatDateTime(tx.created_at)}</td>
                                <td className="px-5 py-3 text-right font-bold tabular-nums text-[#141824]">
                                  {formatRupiah(tx.total)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Kanan: Timeline Peringatan Stok & Kedaluwarsa */}
                <div className="space-y-6 lg:col-span-4">
                  <div className="rounded-xl border border-[#CBD0DD] bg-white">
                    <div className="flex items-center justify-between border-b border-[#E3E6ED] px-5 py-4">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                        <h3 className="text-sm font-bold text-[#141824]">Peringatan Stok Menipis</h3>
                      </div>
                      <span className="rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        {dashboard?.low_stock?.length || 0}
                      </span>
                    </div>
                    <div className="p-5">
                      {!dashboard?.low_stock?.length ? (
                        <p className="text-xs text-[#6E7891]">Semua stok produk dalam kondisi aman.</p>
                      ) : (
                        <div className="space-y-3.5 border-l-2 border-[#E3E6ED] pl-4">
                          {dashboard.low_stock.slice(0, 6).map((p) => (
                            <div key={p.id} className="relative">
                              <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-xs font-bold text-[#141824]">{p.name}</p>
                                  <p className="text-[11px] text-[#6E7891]">
                                    Sisa {formatQty(p.stock)} {p.unit} (Min: {formatQty(p.min_stock)})
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('inventory')}
                                  className="shrink-0 text-[11px] font-bold text-[#1F5E4B] hover:underline"
                                >
                                  Kulakan
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#CBD0DD] bg-white">
                    <div className="flex items-center justify-between border-b border-[#E3E6ED] px-5 py-4">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-red-600" />
                        <h3 className="text-sm font-bold text-[#141824]">Mendekati Kedaluwarsa</h3>
                      </div>
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        {dashboard?.near_expiry?.length || 0}
                      </span>
                    </div>
                    <div className="p-5">
                      {!dashboard?.near_expiry?.length ? (
                        <p className="text-xs text-[#6E7891]">Tidak ada produk mendekati kedaluwarsa (&le; 30 hari).</p>
                      ) : (
                        <div className="space-y-3.5 border-l-2 border-[#E3E6ED] pl-4">
                          {dashboard.near_expiry.slice(0, 6).map((p) => (
                            <div key={p.id} className="relative">
                              <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500" />
                              <p className="text-xs font-bold text-[#141824]">{p.name}</p>
                              <p className="text-[11px] text-[#6E7891]">
                                Exp: {formatDateOnly(p.expiry_date)} &bull; {formatQty(p.stock)} {p.unit}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. PESANAN ONLINE ================= */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#CBD0DD] bg-white p-3">
                {['all', 'pending', 'processing', 'completed', 'cancelled'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold capitalize transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-[#1F5E4B] text-white'
                        : 'bg-[#F5F7FA] text-[#525B75] hover:text-[#141824]'
                    }`}
                  >
                    {st === 'all' ? 'Semua Pesanan' : st}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {orders.length === 0 ? (
                  <div className="rounded-xl border border-[#CBD0DD] bg-white py-14 text-center text-sm text-[#6E7891]">
                    Belum ada pesanan online pada filter ini.
                  </div>
                ) : (
                  paginatedOrders.map((ord) => (
                    <div key={ord.id} className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E3E6ED] pb-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#141824]">{ord.invoice_number}</span>
                            <span className="rounded-md bg-[#F5F7FA] border border-[#CBD0DD] px-2 py-0.5 text-[10px] font-bold uppercase text-[#525B75]">
                              {ord.fulfillment_type === 'delivery' ? 'Antar' : 'Ambil di Warung'}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                ord.status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : ord.status === 'cancelled'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {ord.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#6E7891]">
                            {ord.customer_name} ({ord.customer_phone}) &bull; {formatDateTime(ord.created_at)}
                          </p>
                          {ord.customer_address && (
                            <p className="mt-1 text-xs text-[#141824]">Alamat: {ord.customer_address}</p>
                          )}
                        </div>

                        <div className="text-right tabular-nums">
                          <p className="text-lg font-bold text-[#1F5E4B]">{formatRupiah(ord.total)}</p>
                          <p className="text-xs text-[#6E7891]">
                            {ord.payment_method === 'cash' ? 'Tunai / COD' : ord.payment_account_name || 'Non-Tunai'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1 text-xs">
                        {(ord.items || []).map((it) => (
                          <div key={it.id} className="flex justify-between tabular-nums">
                            <span>
                              {it.product_name} ({formatQty(it.qty)}x)
                            </span>
                            <span className="font-semibold">{formatRupiah(it.subtotal)}</span>
                          </div>
                        ))}
                      </div>

                      {(ord.status === 'pending' || ord.status === 'processing') && (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E3E6ED] pt-3.5">
                          {ord.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateOrderStatus(ord.id, 'processing')}
                              className="rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] px-3.5 py-2 text-xs font-bold text-[#141824]"
                            >
                              Tandai Diproses
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(ord.id, 'completed')}
                            className="rounded-lg bg-[#1F5E4B] px-4 py-2 text-xs font-bold text-white"
                          >
                            Selesaikan (Potong Stok &amp; Catat Kas)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(ord.id, 'cancelled')}
                            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700"
                          >
                            Batalkan
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {orders.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[#CBD0DD] bg-white">
                  <Pagination
                    totalItems={orders.length}
                    page={ordersPage}
                    pageSize={ordersPageSize}
                    onPageChange={setOrdersPage}
                    onPageSizeChange={setOrdersPageSize}
                  />
                </div>
              )}
            </div>
          )}

          {/* ================= 3. INVENTORI & PRODUK ================= */}
          {activeTab === 'inventory' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD0DD] bg-white p-4">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7891]" />
                    <input
                      type="text"
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Cari nama atau barcode..."
                      className="w-full rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] py-2 pl-9 pr-3 text-xs focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <select
                    value={invCategory}
                    onChange={(e) => setInvCategory(e.target.value)}
                    className="rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">Semua Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form onSubmit={handleAddCategory} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Kategori baru..."
                      className="rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] px-3 py-2 text-xs focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg border border-[#CBD0DD] bg-white px-3 py-2 text-xs font-bold hover:bg-[#F5F7FA]"
                    >
                      + Kategori
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => openProductModal()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F5E4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#184A3B]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Produk</span>
                  </button>
                </div>
              </div>

              {/* Mobile Card View Inventori */}
              <div className="space-y-3 md:hidden">
                {paginatedInventory.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-xl border border-[#CBD0DD] bg-white p-4 ${!p.is_active ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-12 w-12 shrink-0 rounded-lg border border-[#CBD0DD] object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] text-[#6E7891]">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#141824]">{p.name}</p>
                          <p className="text-xs text-[#6E7891]">
                            {p.category_name || 'Umum'} &bull; {p.sku_barcode || 'Tanpa Barcode'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                          Number(p.stock) <= Number(p.min_stock)
                            ? 'bg-red-50 text-red-700'
                            : 'bg-[#F5F7FA] text-[#141824]'
                        }`}
                      >
                        {formatQty(p.stock)} {p.unit}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#E3E6ED] pt-3 text-xs tabular-nums">
                      <div>
                        <span className="text-[#6E7891]">Modal: </span>
                        <span className="font-semibold">{formatRupiah(p.cost_price)}</span>
                        <span className="mx-1.5 text-[#CBD0DD]">|</span>
                        <span className="text-[#6E7891]">Jual: </span>
                        <span className="font-bold text-[#1F5E4B]">{formatRupiah(p.sell_price)}</span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustModalProduct(p);
                          setAdjustForm({
                            type: 'in',
                            qty_change: '',
                            new_stock: String(p.stock),
                            notes: '',
                            payment_account_id: accounts[0]?.id ? String(accounts[0].id) : '',
                            restock_cost: '',
                          });
                        }}
                        className="rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] py-2 text-xs font-bold text-[#141824]"
                      >
                        Opname / Stok
                      </button>
                      <button
                        type="button"
                        onClick={() => openProductModal(p)}
                        className="rounded-lg border border-[#CBD0DD] bg-white py-2 text-xs font-bold text-[#1F5E4B]"
                      >
                        Edit Produk
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet / Desktop Table View Inventori */}
              <div className="hidden overflow-x-auto rounded-xl border border-[#CBD0DD] bg-white md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E3E6ED] bg-[#F5F7FA] text-xs font-bold uppercase text-[#6E7891]">
                    <tr>
                      <th className="px-4 py-3.5">Produk</th>
                      <th className="px-4 py-3.5">Kategori</th>
                      <th className="px-4 py-3.5 text-right">HPP / Modal</th>
                      <th className="px-4 py-3.5 text-right">Harga Jual</th>
                      <th className="px-4 py-3.5 text-right">Margin</th>
                      <th className="px-4 py-3.5 text-right">Stok</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E6ED]">
                    {paginatedInventory.map((p) => {
                      const margin = Number(p.sell_price) - Number(p.cost_price);
                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors hover:bg-[#F5F7FA]/70 ${!p.is_active ? 'bg-gray-50 opacity-60' : ''}`}
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              {p.image_url ? (
                                <img
                                  src={p.image_url}
                                  alt={p.name}
                                  className="h-10 w-10 rounded-lg border border-[#CBD0DD] object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#CBD0DD] bg-[#F5F7FA] text-[#6E7891]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-[#141824]">{p.name}</p>
                                <p className="text-xs text-[#6E7891]">
                                  {p.sku_barcode || 'Tanpa Barcode'} &bull; {p.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#525B75]">{p.category_name || '-'}</td>
                          <td className="px-4 py-3.5 text-right tabular-nums">{formatRupiah(p.cost_price)}</td>
                          <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#1F5E4B]">
                            {formatRupiah(p.sell_price)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums text-[#6E7891]">
                            +{formatRupiah(margin)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                                Number(p.stock) <= Number(p.min_stock)
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-[#F5F7FA] text-[#141824]'
                              }`}
                            >
                              {formatQty(p.stock)} {p.unit}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustModalProduct(p);
                                  setAdjustForm({
                                    type: 'in',
                                    qty_change: '',
                                    new_stock: String(p.stock),
                                    notes: '',
                                    payment_account_id: accounts[0]?.id ? String(accounts[0].id) : '',
                                    restock_cost: '',
                                  });
                                }}
                                className="rounded-lg border border-[#CBD0DD] px-2.5 py-1.5 text-xs font-semibold hover:bg-[#F5F7FA]"
                              >
                                Opname / Stok
                              </button>
                              <button
                                type="button"
                                onClick={() => openProductModal(p)}
                                className="rounded-lg border border-[#CBD0DD] p-1.5 text-[#31374A] hover:bg-[#F5F7FA]"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredInventory.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[#CBD0DD] bg-white">
                  <Pagination
                    totalItems={filteredInventory.length}
                    page={invPage}
                    pageSize={invPageSize}
                    onPageChange={setInvPage}
                    onPageSizeChange={setInvPageSize}
                  />
                </div>
              )}
            </div>
          )}

          {/* ================= 4. KEUANGAN & KASBON ================= */}
          {activeTab === 'finance' && (
            <div className="space-y-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#141824]">Master Akun Pembayaran &amp; Saldo Real-Time</h3>
                    <p className="text-xs text-[#6E7891]">
                      Total seluruh saldo kas/bank/e-wallet:{' '}
                      <strong className="tabular-nums text-[#1F5E4B]">{formatRupiah(totalAllAccountsBalance)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccountModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Akun</span>
                  </button>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {accounts.map((acc) => (
                    <div key={acc.id} className="rounded-xl border border-[#CBD0DD] bg-white p-4">
                      <span className="inline-block rounded-md bg-[#F5F7FA] px-2 py-0.5 text-[10px] font-bold uppercase text-[#6E7891]">
                        {acc.type}
                      </span>
                      <p className="mt-2 font-bold text-[#141824]">{acc.name}</p>
                      {acc.account_number && <p className="text-xs text-[#6E7891]">{acc.account_number}</p>}
                      <p className="tabular-nums mt-2.5 text-xl font-bold text-[#1F5E4B]">{formatRupiah(acc.balance)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <h3 className="mb-3.5 font-bold text-[#141824]">Catat Kas Masuk / Keluar Manual</h3>
                  <form onSubmit={handleAddCashFlow} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCashFlowForm({ ...cashFlowForm, type: 'out', category: 'operational' })}
                        className={`rounded-lg border py-2 text-xs font-bold ${
                          cashFlowForm.type === 'out'
                            ? 'border-red-600 bg-red-50 text-red-700'
                            : 'border-[#CBD0DD]'
                        }`}
                      >
                        Kas Keluar (Biaya/Kulakan)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashFlowForm({ ...cashFlowForm, type: 'in', category: 'shift_adjustment' })}
                        className={`rounded-lg border py-2 text-xs font-bold ${
                          cashFlowForm.type === 'in'
                            ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                            : 'border-[#CBD0DD]'
                        }`}
                      >
                        Kas Masuk (Setor Modal)
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={cashFlowForm.payment_account_id}
                        onChange={(e) => setCashFlowForm({ ...cashFlowForm, payment_account_id: e.target.value })}
                        className="rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={cashFlowForm.category}
                        onChange={(e) => setCashFlowForm({ ...cashFlowForm, category: e.target.value })}
                        className="rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs"
                      >
                        <option value="operational">Biaya Operasional</option>
                        <option value="restock">Belanja Kulakan</option>
                        <option value="shift_adjustment">Setor / Tarik Modal</option>
                      </select>
                    </div>
                    <input
                      type="number"
                      min="1"
                      required
                      value={cashFlowForm.amount}
                      onChange={(e) => setCashFlowForm({ ...cashFlowForm, amount: e.target.value })}
                      placeholder="Nominal (Rp)"
                      className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2 text-sm font-semibold"
                    />
                    <input
                      type="text"
                      required
                      value={cashFlowForm.description}
                      onChange={(e) => setCashFlowForm({ ...cashFlowForm, description: e.target.value })}
                      placeholder="Keterangan (misal: Bayar listrik token / Kulakan beras)"
                      className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#1F5E4B] py-2.5 text-xs font-bold text-white"
                    >
                      Simpan Catatan Kas
                    </button>
                  </form>

                  <div className="mt-5 border-t border-[#E3E6ED] pt-4">
                    <h4 className="mb-2.5 text-xs font-bold uppercase text-[#6E7891]">Riwayat Arus Kas Terbaru</h4>
                    <div className="space-y-2.5">
                      {paginatedCashFlows.map((cf) => (
                        <div key={cf.id} className="flex items-center justify-between border-b border-[#E3E6ED] pb-2 text-xs">
                          <div className="flex items-center gap-2.5">
                            {cf.type === 'in' ? (
                              <ArrowDownLeft className="h-4 w-4 text-[#1F5E4B]" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4 text-red-600" />
                            )}
                            <div>
                              <p className="font-semibold text-[#141824]">{cf.description}</p>
                              <p className="text-[11px] text-[#6E7891]">
                                {cf.account_name} &bull; {formatDateTime(cf.created_at)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`tabular-nums font-bold ${
                              cf.type === 'in' ? 'text-[#1F5E4B]' : 'text-red-600'
                            }`}
                          >
                            {cf.type === 'in' ? '+' : '-'}
                            {formatRupiah(cf.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 overflow-hidden rounded-lg border border-[#E3E6ED]">
                      <Pagination
                        totalItems={cashFlows.length}
                        page={cfPage}
                        pageSize={8}
                        onPageChange={setCfPage}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                  <div className="mb-3.5 flex items-center justify-between">
                    <h3 className="font-bold text-[#141824]">Daftar Kasbon / Piutang Pelanggan</h3>
                    <select
                      value={kasbonFilter}
                      onChange={(e) => setKasbonFilter(e.target.value)}
                      className="rounded-lg border border-[#CBD0DD] px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="open">Belum Lunas</option>
                      <option value="paid">Sudah Lunas</option>
                      <option value="all">Semua</option>
                    </select>
                  </div>

                  <div className="space-y-2.5">
                    {kasbons.length === 0 ? (
                      <p className="py-12 text-center text-sm text-[#6E7891]">Tidak ada data kasbon.</p>
                    ) : (
                      paginatedKasbons.map((k) => (
                        <div key={k.id} className="rounded-lg border border-[#E3E6ED] bg-[#F5F7FA] p-3.5 text-sm">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-bold text-[#141824]">{k.customer_name || 'Tanpa Nama'}</p>
                              <p className="text-xs text-[#6E7891]">
                                {k.customer_phone} &bull; {k.invoice_number}
                              </p>
                              <p className="text-[11px] text-[#6E7891]">{formatDateTime(k.created_at)}</p>
                            </div>
                            <div className="text-right tabular-nums">
                              <p className="text-xs text-[#6E7891]">Total: {formatRupiah(k.total)}</p>
                              <p className="font-bold text-[#B45309]">Sisa: {formatRupiah(k.remaining)}</p>
                            </div>
                          </div>
                          {k.kasbon_status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayKasbonTarget(k);
                                setPayKasbonForm({
                                  payment_account_id: accounts[0]?.id ? String(accounts[0].id) : '',
                                  amount: String(k.remaining),
                                  notes: '',
                                });
                              }}
                              className="mt-3 w-full rounded-lg bg-[#1F5E4B] py-2 text-xs font-bold text-white"
                            >
                              Bayar / Cicil Kasbon
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-3 overflow-hidden rounded-lg border border-[#E3E6ED]">
                    <Pagination
                      totalItems={kasbons.length}
                      page={kasbonPage}
                      pageSize={8}
                      onPageChange={setKasbonPage}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 5. LAPORAN KOMPLIT ================= */}
          {activeTab === 'reports' && (
            <div className="space-y-5">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD0DD] bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => setReportStart(e.target.value)}
                    className="rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs font-semibold"
                  />
                  <span className="text-xs text-[#6E7891]">s/d</span>
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => setReportEnd(e.target.value)}
                    className="rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={loadReports}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Terapkan</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportReportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD0DD] bg-white px-3.5 py-2 text-xs font-bold hover:bg-[#F5F7FA]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD0DD] bg-white px-3.5 py-2 text-xs font-bold hover:bg-[#F5F7FA]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              <div className="no-print flex flex-wrap gap-1.5">
                {[
                  { id: 'profit', label: 'Omset & Laba Rugi' },
                  { id: 'stock', label: 'Laporan Stok' },
                  { id: 'assets', label: 'Aset Warung' },
                  { id: 'shifts', label: 'Shift / Tutup Kasir' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setReportSubTab(st.id)}
                    className={`rounded-lg border px-4 py-2 text-xs font-bold ${
                      reportSubTab === st.id
                        ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                        : 'border-[#CBD0DD] bg-white text-[#525B75]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="print-report-area space-y-5">
                {reportSubTab === 'profit' && profitReport && (
                  <div className="space-y-4">
                    <div className="grid gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-4">
                        <p className="text-xs text-[#6E7891]">Omset Kotor</p>
                        <p className="tabular-nums mt-1 text-lg font-bold">{formatRupiah(profitReport.summary.gross_revenue)}</p>
                      </div>
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-4">
                        <p className="text-xs text-[#6E7891]">Total HPP (Modal)</p>
                        <p className="tabular-nums mt-1 text-lg font-bold">{formatRupiah(profitReport.summary.total_hpp)}</p>
                      </div>
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-4">
                        <p className="text-xs text-[#6E7891]">Laba Kotor</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-[#1F5E4B]">
                          {formatRupiah(profitReport.summary.gross_profit)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-4">
                        <p className="text-xs text-[#6E7891]">Biaya Operasional</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-red-600">
                          {formatRupiah(profitReport.summary.operational_cost)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#1F5E4B] bg-[#1F5E4B]/5 p-4">
                        <p className="text-xs font-bold text-[#1F5E4B]">Laba Bersih</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-[#1F5E4B]">
                          {formatRupiah(profitReport.summary.net_profit)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                      <h3 className="mb-3 font-bold">Breakdown per Metode &amp; Akun Pembayaran</h3>
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E3E6ED] text-xs uppercase text-[#6E7891]">
                          <tr>
                            <th className="py-2.5">Akun / Metode</th>
                            <th className="py-2.5 text-right">Jumlah Transaksi</th>
                            <th className="py-2.5 text-right">Total Nominal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E6ED]">
                          {profitReport.breakdown.map((b, i) => (
                            <tr key={i}>
                              <td className="py-3 font-medium">
                                {b.account_name} <span className="text-xs text-[#6E7891]">({b.payment_method})</span>
                              </td>
                              <td className="py-3 text-right tabular-nums">{b.tx_count}</td>
                              <td className="py-3 text-right font-bold tabular-nums">{formatRupiah(b.total_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      totalItems={shiftsReport.length}
                      page={shiftsPage}
                      pageSize={10}
                      onPageChange={setShiftsPage}
                    />
                  </div>
                )}

                {reportSubTab === 'stock' && stockReport && (
                  <div className="space-y-5">
                    <div className="grid gap-5 lg:grid-cols-2">
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                        <h3 className="mb-3 font-bold text-[#1F5E4B]">Produk Terlaris (Fast Moving)</h3>
                        <div className="divide-y divide-[#E3E6ED] text-sm">
                          {stockReport.fast_moving.map((p) => (
                            <div key={p.id} className="flex justify-between py-2.5">
                              <span>{p.name}</span>
                              <span className="tabular-nums font-bold">
                                Terjual {formatQty(p.qty_sold)} {p.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                        <h3 className="mb-3 font-bold text-[#B45309]">Produk Kurang Laku (Slow Moving)</h3>
                        <div className="divide-y divide-[#E3E6ED] text-sm">
                          {stockReport.slow_moving.map((p) => (
                            <div key={p.id} className="flex justify-between py-2.5">
                              <span>{p.name}</span>
                              <span className="tabular-nums text-[#6E7891]">
                                Terjual {formatQty(p.qty_sold)} (Stok: {formatQty(p.stock)})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                      <h3 className="mb-3 font-bold">Riwayat Stok Masuk &amp; Keluar</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#E3E6ED] uppercase text-[#6E7891]">
                            <tr>
                              <th className="py-2.5">Waktu</th>
                              <th className="py-2.5">Produk</th>
                              <th className="py-2.5">Tipe</th>
                              <th className="py-2.5 text-right">Perubahan</th>
                              <th className="py-2.5 text-right">Stok Akhir</th>
                              <th className="py-2.5">Catatan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E3E6ED]">
                            {paginatedMovements.map((m) => (
                              <tr key={m.id}>
                                <td className="py-2.5">{formatDateTime(m.created_at)}</td>
                                <td className="py-2.5 font-semibold">{m.product_name}</td>
                                <td className="py-2.5 uppercase">{m.type}</td>
                                <td
                                  className={`py-2.5 text-right font-bold tabular-nums ${
                                    Number(m.qty_change) >= 0 ? 'text-[#1F5E4B]' : 'text-red-600'
                                  }`}
                                >
                                  {Number(m.qty_change) >= 0 ? '+' : ''}
                                  {formatQty(m.qty_change)}
                                </td>
                                <td className="py-2.5 text-right tabular-nums">{formatQty(m.stock_after)}</td>
                                <td className="py-2.5 text-[#6E7891]">{m.notes}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        totalItems={stockReport.movements.length}
                        page={stockMovPage}
                        pageSize={15}
                        onPageChange={setStockMovPage}
                      />
                    </div>
                  </div>
                )}

                {reportSubTab === 'assets' && assetsReport && (
                  <div className="rounded-xl border border-[#CBD0DD] bg-white p-6">
                    <h3 className="mb-4 text-lg font-bold">Laporan Kalkulasi Aset Warung</h3>
                    <div className="space-y-3 text-sm tabular-nums">
                      <div className="flex justify-between border-b border-[#E3E6ED] pb-2.5">
                        <span>Total Nilai Modal Stok di Rak (HPP)</span>
                        <span className="font-bold">{formatRupiah(assetsReport.inventory_cost_value)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E3E6ED] pb-2.5">
                        <span>Total Saldo Kas Tunai</span>
                        <span className="font-bold">{formatRupiah(assetsReport.cash_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E3E6ED] pb-2.5">
                        <span>Total Saldo Rekening Bank</span>
                        <span className="font-bold">{formatRupiah(assetsReport.bank_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E3E6ED] pb-2.5">
                        <span>Total Saldo Non-Bank (QRIS / E-Wallet)</span>
                        <span className="font-bold">{formatRupiah(assetsReport.non_bank_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E3E6ED] pb-2.5">
                        <span>Total Piutang Kasbon Pelanggan</span>
                        <span className="font-bold">{formatRupiah(assetsReport.kasbon_receivable)}</span>
                      </div>
                      <div className="flex justify-between pt-2 text-lg font-bold text-[#1F5E4B]">
                        <span>TOTAL KEKAYAAN / ASET WARUNG</span>
                        <span>{formatRupiah(assetsReport.total_assets)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {reportSubTab === 'shifts' && (
                  <div className="rounded-xl border border-[#CBD0DD] bg-white p-5">
                    <h3 className="mb-3 font-bold">Riwayat Shift / Tutup Kasir</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E3E6ED] uppercase text-[#6E7891]">
                          <tr>
                            <th className="py-2.5">Kasir</th>
                            <th className="py-2.5">Buka</th>
                            <th className="py-2.5">Tutup</th>
                            <th className="py-2.5 text-right">Modal Awal</th>
                            <th className="py-2.5 text-right">Uang Sistem</th>
                            <th className="py-2.5 text-right">Uang Fisik</th>
                            <th className="py-2.5 text-right">Selisih</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E6ED]">
                          {paginatedShifts.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2.5 font-semibold">{s.user_name}</td>
                              <td className="py-2.5">{formatDateTime(s.opened_at)}</td>
                              <td className="py-2.5">{s.closed_at ? formatDateTime(s.closed_at) : 'Aktif'}</td>
                              <td className="py-2.5 text-right tabular-nums">{formatRupiah(s.opening_cash)}</td>
                              <td className="py-2.5 text-right tabular-nums">{formatRupiah(s.expected_cash)}</td>
                              <td className="py-2.5 text-right tabular-nums">
                                {s.actual_cash !== null ? formatRupiah(s.actual_cash) : '-'}
                              </td>
                              <td
                                className={`py-2.5 text-right font-bold tabular-nums ${
                                  Number(s.difference) < 0 ? 'text-red-600' : 'text-[#1F5E4B]'
                                }`}
                              >
                                {s.difference !== null ? formatRupiah(s.difference) : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      totalItems={shiftsReport.length}
                      page={shiftsPage}
                      pageSize={10}
                      onPageChange={setShiftsPage}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 6. PENGATURAN (TERPISAH DALAM 3 SUB-MENU RAPI) ================= */}
          {activeTab === 'settings' && storeSettings && (
            <div className="space-y-6">
              {/* Sub-Menu Tabs Bar */}
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-xl border border-[#CBD0DD] bg-white p-2">
                {SETTINGS_SUB_MENUS.map((sub) => {
                  const SubIcon = sub.icon;
                  const active = activeSettingsSub === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSettingsSub(sub.id)}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#1F5E4B] text-white'
                          : 'bg-[#F5F7FA] text-[#525B75] hover:text-[#141824]'
                      }`}
                    >
                      <SubIcon className="h-4 w-4" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* SUB-MENU 1: PROFIL & BRANDING */}
              {activeSettingsSub === 'store' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveSettings}
                    className="space-y-4 rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-7"
                  >
                    <div className="flex items-center gap-2 border-b border-[#E3E6ED] pb-3">
                      <Store className="h-4 w-4 text-[#1F5E4B]" />
                      <h3 className="text-base font-bold">Profil Warung &amp; Frontstore</h3>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3.5">
                        <div>
                          <p className="text-xs font-bold text-[#141824]">Aktifkan Frontstore</p>
                          <p className="text-[11px] text-[#6E7891]">Tampilkan toko online di /</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={storeSettings.frontstore_enabled}
                          onChange={(e) => setStoreSettings({ ...storeSettings, frontstore_enabled: e.target.checked })}
                          className="h-5 w-5 accent-[#1F5E4B]"
                        />
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3.5">
                        <div>
                          <p className="text-xs font-bold text-[#141824]">Status Warung Buka</p>
                          <p className="text-[11px] text-[#6E7891]">Terima pesanan online</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={storeSettings.is_open}
                          onChange={(e) => setStoreSettings({ ...storeSettings, is_open: e.target.checked })}
                          className="h-5 w-5 accent-[#1F5E4B]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold">Nama Warung</label>
                      <input
                        type="text"
                        required
                        value={storeSettings.store_name}
                        onChange={(e) => setStoreSettings({ ...storeSettings, store_name: e.target.value })}
                        className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold">Alamat Warung</label>
                      <textarea
                        rows={2}
                        value={storeSettings.store_address || ''}
                        onChange={(e) => setStoreSettings({ ...storeSettings, store_address: e.target.value })}
                        className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold">No. WhatsApp Warung</label>
                        <input
                          type="text"
                          value={storeSettings.whatsapp_number || ''}
                          onChange={(e) => setStoreSettings({ ...storeSettings, whatsapp_number: e.target.value })}
                          placeholder="6281234567890"
                          className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold">Ongkir Antar Lokal (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          value={storeSettings.delivery_fee}
                          onChange={(e) => setStoreSettings({ ...storeSettings, delivery_fee: e.target.value })}
                          className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold">Jam Operasional</label>
                      <input
                        type="text"
                        value={storeSettings.open_hours || ''}
                        onChange={(e) => setStoreSettings({ ...storeSettings, open_hours: e.target.value })}
                        className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div className="space-y-3 rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6E7891]">
                        Teks Banner Hero Frontstore
                      </p>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Badge Promo / Tagline Atas</label>
                        <input
                          type="text"
                          value={storeSettings.hero_badge || ''}
                          onChange={(e) => setStoreSettings({ ...storeSettings, hero_badge: e.target.value })}
                          placeholder="Belanja Harian Cepat & Terpercaya"
                          className="w-full rounded-lg border border-[#CBD0DD] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Judul Utama Hero</label>
                        <input
                          type="text"
                          value={storeSettings.hero_title || ''}
                          onChange={(e) => setStoreSettings({ ...storeSettings, hero_title: e.target.value })}
                          placeholder="Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar."
                          className="w-full rounded-lg border border-[#CBD0DD] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Deskripsi Hero</label>
                        <textarea
                          rows={2}
                          value={storeSettings.hero_subtitle || ''}
                          onChange={(e) => setStoreSettings({ ...storeSettings, hero_subtitle: e.target.value })}
                          placeholder="Pesan langsung dari katalog toko kami tanpa antre..."
                          className="w-full rounded-lg border border-[#CBD0DD] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                      Simpan Profil Warung
                    </button>
                  </form>

                  <form
                    onSubmit={handleUploadBranding}
                    className="space-y-4 rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-5"
                  >
                    <div className="flex items-center gap-2 border-b border-[#E3E6ED] pb-3">
                      <ImageIcon className="h-4 w-4 text-[#1F5E4B]" />
                      <h3 className="text-base font-bold">Logo Toko &amp; Favicon Browser</h3>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-4">
                        <p className="text-xs font-bold text-[#141824]">Logo Warung</p>
                        <p className="mb-2.5 text-[11px] text-[#6E7891]">Tampil di Frontstore, Header Admin, POS, &amp; Struk Nota</p>
                        {storeSettings.logo_url && (
                          <img
                            src={storeSettings.logo_url}
                            alt="Logo Warung"
                            className="mb-2.5 h-16 w-16 rounded-xl border border-[#CBD0DD] bg-white object-contain p-1"
                          />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setBrandingFiles({ ...brandingFiles, logo: e.target.files?.[0] || null })}
                          className="w-full text-[11px]"
                        />
                      </div>

                      <div className="rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-4">
                        <p className="text-xs font-bold text-[#141824]">Favicon Tab Browser</p>
                        <p className="mb-2.5 text-[11px] text-[#6E7891]">Ikon kecil di tab browser (PNG/SVG/ICO)</p>
                        {storeSettings.favicon_url && (
                          <img
                            src={storeSettings.favicon_url}
                            alt="Favicon"
                            className="mb-2.5 h-16 w-16 rounded-xl border border-[#CBD0DD] bg-white object-contain p-2"
                          />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setBrandingFiles({ ...brandingFiles, favicon: e.target.files?.[0] || null })}
                          className="w-full text-[11px]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={uploadingBranding}
                      className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white hover:bg-[#184A3B] disabled:opacity-50"
                    >
                      {uploadingBranding ? 'Mengunggah...' : 'Simpan Logo & Favicon'}
                    </button>
                  </form>
                </div>
              )}

              {/* SUB-MENU 2: PRINT & NOTA STRUK */}
              {activeSettingsSub === 'receipt' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveSettings}
                    className="space-y-4 rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-7"
                  >
                    <div className="flex items-center gap-2 border-b border-[#E3E6ED] pb-3">
                      <Printer className="h-4 w-4 text-[#1F5E4B]" />
                      <h3 className="text-base font-bold">Pengaturan Print &amp; Nota Struk</h3>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold">Ukuran Kertas Thermal</label>
                        <select
                          value={storeSettings.receipt_paper_size || '58mm'}
                          onChange={(e) => setStoreSettings({ ...storeSettings, receipt_paper_size: e.target.value })}
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm font-semibold"
                        >
                          <option value="58mm">58mm (Bluetooth / Kecil)</option>
                          <option value="80mm">80mm (Printer Kasir Meja)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold">Teks Sub-Header Nota</label>
                        <input
                          type="text"
                          value={storeSettings.receipt_header || ''}
                          onChange={(e) => setStoreSettings({ ...storeSettings, receipt_header: e.target.value })}
                          placeholder="Misal: Harga Pas, Kualitas Terjaga"
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold">Footer / Pesan Kaki Nota</label>
                      <textarea
                        rows={3}
                        value={storeSettings.receipt_footer || ''}
                        onChange={(e) => setStoreSettings({ ...storeSettings, receipt_footer: e.target.value })}
                        placeholder="Terima kasih telah berbelanja!"
                        className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex items-center justify-between rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3.5 text-xs font-bold">
                        <span>Tampilkan Logo di Struk</span>
                        <input
                          type="checkbox"
                          checked={Boolean(storeSettings.receipt_show_logo)}
                          onChange={(e) => setStoreSettings({ ...storeSettings, receipt_show_logo: e.target.checked })}
                          className="h-4 w-4 accent-[#1F5E4B]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3.5 text-xs font-bold">
                        <span>Auto-Print saat Bayar POS</span>
                        <input
                          type="checkbox"
                          checked={Boolean(storeSettings.receipt_auto_print)}
                          onChange={(e) => setStoreSettings({ ...storeSettings, receipt_auto_print: e.target.checked })}
                          className="h-4 w-4 accent-[#1F5E4B]"
                        />
                      </label>
                    </div>

                    <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                      Simpan Pengaturan Print &amp; Nota
                    </button>
                  </form>

                  {/* Live Preview Struk */}
                  <div className="rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-5">
                    <div className="mb-4 flex items-center justify-between border-b border-[#E3E6ED] pb-3">
                      <h3 className="text-sm font-bold text-[#141824]">Live Preview Nota</h3>
                      <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-bold text-[#6E7891]">
                        {storeSettings.receipt_paper_size || '58mm'}
                      </span>
                    </div>

                    <div
                      style={{ maxWidth: storeSettings.receipt_paper_size === '80mm' ? '302px' : '220px' }}
                      className="mx-auto rounded-lg border border-dashed border-[#CBD0DD] bg-[#FAF8F5] p-4 font-mono text-[11px] text-[#1C1917]"
                    >
                      <div className="text-center">
                        {storeSettings.receipt_show_logo && storeSettings.logo_url && (
                          <img
                            src={storeSettings.logo_url}
                            alt="Logo"
                            className="mx-auto mb-1.5 h-9 w-9 rounded object-contain grayscale"
                          />
                        )}
                        <div className="text-xs font-bold uppercase">{storeSettings.store_name}</div>
                        {storeSettings.receipt_header && (
                          <div className="mt-0.5 text-[10px] font-semibold">{storeSettings.receipt_header}</div>
                        )}
                        {storeSettings.store_address && (
                          <div className="mt-0.5 text-[10px] text-[#525B75]">{storeSettings.store_address}</div>
                        )}
                      </div>
                      <div className="my-2 border-t border-dashed border-[#A8A29E]" />
                      <div className="flex justify-between">
                        <span>No: POS-261208-001</span>
                        <span>Kasir</span>
                      </div>
                      <div className="my-2 border-t border-dashed border-[#A8A29E]" />
                      <div className="space-y-1">
                        <div>
                          <div>Beras Pandan Wangi 1kg</div>
                          <div className="flex justify-between tabular-nums">
                            <span>1 x 15.500</span>
                            <span>15.500</span>
                          </div>
                        </div>
                        <div>
                          <div>Minyak Goreng 1L</div>
                          <div className="flex justify-between tabular-nums">
                            <span>2 x 18.000</span>
                            <span>36.000</span>
                          </div>
                        </div>
                      </div>
                      <div className="my-2 border-t border-dashed border-[#A8A29E]" />
                      <div className="flex justify-between font-bold tabular-nums">
                        <span>TOTAL</span>
                        <span>Rp 51.500</span>
                      </div>
                      <div className="my-2 border-t border-dashed border-[#A8A29E]" />
                      <div className="whitespace-pre-line text-center text-[10px]">
                        {storeSettings.receipt_footer || 'Terima kasih telah berbelanja!'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-MENU 3: AKUN & HAK AKSES */}
              {activeSettingsSub === 'users' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleAddUser}
                    className="space-y-3 rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-5"
                  >
                    <div className="flex items-center gap-2 border-b border-[#E3E6ED] pb-3">
                      <Plus className="h-4 w-4 text-[#1F5E4B]" />
                      <h3 className="text-base font-bold">Tambah Akun Pengguna</h3>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Nama Lengkap *</label>
                        <input
                          type="text"
                          required
                          value={newUserForm.name}
                          onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                          placeholder="Contoh: Budi"
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Username *</label>
                        <input
                          type="text"
                          required
                          value={newUserForm.username}
                          onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                          placeholder="budi_kasir"
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Password *</label>
                        <input
                          type="password"
                          required
                          value={newUserForm.password}
                          onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                          placeholder="Minimal 6 karakter"
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Role</label>
                        <select
                          value={newUserForm.role}
                          onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                          className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-xs font-semibold"
                        >
                          <option value="kasir">Kasir (Akses Terpilih)</option>
                          <option value="admin">Admin (Akses Penuh)</option>
                        </select>
                      </div>
                    </div>

                    {newUserForm.role === 'kasir' && (
                      <div className="rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3">
                        <p className="mb-2 text-xs font-bold text-[#525B75]">Izin Menu untuk Kasir:</p>
                        <div className="grid grid-cols-2 gap-2">
                          {PERMISSION_OPTIONS.map((perm) => {
                            const checked = newUserForm.permissions.includes(perm.id);
                            return (
                              <label key={perm.id} className="flex items-center gap-2 text-xs font-medium">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...newUserForm.permissions, perm.id]
                                      : newUserForm.permissions.filter((p) => p !== perm.id);
                                    setNewUserForm({ ...newUserForm, permissions: next });
                                  }}
                                  className="h-4 w-4 accent-[#1F5E4B]"
                                />
                                <span>{perm.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-2.5 text-xs font-bold text-white">
                      Tambah Pengguna
                    </button>
                  </form>

                  <div className="rounded-xl border border-[#CBD0DD] bg-white p-6 lg:col-span-7">
                    <div className="mb-3 flex items-center gap-2 border-b border-[#E3E6ED] pb-3">
                      <Shield className="h-4 w-4 text-[#1F5E4B]" />
                      <h3 className="text-base font-bold">Daftar Akun, Role &amp; Hak Akses Menu</h3>
                    </div>

                    <div className="divide-y divide-[#E3E6ED]">
                      {usersList.map((u) => (
                        <div key={u.id} className="py-3.5 text-sm">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-[#141824]">{u.name}</p>
                                <span
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    u.role === 'admin'
                                      ? 'bg-[#1F5E4B]/10 text-[#1F5E4B]'
                                      : 'bg-amber-50 text-[#B45309]'
                                  }`}
                                >
                                  {u.role}
                                </span>
                              </div>
                              <p className="text-xs text-[#6E7891]">@{u.username}</p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {u.id !== user?.id && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingUserPerms({
                                        id: u.id,
                                        name: u.name,
                                        role: u.role,
                                        permissions: Array.isArray(u.permissions) ? u.permissions : ['pos'],
                                      })
                                    }
                                    className="rounded-lg border border-[#CBD0DD] px-3 py-1.5 text-xs font-semibold hover:bg-[#F5F7FA]"
                                  >
                                    Ubah Akses
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.id)}
                                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {(u.role === 'admin'
                              ? ['Akses Penuh Semua Menu']
                              : (u.permissions || []).map(
                                  (pid) => PERMISSION_OPTIONS.find((o) => o.id === pid)?.label || pid
                                )
                            ).map((label, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-[#E3E6ED] bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-medium text-[#525B75]"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 overflow-hidden rounded-lg border border-[#E3E6ED]">
                      <Pagination
                        totalItems={cashFlows.length}
                        page={cfPage}
                        pageSize={8}
                        onPageChange={setCfPage}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Modal Ubah Role & Hak Akses Pengguna */}
          {editingUserPerms && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
              <div className="w-full max-w-md rounded-2xl border border-[#CBD0DD] bg-white p-6 shadow-xl">
                <div className="mb-3 flex items-center justify-between border-b border-[#E3E6ED] pb-2">
                  <h3 className="text-base font-bold">Hak Akses: {editingUserPerms.name}</h3>
                  <button type="button" onClick={() => setEditingUserPerms(null)} className="p-1 text-[#6E7891]">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={handleUpdateUserPerms} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Role</label>
                    <select
                      value={editingUserPerms.role}
                      onChange={(e) => setEditingUserPerms({ ...editingUserPerms, role: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm font-semibold"
                    >
                      <option value="kasir">Kasir (Akses Menu Terpilih)</option>
                      <option value="admin">Admin (Akses Penuh)</option>
                    </select>
                  </div>

                  {editingUserPerms.role === 'kasir' && (
                    <div className="rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3">
                      <p className="mb-2 text-xs font-bold text-[#525B75]">Pilih Menu yang Diizinkan:</p>
                      <div className="grid grid-cols-2 gap-2">
                        {PERMISSION_OPTIONS.map((perm) => {
                          const checked = editingUserPerms.permissions.includes(perm.id);
                          return (
                            <label key={perm.id} className="flex items-center gap-2 text-xs font-medium">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...editingUserPerms.permissions, perm.id]
                                    : editingUserPerms.permissions.filter((p) => p !== perm.id);
                                  setEditingUserPerms({ ...editingUserPerms, permissions: next });
                                }}
                                className="h-4 w-4 accent-[#1F5E4B]"
                              />
                              <span>{perm.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-2.5 text-sm font-bold text-white">
                    Simpan Hak Akses
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modal Tambah / Edit Produk */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#CBD0DD] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E3E6ED] pb-3">
              <h3 className="text-base font-bold">{editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}</h3>
              <button type="button" onClick={() => setProductModalOpen(false)} className="p-1 text-[#6E7891]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nama Produk *</label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kategori</label>
                  <select
                    value={productForm.category_id}
                    onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  >
                    <option value="">Tanpa Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">SKU / Barcode</label>
                  <input
                    type="text"
                    value={productForm.sku_barcode}
                    onChange={(e) => setProductForm({ ...productForm, sku_barcode: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Satuan</label>
                  <input
                    type="text"
                    value={productForm.unit}
                    onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                    placeholder="pcs/kg/botol"
                    className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Harga Modal (HPP)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.cost_price}
                    onChange={(e) => setProductForm({ ...productForm, cost_price: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Harga Jual</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.sell_price}
                    onChange={(e) => setProductForm({ ...productForm, sell_price: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Stok Awal</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={productForm.stock}
                      onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                      className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-semibold">Min. Stok</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.min_stock}
                    onChange={(e) => setProductForm({ ...productForm, min_stock: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tgl Kedaluwarsa</label>
                  <input
                    type="date"
                    value={productForm.expiry_date}
                    onChange={(e) => setProductForm({ ...productForm, expiry_date: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Foto Produk (Opsional, maks 3MB)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProductForm({ ...productForm, imageFile: e.target.files?.[0] || null })}
                  className="w-full text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={productForm.is_active}
                  onChange={(e) => setProductForm({ ...productForm, is_active: e.target.checked })}
                  className="h-4 w-4 accent-[#1F5E4B]"
                />
                <span>Produk Aktif (Tampil di Kasir &amp; Frontstore)</span>
              </label>

              <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Produk
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Stock Opname / Penyesuaian Stok */}
      {adjustModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#CBD0DD] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E3E6ED] pb-2">
              <h3 className="text-base font-bold">Penyesuaian Stok: {adjustModalProduct.name}</h3>
              <button type="button" onClick={() => setAdjustModalProduct(null)} className="p-1 text-[#6E7891]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#6E7891]">
              Stok saat ini: <strong>{formatQty(adjustModalProduct.stock)} {adjustModalProduct.unit}</strong>
            </p>
            <form onSubmit={handleAdjustStock} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Penyesuaian</label>
                <select
                  value={adjustForm.type}
                  onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm"
                >
                  <option value="in">Kulakan / Stok Masuk (+)</option>
                  <option value="opname_adjustment">Stock Opname (Set Stok Fisik Baru)</option>
                  <option value="damaged">Barang Rusak / Hilang (-)</option>
                  <option value="expired">Barang Kedaluwarsa (-)</option>
                </select>
              </div>
              {adjustForm.type === 'opname_adjustment' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Jumlah Stok Fisik Sebenarnya</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={adjustForm.new_stock}
                    onChange={(e) => setAdjustForm({ ...adjustForm, new_stock: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Jumlah ({adjustModalProduct.unit})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={adjustForm.qty_change}
                    onChange={(e) => setAdjustForm({ ...adjustForm, qty_change: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
              )}

              {adjustForm.type === 'in' && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E3E6ED] bg-[#F5F7FA] p-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Biaya Kulakan (Opsional)</label>
                    <input
                      type="number"
                      min="0"
                      value={adjustForm.restock_cost}
                      onChange={(e) => setAdjustForm({ ...adjustForm, restock_cost: e.target.value })}
                      placeholder="Rp 0"
                      className="tabular-nums w-full rounded-lg border border-[#CBD0DD] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Potong Saldo Akun</label>
                    <select
                      value={adjustForm.payment_account_id}
                      onChange={(e) => setAdjustForm({ ...adjustForm, payment_account_id: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD0DD] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">Catatan</label>
                <input
                  type="text"
                  value={adjustForm.notes}
                  onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                  placeholder="Keterangan penyesuaian..."
                  className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Penyesuaian Stok
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Akun Pembayaran */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#CBD0DD] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E3E6ED] pb-2">
              <h3 className="text-base font-bold">Tambah Akun Pembayaran</h3>
              <button type="button" onClick={() => setAccountModalOpen(false)} className="p-1 text-[#6E7891]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddAccount} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nama Akun *</label>
                <input
                  type="text"
                  required
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  placeholder="Misal: Bank Mandiri / OVO"
                  className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Akun</label>
                <select
                  value={accountForm.type}
                  onChange={(e) => setAccountForm({ ...accountForm, type: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm"
                >
                  <option value="cash">Tunai (Cash)</option>
                  <option value="bank">Transfer Bank</option>
                  <option value="non_bank">Non-Bank (QRIS / E-Wallet)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nomor Rekening / ID (Opsional)</label>
                <input
                  type="text"
                  value={accountForm.account_number}
                  onChange={(e) => setAccountForm({ ...accountForm, account_number: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Saldo Awal (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={accountForm.balance}
                  onChange={(e) => setAccountForm({ ...accountForm, balance: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Akun
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bayar / Cicil Kasbon */}
      {payKasbonTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#CBD0DD] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E3E6ED] pb-2">
              <h3 className="text-base font-bold">Bayar Kasbon: {payKasbonTarget.customer_name}</h3>
              <button type="button" onClick={() => setPayKasbonTarget(null)} className="p-1 text-[#6E7891]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#6E7891]">
              Sisa hutang: <strong className="text-[#B45309]">{formatRupiah(payKasbonTarget.remaining)}</strong>
            </p>
            <form onSubmit={handlePayKasbon} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Masuk ke Akun Pembayaran</label>
                <select
                  value={payKasbonForm.payment_account_id}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, payment_account_id: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3 py-2.5 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nominal Bayar / Cicil (Rp)</label>
                <input
                  type="number"
                  min="1"
                  max={payKasbonTarget.remaining}
                  required
                  value={payKasbonForm.amount}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, amount: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={payKasbonForm.notes}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD0DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Catat Pembayaran Kasbon
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
