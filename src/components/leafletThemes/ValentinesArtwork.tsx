import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function ValentinesArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/valentines/heart.webp"
        svg="/themes/valentines/heart.svg"
        style={{
          position: 'absolute',
          left: 8,
          bottom: 110,
          width: 210,
          objectFit: 'contain',
          filter: 'drop-shadow(0 14px 18px rgba(80,0,20,.25))',
        }}
      />
    </div>
  );
}
