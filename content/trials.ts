import type { Card, Fault, Job } from '../src/game/golem';
import type { Contender } from '../src/game/scales';
import type { L10n } from '../src/lib/types';

/** Words of the five trials. The tale itself is in story.ts. */
const l = (es: string, en: string, ja: string): L10n => ({ es, en, ja });

// ───────────── The Tower of the Scales ─────────────

export const CONTENDERS: Record<Contender, { name: L10n; boast: L10n }> = {
  vector: {
    name: l('El Vidente', 'The Seer', '予見者'),
    boast: l(
      'Yo no leo palabras. Yo leo lo que quieres decir.',
      'I do not read words. I read what you mean.',
      '私は言葉を読まない。おまえの言いたいことを読む。',
    ),
  },
  lexical: {
    name: l('El Escriba', 'The Scribe', '書記'),
    boast: l(
      'Si la palabra está escrita, la encuentro. Si no, no existe.',
      'If the word is written, I find it. If not, it does not exist.',
      '書かれた言葉なら必ず見つける。書かれていなければ、存在しない。',
    ),
  },
  hybrid: {
    name: l('Las Gemelas', 'The Twins', '双子'),
    boast: l(
      'Una lee, la otra entiende. Casi nunca discutimos.',
      'One of us reads, the other understands. We hardly ever argue.',
      'ひとりが読み、ひとりが理解する。けんかはめったにしないわ。',
    ),
  },
};

export const GOLDEN = {
  name: l('El Dorado', 'The Golden One', '黄金の者'),
  boast: l(
    'Yo lo reordeno todo con mejor criterio. No hace falta que me peses. ¿No ves cómo brillo?',
    'I reorder everything with better judgement. No need to weigh me. Can’t you see how I shine?',
    '私がより良い基準ですべてを並べ替えよう。量る必要はない。この輝きが見えないのか?',
  ),
  let: l(
    'Lo dejas pasar sin pesarlo. Al día siguiente todo va más lento y nadie sabe por qué.',
    'You let him through without weighing him. The next day everything is slower and nobody knows why.',
    '量らずに通した。翌日、すべてが遅くなり、誰にも理由がわからない。',
  ),
  weighed: l(
    'Acierta menos que sin él: de 0,92 a 0,85. Y tarda unos 4,8 segundos más. Fuera.',
    'He gets fewer right than without him: from 0.92 down to 0.85. And he takes about 4.8 seconds more. Out.',
    '彼がいないほうが当たる。0.92から0.85へ。しかも約4.8秒遅い。帰れ。',
  ),
};

export const SCALES = {
  first: l(
    'Tres aspirantes a guardar el Archivo. Han contestado ocho preguntas cada uno, en japonés. Míralos en la balanza.',
    'Three contenders to keep the Archive. Each has answered eight questions, in Japanese. See them on the scales.',
    '書庫の番人の候補が三人。それぞれ八つの問いに、日本語で答えた。秤で見てみろ。',
  ),
  hasty: l(
    '¿Con ocho preguntas? Con ocho preguntas, hasta mi cabra empata.',
    'With eight questions? With eight questions, even my goat gets a draw.',
    '八問でか? 八問なら、うちのヤギでも引き分けるぞ。',
  ),
  second: l(
    'Las mismas ocho, también en inglés y en español. Son veinticuatro casos. Ahora sí se nota el peso.',
    'The same eight, in English and in Spanish too. That makes twenty-four cases. Now you can feel the weight.',
    '同じ八問を、英語とスペイン語でも。合わせて二十四件だ。これで重さがわかる。',
  ),
  wrong: l(
    'Mira otra vez los platos. No te enamores de la frase.',
    'Look at the pans again. Don’t fall in love with the line.',
    'もう一度、皿を見ろ。台詞に惚れるな。',
  ),
  right: l(
    'Ellas, sí. No porque lo digan. Porque pesan.',
    'Them, yes. Not because they say so. Because they weigh more.',
    'そう、彼女たちだ。そう言うからではない。重いからだ。',
  ),
};

// ───────────── The Citadel of the Golems ─────────────

export const JOB_TEXT: Record<Job, { title: L10n; order: L10n; done: L10n }> = {
  supper: {
    title: l('Una cena para Oswin', 'Supper for Oswin', 'オズウィンの夕食'),
    order: l(
      'OSWIN TIENE HAMBRE. UNA VEZ LE CONTÓ A SIETE QUÉ NO PUEDE COMER. SIETE YA NO CAE.',
      'OSWIN IS HUNGRY. HE ONCE TOLD SEVEN WHAT HE CANNOT EAT. SEVEN HAS LOST IT.',
      'オズウィンハ 空腹。食ベラレナイ 物ヲ 昔 聞イタ。セブンハ 思イ出セナイ。',
    ),
    done: l(
      'SOPA SIN SETAS. OSWIN SONRIÓ. SIETE NO SABÍA QUE ESO SE PODÍA HACER.',
      'SOUP WITHOUT MUSHROOMS. OSWIN SMILED. SEVEN DID NOT KNOW THAT COULD BE DONE.',
      'キノコナシノ スープ。オズウィンガ 笑ッタ。ソンナコトガ デキルトハ。',
    ),
  },
  gate: {
    title: l('Abrir la puerta del dique', 'Open the dam gate', '水門を開ける'),
    order: l(
      'HAY QUE LLEVAR GRANO AL OTRO LADO. LA PUERTA, UNA VEZ ABIERTA, NO SE CIERRA.',
      'THE GRAIN MUST GO ACROSS. ONCE OPEN, THE GATE DOES NOT CLOSE.',
      '穀物ヲ 向コウ側ヘ 運ブ。門ハ 一度 開ケタラ 閉ジナイ。',
    ),
    done: l(
      'SIETE MIRÓ, PREGUNTÓ Y ALGUIEN DIJO QUE SÍ. NO SE HA INUNDADO NADA. PRIMERA VEZ.',
      'SEVEN LOOKED, ASKED, AND SOMEONE SAID YES. NOTHING IS FLOODED. FIRST TIME.',
      '見テ 尋ネテ 誰カガ「ヨシ」ト 言ッタ。何モ 水没シテイナイ。初メテダ。',
    ),
  },
};

export const CARD_TEXT: Record<Card, L10n> = {
  look: l('Mirar', 'Look', '見る'),
  ask: l('Pedir permiso', 'Ask permission', '許可を求める'),
  open: l('Abrir la puerta', 'Open the gate', '門を開ける'),
  carry: l('Llevar el grano', 'Carry the grain', '穀物を運ぶ'),
  run: l('Echar a correr', 'Run', '走りだす'),
  remember: l('Recordar', 'Remember', '思い出す'),
  cook: l('Cocinar', 'Cook', '料理する'),
  serve: l('Servir', 'Serve', '配膳する'),
};

export const FAULTS: Record<Fault, L10n> = {
  servedNothing: l(
    'Ha servido un plato vacío con mucha ceremonia.',
    'It has served an empty plate with great ceremony.',
    '空の皿を、とても丁寧に運んだ。',
  ),
  forgotWho: l(
    'Ha hecho sopa de setas. Si hubiera recordado antes de cocinar…',
    'It has made mushroom soup. If only it had remembered before cooking…',
    'キノコのスープを作った。料理の前に思い出していれば……',
  ),
  openedBlind: l(
    'Ha abierto sin mirar. Detrás había un río.',
    'It opened without looking. There was a river behind.',
    '見ずに開けた。向こうは川だった。',
  ),
  openedUnasked: l(
    'Ha abierto sin preguntar. Lo que no se puede deshacer necesita un sí de alguien.',
    'It opened without asking. What cannot be undone needs someone to say yes.',
    '聞かずに開けた。元に戻せないことには、誰かの「はい」が要る。',
  ),
  hitTheGate: l(
    'Ha llevado el grano hasta la puerta cerrada. Y ha seguido andando.',
    'It carried the grain up to the closed gate. And kept walking.',
    '閉まった門まで穀物を運び、そのまま歩き続けた。',
  ),
  ran: l(
    'Ha echado a correr. Nadie le ha dicho hacia dónde. Volverá.',
    'It started running. Nobody told it where to. It will be back.',
    '走りだした。どこへとは誰も言わなかった。そのうち戻る。',
  ),
  unfinished: l(
    'Se ha quedado quieto, a medias. Le falta el último paso.',
    'It stopped halfway. The last step is missing.',
    '途中で止まった。最後の一手が足りない。',
  ),
};

// ───────────── The Forge ─────────────

export const PIECES: { name: L10n; part: L10n; done: L10n }[] = [
  {
    name: l('La espiga', 'The tang', '茎'),
    part: l('Datos', 'Data', 'データ'),
    done: l(
      'No se ve, pero lo aguanta todo.',
      'You can’t see it, but it holds everything.',
      '見えないけど、全部を支えてる。',
    ),
  },
  {
    name: l('La hoja', 'The blade', '刃'),
    part: l('API', 'API', 'API'),
    done: l(
      'Corta solo por donde debe.',
      'It cuts only where it should.',
      '切るべきところだけを切る。',
    ),
  },
  {
    name: l('La empuñadura', 'The grip', '柄'),
    part: l('Interfaz', 'Interface', '画面'),
    done: l(
      'Hecha para la mano, no para el herrero.',
      'Made for the hand, not for the smith.',
      '鍛冶のためじゃない、使う手のための形。',
    ),
  },
  {
    name: l('El temple', 'The quench', '焼き入れ'),
    part: l('Despliegue', 'Deployment', 'デプロイ'),
    done: l(
      'Y al agua. Hasta que no sale de aquí, no es una espada.',
      'And into the water. Until it leaves this place, it isn’t a sword.',
      'そして水へ。ここを出るまでは、剣とは呼べない。',
    ),
  },
];

export const BLOWS = {
  cold: l(
    'Frío. Eso ha sonado a campana.',
    'Cold. That rang like a bell.',
    '冷たい。鐘みたいな音がした。',
  ),
  burnt: l(
    'Pasado. Si echa chispas, ya es tarde.',
    'Too late. If it’s spitting, you’ve missed it.',
    '熱しすぎ。火花が散ったら、もう遅い。',
  ),
};
