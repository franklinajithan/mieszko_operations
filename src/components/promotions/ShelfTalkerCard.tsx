import React from 'react';
import { PromotionItem } from '../../types';
import { ShelfTalkerLabel, ShelfTalkerPreviewFit } from './shelfTalkerDesign';

interface ShelfTalkerCardProps {
  item: PromotionItem;
  className?: string;
  compact?: boolean;
  printLayout?: boolean;
}

export function ShelfTalkerCard({
  item,
  className = '',
  compact: _compact = false,
  printLayout = false,
}: ShelfTalkerCardProps) {
  if (printLayout) {
    return <ShelfTalkerLabel item={item} className={className} />;
  }

  return <ShelfTalkerPreviewFit item={item} className={className} />;
}
