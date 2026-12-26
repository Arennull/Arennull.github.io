import type { Lang } from '../lib/types';

const en = {
  play: 'Set out',
  cv: 'Projects and CV',
  dragon: 'See the dragon',
  language: 'Language',
  back: 'Back',
  loading: 'Drawing the valley…',
  failed: 'Your browser cannot draw the valley. Everything I have done is in the CV.',
  story: 'Once the beacons burned. Now a voice without sources rules the valley.',
  walk: 'The beacon is on the hill, across the river.',
  keys: 'WASD or arrows to walk · click to go there · drag to look around',
  touch: 'Tap to walk · drag to look around',
  near: 'The wood is dry. It only needs a flame.',
  light: 'Light the beacon',
  take: 'Take me to the beacon',
  lit: 'One by one, the peaks answer.',
  dragonLine:
    'The Hallucination. Its wings are written with what a model says when it does not know.',
};
export type RealmStrings = typeof en;

const es: RealmStrings = {
  play: 'Emprender el camino',
  cv: 'Proyectos y CV',
  dragon: 'Ver al dragón',
  language: 'Idioma',
  back: 'Volver',
  loading: 'Dibujando el valle…',
  failed: 'Tu navegador no puede dibujar el valle. Todo lo que he hecho está en el CV.',
  story: 'Hubo un tiempo en que las almenaras ardían. Hoy una voz sin fuentes gobierna el valle.',
  walk: 'La almenara está en la colina, al otro lado del río.',
  keys: 'WASD o flechas para andar · clic para ir allí · arrastra para mirar',
  touch: 'Toca para andar · arrastra para mirar',
  near: 'La leña está seca. Solo falta una llama.',
  light: 'Encender la almenara',
  take: 'Llévame a la almenara',
  lit: 'Una a una, las cumbres responden.',
  dragonLine: 'La Alucinación. Sus alas están escritas con lo que dice un modelo cuando no sabe.',
};

const ja: RealmStrings = {
  play: '旅に出る',
  cv: 'プロジェクトと履歴書',
  dragon: '竜を見る',
  language: '言語',
  back: '戻る',
  loading: '谷を描いています…',
  failed: 'このブラウザでは谷を描けません。これまでの仕事は履歴書にあります。',
  story: 'かつて烽火は燃えていた。今は根拠のない声が谷を支配している。',
  walk: '烽火台は川の向こう、丘の上にある。',
  keys: 'WASDか矢印キーで歩く · クリックで移動 · ドラッグで見回す',
  touch: 'タップで歩く · ドラッグで見回す',
  near: '薪は乾いている。あとは火だけだ。',
  light: '烽火を灯す',
  take: '烽火台へ行く',
  lit: 'ひとつ、またひとつ、峰が応える。',
  dragonLine: 'ハルシネーション。その翼は、モデルが知らないときに口にする言葉で書かれている。',
};

export const realmStrings: Record<Lang, RealmStrings> = { en, es, ja };
