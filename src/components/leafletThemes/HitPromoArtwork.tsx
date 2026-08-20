import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function HitPromoArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/hitpromo/burst.webp"
        svg="/themes/hitpromo/burst.svg"
        style={{
          position: 'absolute',
          left: 20,
          top: 200,
          width: 200,
          objectFit: 'contain',
          filter: 'drop-shadow(0 12px 16px rgba(0,0,0,.2))',
        }}
      />
    </div>
  );
}
