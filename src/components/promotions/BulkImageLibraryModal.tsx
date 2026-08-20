import React, { useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { Modal } from '../common/Modal';
import {
  barcodeFromImageFileName,
  isPromoImageFile,
  saveBulkPromoImages,
} from '../../lib/promoImageStore';

interface BulkImageLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (barcodes: string[]) => void;
}

export function BulkImageLibraryModal({ isOpen, onClose, onSaved }: BulkImageLibraryModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const collect = (list: FileList | File[] | null) => {
    const incoming = Array.from(list || []).filter(isPromoImageFile);
    setFiles((prev) => {
      const byName = new Map(prev.map((f) => [f.webkitRelativePath || f.name, f]));
      for (const file of incoming) byName.set(file.webkitRelativePath || file.name, file);
      return Array.from(byName.values());
    });
    setStatus(null);
  };

  const save = async () => {
    if (!files.length) {
      setStatus('Choose product photos named like 1001.webp');
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const result = await saveBulkPromoImages(files);
      if (!result.saved) {
        setStatus('No barcodes could be read from the file names. Use 1001.webp');
        return;
      }
      onSaved?.(result.barcodes);
      setFiles([]);
      onClose();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not save images');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Store product images"
      subtitle="Saves photos only. Does not create a promotion. Name files {barcode}.webp"
      maxWidth="lg"
    >
      <div
        className="space-y-4 text-sm"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          collect(e.dataTransfer.files);
        }}
      >
        <p className="text-xs text-slate-500">
          Each file is stored against its barcode. When you later add that barcode to a promotion, the photo loads automatically.
        </p>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-3 hover:bg-slate-50 flex-1 min-w-[180px]">
            <ImagePlus className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold">Choose images</span>
            <input
              type="file"
              accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg"
              multiple
              className="hidden"
              onChange={(e) => {
                collect(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-3 hover:bg-slate-50 flex-1 min-w-[180px]">
            <Upload className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold">Choose folder</span>
            <input
              type="file"
              accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg"
              multiple
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                collect(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {files.length > 0 && (
          <ul className="max-h-40 overflow-y-auto text-[11px] font-mono text-slate-600 space-y-0.5">
            {files.slice(0, 50).map((file) => (
              <li key={file.webkitRelativePath || file.name}>
                {file.name} → {barcodeFromImageFileName(file.webkitRelativePath || file.name) || 'skipped'}
              </li>
            ))}
            {files.length > 50 && <li>…and {files.length - 50} more</li>}
          </ul>
        )}
        {status && <p className="text-xs text-rose-700">{status}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="px-3 py-2 text-xs font-bold border rounded-lg" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            className="px-3 py-2 text-xs font-bold rounded-lg bg-slate-900 text-white"
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : `Save ${files.length || ''} images`.trim()}
          </button>
        </div>
      </div>
    </Modal>
  );
}
