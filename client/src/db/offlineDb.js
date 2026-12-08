import Dexie from 'dexie';

export const offlineDb = new Dexie('WarungKuOfflineDB');

offlineDb.version(1).stores({
  local_products: 'id, sku_barcode, category_id, name, is_active',
  local_accounts: 'id, type, name, is_active',
  local_categories: 'id, name, slug',
  sync_queue: 'client_uuid, created_at',
});

/**
 * Menyimpan salinan katalog produk terbaru ke IndexedDB.
 */
export async function saveLocalProducts(products) {
  await offlineDb.transaction('rw', offlineDb.local_products, async () => {
    await offlineDb.local_products.clear();
    if (products && products.length > 0) {
      await offlineDb.local_products.bulkPut(products);
    }
  });
}

/**
 * Menyimpan salinan akun pembayaran ke IndexedDB.
 */
export async function saveLocalAccounts(accounts) {
  await offlineDb.transaction('rw', offlineDb.local_accounts, async () => {
    await offlineDb.local_accounts.clear();
    if (accounts && accounts.length > 0) {
      await offlineDb.local_accounts.bulkPut(accounts);
    }
  });
}

/**
 * Menyimpan salinan kategori ke IndexedDB.
 */
export async function saveLocalCategories(categories) {
  await offlineDb.transaction('rw', offlineDb.local_categories, async () => {
    await offlineDb.local_categories.clear();
    if (categories && categories.length > 0) {
      await offlineDb.local_categories.bulkPut(categories);
    }
  });
}

/**
 * Mengurangi stok produk di IndexedDB secara lokal saat transaksi offline.
 */
export async function decrementLocalProductStock(items) {
  await offlineDb.transaction('rw', offlineDb.local_products, async () => {
    for (const item of items) {
      const prod = await offlineDb.local_products.get(item.product_id);
      if (prod) {
        const nextStock = Math.max(0, Number(prod.stock) - Number(item.qty));
        await offlineDb.local_products.update(item.product_id, { stock: nextStock });
      }
    }
  });
}
