/** Where on the scale of heat, 0–1, the metal takes the blow. */
export const GLOWING = { from: 0.62, to: 0.84 };

export type Blow = 'cold' | 'good' | 'burnt';

export const strikeAt = (heat: number): Blow =>
  heat < GLOWING.from ? 'cold' : heat > GLOWING.to ? 'burnt' : 'good';

/** Heat of the metal after some seconds in the fire: up and down, faster with each piece. */
export const heatAt = (seconds: number, piece: number): number =>
  0.5 - 0.5 * Math.cos(seconds * (1.5 + piece * 0.25));

/** The same heat in four steps, for whoever asked for nothing to move. */
export const PUMPED = [0.1, 0.42, 0.73, 0.95];
