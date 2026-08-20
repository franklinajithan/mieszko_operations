import React, { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Printer } from 'lucide-react';
import { fetchPaymentBookRowMedia } from '../../lib/googlePaymentBookApi';

function driveFileId(url: string): string | null {
  const match = url.match(/[?&]id=([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] || null;
}

export function invoiceImageUrlsFromSource(source: { invoiceImageUrls?: string[] | null; invoiceLink?: string | null }): string[] {
  const urls = [...(source.invoiceImageUrls || [])];
  if (source.invoiceLink && !urls.includes(source.invoiceLink)) urls.push(source.invoiceLink);
  return urls.filter(Boolean);
}

type LoadedImage = { url: string; objectUrl: string; fileName: string };

async function loadDriveBlob(url: string, index: number): Promise<LoadedImage> {
  const id = driveFileId(url);
  if (!id) throw new Error('Missing Drive file id');
  const res = await fetch(`/api/payment-book/media/${encodeURIComponent(id)}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; serviceAccountEmail?: string };
    const extra = body.serviceAccountEmail ? ` Share the image folder with ${body.serviceAccountEmail} as Viewer.` : '';
    throw new Error((body.error || 'Google Drive blocked this image.') + extra);
  }
  const blob = await res.blob();
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  return { url, objectUrl: URL.createObjectURL(blob), fileName: `invoice-image-${index + 1}.${ext}` };
}

function downloadObject(objectUrl: string, fileName: string) {
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function InvoiceImageViewer({
  rowId,
  urls,
  compact = false,
}: {
  rowId?: string;
  urls: string[];
  compact?: boolean;
}) {
  const cachedKey = urls.join('|');
  const [loaded, setLoaded] = useState<LoadedImage[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    setLoading(true);
    setError('');
    setLoaded([]);

    const run = async () => {
      let source = urls.map((url) => ({ url }));
      if (rowId) {
        try {
          const res = await fetchPaymentBookRowMedia(rowId);
          if (res.items?.length) source = res.items.map((item) => ({ url: item.url }));
        } catch {
          /* use postgres URLs */
        }
      }
      if (!source.length) {
        if (!cancelled) setLoading(false);
        return;
      }
      const results: LoadedImage[] = [];
      for (let i = 0; i < source.length; i++) {
        try {
          const file = await loadDriveBlob(source[i].url, i);
          objectUrls.push(file.objectUrl);
          results.push(file);
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load invoice image.');
        }
      }
      if (!cancelled) {
        setLoaded(results);
        setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [rowId, cachedKey]);

  if (!urls.length && !rowId) {
    return <p className="text-sm text-slate-500">No invoice image on this Payment Book row.</p>;
  }

  return (
    <div className={`border border-slate-200 rounded-xl bg-slate-50 p-3 ${compact ? 'min-h-[160px]' : 'min-h-[240px]'}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">
          Invoice images {loaded.length ? `(${loaded.length})` : ''}
        </div>
        {loaded.length > 0 && (
          <div className="flex gap-1">
            <button type="button" onClick={() => loaded.forEach((file) => downloadObject(file.objectUrl, file.fileName))} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700">
              <Download className="w-3 h-3" /> Download
            </button>
            <button type="button" onClick={() => window.open(`/api/payment-book/print?ids=${loaded.map((f) => driveFileId(f.url)).filter(Boolean).join(',')}`, '_blank')} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700">
              <Printer className="w-3 h-3" /> Print
            </button>
          </div>
        )}
      </div>
      {loading && <p className="text-sm text-slate-500">Loading invoice image…</p>}
      {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-100 rounded-lg p-2 mb-2">{error}</p>}
      {!loading && loaded.length === 0 && !error && <p className="text-sm text-slate-500">No invoice images found on this row.</p>}
      <div className={`space-y-3 ${compact ? 'max-h-[240px]' : 'max-h-[70vh]'} overflow-y-auto`}>
        {loaded.map((file, i) => (
          <div key={file.objectUrl} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <img src={file.objectUrl} alt={`Invoice ${i + 1}`} className={`w-full object-contain bg-white ${compact ? 'max-h-[220px]' : 'max-h-[520px]'}`} />
            <div className="flex flex-wrap gap-2 px-3 py-2">
              <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-teal-700 font-semibold">
                <ExternalLink className="w-3 h-3" /> Open
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InvoiceImageThumb({ urls, onClick }: { urls: string[]; onClick?: () => void }) {
  const first = urls[0];
  const id = first ? driveFileId(first) : null;
  const src = useMemo(() => (id ? `/api/payment-book/media/${encodeURIComponent(id)}` : ''), [id]);
  if (!src) return <span className="text-slate-400">No Image</span>;
  return (
    <button type="button" onClick={onClick} className="block" title="Open invoice image">
      <img src={src} alt="Invoice" loading="lazy" className="h-14 w-11 object-cover rounded-md border border-slate-200 bg-white" />
    </button>
  );
}
