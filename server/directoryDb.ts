import { getPool } from './db/pool';

export type StoreRecord = {
  id: string;
  storeCode: string;
  storeName: string;
  paymentBookTab: string | null;
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
  country: string;
  telephone: string;
  email: string;
  managerName: string;
  managerEmail: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
};

export type SupplierRecord = {
  id: string;
  supplierCode: string;
  supplierName: string;
  contactName: string;
  email: string;
  claimEmail: string;
  accountsEmail: string;
  phone: string;
  address: string;
  paymentTerms: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

function storeFromDb(row: Record<string, unknown>): StoreRecord {
  return {
    id: String(row.id),
    storeCode: String(row.store_code || ''),
    storeName: String(row.store_name || ''),
    paymentBookTab: row.payment_book_tab ? String(row.payment_book_tab) : null,
    companyName: String(row.company_name || ''),
    addressLine1: String(row.address_line1 || ''),
    addressLine2: String(row.address_line2 || ''),
    city: String(row.city || ''),
    postcode: String(row.postcode || ''),
    country: String(row.country || 'United Kingdom'),
    telephone: String(row.telephone || ''),
    email: String(row.email || ''),
    managerName: String(row.manager_name || ''),
    managerEmail: String(row.manager_email || ''),
    status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
    updatedAt: row.updated_at ? String(row.updated_at) : new Date().toISOString(),
  };
}

function supplierFromDb(row: Record<string, unknown>): SupplierRecord {
  return {
    id: String(row.id),
    supplierCode: String(row.supplier_code || ''),
    supplierName: String(row.supplier_name || ''),
    contactName: String(row.contact_name || ''),
    email: String(row.email || ''),
    claimEmail: String(row.claim_email || ''),
    accountsEmail: String(row.accounts_email || ''),
    phone: String(row.phone || ''),
    address: String(row.address || ''),
    paymentTerms: String(row.payment_terms || ''),
    notes: String(row.notes || ''),
    active: row.active !== false,
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
    updatedAt: row.updated_at ? String(row.updated_at) : new Date().toISOString(),
  };
}

export async function listStores(): Promise<StoreRecord[]> {
  const result = await getPool().query('SELECT * FROM stores ORDER BY store_name');
  return result.rows.map(storeFromDb);
}

export async function createStore(body: Record<string, unknown>): Promise<StoreRecord> {
  const code = String(body.storeCode || '').trim().toUpperCase();
  const name = String(body.storeName || '').trim();
  if (!code || !name) throw new Error('Store code and name are required.');
  const result = await getPool().query(
    `INSERT INTO stores (
      store_code, store_name, payment_book_tab, company_name, address_line1, address_line2,
      city, postcode, country, telephone, email, manager_name, manager_email, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    RETURNING *`,
    [
      code,
      name,
      String(body.paymentBookTab || '').trim() || null,
      String(body.companyName || 'Mieszko Retail Ltd'),
      String(body.addressLine1 || ''),
      String(body.addressLine2 || ''),
      String(body.city || ''),
      String(body.postcode || ''),
      String(body.country || 'United Kingdom'),
      String(body.telephone || ''),
      String(body.email || ''),
      String(body.managerName || ''),
      String(body.managerEmail || ''),
      body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    ]
  );
  return storeFromDb(result.rows[0]);
}

export async function updateStore(id: string, body: Record<string, unknown>): Promise<StoreRecord> {
  const result = await getPool().query(
    `UPDATE stores SET
      store_code = COALESCE(NULLIF($2,''), store_code),
      store_name = COALESCE(NULLIF($3,''), store_name),
      payment_book_tab = $4,
      company_name = $5,
      address_line1 = $6,
      address_line2 = $7,
      city = $8,
      postcode = $9,
      country = $10,
      telephone = $11,
      email = $12,
      manager_name = $13,
      manager_email = $14,
      status = $15,
      updated_at = NOW()
    WHERE id = $1
    RETURNING *`,
    [
      id,
      String(body.storeCode || '').trim().toUpperCase(),
      String(body.storeName || '').trim(),
      String(body.paymentBookTab || '').trim() || null,
      String(body.companyName || ''),
      String(body.addressLine1 || ''),
      String(body.addressLine2 || ''),
      String(body.city || ''),
      String(body.postcode || ''),
      String(body.country || 'United Kingdom'),
      String(body.telephone || ''),
      String(body.email || ''),
      String(body.managerName || ''),
      String(body.managerEmail || ''),
      body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    ]
  );
  if (!result.rows[0]) throw new Error('Store not found.');
  return storeFromDb(result.rows[0]);
}

export async function listSuppliers(): Promise<SupplierRecord[]> {
  const result = await getPool().query('SELECT * FROM suppliers ORDER BY supplier_name');
  return result.rows.map(supplierFromDb);
}

export async function createSupplier(body: Record<string, unknown>): Promise<SupplierRecord> {
  const code = String(body.supplierCode || '').trim().toUpperCase();
  const name = String(body.supplierName || '').trim();
  if (!code || !name) throw new Error('Supplier code and name are required.');
  const result = await getPool().query(
    `INSERT INTO suppliers (
      supplier_code, supplier_name, contact_name, email, claim_email, accounts_email,
      phone, address, payment_terms, notes, active
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    RETURNING *`,
    [
      code,
      name,
      String(body.contactName || ''),
      String(body.email || ''),
      String(body.claimEmail || body.email || ''),
      String(body.accountsEmail || ''),
      String(body.phone || ''),
      String(body.address || ''),
      String(body.paymentTerms || ''),
      String(body.notes || ''),
      body.active !== false,
    ]
  );
  return supplierFromDb(result.rows[0]);
}

export async function updateSupplier(id: string, body: Record<string, unknown>): Promise<SupplierRecord> {
  const result = await getPool().query(
    `UPDATE suppliers SET
      supplier_code = COALESCE(NULLIF($2,''), supplier_code),
      supplier_name = COALESCE(NULLIF($3,''), supplier_name),
      contact_name = $4,
      email = $5,
      claim_email = $6,
      accounts_email = $7,
      phone = $8,
      address = $9,
      payment_terms = $10,
      notes = $11,
      active = $12,
      updated_at = NOW()
    WHERE id = $1
    RETURNING *`,
    [
      id,
      String(body.supplierCode || '').trim().toUpperCase(),
      String(body.supplierName || '').trim(),
      String(body.contactName || ''),
      String(body.email || ''),
      String(body.claimEmail || ''),
      String(body.accountsEmail || ''),
      String(body.phone || ''),
      String(body.address || ''),
      String(body.paymentTerms || ''),
      String(body.notes || ''),
      body.active !== false,
    ]
  );
  if (!result.rows[0]) throw new Error('Supplier not found.');
  return supplierFromDb(result.rows[0]);
}

export async function deleteSupplier(id: string): Promise<void> {
  const result = await getPool().query('DELETE FROM suppliers WHERE id = $1', [id]);
  if (!result.rowCount) throw new Error('Supplier not found.');
}

export async function paymentBookSupplierNames(): Promise<string[]> {
  const names = new Set<string>();
  try {
    const result = await getPool().query(
      `SELECT DISTINCT trim(supplier) AS name
       FROM payment_book_source
       WHERE source_active = TRUE AND coalesce(trim(supplier), '') <> ''
       ORDER BY 1`
    );
    for (const row of result.rows) names.add(String(row.name));
  } catch {
    /* table may not exist */
  }
  return [...names];
}

function isRealSupplierName(name: string): boolean {
  const n = name.trim();
  if (n.length < 2) return false;
  if (/^[0-9]+$/.test(n)) return false;
  if (/^[.\-_,;:]+$/.test(n)) return false;
  return true;
}

export async function replaceSuppliersFromNames(names: string[]): Promise<{ deleted: number; inserted: number }> {
  const pool = getPool();
  const deleted = await pool.query('SELECT count(*)::int AS n FROM suppliers');
  await pool.query('DELETE FROM suppliers');
  const uniqueMap = new Map<string, string>();
  for (const raw of names) {
    const name = raw.trim();
    if (!isRealSupplierName(name)) continue;
    const key = name.toLowerCase();
    if (!uniqueMap.has(key)) uniqueMap.set(key, name);
  }
  const unique = [...uniqueMap.values()].sort((a, b) => a.localeCompare(b));
  let inserted = 0;
  for (const name of unique) {
    inserted += 1;
    const code = `SUP-${String(inserted).padStart(4, '0')}`;
    await pool.query(
      `INSERT INTO suppliers (supplier_code, supplier_name, active) VALUES ($1, $2, TRUE)`,
      [code, name]
    );
  }
  return { deleted: Number(deleted.rows[0]?.n || 0), inserted };
}
