import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function DonutDayArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/donut/donut.webp"
        svg="/themes/donut/donut.svg"
        style={{
          position: 'absolute',
          left: 12,
          bottom: 110,
          width: 200,
          objectFit: 'contain',
          filter: 'drop-shadow(0 12px 16px rgba(0,0,0,.2))',
        }}
      />
    </div>
  );
}
