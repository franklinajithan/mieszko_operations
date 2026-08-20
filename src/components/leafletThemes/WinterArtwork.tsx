import React from 'react';
import { Snowflake, ThemeAsset } from './ThemeAsset';

export function WinterArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <Snowflake size={48} left={28} top={180} opacity={0.28} />
      <Snowflake size={32} left={190} top={260} opacity={0.18} />
      <ThemeAsset
        webp="/themes/winter/pine.webp"
        svg="/themes/winter/pine.svg"
        style={{
          position: 'absolute',
          left: -40,
          bottom: 96,
          width: 280,
          height: 480,
          objectFit: 'contain',
          objectPosition: 'left bottom',
          filter: 'drop-shadow(0 14px 20px rgba(0,0,0,.25))',
        }}
      />
    </div>
  );
}
