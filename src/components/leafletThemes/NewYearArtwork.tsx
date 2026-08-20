import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function NewYearArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/newyear/fireworks.webp"
        svg="/themes/newyear/fireworks.svg"
        style={{
          position: 'absolute',
          left: 8,
          top: 160,
          width: 240,
          objectFit: 'contain',
          opacity: 0.85,
        }}
      />
    </div>
  );
}
