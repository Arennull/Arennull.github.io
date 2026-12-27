import type { RubbingId } from '../src/game/story';
import type { L10n } from '../src/lib/types';
import type { LookId, Zone } from '../src/world/level';

/** What the land says: inscriptions, things to look at, and the encounter on the hill. */

export const GLYPHS: Record<RubbingId, { glyph: string; verse: L10n }> = {
  bridge: {
    glyph: 'OR',
    verse: { es: 'Primero fue la piedra.', en: 'First there was the stone.' },
  },
  grove: {
    glyph: 'THA',
    verse: { es: 'Después, quien la labró.', en: 'Then, the one who carved it.' },
  },
  lookout: {
    glyph: 'VEL',
    verse: {
      es: 'Al final, quien la mira desde lejos.',
      en: 'At last, the one who watches it from afar.',
    },
  },
};

export const LOOKS: Record<LookId, readonly L10n[]> = {
  signpost: [
    {
      es: 'A poniente, la arboleda. A levante, el mirador. Al norte, el camino sube y el letrero se ha caído.',
      en: 'West, the grove. East, the lookout. North, the road climbs, and its sign has fallen.',
    },
  ],
  well: [
    {
      es: 'El agua está quieta. Por un momento te devuelve una luz en la colina que ya no está.',
      en: 'The water is still. For a moment it gives back a light on the hill that is no longer there.',
    },
  ],
  bench: [
    {
      es: 'Alguien gastó este banco esperando a que se encendiera la baliza.',
      en: 'Someone wore this bench down, waiting for the beacon to light.',
    },
  ],
  cart: [
    {
      es: 'Un carro cargado para marcharse. La hierba ya le crece entre los radios.',
      en: 'A cart loaded to leave. Grass already grows between its spokes.',
    },
  ],
};

export const SENTINEL_TEXT = {
  /** Before him, without having spoken to anyone. */
  unknown: [
    {
      es: 'Una armadura de piedra, de pie ante el altar. En su pecho late algo claro.',
      en: 'A suit of stone armour, standing before the altar. Something pale beats in its chest.',
    },
    {
      es: 'Entre las placas hay letras gastadas. Esperan algo.',
      en: 'There are worn letters between the plates. They are waiting for something.',
    },
  ],
  known: [
    {
      es: 'El guardián. La piedra de señal late en su pecho, como dijo Edric.',
      en: 'The guardian. The signal stone beats in his chest, as Edric said.',
    },
  ],
  ready: [
    {
      es: 'El guardián espera. Tienes las tres partes de su nombre.',
      en: 'The guardian waits. You hold the three parts of his name.',
    },
  ],
  flicker: [
    {
      es: 'Las letras tiemblan. Casi. No era ese el orden.',
      en: 'The letters tremble. Almost. That was not the order.',
    },
  ],
  wakes: [
    {
      es: 'Las letras se apagan. La piedra da un paso.',
      en: 'The letters go out. The stone takes a step.',
    },
  ],
  named: [
    {
      es: 'Orthavel.',
      en: 'Orthavel.',
    },
    {
      es: 'La piedra inclina la cabeza. Hacía años que nadie la llamaba.',
      en: 'The stone bows its head. Nobody had called it for years.',
    },
  ],
  broken: [
    {
      es: 'Las letras se sueltan una a una y se las lleva el viento.',
      en: 'The letters come loose, one by one, and the wind takes them.',
    },
  ],
  fell: [
    {
      es: 'Despiertas en la hierba. Arriba, la piedra vuelve a estar quieta.',
      en: 'You wake up on the grass. Above, the stone is still again.',
    },
  ],
} as const satisfies Record<string, readonly L10n[]>;

export const RITUAL: readonly L10n[] = [
  {
    es: 'La piedra encaja. Las runas recuerdan.',
    en: 'The stone fits. The runes remember.',
  },
];

/** Shown the first time each place is reached. */
export const PLACES: Partial<Record<Zone, L10n>> = {
  village: { es: 'Valdabruma', en: 'Valdabruma' },
  river: { es: 'El puente viejo', en: 'The old bridge' },
  grove: { es: 'La arboleda', en: 'The grove' },
  lookout: { es: 'El mirador', en: 'The lookout' },
  ruins: { es: 'El claustro roto', en: 'The broken cloister' },
};

export const EDGE: L10n = {
  es: 'La bruma se cierra. Por aquí no hay camino.',
  en: 'The mist closes in. There is no road this way.',
};
