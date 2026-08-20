import fs from 'fs';
import { google, sheets_v4 } from 'googleapis';

export class GoogleSheetsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleSheetsConfigError';
  }
}

const SHEETS_WRITE_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const SHEETS_READ_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

function jsonKeyPath(): string {
  return (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
}

export function getCredentialFilePath(): string {
  return jsonKeyPath();
}

export function getConfiguredServiceAccountEmail(): string {
  const filePath = jsonKeyPath();
  if (filePath && fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { client_email?: string };
      if (parsed.client_email) return parsed.client_email;
    } catch {
      /* ignore parse errors; never log file contents */
    }
  }
  return process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '(unknown)';
}

export function isGoogleSheetsConfigured(): boolean {
  if (!process.env.GOOGLE_SHEETS_SPREADSHEET_ID) return false;
  const filePath = jsonKeyPath();
  if (filePath) return fs.existsSync(filePath);
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
}

export function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '';
  if (!id) throw new GoogleSheetsConfigError('GOOGLE_SHEETS_SPREADSHEET_ID is not set.');
  return id;
}

async function getAuth(scopes: string[]) {
  const filePath = jsonKeyPath();
  if (filePath) {
    if (!fs.existsSync(filePath)) {
      throw new GoogleSheetsConfigError(`Service account JSON not found at ${filePath}`);
    }
    return new google.auth.GoogleAuth({ keyFile: filePath, scopes });
  }
  const client_email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '';
  const private_key = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (!client_email || !private_key) {
    throw new GoogleSheetsConfigError(
      'Set GOOGLE_APPLICATION_CREDENTIALS to the service-account JSON path outside the repository.'
    );
  }
  return new google.auth.GoogleAuth({
    credentials: { client_email, private_key },
    scopes,
  });
}

/** Read-only client for Invoice Reconciliation sync and Payment Book reads. */
export async function getSheetsReadClient(): Promise<sheets_v4.Sheets> {
  const auth = await getAuth([SHEETS_READ_SCOPE]);
  return google.sheets({ version: 'v4', auth });
}

/** Write client for the Payment Book editor only. Never use from Invoice Reconciliation. */
export async function getSheetsWriteClient(): Promise<sheets_v4.Sheets> {
  const auth = await getAuth([SHEETS_WRITE_SCOPE]);
  return google.sheets({ version: 'v4', auth });
}

export async function getSheetsClient(): Promise<sheets_v4.Sheets> {
  return getSheetsReadClient();
}

export function googleSheetsWriteFromReconciliation(): never {
  throw new Error(
    'Invoice Reconciliation cannot write to Google Sheets. Google Payment Book is read-only source data. Store corrections in PostgreSQL.'
  );
}

export async function listSheetTitles(): Promise<string[]> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,sheets.properties.title',
  });
  return (meta.data.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));
}

export async function readSheetValues(range: string): Promise<string[][]> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const result = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range,
    valueRenderOption: 'FORMATTED_VALUE',
  });
  return (result.data.values || []) as string[][];
}

export async function readSheetRowCells(sheetName: string, rowNumber: number): Promise<unknown[]> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const quoted = `'${sheetName.replace(/'/g, "''")}'`;
  const result = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: [`${quoted}!${rowNumber}:${rowNumber}`],
    includeGridData: true,
    fields:
      'sheets.data.rowData.values(hyperlink,formattedValue,userEnteredValue,chipRuns,textFormatRuns)',
  });
  return (result.data.sheets?.[0]?.data?.[0]?.rowData?.[0]?.values || []) as unknown[];
}

export async function getSpreadsheetTitle(): Promise<string> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title',
  });
  return meta.data.properties?.title || 'Untitled spreadsheet';
}

export function isSafeDriveFileId(fileId: string): boolean {
  return /^[a-zA-Z0-9_-]{10,128}$/.test(fileId);
}

export async function fetchDriveFile(
  fileId: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  if (!isSafeDriveFileId(fileId)) throw new Error('Invalid file id');
  let lastError = 'Unable to load invoice image from Google Drive';

  try {
    const auth = await getAuth([DRIVE_SCOPE]);
    const drive = google.drive({ version: 'v3', auth });
    const meta = await drive.files.get({
      fileId,
      fields: 'id,name,mimeType,shortcutDetails',
      supportsAllDrives: true,
    });
    let targetId = fileId;
    let mime = meta.data.mimeType || 'application/octet-stream';
    let fileName = meta.data.name || `invoice-${fileId}.jpg`;
    if (mime === 'application/vnd.google-apps.shortcut' && meta.data.shortcutDetails?.targetId) {
      targetId = meta.data.shortcutDetails.targetId;
      const target = await drive.files.get({
        fileId: targetId,
        fields: 'name,mimeType',
        supportsAllDrives: true,
      });
      mime = target.data.mimeType || mime;
      fileName = target.data.name || fileName;
    }
    if (mime === 'application/vnd.google-apps.folder') {
      throw new Error('This Drive link is a folder, not an image file.');
    }
    if (mime.startsWith('application/vnd.google-apps.')) {
      const exported = await drive.files.export(
        { fileId: targetId, mimeType: 'application/pdf' },
        { responseType: 'arraybuffer' }
      );
      return {
        buffer: Buffer.from(exported.data as ArrayBuffer),
        mimeType: 'application/pdf',
        fileName: `${fileName.replace(/\.[^.]+$/, '')}.pdf`,
      };
    }
    const media = await drive.files.get(
      { fileId: targetId, alt: 'media', supportsAllDrives: true, acknowledgeAbuse: true },
      { responseType: 'arraybuffer' }
    );
    return { buffer: Buffer.from(media.data as ArrayBuffer), mimeType: mime, fileName };
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    console.log('[PaymentBookMedia] Drive API failed:', lastError);
  }

  const publicFile = await fetchPublicDriveFile(fileId);
  if (publicFile) return publicFile;
  throw new Error(lastError);
}

async function fetchPublicDriveFile(
  fileId: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  const headers = { 'User-Agent': 'Mozilla/5.0' };
  try {
    const first = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`, {
      headers,
      redirect: 'follow',
    });
    const type = first.headers.get('content-type') || '';
    if (first.ok && !type.includes('text/html')) {
      const buffer = Buffer.from(await first.arrayBuffer());
      if (buffer.length > 100) return { buffer, mimeType: type || 'image/jpeg', fileName: `invoice-${fileId}.jpg` };
    }
    const html = type.includes('text/html') ? await first.text() : '';
    const confirm = html.match(/confirm=([0-9A-Za-z_-]+)/)?.[1] || 't';
    const uuid = html.match(/name="uuid"\s+value="([^"]+)"/)?.[1];
    const retryUrl = new URL('https://drive.usercontent.google.com/download');
    retryUrl.searchParams.set('id', fileId);
    retryUrl.searchParams.set('export', 'download');
    retryUrl.searchParams.set('confirm', confirm);
    if (uuid) retryUrl.searchParams.set('uuid', uuid);
    const second = await fetch(retryUrl, { headers, redirect: 'follow' });
    const type2 = second.headers.get('content-type') || '';
    if (second.ok && !type2.includes('text/html')) {
      const buffer = Buffer.from(await second.arrayBuffer());
      if (buffer.length > 100) return { buffer, mimeType: type2 || 'image/jpeg', fileName: `invoice-${fileId}.jpg` };
    }
  } catch (err) {
    console.log('[PaymentBookMedia] Public Drive fetch failed:', err instanceof Error ? err.message : String(err));
  }
  return null;
}
