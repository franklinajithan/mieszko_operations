import { LeafletTheme } from '../types';

export interface LeafletThemeTokens {
  id: LeafletTheme;
  label: string;
  panel: string;
  panelDark: string;
  accent: string;
  canvasFrom: string;
  canvasTo: string;
  cream: string;
  periodBg: string;
  tagline1: string;
  tagline2: string;
  promoBadge: string;
  panelFill?: string;
  divider: string;
}

export const LEAFLET_THEME_OPTIONS: { id: LeafletTheme; label: string }[] = [
  { id: 'DEFAULT', label: 'Default' },
  { id: 'CHRISTMAS', label: 'Christmas' },
  { id: 'EASTER', label: 'Easter' },
  { id: 'WINTER', label: 'Winter' },
  { id: 'SUMMER', label: 'Summer' },
  { id: 'DONUT_DAY', label: 'Donut Day' },
  { id: 'HIT_PROMO', label: 'Hit Promo' },
  { id: 'HALLOWEEN', label: 'Halloween' },
  { id: 'VALENTINES', label: "Valentine's" },
  { id: 'BLACK_FRIDAY', label: 'Black Friday' },
  { id: 'NEW_YEAR', label: 'New Year' },
];

const goldTrim = 'linear-gradient(180deg, #FFE176 0%, #E5B52A 50%, #F7CF4D 100%)';

export const LEAFLET_THEMES: Record<LeafletTheme, LeafletThemeTokens> = {
  DEFAULT: {
    id: 'DEFAULT',
    label: 'Default',
    panel: '#B32025',
    panelDark: '#85181C',
    accent: '#F4C542',
    canvasFrom: '#FFFDFB',
    canvasTo: '#F1E8DF',
    cream: 'linear-gradient(180deg, rgba(247,239,231,.72) 0%, rgba(255,255,255,.25) 48%, rgba(244,235,225,.66) 100%)',
    periodBg: '#FFF8F2',
    tagline1: "THIS WEEK'S",
    tagline2: 'GREAT VALUE',
    promoBadge: 'PROMOTION',
    divider: goldTrim,
  },
  CHRISTMAS: {
    id: 'CHRISTMAS',
    label: 'Christmas',
    panel: '#BA1722',
    panelDark: '#67070D',
    accent: '#E5B52A',
    canvasFrom: '#FFF9F1',
    canvasTo: '#F7F0E8',
    cream: 'linear-gradient(180deg, #FFF9F1 0%, #F7F0E8 100%)',
    periodBg: '#FFF8F2',
    tagline1: 'CHRISTMAS',
    tagline2: 'GREAT\nVALUE',
    promoBadge: 'PROMOTION',
    divider: goldTrim,
    panelFill: `
      radial-gradient(circle at 22% 32%, rgba(255,70,70,.26) 0%, transparent 34%),
      radial-gradient(circle at 25% 70%, rgba(255,200,80,.10) 0%, transparent 28%),
      linear-gradient(145deg, #67070D 0%, #920D15 35%, #BA1722 100%)
    `,
  },
  EASTER: {
    id: 'EASTER',
    label: 'Easter',
    panel: '#6B3D8A',
    panelDark: '#4A2764',
    accent: '#F2C94C',
    canvasFrom: '#FFF9FC',
    canvasTo: '#F7EAF4',
    cream: 'linear-gradient(180deg, #FFF9FC 0%, #F7EAF4 100%)',
    periodBg: '#FFF7FB',
    tagline1: 'HOPPY',
    tagline2: 'EASTER',
    promoBadge: 'EASTER',
    divider: goldTrim,
    panelFill: `
      radial-gradient(circle at 20% 30%, rgba(255,180,220,.22) 0%, transparent 36%),
      linear-gradient(145deg, #4A2764 0%, #6B3D8A 42%, #8B5AA8 100%)
    `,
  },
  WINTER: {
    id: 'WINTER',
    label: 'Winter',
    panel: '#1E3A5F',
    panelDark: '#12263F',
    accent: '#D4E4F2',
    canvasFrom: '#F4F8FC',
    canvasTo: '#D9E4EF',
    cream: 'linear-gradient(180deg, #F4F8FC 0%, #E4EEF6 100%)',
    periodBg: '#F3F7FB',
    tagline1: 'COLD DAYS',
    tagline2: 'WINTER WARMERS',
    promoBadge: 'WINTER',
    divider: 'linear-gradient(180deg, #F4FBFF 0%, #C9D6E3 50%, #E8F2FA 100%)',
    panelFill: `
      radial-gradient(circle at 30% 20%, rgba(180,210,255,.22) 0%, transparent 40%),
      linear-gradient(145deg, #12263F 0%, #1E3A5F 50%, #2A5278 100%)
    `,
  },
  SUMMER: {
    id: 'SUMMER',
    label: 'Summer',
    panel: '#0E7C7B',
    panelDark: '#085958',
    accent: '#F5A623',
    canvasFrom: '#FFFBEA',
    canvasTo: '#FDE7C7',
    cream: 'linear-gradient(180deg, #FFFBEA 0%, #FDE7C7 100%)',
    periodBg: '#FFF8E8',
    tagline1: 'SUNNY',
    tagline2: 'SUMMER DEALS',
    promoBadge: 'SUMMER',
    divider: goldTrim,
    panelFill: `
      radial-gradient(circle at 18% 24%, rgba(255,220,80,.2) 0%, transparent 32%),
      linear-gradient(145deg, #085958 0%, #0E7C7B 48%, #1AA39A 100%)
    `,
  },
  DONUT_DAY: {
    id: 'DONUT_DAY',
    label: 'Donut Day',
    panel: '#C45C7A',
    panelDark: '#8E3D58',
    accent: '#F4C6A5',
    canvasFrom: '#FFF6F8',
    canvasTo: '#F8D9E4',
    cream: 'linear-gradient(180deg, #FFF6F8 0%, #F8D9E4 100%)',
    periodBg: '#FFF4F7',
    tagline1: 'TODAY ONLY',
    tagline2: 'DONUT DAY',
    promoBadge: 'DONUT DAY',
    divider: goldTrim,
  },
  HIT_PROMO: {
    id: 'HIT_PROMO',
    label: 'Hit Promo',
    panel: '#C1121F',
    panelDark: '#780000',
    accent: '#FFD60A',
    canvasFrom: '#FFFDF5',
    canvasTo: '#F5E6C8',
    cream: 'linear-gradient(180deg, #FFFDF5 0%, #F5E6C8 100%)',
    periodBg: '#FFF8E1',
    tagline1: "THIS WEEK'S",
    tagline2: 'HIT PROMO',
    promoBadge: 'HIT PROMO',
    divider: 'linear-gradient(180deg, #FFE566 0%, #FFD60A 50%, #F4C400 100%)',
  },
  HALLOWEEN: {
    id: 'HALLOWEEN',
    label: 'Halloween',
    panel: '#2B1240',
    panelDark: '#14081F',
    accent: '#F4A261',
    canvasFrom: '#FFF8F1',
    canvasTo: '#F3E2D0',
    cream: 'linear-gradient(180deg, #FFF8F1 0%, #F3E2D0 100%)',
    periodBg: '#FFF4EA',
    tagline1: 'SPOOKY',
    tagline2: 'SAVINGS',
    promoBadge: 'HALLOWEEN',
    divider: 'linear-gradient(180deg, #FFB347 0%, #E76F00 50%, #F4A261 100%)',
    panelFill: `
      radial-gradient(circle at 70% 18%, rgba(255,160,60,.18) 0%, transparent 28%),
      linear-gradient(145deg, #14081F 0%, #2B1240 45%, #3D1B5C 100%)
    `,
  },
  VALENTINES: {
    id: 'VALENTINES',
    label: "Valentine's",
    panel: '#8E1C36',
    panelDark: '#5C1022',
    accent: '#E8C547',
    canvasFrom: '#FFF7F8',
    canvasTo: '#F8E4E8',
    cream: 'linear-gradient(180deg, #FFF7F8 0%, #F8E4E8 100%)',
    periodBg: '#FFF4F6',
    tagline1: 'LOVE',
    tagline2: 'THE PRICE',
    promoBadge: "VALENTINE'S",
    divider: goldTrim,
    panelFill: `
      radial-gradient(circle at 24% 40%, rgba(255,120,150,.2) 0%, transparent 36%),
      linear-gradient(145deg, #5C1022 0%, #8E1C36 48%, #B42345 100%)
    `,
  },
  BLACK_FRIDAY: {
    id: 'BLACK_FRIDAY',
    label: 'Black Friday',
    panel: '#111111',
    panelDark: '#000000',
    accent: '#FFE566',
    canvasFrom: '#FAFAF8',
    canvasTo: '#E8E4DC',
    cream: 'linear-gradient(180deg, #FAFAF8 0%, #EEEAE2 100%)',
    periodBg: '#FFF8E1',
    tagline1: 'BLACK',
    tagline2: 'FRIDAY',
    promoBadge: 'BLACK FRIDAY',
    divider: 'linear-gradient(180deg, #FFF3A0 0%, #FFE566 50%, #E6C200 100%)',
    panelFill: 'linear-gradient(145deg, #000000 0%, #161616 50%, #2A2A2A 100%)',
  },
  NEW_YEAR: {
    id: 'NEW_YEAR',
    label: 'New Year',
    panel: '#1A0A12',
    panelDark: '#0A0408',
    accent: '#E8C547',
    canvasFrom: '#FFFDF8',
    canvasTo: '#F3E8D4',
    cream: 'linear-gradient(180deg, #FFFDF8 0%, #F3E8D4 100%)',
    periodBg: '#FFF8EC',
    tagline1: 'HAPPY',
    tagline2: 'NEW YEAR',
    promoBadge: 'NEW YEAR',
    divider: goldTrim,
    panelFill: `
      radial-gradient(circle at 30% 20%, rgba(232,197,71,.18) 0%, transparent 32%),
      linear-gradient(145deg, #0A0408 0%, #3B0D18 48%, #6B1324 100%)
    `,
  },
};

export function resolveLeafletTheme(id?: string | null): LeafletThemeTokens {
  if (id && id in LEAFLET_THEMES) return LEAFLET_THEMES[id as LeafletTheme];
  return LEAFLET_THEMES.DEFAULT;
}
