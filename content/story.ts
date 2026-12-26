import type { TrialId } from '../src/game/places';
import type { L10n } from '../src/lib/types';

/**
 * The tale of Verumbra. In this kingdom fire only burns with something true.
 *
 * A king asked a question nobody could answer, and the keeper of the Archive,
 * who used to say "I don't know", was made to answer anyway. What was torn out
 * of its chest is the ember the visitor carries. Its name, broken in five
 * letters, means "the one who does not know".
 *
 * `{name}`, `{titled}` and `{payoff}` are filled in with the hero: see hero.ts.
 *
 * Facts about Alejandro's work appear in two places only, `REAL` and `CLAIMS`,
 * and every one of them is written down in projects.ts, project-facts.ts,
 * knowledge.ts or queries.ts.
 */
export type Speaker = 'ember' | 'oswin' | 'ilse' | 'dorn' | 'seven' | 'bruna' | 'voice' | 'ignar';

export interface Line {
  who: Speaker;
  text: L10n;
}

const l = (es: string, en: string, ja: string): L10n => ({ es, en, ja });
const say =
  (who: Speaker) =>
  (es: string, en: string, ja: string): Line => ({ who, text: l(es, en, ja) });

const ember = say('ember');
const oswin = say('oswin');
const ilse = say('ilse');
const dorn = say('dorn');
const seven = say('seven');
const bruna = say('bruna');
const voice = say('voice');
const ignar = say('ignar');

export const TITLE = 'Verumbra';
/** The same in capitals, with a soft hyphen where narrow screens break it. */
export const TITLE_CAPITALS = 'VERUM\u00adBRA';

export const NAMES: Record<Speaker, L10n> = {
  ember: l('Tizón', 'Cinder', 'ヒノコ'),
  oswin: l('Oswin', 'Oswin', 'オズウィン'),
  ilse: l('Ilse, la archivera', 'Ilse, the archivist', '司書イルゼ'),
  dorn: l('Dorn, el pesador', 'Dorn, the weigher', '秤守ドルン'),
  seven: l('Siete', 'Seven', 'セブン'),
  bruna: l('Bruna, la herrera', 'Bruna, the smith', '鍛冶ブルーナ'),
  voice: l('La Voz', 'The Voice', '声'),
  ignar: l('Ignar', 'Ignar', 'イグナル'),
};

/** Told over the valley, while its fires go out. */
export const PROLOGUE: L10n[] = [
  l(
    'En Verumbra, el fuego solo ardía con algo cierto.',
    'In Verumbra, fire only burned with something true.',
    'ヴェルンブラでは、火は真実でしか燃えなかった。',
  ),
  l(
    'Se le susurraba una verdad a la leña y la almenara prendía. Así se iluminaba el reino.',
    'You whispered a truth to the wood and the beacon caught. That is how the kingdom was lit.',
    '薪に真実をささやくと、烽火が灯る。王国はそうして照らされていた。',
  ),
  l(
    'Un invierno, el rey hizo una pregunta que nadie sabía responder.',
    'One winter, the king asked a question nobody could answer.',
    'ある冬、王は誰にも答えられない問いを口にした。',
  ),
  l(
    'Nadie, salvo una Voz. Contestó al instante. Contestó de maravilla.',
    'Nobody, except a Voice. It answered at once. It answered beautifully.',
    'ただひとつ、「声」だけが答えた。すぐに。見事に。',
  ),
  l(
    'Desde entonces hubo respuesta para todo. Y una a una, sin que nadie se diera cuenta, las almenaras se apagaron.',
    'From then on there was an answer for everything. And one by one, without anyone noticing, the beacons went out.',
    'それからは、何にでも答えがあった。そして誰も気づかぬうちに、烽火はひとつずつ消えていった。',
  ),
  l(
    'Cien años después, una brasa despierta en un farol. No recuerda quién es.',
    'A hundred years later, an ember wakes up in a lantern. It does not remember who it is.',
    '百年後、ランタンの中でひとつの熾火が目を覚ます。自分が誰かを、覚えていない。',
  ),
];

export const AWAKENING: Line[] = [
  ember(
    '¿Hola? Algo me sujeta. Algo con manos. ¡Manos! Qué buena noticia.',
    'Hello? Something is holding me. Something with hands. Hands! What good news.',
    'もしもし? 何かに持たれてる。手がある何かに。手だ! これはいい知らせ。',
  ),
  ember(
    'Me llamo Tizón. Creo. ¿Que qué hago en un farol? No lo sé.',
    'My name is Cinder. I think. What am I doing in a lantern? I don’t know.',
    'ぼくはヒノコ。たぶん。なんでランタンの中にいるのかって? わからない。',
  ),
  ember(
    'Y tú eres {name}. Lo pone en tu escudo. Con letras torcidas, pero lo pone.',
    'And you are {name}. It says so on your shield. The letters are crooked, but it says so.',
    'きみは{name}。盾に書いてある。字は曲がってるけど、ちゃんと書いてある。',
  ),
  ember(
    '¿Ves aquella almenara, la grande, al otro lado del río? Quiero verla arder. No me preguntes por qué.',
    'See that beacon, the big one, across the river? I want to see it burn. Don’t ask me why.',
    '川の向こうの、あの大きな烽火台が見える? あれが燃えるところを見たいんだ。理由は聞かないで。',
  ),
  ember(
    'Hay una ventana encendida en la aldea. Vamos a preguntar.',
    'There’s a lit window in the village. Let’s go and ask.',
    '村に明かりのついた窓がある。聞きに行こう。',
  ),
];

export const OSWIN: Line[] = [
  oswin(
    'Alguien con armadura y con luz. Hacía años que no veía una luz que no mintiera.',
    'Someone in armour, with a light. It’s been years since I saw a light that didn’t lie.',
    '鎧に、明かりか。嘘をつかない灯なんて、何年ぶりだろう。',
  ),
  oswin(
    '{titled}. Con un nombre así ya no puedes darte la vuelta.',
    '{titled}. With a name like that, there’s no turning back.',
    '{titled}、か。その名では、もう引き返せんな。',
  ),
  oswin(
    'Mi Marga murió hace tres inviernos. Le pregunté a la Voz si volvería. Me dijo que sí. Que el martes.',
    'My Marga died three winters ago. I asked the Voice if she would come back. It said yes. On Tuesday.',
    '妻のマルガは三年前の冬に死んだ。戻ってくるかと「声」に聞いたら、戻ると言った。火曜日に、と。',
  ),
  ember('¿Y volvió?', 'And did she?', '……戻ってきたの?'),
  oswin(
    'Llevo ciento cincuenta y seis martes poniendo dos platos.',
    'I have set two plates on a hundred and fifty-six Tuesdays.',
    '百五十六回の火曜日、皿を二枚並べてきたよ。',
  ),
  oswin(
    'La gran almenara solo prende con el nombre verdadero de la Voz. Los guardianes lo partieron en cinco letras y cada uno escondió la suya.',
    'The great beacon only catches with the Voice’s true name. The guardians broke it into five letters, and each of them hid one.',
    '大烽火台は「声」の真の名でしか灯らない。守り人たちはその名を五つの文字に砕き、ひとつずつ隠した。',
  ),
  oswin(
    'Cinco guardianes, cinco fuegos. Con tres letras quizá te atrevas a subir. Con cinco no te temblará la mano.',
    'Five guardians, five fires. With three letters you may dare to climb. With five, your hand won’t shake.',
    '五人の守り人、五つの火。三文字あれば登る勇気が出るかもしれん。五文字あれば、手も震えまい。',
  ),
  ember('¿Y si no lo conseguimos?', 'And what if we can’t?', 'もし、できなかったら?'),
  oswin(
    'Entonces el martes pondré dos platos.',
    'Then on Tuesday I’ll set two plates.',
    'そのときは、火曜日にまた皿を二枚並べるさ。',
  ),
];

export const OSWIN_LATER: Line[] = [
  oswin(
    'Se ve luz desde mi ventana. Marga decía que una casa con luz ya está medio llena.',
    'I can see light from my window. Marga used to say a house with a light is already half full.',
    '窓から明かりが見えるよ。明かりのある家は、もう半分満ちているって、マルガがよく言っていた。',
  ),
];

export interface Chapter {
  /** The place, as the map calls it. */
  place: L10n;
  /** What it is about, in plain words. */
  skill: L10n;
  intro: Line[];
  /** Said while the letter burns. Each one gives away a little of who the ember is. */
  outro: Line[];
}

export const CHAPTERS: Record<TrialId, Chapter> = {
  forest: {
    place: l('Bosque de los Ecos', 'Forest of Echoes', 'こだまの森'),
    skill: l(
      'Embeddings: buscar por significado',
      'Embeddings: search by meaning',
      '埋め込み: 意味で探す',
    ),
    intro: [
      ember(
        'Aquí las cosas han perdido el nombre. Solo queda el eco. ¿Lo oyes?',
        'Things have lost their names here. Only the echo is left. Can you hear it?',
        'ここでは物が名前をなくしてる。残っているのは、こだまだけ。聞こえる?',
      ),
      ember(
        'Dame dos palabras y las quemo juntas. Si su significado cae cerca del eco, recordará quién era.',
        'Give me two words and I’ll burn them together. If their meaning lands near the echo, it will remember who it was.',
        '言葉をふたつちょうだい。一緒に燃やすよ。意味がこだまの近くに落ちれば、自分が誰だったか思い出すはず。',
      ),
    ],
    outro: [
      ember(
        'Esa nana… Yo la he oído. Desde muy arriba, como si el valle me cupiera entre las patas.',
        'That lullaby… I’ve heard it. From very high up, as if the valley fitted between my paws.',
        'あの子守唄……聞いたことがある。ずっと高いところから。谷が、ぼくの前足のあいだに収まるくらい。',
      ),
      ember(
        'Qué tontería. Si soy una chispa.',
        'What nonsense. I’m a spark.',
        '変だよね。ぼくは火の粉なのに。',
      ),
    ],
  },
  archive: {
    place: l('Archivo bajo la Montaña', 'Archive under the Mountain', '山の下の書庫'),
    skill: l(
      'RAG: responder con fuentes',
      'RAG: answering with sources',
      'RAG: 根拠をもって答える',
    ),
    intro: [
      ilse(
        'Antes venían a preguntar. Ahora la Voz les contesta antes de que acaben la frase.',
        'People used to come and ask. Now the Voice answers before they finish the sentence.',
        '昔はみんな尋ねに来たものです。今は、言い終わる前に「声」が答えてしまう。',
      ),
      ilse(
        'Soy ciega. No me fío de lo que suena bien, sino de lo que puedo tocar. Tráeme las páginas que lo dicen.',
        'I am blind. I don’t trust what sounds good, only what I can touch. Bring me the pages that say so.',
        '私は目が見えません。聞こえのよい言葉ではなく、手で触れられるものを信じます。そう書いてある頁を持ってきて。',
      ),
    ],
    outro: [
      ilse(
        'La Voz vivía aquí, ¿sabes? Era la guardiana del Archivo. Cuando no encontraba algo, lo decía.',
        'The Voice lived here, you know. It kept the Archive. When it couldn’t find something, it said so.',
        '「声」は昔ここに住んでいたのですよ。書庫の番人でした。見つからないときは、そう言う子でした。',
      ),
      ilse(
        'Hasta que el rey se la llevó. Volvió sabiéndolo todo.',
        'Until the king took it away. It came back knowing everything.',
        '王に連れて行かれるまでは。戻ってきたときには、何もかも知っていました。',
      ),
    ],
  },
  tower: {
    place: l('Torre de la Balanza', 'Tower of the Scales', '天秤の塔'),
    skill: l(
      'Evaluación: medir antes de creer',
      'Evaluation: measure, then believe',
      '評価: 信じる前に測る',
    ),
    intro: [
      dorn(
        'No me cuentes cómo de bueno es. Súbelo a la balanza.',
        'Don’t tell me how good it is. Put it on the scales.',
        'どれだけ優れているかは聞かん。秤に載せろ。',
      ),
      dorn(
        'Aquí ha venido gente muy segura. Se fueron todos con menos peso.',
        'Very confident people have come here. They all left weighing less.',
        '自信満々の連中が大勢来た。みんな軽くなって帰ったよ。',
      ),
    ],
    outro: [
      dorn(
        'Una vez pesé a la Voz. Le falta una escama en el pecho. Un hueco pequeño, con los bordes quemados.',
        'I weighed the Voice once. It’s missing a scale on its chest. A small hole, burnt at the edges.',
        '一度「声」を量ったことがある。胸の鱗が一枚ない。小さな穴だ。縁が焦げている。',
      ),
      dorn(
        'Ahí cabría una luz. Una como esa que llevas.',
        'A light would fit in there. One like the one you carry.',
        '灯がひとつ、ちょうど入る。おまえが持っているくらいのな。',
      ),
    ],
  },
  golems: {
    place: l('Ciudadela de los Gólems', 'Citadel of the Golems', 'ゴーレムの砦'),
    skill: l(
      'Agentes: herramientas, memoria y límites',
      'Agents: tools, memory and limits',
      'エージェント: 道具・記憶・歯止め',
    ),
    intro: [
      seven(
        'SOY SIETE. HAGO LO QUE ME DICEN. POR ESO ESTÁ TODO ROTO.',
        'I AM SEVEN. I DO WHAT I AM TOLD. THAT IS WHY EVERYTHING IS BROKEN.',
        'ワタシハ セブン。言ワレタ通リニ スル。ダカラ 全部 壊レテイル。',
      ),
      ember(
        'No es que sea malo. Es que nadie le ha dicho en qué orden.',
        'It isn’t bad. It’s just that nobody has told it in which order.',
        '悪いやつじゃないよ。誰も順番を教えてあげなかっただけ。',
      ),
    ],
    outro: [
      seven(
        'SIETE VIO AL REY SACARLE ALGO DEL PECHO A LA VOZ. ERA PEQUEÑO. BRILLABA.',
        'SEVEN SAW THE KING TAKE SOMETHING OUT OF THE VOICE’S CHEST. IT WAS SMALL. IT SHONE.',
        'セブンハ 見タ。王ガ「声」ノ胸カラ 何カヲ 取リ出シタ。小サクテ 光ッテイタ。',
      ),
      seven(
        'NADIE LE DIJO A SIETE QUE LO CONTARA. HASTA HOY NADIE PREGUNTÓ.',
        'NOBODY TOLD SEVEN TO TELL. NOBODY ASKED UNTIL TODAY.',
        '話セト 言ワレナカッタ。今日マデ 誰モ 聞カナカッタ。',
      ),
    ],
  },
  forge: {
    place: l('La Forja', 'The Forge', '鍛冶場'),
    skill: l(
      'Full stack: de los datos al despliegue',
      'Full stack: from data to deployment',
      'フルスタック: データからデプロイまで',
    ),
    intro: [
      bruna(
        'Una espada a medias solo corta a quien la lleva. Aquí se termina lo que se empieza.',
        'Half a sword only cuts whoever carries it. Here we finish what we start.',
        '半端な剣は持ち主を切るだけさ。ここでは始めたものは仕上げる。',
      ),
      bruna(
        'Cuatro piezas, cuatro golpes. Pega cuando el metal esté al rojo, ni antes ni después.',
        'Four parts, four blows. Strike when the metal glows, not before and not after.',
        '部品は四つ、打つのも四回。鉄が赤く光ったときに打ちな。早くても遅くてもだめだ。',
      ),
    ],
    outro: [
      bruna(
        'Mi abuela forjó unas tenazas para el rey. Pequeñas, finas. Como para sacar una espina.',
        'My grandmother forged some tongs for the king. Small, thin ones. As if to pull out a thorn.',
        'うちのばあさんは王のためにやっとこを打った。小さくて細いやつ。棘でも抜くみたいな。',
      ),
      bruna(
        'Nunca quiso decir de quién. Lloraba al contarlo.',
        'She would never say from whom. She cried when she told it.',
        '誰から抜くのかは、とうとう言わなかった。話しながら泣いてたよ。',
      ),
    ],
  },
};

/** Out of the tale: what each fire stands for in the work of the person who made it. */
export const REAL: Record<TrialId, L10n> = {
  forest: l(
    'En Sangi, un archivo de calzado de diseñador, la gente pregunta con sus palabras y la búsqueda encuentra por significado y por texto a la vez.',
    'In Sangi, an archive of designer footwear, people ask in their own words and search finds by meaning and by text at once.',
    'デザイナーシューズのアーカイブSangiでは、自分の言葉で質問すると、意味と文字の両方で同時に検索します。',
  ),
  archive: l(
    'Una auditoría de Sangi encontró afirmaciones sin respaldo en 26 de 36 respuestas reales. Desde entonces dos puertas en código revisan cada respuesta.',
    'An audit of Sangi found unsupported claims in 26 of 36 real answers. Since then, two gates written in code check every answer.',
    'Sangiの監査で、実際の回答36件中26件に裏付けのない主張が見つかりました。以来、コードで書いた2つのゲートがすべての回答を確認します。',
  ),
  tower: l(
    'Los números de la balanza son de verdad: los calcula ahora mismo tu navegador, con los textos de este juego. Y el Dorado existió: era un reranker, y Sangi lo descartó.',
    'The numbers on the scales are real: your browser works them out right now, over the texts of this game. And the Golden One existed: it was a reranker, and Sangi turned it down.',
    '秤の数字は本物です。このゲームの文章を使って、いまブラウザが計算しています。そして黄金の者も実在しました。リランカーです。Sangiでは不採用になりました。',
  ),
  golems: l(
    'JairoFitness recuerda a cada cliente y sigue el criterio de su coach. Sus límites están en código: el filtro de notas internas dio 0 falsos positivos en 5.041 líneas reales.',
    'JairoFitness remembers each client and follows their coach’s judgement. Its limits live in code: the filter for internal notes gave 0 false positives over 5,041 real lines.',
    'JairoFitnessはクライアント一人ひとりを覚え、コーチの基準に従います。歯止めはコードの中に。内部メモのフィルタは、実際の5,041行で誤検出0件でした。',
  ),
  forge: l(
    'Proyectasport está hecho de punta a punta: inscripciones, pagos por cuotas y portal de familias. Alejandro firma 1205 de sus 1247 commits.',
    'Proyectasport was built end to end: enrolments, payments in instalments and a portal for families. Alejandro signed 1,205 of its 1,247 commits.',
    'Proyectasportは端から端まで作られました。申し込み、分割払い、家族向けポータル。1,247件のコミットのうち1,205件がAlejandroのものです。',
  ),
};

/** Riddles of the forest, one for each echo in runes.ts. */
export const RIDDLES: Record<string, { riddle: L10n; named: L10n }> = {
  bird: {
    riddle: l(
      'Duermo en la rama y desayuno cielo. Si me asusto, el árbol pesa menos.',
      'I sleep on the branch and breakfast on sky. When I take fright, the tree weighs less.',
      '枝で眠り、朝は空を食べる。驚くと、木が少し軽くなる。',
    ),
    named: l('¡Un pájaro! ¡Era un pájaro!', 'A bird! It was a bird!', '鳥だ! 鳥だったんだ!'),
  },
  snow: {
    riddle: l(
      'Caigo sin hacerme daño y callo lo que toco. Si me guardas en la mano, te quedas con agua.',
      'I fall without getting hurt and hush whatever I touch. Keep me in your hand and you’ll have water.',
      '落ちても傷つかず、触れたものを黙らせる。手にしまえば、残るのは水。',
    ),
    named: l('Nieve. Mira cómo cae.', 'Snow. Look at it fall.', '雪だ。ほら、降ってくる。'),
  },
  lullaby: {
    riddle: l(
      'No tengo cuerpo y arropo. Me sabía tu madre. Termino cuando ya nadie me escucha.',
      'I have no body, yet I tuck you in. Your mother knew me. I end when nobody is listening any more.',
      '体はないのに、あなたを包む。お母さんが知っていた。誰も聞かなくなったとき、私は終わる。',
    ),
    named: l(
      'Una nana. La cantaba Marga en la aldea.',
      'A lullaby. Marga used to sing it in the village.',
      '子守唄。マルガが村で歌っていたんだ。',
    ),
  },
};

/** Questions Ilse asks: ids of queries.ts. The Voice answers first, with its ungrounded text. */
export const ARCHIVE_ROUNDS = ['q-memory', 'q-reranker', 'q-hybrid'];

export const SUMMIT: Line[] = [
  voice(
    '{name}. Ya sé a qué vienes. Ya sé cómo termina. Lo sé todo.',
    '{name}. I know why you have come. I know how it ends. I know everything.',
    '{name}。来た理由は知っている。結末も知っている。私はすべてを知っている。',
  ),
  ember(
    'Es… más grande de lo que recordaba.',
    'It’s… bigger than I remembered.',
    '……覚えていたより、大きい。',
  ),
  ember(
    '¿Por qué he dicho «recordaba»?',
    'Why did I say “remembered”?',
    'なんで「覚えていた」なんて言ったんだろう。',
  ),
  voice(
    'Te hablaré de quien levantó este reino. Escucha qué bien suena.',
    'I shall tell you about the one who built this kingdom. Listen to how good it sounds.',
    'この王国を築いた者の話をしてやろう。どれほど心地よく響くか、聴くがいい。',
  ),
];

export interface Claim {
  text: L10n;
  /** Whether the work bears it out. */
  holds: boolean;
  /** What the sources say. */
  proof: L10n;
}

/** What the dragon says about the person who made the game: half of it is true. */
export const CLAIMS: Claim[] = [
  {
    text: l(
      'Tiene un doctorado y diez años de experiencia en laboratorios punteros de IA.',
      'A PhD and ten years in leading AI labs: that is who built this.',
      '作り手は博士号を持ち、一流のAI研究所で十年の経験がある。',
    ),
    holds: false,
    proof: l(
      'No. Es ingeniero de IA en The AI Business desde febrero de 2026.',
      'No. An AI engineer at The AI Business, since February 2026.',
      '違う。2026年2月からThe AI BusinessのAIエンジニアだ。',
    ),
  },
  {
    text: l(
      'Descartó un reranker: empeoraba los resultados y añadía unos 4,8 segundos.',
      'A reranker was turned down: it made results worse and added about 4.8 seconds.',
      'リランカーは不採用になった。結果が悪くなり、約4.8秒遅くなったからだ。',
    ),
    holds: true,
    proof: l(
      'Está en la evaluación de Sangi: el recall@10 bajaba de 0,92 a 0,85.',
      'It is in Sangi’s evaluation: recall@10 fell from 0.92 to 0.85.',
      'Sangiの評価に載っている。recall@10が0.92から0.85に下がった。',
    ),
  },
  {
    text: l(
      'Para que una IA no invente, basta con pedírselo en el prompt.',
      'To stop an AI from making things up, asking it in the prompt is enough.',
      'AIに作り話をさせないためには、プロンプトで頼むだけで十分だ。',
    ),
    holds: false,
    proof: l(
      'No. En Sangi lo revisan dos puertas en código, fuera del modelo.',
      'No. In Sangi two gates check it in code, outside the model.',
      '違う。Sangiでは、モデルの外にあるコードの2つのゲートが確認する。',
    ),
  },
  {
    text: l(
      'En 75 pares a ciegas, el juez tomó a su IA por el coach de carne y hueso en el 31 %.',
      'In 75 blind pairs, the judge took the AI for the flesh-and-blood coach 31% of the time.',
      '75組のブラインド比較で、審査役は31%の場合、AIを本物のコーチだと思った。',
    ),
    holds: true,
    proof: l(
      'Es la evaluación de JairoFitness. Un 50 % sería no distinguirlos.',
      'That is the evaluation of JairoFitness. 50% would mean they cannot be told apart.',
      'JairoFitnessの評価だ。50%なら見分けがつかないという意味になる。',
    ),
  },
  {
    text: l(
      'Sus sistemas procesan millones de documentos con un 99 % de precisión.',
      'These systems process millions of documents with 99% accuracy.',
      'そのシステムは数百万件の文書を99%の精度で処理する。',
    ),
    holds: false,
    proof: l(
      'Esa cifra no sale en ningún sitio. La medida de verdad es un MRR de 0,73 en 34 casos de reserva.',
      'That figure appears nowhere. The one really measured is an MRR of 0.73 over 34 held-out cases.',
      'そんな数字はどこにもない。実際に測ったのは、ホールドアウト34件でのMRR 0.73だ。',
    ),
  },
];

/** After its stories burn, it begs to be asked. */
export const SILENCE = {
  boast: [
    voice(
      '¡Pregúntame! ¡Lo que sea! ¡Siempre tengo respuesta!',
      'Ask me! Anything! I always have an answer!',
      '聞け! 何でも聞け! 私にはいつだって答えがある!',
    ),
  ],
  questions: {
    sum: {
      ask: l('¿Cuánto son dos y dos?', 'What is two and two?', '二足す二は?'),
      answer: l('Cuatro. ¿Ves? Cuatro.', 'Four. See? Four.', '四だ。ほら見ろ。四だ。'),
    },
    king: {
      ask: l('¿Cómo se llamaba el rey?', 'What was the king’s name?', '王の名前は?'),
      /** A different one every time, always just as sure. */
      answers: [
        l(
          'Aldric. Siempre fue Aldric.',
          'Aldric. It was always Aldric.',
          'アルドリック。ずっとアルドリックだ。',
        ),
        l(
          'Beltrán. Siempre fue Beltrán.',
          'Bertram. It was always Bertram.',
          'ベルトラム。ずっとベルトラムだ。',
        ),
        l(
          'Cosme. Todo el mundo lo sabe.',
          'Cosmo. Everybody knows that.',
          'コズモ。誰でも知っている。',
        ),
      ],
    },
    night: {
      ask: l(
        '¿Qué te preguntó el rey aquella noche?',
        'What did the king ask you that night?',
        'あの夜、王は何を尋ねたの?',
      ),
    },
  },
  confession: [
    voice('…', '…', '……'),
    voice(
      'Preguntó quién se acordaría de él.',
      'He asked who would remember him.',
      '……誰が自分を覚えていてくれるのか、と。',
    ),
    voice(
      'Le dije que todos. Para siempre. Se durmió sonriendo.',
      'I told him everyone. For ever. He fell asleep smiling.',
      'みんなが、と答えた。永遠に、と。王は微笑んで眠った。',
    ),
    ember('¿Y era verdad?', 'And was it true?', '……それは、本当だったの?'),
    voice('Era… Yo…', 'It was… I…', 'それは……私は……'),
    ember(
      'No sabes decirlo, ¿verdad? Yo sí. Es lo único que he sabido siempre.',
      'You can’t say it, can you? I can. It’s the only thing I have ever known.',
      '言えないんだね。ぼくは言える。ずっと、それだけは知ってた。',
    ),
    ember(
      'El hueco de tu pecho. Las tenazas. Soy yo. Lo que te quitaron soy yo.',
      'The hole in your chest. The tongs. It’s me. What they took from you is me.',
      '胸の穴。あのやっとこ。ぼくだ。きみから奪われたのは、ぼくなんだ。',
    ),
  ],
};

export const NAMING = {
  prompt: l(
    'La leña espera un nombre. Uno que signifique «el que no sabe».',
    'The wood is waiting for a name. One that means “the one who does not know”.',
    '薪が名前を待っている。「知らぬ者」を意味する名を。',
  ),
  /** Only one of them fits the letters gathered so far. */
  choices: ['IGNAR', 'OMNIR', 'VERAX'],
  wrong: voice(
    'Ese no es mi nombre. Qué bien ha sonado, ¿verdad?',
    'That is not my name. It did sound good, though, didn’t it?',
    'それは私の名ではない。だが、よい響きだっただろう?',
  ),
};

export const FAREWELL: Line[] = [
  voice(
    'Hacía cien años que nadie me llamaba así.',
    'Nobody has called me that in a hundred years.',
    'その名で呼ばれたのは、百年ぶりだ。',
  ),
  ember(
    'Bueno. Creo que me toca volver a casa.',
    'Well. I think it’s my turn to go home.',
    'さて。ぼくも、うちに帰る番みたいだ。',
  ),
  ember(
    '¿Que si me voy a apagar? No lo sé.',
    'Will I go out? I don’t know.',
    'ぼくが消えちゃうかって? わからない。',
  ),
  ember(
    'Suéltame, anda. Me has llevado muy bien, {name}.',
    'Let me go now. You carried me very well, {name}.',
    'さあ、放して。{name}、きみは、とても上手に運んでくれたよ。',
  ),
];

export const RELEASE = l('Soltar la brasa', 'Let the ember go', '熾火を放つ');

export const UNDOING: Line[] = [
  ignar('No…', 'I…', '……'),
  ignar('No lo…', 'I don’t…', 'わから……'),
  ignar('No lo sé.', 'I don’t know.', 'わからない。'),
];

/** The day after, in the Hall of Deeds. */
export const EPILOGUE: Line[] = [
  ignar(
    'Sin las palabras soy bastante más pequeño. Del tamaño de un gato, diría. Un gato mediano.',
    'Without the words I’m a good deal smaller. The size of a cat, I’d say. A medium cat.',
    '言葉がないと、ぼくはずいぶん小さい。猫くらいかな。中くらいの猫。',
  ),
  // The oath the visitor swore comes back here.
  ignar('{payoff}', '{payoff}', '{payoff}'),
  oswin(
    'Entonces, ¿cómo se llamaba el rey?',
    'So what was the king’s name?',
    'それで、王の名前は何だったんだい?',
  ),
  ignar('No lo sé.', 'I don’t know.', 'わからない。'),
  ignar(
    'Pero en el Archivo hay un libro que quizá lo diga. ¿Vamos a mirar?',
    'But there’s a book in the Archive that might say. Shall we go and look?',
    'でも、書庫に書いてある本があるかもしれない。見に行こうか?',
  ),
  oswin(
    'El martes me sobrará un plato. Venid a cenar.',
    'I’ll have a spare plate on Tuesday. Come for supper.',
    '火曜日は皿が一枚余る。晩飯を食べにおいで。',
  ),
];

/** The last screen: who is behind all this. */
export const CREDITS = {
  lead: l('Verumbra la levantó', 'Verumbra was built by', 'ヴェルンブラを築いたのは'),
  creed: l(
    'Construyo sistemas que buscan antes de hablar, citan lo que encuentran y saben decir «no lo sé».',
    'I build systems that look things up before they speak, cite what they find and know how to say “I don’t know”.',
    '話す前に調べ、見つけたものを引用し、「わからない」と言えるシステムを作っています。',
  ),
};
