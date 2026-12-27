import type { Line, Speaker, Talk } from '../src/game/dialogue';
import { knowsName, type NpcId, type RubbingId, type Story } from '../src/game/story';
import type { L10n } from '../src/lib/types';

const say =
  (who: Speaker) =>
  (es: string, en: string): Line => ({ who, text: { es, en } });
const mara = say('mara');
const edric = say('edric');
const both = (es: string, en: string): L10n => ({ es, en });

const maraStart = (story: Story): string => {
  if (story.ended) return 'rest';
  if (story.stone === 'placed') return story.met.includes('mara') ? 'lit' : 'lit_stranger';
  if (story.stone === 'carried') return 'carrying';
  if (!story.met.includes('mara')) return 'hello';
  if (story.sentinel !== 'asleep') return 'free';
  if (story.met.includes('edric')) return knowsName(story) ? 'whole' : 'name';
  return 'go';
};

const MARA: Talk = {
  start: maraStart,
  nodes: {
    hello: {
      lines: [
        mara(
          'Despacio, forastero. El puente está mojado y la bruma no perdona.',
          'Slowly, stranger. The bridge is wet, and the mist forgives nothing.',
        ),
        mara('Soy Mara. Guardo este paso.', 'I am Mara. I keep this crossing.'),
      ],
      choices: [
        {
          text: both('¿Siempre hay tanta bruma?', 'Is there always this much mist?'),
          goto: 'mist',
        },
        {
          text: both('Busco dónde pasar la noche.', 'I am looking for a place to sleep.'),
          goto: 'night',
        },
      ],
    },
    mist: {
      lines: [
        mara(
          'No. Subía al anochecer y la baliza la deshacía antes del alba.',
          'No. It rose at dusk, and the beacon undid it before dawn.',
        ),
        mara(
          'Hace nueve noches que la baliza no arde.',
          'The beacon has been dark for nine nights.',
        ),
      ],
      next: 'stone',
    },
    night: {
      lines: [
        mara(
          'Aquí hay fuego y hay techo. Lo que no hay es camino de vuelta.',
          'There is fire here, and a roof. What there is not is a way back.',
        ),
        mara(
          'Desde que la baliza se apagó, quien sale en la bruma no encuentra el pueblo.',
          'Since the beacon went out, whoever walks into the mist cannot find the village.',
        ),
      ],
      next: 'stone',
    },
    stone: {
      lines: [
        mara(
          'Le falta la piedra de señal. Sin ella, el fuego no prende.',
          'Its signal stone is missing. Without it, the fire will not take.',
        ),
      ],
      choices: [
        { text: both('Yo subiré a buscarla.', 'I will go up and find it.'), goto: 'send' },
        { text: both('¿Por qué no ha subido nadie?', 'Why has nobody gone up?'), goto: 'brother' },
      ],
    },
    brother: {
      lines: [
        mara(
          'Subió mi hermano. Volvió sin voz.',
          'My brother went. He came back without his voice.',
        ),
        mara(
          'Dice con las manos que arriba hay algo en pie.',
          'He says with his hands that something is standing up there.',
        ),
      ],
      next: 'send',
    },
    send: {
      lines: [
        mara(
          'Habla antes con Edric, el cantero. Su abuelo labró esa baliza.',
          'Speak to Edric first, the stonecutter. His grandfather carved that beacon.',
        ),
        mara(
          'Su taller es el del farol. Sigue el martillo.',
          'His workshop is the one with the lantern. Follow the hammer.',
        ),
      ],
      brings: [{ type: 'met', npc: 'mara' }],
    },
    go: {
      lines: [
        mara(
          'Edric está en el taller del farol. Sigue el martillo.',
          'Edric is in the workshop with the lantern. Follow the hammer.',
        ),
      ],
    },
    name: {
      lines: [
        mara(
          '¿Un nombre? Mi abuela decía que las piedras del camino hablan.',
          'A name? My grandmother used to say that the stones of the road speak.',
        ),
        mara('Yo nunca les pregunté.', 'I never asked them.'),
      ],
    },
    whole: {
      lines: [
        mara(
          'Tienes cara de saber algo que yo debería saber.',
          'You look like someone who knows a thing I ought to know.',
        ),
        mara(
          'Sube con luz. Y baja con ella.',
          'Go up while there is light. And bring it back down.',
        ),
      ],
    },
    free: {
      lines: [
        mara(
          'El monte ha callado. ¿Qué has hecho ahí arriba?',
          'The hill has gone quiet. What have you done up there?',
        ),
        mara(
          'Vuelve a por la piedra. No la dejes en el suelo.',
          'Go back for the stone. Do not leave it lying there.',
        ),
      ],
    },
    carrying: {
      lines: [
        mara('Esa luz en tu bolsa… La encontraste.', 'That light in your bag… You found it.'),
        mara(
          'Al altar de la colina, antes de que cierre la noche.',
          'To the altar on the hill, before the night closes.',
        ),
      ],
      brings: [{ type: 'met', npc: 'mara' }],
    },
    lit_stranger: {
      lines: [
        mara(
          'No nos conocemos, forastero, pero te he visto bajar con la luz a la espalda.',
          'We have not met, stranger, but I saw you come down with the light behind you.',
        ),
        mara('Soy Mara. Guardo este paso.', 'I am Mara. I keep this crossing.'),
      ],
      brings: [{ type: 'met', npc: 'mara' }],
      next: 'lit',
    },
    lit: {
      lines: [
        mara(
          'La he visto encenderse desde el puente. He visto el valle entero.',
          'I saw it kindle from the bridge. I saw the whole valley.',
        ),
      ],
      next: 'fate',
    },
    // `fate` stands for one of the next two, chosen by how the sentinel ended.
    fate_named: {
      lines: [
        mara(
          'Y junto a la luz, alguien de pie. Mirando hacia aquí.',
          'And beside the light, someone standing. Looking this way.',
        ),
      ],
      choices: [
        {
          text: both(
            'Se llama Orthavel. Alguien tiene que decírselo cada otoño.',
            'His name is Orthavel. Someone has to tell him, every autumn.',
          ),
          goto: 'promise',
        },
        {
          text: both('Solo había olvidado su nombre.', 'He had only forgotten his name.'),
          goto: 'promise',
        },
      ],
    },
    promise: {
      lines: [
        mara('Subiré yo. Y después, mis hijos.', 'I will go up myself. And my children after me.'),
      ],
      next: 'song',
    },
    fate_broken: {
      lines: [mara('¿Y lo que guardaba la piedra?', 'And the thing that guarded the stone?')],
      choices: [
        { text: both('Era él o yo.', 'It was him or me.'), goto: 'watch' },
        { text: both('No supe hablarle.', 'I did not know how to speak to him.'), goto: 'watch' },
      ],
    },
    watch: {
      lines: [
        mara(
          'Entonces la luz se ha quedado sola. Habrá que turnarse para velarla.',
          'Then the light is on its own. We will have to take turns watching over it.',
        ),
      ],
      next: 'song',
    },
    song: {
      lines: [
        mara(
          'Mi hermano ha cantado esta noche. No cantaba desde la bruma.',
          'My brother sang tonight. He had not sung since the mist.',
        ),
        mara(
          'Quédate cuanto quieras, viajero. Hoy todos saben volver.',
          'Stay as long as you like, traveller. Tonight everyone knows the way back.',
        ),
      ],
      brings: [{ type: 'ended' }],
    },
    rest: {
      lines: [
        mara(
          'Quédate cuanto quieras. Por fin se ve el camino.',
          'Stay as long as you like. The road can be seen at last.',
        ),
      ],
    },
  },
};

const HINTS: Record<RubbingId, string> = {
  bridge: 'hint_bridge',
  grove: 'hint_grove',
  lookout: 'hint_lookout',
};

const edricStart = (story: Story): string => {
  if (story.stone === 'placed') return story.sentinel === 'named' ? 'lit_named' : 'lit_broken';
  if (story.stone === 'carried') return 'carrying';
  if (!story.met.includes('edric')) return story.met.includes('mara') ? 'sent' : 'hello';
  if (story.sentinel !== 'asleep') return 'free';
  const missing = (['bridge', 'grove', 'lookout'] as const).find(
    (id) => !story.rubbings.includes(id),
  );
  return missing ? HINTS[missing] : 'whole';
};

const EDRIC: Talk = {
  start: edricStart,
  nodes: {
    hello: {
      lines: [
        edric(
          'Cuidado con las esquirlas. No esperaba visita.',
          'Mind the splinters. I was not expecting anyone.',
        ),
      ],
      next: 'keeper',
    },
    sent: {
      lines: [
        edric(
          'Cuidado con las esquirlas. Te manda Mara, ¿no?',
          'Mind the splinters. Mara sent you, did she?',
        ),
      ],
      next: 'keeper',
    },
    keeper: {
      lines: [
        edric(
          'Mi abuelo labró la baliza. Y labró a quien la guarda.',
          'My grandfather carved the beacon. And he carved the one who guards it.',
        ),
      ],
      choices: [
        { text: both('¿Un guardián de piedra?', 'A guardian made of stone?'), goto: 'letters' },
        { text: both('¿Cómo se le vence?', 'How is it beaten?'), goto: 'iron' },
      ],
    },
    letters: {
      lines: [
        edric(
          'Piedra por fuera. Por dentro, letras. Un nombre lo mantiene en pie.',
          'Stone on the outside. Letters on the inside. A name keeps him standing.',
        ),
      ],
      next: 'autumn',
    },
    iron: {
      lines: [
        edric(
          'Con hierro, si eres rápido. Golpea cuando acabe su golpe, nunca antes.',
          'With iron, if you are quick. Strike when his blow is spent, never before.',
        ),
        edric(
          'Pero hay otra manera. A mi abuelo le bastaba con la voz.',
          'But there is another way. My grandfather only needed his voice.',
        ),
      ],
      next: 'autumn',
    },
    autumn: {
      lines: [
        edric(
          'Cada otoño subíamos a decirle su nombre. Un año llovió y no fuimos.',
          'Every autumn we climbed up to tell him his name. One year it rained, and we did not go.',
        ),
        edric('Al siguiente, nadie se acordó.', 'The year after, nobody remembered.'),
        edric(
          'Un guardián sin nombre no sabe para quién guarda. Así que guarda la piedra de todos.',
          'A guardian with no name does not know whom he guards for. So he guards the stone from everyone.',
        ),
      ],
      next: 'three',
    },
    three: {
      lines: [
        edric(
          'El nombre está partido en tres, grabado en el camino: el puente, la arboleda y el mirador.',
          'The name is broken in three, carved along the road: the bridge, the grove and the lookout.',
        ),
        edric(
          'Pasa papel y carbón por encima de cada una. Y fíjate en el orden.',
          'Rub paper and charcoal over each one. And mind the order.',
        ),
      ],
      brings: [{ type: 'met', npc: 'edric' }],
    },
    hint_bridge: {
      lines: [
        edric(
          'Te falta la del puente. Está al pie, en esta orilla.',
          'You are missing the one at the bridge. It is at its foot, on this bank.',
        ),
      ],
    },
    hint_grove: {
      lines: [
        edric(
          'Te falta la de la arboleda. Cruza el puente y tira a poniente.',
          'You are missing the one in the grove. Cross the bridge and head west.',
        ),
      ],
    },
    hint_lookout: {
      lines: [
        edric(
          'Te falta la del mirador. Al levante, donde se abre el valle.',
          'You are missing the one at the lookout. To the east, where the valley opens.',
        ),
      ],
    },
    whole: {
      lines: [
        edric('Ya tienes las tres. Dilo despacio.', 'You have all three. Say it slowly.'),
        edric('Lleva años esperando oírlo.', 'He has waited years to hear it.'),
      ],
    },
    free: {
      lines: [
        edric(
          'Lo he notado en la piedra. Algo ha cambiado ahí arriba.',
          'I felt it in the stone. Something has changed up there.',
        ),
      ],
    },
    carrying: {
      lines: [
        edric(
          'Es ella. Más fría de lo que recordaba.',
          'That is the one. Colder than I remembered.',
        ),
        edric('Al altar, entre las columnas.', 'To the altar, between the pillars.'),
      ],
      brings: [{ type: 'met', npc: 'edric' }],
    },
    lit_named: {
      lines: [
        edric(
          'Lo llamaste. Se nota hasta en el martillo.',
          'You called him. Even the hammer can tell.',
        ),
        edric(
          'Mi abuelo estaría ahí sentado, haciendo como que no llora.',
          'My grandfather would be sitting there, pretending not to cry.',
        ),
      ],
    },
    lit_broken: {
      lines: [
        edric('Arde. Bien.', 'It burns. Good.'),
        edric(
          'Mañana subiré a recoger sus piedras. Algo se podrá labrar con ellas.',
          'Tomorrow I will go up and gather his stones. Something can still be carved from them.',
        ),
      ],
    },
  },
};

/** The conversation with someone, as things stand. */
export function talkWith(npc: NpcId, story: Story): Talk {
  if (npc === 'edric') return EDRIC;
  const fate = MARA.nodes[story.sentinel === 'named' ? 'fate_named' : 'fate_broken']!;
  return { ...MARA, nodes: { ...MARA.nodes, fate } };
}
