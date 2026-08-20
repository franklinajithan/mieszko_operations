import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function SummerArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/summer/sun.webp"
        svg="/themes/summer/sun.svg"
        style={{
          position: 'absolute',
          left: 16,
          top: 168,
          width: 150,
          objectFit: 'contain',
          opacity: 0.95,
        }}
      />
      <ThemeAsset
        webp="/themes/summer/citrus.webp"
        svg="/themes/summer/citrus.svg"
        style={{
          position: 'absolute',
          left: 12,
          bottom: 100,
          width: 210,
          objectFit: 'contain',
          filter: 'drop-shadow(0 12px 16px rgba(0,0,0,.18))',
        }}
      />
    </div>
  );
}
