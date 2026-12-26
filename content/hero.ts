import type { Color, Emblem, Helm, Hero, Metal, Oath, Weapon } from '../src/game/hero';
import type { L10n, Lang } from '../src/lib/types';

/**
 * What the visitor picks before the tale begins. Nothing here says whether the
 * knight is a man or a woman, and the lines about them must not either.
 */
const l = (es: string, en: string, ja: string): L10n => ({ es, en, ja });

export const HELM_NAMES: Record<Helm, L10n> = {
  plume: l('Penacho', 'Plume', '羽飾り'),
  wings: l('Alas', 'Wings', '翼'),
  horns: l('Cuernos', 'Horns', '角'),
  crown: l('Corona', 'Crown', '冠'),
  hood: l('Capucha', 'Hood', '頭巾'),
};

export const WEAPON_NAMES: Record<Weapon, L10n> = {
  sword: l('Espada', 'Sword', '剣'),
  axe: l('Hacha', 'Axe', '斧'),
  hammer: l('Martillo', 'Hammer', '槌'),
  spear: l('Lanza', 'Spear', '槍'),
};

export const METAL_NAMES: Record<Metal, L10n> = {
  steel: l('Acero', 'Steel', '鋼'),
  gold: l('Oro', 'Gold', '金'),
  copper: l('Cobre', 'Copper', '銅'),
  night: l('Noche', 'Night', '夜'),
};

export const COLOR_NAMES: Record<Color, L10n> = {
  crimson: l('Carmesí', 'Crimson', '紅'),
  azure: l('Azul', 'Azure', '蒼'),
  emerald: l('Esmeralda', 'Emerald', '翠'),
  violet: l('Violeta', 'Violet', '紫'),
  amber: l('Ámbar', 'Amber', '琥珀'),
  ivory: l('Marfil', 'Ivory', '象牙'),
};

export const EMBLEM_NAMES: Record<Emblem, L10n> = {
  flame: l('Llama', 'Flame', '炎'),
  star: l('Estrella', 'Star', '星'),
  moon: l('Luna', 'Moon', '月'),
  tree: l('Árbol', 'Tree', '樹'),
  tower: l('Torre', 'Tower', '塔'),
};

export const OATH_TEXT: Record<
  Oath,
  {
    name: L10n;
    /** The promise itself. */
    vow: L10n;
    /** What people call whoever made it. */
    epithet: L10n;
    /** What the dragon says about it when all is over. */
    payoff: L10n;
  }
> = {
  ask: {
    name: l('Preguntar', 'Ask', '問う'),
    vow: l(
      'Preguntaré, aunque no me guste la respuesta.',
      'I will ask, even if I dislike the answer.',
      '答えが気に入らなくても、問う。',
    ),
    epithet: l('quien pregunta', 'who asks', '問う者'),
    payoff: l(
      'Juraste preguntar. Hacía cien años que nadie me preguntaba algo de verdad.',
      'You swore to ask. Nobody had asked me a real question in a hundred years.',
      '問うと誓ったよね。本当の問いをもらったのは、百年ぶりだった。',
    ),
  },
  measure: {
    name: l('Medir', 'Measure', '量る'),
    vow: l(
      'No creeré nada sin pesarlo antes.',
      'I will believe nothing I have not weighed.',
      '量るまでは、何も信じない。',
    ),
    epithet: l('quien mide', 'who measures', '量る者'),
    payoff: l(
      'Juraste no creer nada sin pesarlo. Menos mal. Yo parecía enorme y era casi todo aire.',
      'You swore to weigh things before believing them. Just as well. I looked huge and was mostly air.',
      '量るまで信じないと誓ったよね。よかった。ぼくは大きく見えて、ほとんど空気だった。',
    ),
  },
  remember: {
    name: l('Recordar', 'Remember', '忘れない'),
    vow: l(
      'No dejaré a nadie en el olvido.',
      'I will let nobody be forgotten.',
      '誰のことも、忘れさせない。',
    ),
    epithet: l('quien recuerda', 'who remembers', '忘れぬ者'),
    payoff: l(
      'Juraste no dejar a nadie en el olvido. Ni siquiera a mí. Gracias.',
      'You swore to let nobody be forgotten. Not even me. Thank you.',
      '誰も忘れさせないと誓ったよね。ぼくのことさえも。ありがとう。',
    ),
  },
  build: {
    name: l('Construir', 'Build', '築く'),
    vow: l(
      'Lo que encuentre roto, lo arreglaré.',
      'What I find broken, I will mend.',
      '壊れたものは、直してみせる。',
    ),
    epithet: l('quien construye', 'who builds', '築く者'),
    payoff: l(
      'Juraste arreglar lo que estuviera roto. No sabía que también iba por mí.',
      'You swore to mend whatever was broken. I didn’t know that meant me too.',
      '壊れたものを直すと誓ったよね。ぼくのことも入ってるなんて、知らなかった。',
    ),
  },
};

/** One for each level, from the first step to the end of the tale. */
export const RANKS: L10n[] = [
  l('Aprendiz', 'Novice', '見習い'),
  l('Portachispas', 'Spark-bearer', '火花の担い手'),
  l('Portallamas', 'Flame-bearer', '炎の担い手'),
  l('Guardafuegos', 'Fire-keeper', '火の守り手'),
  l('Rompenieblas', 'Mist-breaker', '霧を払う者'),
  l('Luz del valle', 'Light of the valley', '谷の光'),
  l('Leyenda de Verumbra', 'Legend of Verumbra', 'ヴェルンブラの伝説'),
];

/** Names to start from, made up for this kingdom. */
export const NAME_IDEAS: Record<Lang, string[]> = {
  es: ['Alba', 'Bruma', 'Corvo', 'Dante', 'Elvar', 'Gala', 'Nuño', 'Sira', 'Teo', 'Vega'],
  en: [
    'Ash',
    'Bramble',
    'Corvin',
    'Juniper',
    'Hollis',
    'Linden',
    'Rowan',
    'Sable',
    'Thorne',
    'Wren',
  ],
  ja: ['アサギ', 'カイ', 'シオン', 'スバル', 'トウカ', 'ナギ', 'ハヤテ', 'ヒナタ', 'ミオ', 'レン'],
};

/** The name with what they are known for, as people say it aloud. */
export function titled({ name, oath }: Hero, lang: Lang): string {
  const epithet = OATH_TEXT[oath].epithet[lang];
  return lang === 'ja' ? `${epithet}${name}` : `${name}, ${epithet}`;
}

/** Puts the hero into a line: `{name}`, `{titled}` and `{payoff}`. */
export const fillIn = (text: string, hero: Hero, lang: Lang): string =>
  text.replace(/\{(name|titled|payoff)\}/g, (_, slot: string) =>
    slot === 'name'
      ? hero.name
      : slot === 'titled'
        ? titled(hero, lang)
        : OATH_TEXT[hero.oath].payoff[lang],
  );
