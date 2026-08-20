import React from 'react';

export function BlackFridayArtwork() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          left: 18,
          bottom: 110,
          color: '#FFE566',
          fontFamily: 'Arial Black, Arial, sans-serif',
          fontWeight: 900,
          letterSpacing: '-0.05em',
          lineHeight: 0.86,
          textShadow: '0 10px 24px rgba(0,0,0,.35)',
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: '0.18em', opacity: 0.9 }}>BLACK</div>
        <div style={{ fontSize: 54 }}>FRIDAY</div>
      </div>
    </div>
  );
}
