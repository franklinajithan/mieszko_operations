import React from 'react';
import { PromotionItem } from '../../types';
import { resolveLeafletTheme } from '../../lib/leafletThemes';
import { ThemeArtwork } from '../leafletThemes/ThemeArtwork';
import { GiftIcon } from '../leafletThemes/ThemeAsset';

/**
 * Premium retail promotional shelf-talker / leaflet.
 * Always rendered at the 1400 × 987 master size.
 * Preview and PDF only scale/capture this canvas — they must not change layout.
 */

export const DESIGN_WIDTH = 1400;
export const DESIGN_HEIGHT = 987;
export const SHELF_TALKER_DESIGN_WIDTH = DESIGN_WIDTH;
export const SHELF_TALKER_DESIGN_HEIGHT = DESIGN_HEIGHT;

export const ST = {
  brand: '#B32025',
  brandDark: '#85181C',
  brandDeep: '#631013',
  accent: '#F4C542',
  ink: '#111111',
  inkSoft: '#2F2F2F',
  muted: '#737373',
  line: '#E7E1DE',
  warm: '#F8F4F1',
  cream: '#FFFDFB',
  white: '#FFFFFF',
} as const;

export function formatPromoPeriod(
  start: string,
  end: string,
  untilFurtherNotice?: boolean,
): string {
  const fmt = (iso: string) => {
    if (!iso) return '';
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(iso)) return iso;
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}.${m[2]}.${m[1]}`;
    return iso;
  };

  if (untilFurtherNotice) {
    return start ? `${fmt(start)} · UNTIL FURTHER NOTICE` : 'UNTIL FURTHER NOTICE';
  }

  return [fmt(start), fmt(end)].filter(Boolean).join(' — ');
}

export type Scale = 'compact' | 'preview' | 'export';

export function ShelfTalkerPreview({
  item,
  width,
  className = '',
}: {
  item: PromotionItem;
  width: number;
  className?: string;
}) {
  const scale = width / DESIGN_WIDTH;
  const height = DESIGN_HEIGHT * scale;

  return (
    <div
      className={className}
      style={{
        width,
        height,
        overflow: 'hidden',
        flex: '0 0 auto',
      }}
    >
      <div
        style={{
          width: DESIGN_WIDTH,
          height: DESIGN_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
        }}
      >
        <ShelfTalkerLabel item={item} />
      </div>
    </div>
  );
}

function FitPreview({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(700);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const apply = () => setWidth(el.clientWidth || 700);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = width / DESIGN_WIDTH;

  return (
    <div
      ref={ref}
      className={className}
      style={{
        width: '100%',
        maxWidth: '100%',
        height: DESIGN_HEIGHT * scale,
        overflow: 'hidden',
        flex: '0 0 auto',
      }}
    >
      <div
        style={{
          width: DESIGN_WIDTH,
          height: DESIGN_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function MieszkoLogoMark() {
  const [src, setSrc] = React.useState('/branding/mieszko-logo.png');

  React.useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const px = image.data;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] < 28 && px[i + 1] < 28 && px[i + 2] < 28) px[i + 3] = 0;
      }
      ctx.putImageData(image, 0, 0);
      setSrc(canvas.toDataURL('image/png'));
    };
    img.src = '/branding/mieszko-logo.png';
  }, []);

  return (
    <img
      src={src}
      alt=""
      style={{
        width: 108,
        height: 108,
        objectFit: 'contain',
        flex: '0 0 auto',
      }}
    />
  );
}

export function MieszkoWordmark() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        minWidth: 0,
        color: ST.white,
        lineHeight: 0.95,
      }}
    >
      <MieszkoLogoMark />
      <div style={{ minWidth: 0 }}>
      <div
        style={{
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: 22,
          fontWeight: 900,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        POLSKIE SUPERMARKETY
      </div>
      <div
        style={{
          marginTop: 4,
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 64,
          fontWeight: 900,
          lineHeight: 0.95,
          letterSpacing: '-0.03em',
          whiteSpace: 'nowrap',
        }}
      >
        MIESZKO
      </div>
      </div>
    </div>
  );
}

export function BarcodeVisual({ value }: { value: string }) {
  const digits = value.replace(/\D/g, '') || '0000000000000';
  const bars: number[] = [];

  for (let i = 0; i < digits.length; i++) {
    const n = Number(digits[i]);
    bars.push(1 + (n % 3), 1, 2 + ((n + 2) % 2), 1);
  }

  const total = bars.reduce((a, b) => a + b, 0);

  return (
    <div
      style={{
        position: 'relative',
        width: 220,
        height: 105,
        borderRadius: 14,
        background: 'linear-gradient(180deg, #FFFFFF 0%, #FBF8F5 100%)',
        border: '1px solid rgba(99,16,19,.10)',
        boxShadow: '0 8px 18px rgba(50,20,20,.12)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 7,
          height: '100%',
          background: ST.accent,
        }}
      />
      <svg
        viewBox={`0 0 ${total} 42`}
        style={{ width: 145, height: 55, display: 'block' }}
        aria-hidden
      >
        {(() => {
          let x = 0;
          return bars.map((w, i) => {
            const node =
              i % 2 === 0 ? (
                <rect key={i} x={x} y={0} width={w} height={42} fill={ST.ink} />
              ) : null;
            x += w;
            return node;
          });
        })()}
      </svg>
      <div
        style={{
          marginTop: 6,
          fontFamily: 'Consolas, "Courier New", monospace',
          fontSize: 14,
          fontWeight: 700,
          letterSpacing: '0.14em',
          color: ST.inkSoft,
          lineHeight: 1,
        }}
      >
        {digits}
      </div>
    </div>
  );
}

export function PriceDisplay({
  price,
  unit,
  brand = ST.brand,
  accent = ST.accent,
  eachFrom = '#B32025',
  eachTo = '#85181C',
}: {
  price: string;
  unit: string;
  brand?: string;
  accent?: string;
  eachFrom?: string;
  eachTo?: string;
}) {
  const [whole, decimal = '00'] = price.split('.');
  const wholeDigits = (whole.replace(/\D/g, '') || '0').length;
  const wholeFontSize = wholeDigits >= 3 ? 118 : wholeDigits >= 2 ? 162 : 205;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 22,
          fontWeight: 900,
          letterSpacing: '0.18em',
          color: brand,
          marginBottom: 10,
        }}
      >
        PROMO PRICE
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          color: ST.ink,
          lineHeight: 0.82,
          whiteSpace: 'nowrap',
        }}
      >
        <span
          style={{
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontSize: 72,
            fontWeight: 900,
            color: brand,
            marginRight: 4,
            marginTop: 18,
          }}
        >
          £
        </span>
        <span
          style={{
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontSize: wholeFontSize,
            fontWeight: 900,
            letterSpacing: '-0.075em',
          }}
        >
          {whole}
        </span>
        <span
          style={{
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontSize: 92,
            fontWeight: 900,
            letterSpacing: '-0.04em',
            marginTop: 10,
            marginLeft: 8,
            borderBottom: `8px solid ${accent}`,
            paddingBottom: 4,
          }}
        >
          .{decimal}
        </span>
      </div>

      <div
        style={{
          marginTop: 16,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 115,
          height: 50,
          padding: '0 28px',
          borderRadius: 10,
          background: `linear-gradient(135deg, ${eachFrom} 0%, ${eachTo} 100%)`,
          color: ST.white,
          boxShadow: '0 8px 18px rgba(99,16,19,.18)',
        }}
      >
        <span
          style={{
            fontSize: 20,
            fontWeight: 900,
            letterSpacing: '0.13em',
          }}
        >
          {unit}
        </span>
      </div>
    </div>
  );
}

/**
 * Removes white / near-white pixels from product images in the browser.
 */
function TransparentProductImage({ src, alt }: { src: string; alt: string }) {
  const [processedSrc, setProcessedSrc] = React.useState('');
  const [processed, setProcessed] = React.useState(!src);
  const [painted, setPainted] = React.useState(!src);
  const ready = processed && painted;

  React.useEffect(() => {
    let cancelled = false;

    if (!src) {
      setProcessedSrc('');
      setProcessed(true);
      setPainted(true);
      return;
    }

    setProcessed(false);
    setPainted(false);
    setProcessedSrc('');

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';

    const finish = (nextSrc: string) => {
      if (cancelled) return;
      setProcessedSrc(nextSrc);
      setProcessed(true);
    };

    image.onload = () => {
      if (cancelled) return;

      try {
        const canvas = document.createElement('canvas');
        const maxSide = 1600;
        const scaleDown = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));

        canvas.width = Math.max(1, Math.round(image.naturalWidth * scaleDown));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scaleDown));

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(src);
          return;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = frame.data;
        const fadeStart = 225;
        const clearAt = 248;

        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const a = pixels[i + 3];
          if (a === 0) continue;

          const min = Math.min(r, g, b);
          const max = Math.max(r, g, b);
          const neutrality = max - min;
          if (min < fadeStart || neutrality > 18) continue;

          if (min >= clearAt) {
            pixels[i + 3] = 0;
          } else {
            const fade = 1 - (min - fadeStart) / (clearAt - fadeStart);
            pixels[i + 3] = Math.round(a * Math.max(0, Math.min(1, fade)));
          }
        }

        ctx.putImageData(frame, 0, 0);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(src);
      }
    };

    image.onerror = () => finish(src);
    image.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!processedSrc) {
    return (
      <div
        data-product-image="true"
        data-ready="false"
        data-product-image-ready="false"
        style={{ width: '100%', height: '100%', background: 'transparent' }}
      />
    );
  }

  return (
    <img
      src={processedSrc}
      alt={alt}
      data-product-image="true"
      data-ready={ready ? 'true' : 'false'}
      data-product-image-ready={ready ? 'true' : 'false'}
      onLoad={() => setPainted(true)}
      onError={() => setPainted(true)}
      style={{
        position: 'relative',
        zIndex: 2,
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        background: 'transparent',
        filter: 'drop-shadow(0 24px 28px rgba(0,0,0,.22))',
      }}
    />
  );
}

export function ShelfTalkerLabel({
  item,
  className = '',
}: {
  item: PromotionItem;
  /** Ignored — kept so older call sites compile. Layout is always master size. */
  scale?: Scale;
  className?: string;
}) {
  const unit = (item.unit || 'EACH').toUpperCase();
  const weight = (item.weight || item.size || '').toUpperCase();
  const brand = (item.brand || '').toUpperCase();
  const name = (item.productName || '').toUpperCase();
  const price = Number(item.promotionPrice || 0).toFixed(2);
  const period = formatPromoPeriod(item.startDate, item.endDate, item.untilFurtherNotice);
  const pad = 36;
  const theme = resolveLeafletTheme(item.leafletTheme);

  return (
    <div
      className={className}
      data-shelf-talker-root="true"
      style={{
        boxSizing: 'border-box',
        width: DESIGN_WIDTH,
        height: DESIGN_HEIGHT,
        minWidth: DESIGN_WIDTH,
        minHeight: DESIGN_HEIGHT,
        maxWidth: DESIGN_WIDTH,
        maxHeight: DESIGN_HEIGHT,
        flex: '0 0 auto',
        position: 'relative',
        overflow: 'hidden',
        background: `linear-gradient(135deg, ${theme.canvasFrom} 0%, ${theme.canvasTo} 100%)`,
        borderRadius: 22,
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: ST.ink,
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: -180,
          top: 0,
          width: 'calc(40% + 180px)',
          height: '100%',
          transform: 'skewX(-8deg)',
          transformOrigin: 'top right',
          zIndex: 1,
          background:
            theme.panelFill ||
            `linear-gradient(180deg, ${theme.panelDark} 0%, ${theme.panel} 42%, ${theme.panel} 100%)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 14,
            height: '100%',
            background: theme.divider,
            boxShadow: '0 0 18px rgba(229,181,42,.35)',
          }}
        />
      </div>

      <div
        aria-hidden
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: '28%',
          height: '100%',
          background: theme.cream,
          zIndex: 0,
        }}
      />

      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: '30%',
          top: '14%',
          width: '44%',
          height: '74%',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,.96) 0%, rgba(255,255,255,.55) 48%, transparent 76%)',
          zIndex: 4,
        }}
      />

      <ThemeArtwork themeId={theme.id} />

      <div
        style={{
          position: 'absolute',
          left: 30,
          top: 20,
          zIndex: 10,
          width: 500,
          height: 140,
          overflow: 'visible',
        }}
      >
        <MieszkoWordmark />
      </div>

      <div
        style={{
          position: 'absolute',
          top: 22,
          right: pad,
          zIndex: 10,
          width: 520,
          height: 86,
          borderRadius: 16,
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: '35% 65%',
          boxShadow: '0 10px 24px rgba(0,0,0,.10)',
        }}
      >
        <div
          style={{
            background: theme.panel,
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            padding: '0 16px',
            position: 'relative',
            gap: 10,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: '100%',
              height: 5,
              background: theme.accent,
            }}
          />
          <GiftIcon color={theme.accent} />
          <span
            style={{
              fontSize: theme.promoBadge.length > 10 ? 13 : 16,
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            {theme.promoBadge}
          </span>
        </div>

        <div
          style={{
            position: 'relative',
            background: theme.periodBg,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '0 22px',
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 900,
              letterSpacing: '0.16em',
              color: theme.panel,
              marginBottom: 6,
            }}
          >
            PROMOTION PERIOD
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 900,
              lineHeight: 1,
              color: '#222222',
              whiteSpace: 'nowrap',
            }}
          >
            {period || 'PROMOTION PERIOD'}
          </div>
          <div
            style={{
              position: 'absolute',
              right: 18,
              bottom: 10,
              width: 42,
              height: 4,
              borderRadius: 99,
              background: theme.accent,
            }}
          />
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: theme.id === 'DEFAULT' ? pad : 200,
          top: 290,
          zIndex: 6,
          width: theme.id === 'DEFAULT' ? '22%' : 240,
          color: ST.white,
          textShadow: '0 6px 16px rgba(0,0,0,.35)',
        }}
      >
        <div
          style={{
            width: 58,
            height: 6,
            background: theme.accent,
            borderRadius: 99,
            marginBottom: 14,
          }}
        />
        <div
          style={{
            fontSize: 20,
            fontWeight: 900,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            opacity: 0.88,
          }}
        >
          {theme.tagline1}
        </div>
        <div
          style={{
            marginTop: 6,
            fontSize: theme.tagline2.length > 12 ? 34 : 44,
            fontWeight: 900,
            lineHeight: 0.95,
            letterSpacing: '-0.035em',
            whiteSpace: 'pre-line',
          }}
        >
          {theme.tagline2}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: pad,
          bottom: 28,
          zIndex: 10,
        }}
      >
        <BarcodeVisual value={item.barcode} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: '30%',
          top: '14%',
          width: '44%',
          height: '74%',
          zIndex: 5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <div
          aria-hidden
          style={{
            position: 'absolute',
            left: '13%',
            right: '13%',
            bottom: '1%',
            height: '14%',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0,0,0,.16) 0%, rgba(0,0,0,0) 72%)',
            filter: 'blur(10px)',
          }}
        />

        {item.imageUrl ? (
          <TransparentProductImage src={item.imageUrl} alt={item.productName} />
        ) : (
          <div
            style={{
              width: '72%',
              aspectRatio: '1 / 1',
              borderRadius: 24,
              border: '2px dashed #D5CCC8',
              display: 'grid',
              placeItems: 'center',
              color: ST.muted,
              background: 'rgba(255,255,255,.55)',
            }}
          >
            Product image
          </div>
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          right: 28,
          top: '28%',
          width: '30%',
          zIndex: 9,
        }}
      >
        <PriceDisplay
          price={price}
          unit={unit}
          brand={theme.panel}
          accent={theme.accent}
          eachFrom={theme.panel}
          eachTo={theme.panelDark}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: '53%',
          right: pad,
          bottom: 48,
          zIndex: 8,
          textAlign: 'right',
        }}
      >
        <div
          style={{
            marginLeft: 'auto',
            marginBottom: 10,
            width: 62,
            height: 5,
            background: theme.accent,
            borderRadius: 99,
          }}
        />
        <div
          style={{
            fontSize: 38,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: '-0.035em',
            color: ST.ink,
            textTransform: 'uppercase',
            overflowWrap: 'anywhere',
          }}
        >
          {name || 'PRODUCT NAME'}
        </div>
        {(weight || brand) && (
          <div
            style={{
              marginTop: 8,
              fontSize: 17,
              fontWeight: 800,
              letterSpacing: '0.08em',
              lineHeight: 1.2,
              color: ST.muted,
              textTransform: 'uppercase',
            }}
          >
            {[weight, brand].filter(Boolean).join('  ·  ')}
          </div>
        )}
      </div>

      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 12,
          border: '1px solid rgba(99,16,19,.13)',
          borderRadius: 16,
          zIndex: 20,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}

export function ShelfTalkerPreviewFit({
  item,
  className = '',
}: {
  item: PromotionItem;
  className?: string;
}) {
  return (
    <FitPreview className={className}>
      <ShelfTalkerLabel item={item} />
    </FitPreview>
  );
}
