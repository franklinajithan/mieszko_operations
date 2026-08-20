import React from 'react';
import { PromotionItem } from '../../types';
import {
  SHELF_TALKER_DESIGN_HEIGHT,
  SHELF_TALKER_DESIGN_WIDTH,
  ShelfTalkerLabel,
} from './shelfTalkerDesign';

/** Export-only page: always the 1400×987 master canvas. */
export function ShelfTalkerExport({ item }: { item: PromotionItem }) {
  return (
    <div
      data-pdf-page="true"
      style={{
        width: SHELF_TALKER_DESIGN_WIDTH,
        height: SHELF_TALKER_DESIGN_HEIGHT,
        minWidth: SHELF_TALKER_DESIGN_WIDTH,
        minHeight: SHELF_TALKER_DESIGN_HEIGHT,
        maxWidth: SHELF_TALKER_DESIGN_WIDTH,
        maxHeight: SHELF_TALKER_DESIGN_HEIGHT,
        margin: 0,
        padding: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        flex: '0 0 auto',
      }}
    >
      <ShelfTalkerLabel item={item} />
    </div>
  );
}

export function ShelfTalkerExportBatch({ items }: { items: PromotionItem[] }) {
  return (
    <>
      {items.map((item, index) => (
        <ShelfTalkerExport key={item.id || `${item.barcode}-${index}`} item={item} />
      ))}
    </>
  );
}
