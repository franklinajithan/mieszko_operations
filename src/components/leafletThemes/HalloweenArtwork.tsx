import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function HalloweenArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/halloween/pumpkin.webp"
        svg="/themes/halloween/pumpkin.svg"
        style={{
          position: 'absolute',
          left: -10,
          bottom: 96,
          width: 260,
          objectFit: 'contain',
          filter: 'drop-shadow(0 14px 20px rgba(0,0,0,.35))',
        }}
      />
    </div>
  );
}
