import fs from 'fs';
import dotenv from 'dotenv';
import {
  getConfiguredServiceAccountEmail,
  getCredentialFilePath,
  getSpreadsheetId,
  getSpreadsheetTitle,
  listSheetTitles,
  readSheetValues,
} from '../server/googleSheetsService';
import { configuredStoreTabs, getPaymentBookForStore } from '../server/paymentBookReader';

dotenv.config();

function isNotFound(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const anyErr = err as { code?: number | string; status?: number };
  return (
    message.toLowerCase().includes('not found') ||
    anyErr.code === 404 ||
    anyErr.status === 404
  );
}

async function main() {
  const checks: string[] = [];
  const filePath = getCredentialFilePath();
  const credentialsLoaded = Boolean(filePath && fs.existsSync(filePath));
  const serviceAccountEmail = getConfiguredServiceAccountEmail();
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '';

  if (!credentialsLoaded) {
    checks.push('✗ GOOGLE_APPLICATION_CREDENTIALS JSON file not found');
    checks.push(`Spreadsheet ID: ${spreadsheetId || '(not set)'}`);
    checks.push(`Service account email: ${serviceAccountEmail}`);
    checks.push(`Credentials file loaded: no`);
    console.log(checks.join('\n'));
    process.exit(1);
  }
  if (!spreadsheetId) {
    checks.push('✗ GOOGLE_SHEETS_SPREADSHEET_ID is missing');
    console.log(checks.join('\n'));
    process.exit(1);
  }

  checks.push('✓ Credential file loaded from GOOGLE_APPLICATION_CREDENTIALS (outside repo)');
  checks.push(`Authenticated service-account email: ${serviceAccountEmail}`);
  checks.push(`Spreadsheet ID: ${spreadsheetId}`);
  checks.push('Mode: READ ONLY — no writes will be performed');

  try {
    const title = await getSpreadsheetTitle();
    checks.push('✓ Google authentication successful');
    checks.push(`✓ Spreadsheet metadata accessible: ${title}`);
    checks.push(`✓ Spreadsheet ID confirmed: ${getSpreadsheetId()}`);

    const tabs = await listSheetTitles();
    checks.push(`✓ Tabs found (${tabs.length}): ${tabs.join(', ') || '(none)'}`);

    const wanted = configuredStoreTabs();
    const missing = wanted.filter((s) => !tabs.some((t) => t.toLowerCase() === s.toLowerCase()));
    if (missing.length) {
      checks.push(`✗ Configured store tabs missing: ${missing.join(', ')}`);
    } else {
      checks.push('✓ All configured store tabs are present');
    }

    const storeCounts: { store: string; rows: number }[] = [];
    for (const store of wanted) {
      const tab = tabs.find((t) => t === store) || tabs.find((t) => t.toLowerCase() === store.toLowerCase());
      if (!tab) continue;
      const result = await getPaymentBookForStore(store);
      storeCounts.push({ store: tab, rows: result.rows.length });
      checks.push(`✓ ${tab}: ${result.rows.length} payment-book rows`);
    }

    for (const store of ['Watford', 'Hounslow']) {
      const result = await getPaymentBookForStore(store);
      const raw = result.skipped ? [] : await readSheetValues(`'${result.sheetName || store}'`);
      const populated = Math.max(0, (raw?.length || 0) - (raw?.length ? 1 : 0));
      checks.push(
        result.skipped
          ? `✗ ${store}: tab not found`
          : `✓ ${store} detail: ${result.rows.length} records (${populated} spreadsheet rows below header)`
      );
    }

    const totalRows = storeCounts.reduce((sum, s) => sum + s.rows, 0);
    checks.push(`Total payment-book rows: ${totalRows}`);

    console.log(checks.join('\n'));
    console.log('\n--- SUMMARY ---');
    console.log(`Authentication: PASS`);
    console.log(`Spreadsheet access: PASS`);
    console.log(`Spreadsheet title: ${title}`);
    console.log(`Tabs detected: ${tabs.join(' | ')}`);
    console.log(`Watford row count: ${storeCounts.find((s) => s.store.toLowerCase() === 'watford')?.rows ?? 'N/A'}`);
    console.log(`Hounslow row count: ${storeCounts.find((s) => s.store.toLowerCase() === 'hounslow')?.rows ?? 'N/A'}`);
    console.log(`Total rows: ${totalRows}`);
    console.log(`Unmatched store tabs: ${missing.length ? missing.join(', ') : 'none'}`);
  } catch (err) {
    checks.push(`✗ ${err instanceof Error ? err.message : String(err)}`);
    if (isNotFound(err)) {
      checks.push('404 diagnostic:');
      checks.push(`- Spreadsheet ID being used: ${spreadsheetId}`);
      checks.push(`- Authenticated service-account email: ${serviceAccountEmail}`);
      checks.push(`- Credentials file successfully loaded: ${credentialsLoaded ? 'yes' : 'no'}`);
    }
    console.log(checks.join('\n'));
    process.exit(1);
  }
}

main();
