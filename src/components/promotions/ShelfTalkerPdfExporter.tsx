import React from 'react';
import { FileDown } from 'lucide-react';
import { PromotionItem } from '../../types';
import { downloadItemsPdf, safePromoFileName } from '../../lib/promoExport';

interface ShelfTalkerPdfExporterProps {
  items: PromotionItem[];
  fileName?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Download PDF via jsPDF. Does not open Chrome Print.
 * Each item is captured separately from an off-screen 1400×987 master copy.
 */
export function ShelfTalkerPdfExporter({
  items,
  fileName = 'Promotion_Leaflets.pdf',
  className = '',
  children,
}: ShelfTalkerPdfExporterProps) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleDownload = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await downloadItemsPdf(items, fileName.endsWith('.pdf') ? fileName : `${safePromoFileName(fileName)}.pdf`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'PDF download failed';
      setError(message);
      console.error('PDF download failed:', err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        disabled={busy || items.length === 0}
        onClick={() => void handleDownload()}
        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-600 text-white inline-flex items-center gap-1 disabled:opacity-60"
      >
        <FileDown className="w-3.5 h-3.5" />
        {busy ? 'Creating PDF…' : children || 'Download PDF'}
      </button>
      {error && (
        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}
    </div>
  );
}
