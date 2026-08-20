import React from 'react';
import { ChristmasArtwork } from './ChristmasArtwork';
import { WinterArtwork } from './WinterArtwork';
import { EasterArtwork } from './EasterArtwork';
import { SummerArtwork } from './SummerArtwork';
import { HalloweenArtwork } from './HalloweenArtwork';
import { ValentinesArtwork } from './ValentinesArtwork';
import { BlackFridayArtwork } from './BlackFridayArtwork';
import { NewYearArtwork } from './NewYearArtwork';
import { DonutDayArtwork } from './DonutDayArtwork';
import { HitPromoArtwork } from './HitPromoArtwork';

export function ThemeArtwork({ themeId }: { themeId: string }) {
  switch (themeId) {
    case 'CHRISTMAS':
      return <ChristmasArtwork />;
    case 'WINTER':
      return <WinterArtwork />;
    case 'EASTER':
      return <EasterArtwork />;
    case 'SUMMER':
      return <SummerArtwork />;
    case 'HALLOWEEN':
      return <HalloweenArtwork />;
    case 'VALENTINES':
      return <ValentinesArtwork />;
    case 'BLACK_FRIDAY':
      return <BlackFridayArtwork />;
    case 'NEW_YEAR':
      return <NewYearArtwork />;
    case 'DONUT_DAY':
      return <DonutDayArtwork />;
    case 'HIT_PROMO':
      return <HitPromoArtwork />;
    default:
      return null;
  }
}
