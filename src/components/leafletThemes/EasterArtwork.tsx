import React from 'react';
import { ThemeAsset } from './ThemeAsset';

export function EasterArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <ThemeAsset
        webp="/themes/easter/egg.webp"
        svg="/themes/easter/egg.svg"
        style={{
          position: 'absolute',
          left: 8,
          bottom: 100,
          width: 200,
          objectFit: 'contain',
          filter: 'drop-shadow(0 14px 18px rgba(0,0,0,.2))',
        }}
      />
    </div>
  );
}
