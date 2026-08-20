import React from 'react';

export function ThemeAsset({
  webp,
  svg,
  alt = '',
  style,
}: {
  webp: string;
  svg?: string;
  alt?: string;
  style?: React.CSSProperties;
}) {
  const [source, setSource] = React.useState(webp);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setSource(webp);
    setFailed(false);
  }, [webp, svg]);

  if (failed) return null;

  return (
    <img
      src={source}
      alt={alt}
      data-theme-art="true"
      onError={() => {
        if (svg && source !== svg) {
          setSource(svg);
          return;
        }
        setFailed(true);
      }}
      style={style}
    />
  );
}

export function Snowflake({
  size,
  left,
  top,
  opacity = 0.28,
  color = '#FFFFFF',
}: {
  size: number;
  left: number | string;
  top: number | string;
  opacity?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ position: 'absolute', left, top, opacity, pointerEvents: 'none' }}
    >
      <g stroke={color} strokeWidth="5" strokeLinecap="round" fill="none">
        <line x1="50" y1="8" x2="50" y2="92" />
        <line x1="12" y1="29" x2="88" y2="71" />
        <line x1="12" y1="71" x2="88" y2="29" />
        <line x1="38" y1="14" x2="62" y2="14" />
        <line x1="38" y1="86" x2="62" y2="86" />
      </g>
    </svg>
  );
}

export function GiftIcon({ color = '#F4C542' }: { color?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden style={{ flex: '0 0 auto' }}>
      <rect x="3" y="10" width="18" height="11" rx="1.5" fill={color} />
      <rect x="10.5" y="10" width="3" height="11" fill="#FFF8E1" />
      <rect x="3" y="13" width="18" height="2.2" fill="#FFF8E1" />
      <path d="M12 10 C7 6 7 3 10 4.5 C11.2 5.2 11.6 7.6 12 10Z" fill="#FFF8E1" />
      <path d="M12 10 C17 6 17 3 14 4.5 C12.8 5.2 12.4 7.6 12 10Z" fill="#FFF8E1" />
    </svg>
  );
}
