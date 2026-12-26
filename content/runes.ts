import type { Rune } from '../src/lib/types';

/**
 * Words the traveller casts in the Forest of Echoes, two at a time. Their real
 * vectors decide the blow, so after touching any of them run `npm run build:brain`.
 */
export const runes: Rune[] = [
  { id: 'animal', word: { en: 'animal', es: 'animal', ja: '動物' } },
  { id: 'wings', word: { en: 'wings', es: 'alas', ja: '翼' } },
  { id: 'cold', word: { en: 'cold', es: 'frío', ja: '寒さ' } },
  { id: 'sky', word: { en: 'sky', es: 'cielo', ja: '空' } },
  { id: 'voice', word: { en: 'voice', es: 'voz', ja: '声' } },
  { id: 'sleep', word: { en: 'sleep', es: 'dormir', ja: '眠り' } },
  { id: 'wood', word: { en: 'wood', es: 'madera', ja: '木材' } },
  { id: 'sea', word: { en: 'sea', es: 'mar', ja: '海' } },
  { id: 'king', word: { en: 'king', es: 'rey', ja: '王' } },
];

/** Things that lost their name, in the order they are met. */
export const echoes: Rune[] = [
  { id: 'bird', word: { en: 'bird', es: 'pájaro', ja: '鳥' } },
  { id: 'snow', word: { en: 'snow', es: 'nieve', ja: '雪' } },
  { id: 'lullaby', word: { en: 'lullaby', es: 'nana para dormir', ja: '子守唄' } },
];
