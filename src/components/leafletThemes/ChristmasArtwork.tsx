import React from 'react';
import { Snowflake, ThemeAsset } from './ThemeAsset';
import { SAFE_ZONES, TREE_ZONE } from './leafletSafeZones';

export function ChristmasArtwork() {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 3,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <Snowflake size={36} left={18} top={200} opacity={0.14} />
      <Snowflake size={22} left={70} top={620} opacity={0.1} />

      <div
        style={{
          position: 'absolute',
          left: TREE_ZONE.left,
          bottom: 987 - SAFE_ZONES.barcode.top + 8,
          width: TREE_ZONE.right - TREE_ZONE.left,
          height: 650,
          overflow: 'hidden',
        }}
      >
        <ThemeAsset
          webp="/themes/christmas/christmas-tree.webp"
          svg="/themes/christmas/christmas-tree.svg"
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: 360,
            height: 650,
            objectFit: 'contain',
            objectPosition: 'left bottom',
            filter: 'drop-shadow(0 18px 24px rgba(0,0,0,.28))',
          }}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: -20,
          bottom: 987 - SAFE_ZONES.barcode.top + 8,
          width: 175,
          height: 130,
          overflow: 'hidden',
        }}
      >
        <ThemeAsset
          webp="/themes/christmas/gifts.webp"
          svg="/themes/christmas/gifts.svg"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'left bottom',
            filter: 'drop-shadow(0 12px 16px rgba(0,0,0,.22))',
          }}
        />
      </div>

      {[
        { left: 28, top: 360 },
        { left: 88, top: 430 },
        { left: 42, top: 510 },
        { left: 110, top: 580 },
      ].map((light, index) => (
        <div
          key={index}
          style={{
            position: 'absolute',
            left: light.left,
            top: light.top,
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: '#FFE486',
            boxShadow: '0 0 6px rgba(255,228,134,.85), 0 0 12px rgba(255,193,60,.4)',
          }}
        />
      ))}
    </div>
  );
}
