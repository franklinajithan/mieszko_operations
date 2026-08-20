import dotenv from 'dotenv';
import { migrateDb } from '../server/db/migrate';
import { paymentBookSupplierNames, replaceSuppliersFromNames, listSuppliers } from '../server/directoryDb';
import { getCachedPaymentBook } from '../server/paymentBookSync';

dotenv.config();

async function main() {
  await migrateDb();
  const fromDb = await paymentBookSupplierNames();
  const fromCache = (getCachedPaymentBook().rows || []).map((r) => (r.supplierName || '').trim()).filter(Boolean);
  const names = [...new Set([...fromDb, ...fromCache])];
  if (!names.length) {
    throw new Error('No Payment Book suppliers found. Sync Payment Book first.');
  }
  const result = await replaceSuppliersFromNames(names);
  const suppliers = await listSuppliers();
  console.log(JSON.stringify({ ...result, total: suppliers.length, sample: suppliers.slice(0, 8).map((s) => s.supplierName) }, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
