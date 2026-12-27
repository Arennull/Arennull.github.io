import type { Action, Mix, Quality } from '../app/settings';
import type { EncounterChoice } from '../game/session';
import type { Objective } from '../game/story';
import type { Lang } from '../lib/types';

export interface Strings {
  meta: { title: string };
  title: {
    tagline: string;
    continue: string;
    fresh: string;
    settings: string;
    credits: string;
    language: string;
    sure: string;
    sureText: string;
    yes: string;
    no: string;
    damaged: string;
    newer: string;
    touch: string;
  };
  loading: string;
  names: { mara: string; edric: string; sentinel: string };
  act: Record<'talk' | 'rub' | 'loaf' | 'look' | 'sentinel' | 'stone' | 'altar', string>;
  objective: Record<Objective, string>;
  hint: Record<Objective, string>;
  encounter: Record<EncounterChoice, string>;
  naming: { title: string; help: string; back: string };
  hud: {
    health: string;
    stamina: string;
    bread: string;
    goOn: string;
    leave: string;
    saved: string;
    unsaved: string;
    rubbed: string;
    gotBread: string;
    gotStone: string;
    eaten: string;
    fight: string;
  };
  journal: {
    title: string;
    quest: string;
    rubbings: string;
    noRubbing: string;
    bag: string;
    empty: string;
    bread: string;
    breadText: string;
    stone: string;
    stoneText: string;
    map: string;
    you: string;
    close: string;
    places: {
      village: string;
      workshop: string;
      bridge: string;
      grove: string;
      lookout: string;
      hill: string;
    };
  };
  pause: { title: string; resume: string; settings: string; controls: string; quit: string };
  settings: {
    title: string;
    quality: string;
    auto: string;
    qualities: Record<Quality, string>;
    sound: string;
    mixes: Record<Mix, string>;
    muted: string;
    comfort: string;
    sensitivity: string;
    invertY: string;
    shake: string;
    calm: string;
    textSize: string;
    keys: string;
    press: string;
    reset: string;
    actions: Record<Action, string>;
    mouse: string;
    back: string;
  };
  credits: {
    title: string;
    made: string;
    models: string;
    sound: string;
    music: string;
    engine: string;
    fonts: string;
    licences: string;
    back: string;
  };
  end: {
    title: string;
    named: string;
    broken: string;
    time: string;
    stones: string;
    stay: string;
    menu: string;
  };
  error: { title: string; webgl: string; load: string; lost: string; retry: string };
}

const en: Strings = {
  meta: { title: 'Arennull' },
  title: {
    tagline: 'The beacon of Valdabruma',
    continue: 'Continue',
    fresh: 'New game',
    settings: 'Settings',
    credits: 'Credits',
    language: 'Español',
    sure: 'Start again?',
    sureText: 'Your current journey will be written over.',
    yes: 'Start again',
    no: 'Keep it',
    damaged:
      'Your saved journey could not be read. It has been kept aside, and you can start a new one.',
    newer: 'Your saved journey comes from a newer version of the game. It has been kept aside.',
    touch: 'This journey needs a keyboard or a gamepad.',
  },
  loading: 'The mist is lifting',
  names: { mara: 'Mara', edric: 'Edric', sentinel: 'The guardian' },
  act: {
    talk: 'Talk to',
    rub: 'Rub the inscription',
    loaf: 'Take the bread',
    look: 'Look',
    sentinel: 'Approach the guardian',
    stone: 'Take the signal stone',
    altar: 'Set the stone',
  },
  objective: {
    find_mara: 'Go down to the village',
    see_edric: 'Speak to Edric, the stonecutter',
    learn_name: 'Find the three parts of the name',
    face_sentinel: 'Climb to the hill of the beacon',
    take_stone: 'Take the signal stone',
    light_beacon: 'Carry the stone to the altar',
    return_to_mara: 'Go back to Mara',
    explore: 'The valley is yours',
  },
  hint: {
    find_mara: 'The road goes down through the houses. Someone keeps the bridge.',
    see_edric: 'The workshop with the lantern, east of the well. Follow the hammer.',
    learn_name:
      'At the foot of the bridge; in the grove, to the west; at the lookout, to the east.',
    face_sentinel: 'Past the bridge, the road climbs north. He may be fought, too.',
    take_stone: 'It lies before the guardian.',
    light_beacon: 'The altar is at the far side of the cloister.',
    return_to_mara: 'She waits by the bridge.',
    explore: 'There is no hurry any more.',
  },
  encounter: {
    name: 'Call him by his name',
    force: 'Take the stone by force',
    leave: 'Step back',
  },
  naming: {
    title: 'Say his name',
    help: 'The verses tell the order.',
    back: 'Stay silent',
  },
  hud: {
    health: 'Health',
    stamina: 'Stamina',
    bread: 'Bread',
    goOn: 'Go on',
    leave: 'Leave',
    saved: 'Journey saved',
    unsaved: 'Your browser does not let the game save',
    rubbed: 'A new rubbing in your journal',
    gotBread: 'Bread for the road',
    gotStone: 'The signal stone',
    eaten: 'You feel better',
    fight: 'attack · block · dodge',
  },
  journal: {
    title: 'Journal',
    quest: 'The beacon of Valdabruma',
    rubbings: 'Rubbings',
    noRubbing: 'Blank paper',
    bag: 'Bag',
    empty: 'Paper, charcoal and a sword.',
    bread: 'Bread',
    breadText: 'Restores some health.',
    stone: 'Signal stone',
    stoneText: 'Cold, and lit from within.',
    map: 'Map',
    you: 'You',
    close: 'Close',
    places: {
      village: 'Valdabruma',
      workshop: 'Workshop',
      bridge: 'Bridge',
      grove: 'Grove',
      lookout: 'Lookout',
      hill: 'Beacon',
    },
  },
  pause: {
    title: 'A halt on the road',
    resume: 'Go on',
    settings: 'Settings',
    controls: 'Controls',
    quit: 'Save and leave',
  },
  settings: {
    title: 'Settings',
    quality: 'Image',
    auto: 'Automatic',
    qualities: { low: 'Light', normal: 'Normal', high: 'High' },
    sound: 'Sound',
    mixes: {
      master: 'Overall',
      music: 'Music',
      ambience: 'Surroundings',
      effects: 'Effects',
      interface: 'Interface',
    },
    muted: 'Silence everything',
    comfort: 'Comfort',
    sensitivity: 'Camera speed',
    invertY: 'Invert vertical camera',
    shake: 'Camera shake',
    calm: 'Less motion and fewer flashes',
    textSize: 'Text size',
    keys: 'Keys',
    press: 'Press a key…',
    reset: 'Usual keys',
    actions: {
      forward: 'Forwards',
      back: 'Backwards',
      left: 'Left',
      right: 'Right',
      run: 'Run',
      interact: 'Use, talk',
      attack: 'Attack',
      block: 'Block',
      dodge: 'Dodge',
      eat: 'Eat bread',
      journal: 'Journal',
    },
    mouse:
      'Mouse: look around. Left button attacks, right button blocks, the wheel moves the camera closer. A gamepad works too.',
    back: 'Back',
  },
  credits: {
    title: 'Credits',
    made: 'A game by Arennull',
    models: 'Village, nature, objects, characters and animations: Quaternius (CC0)',
    sound: 'Sounds: Joseph Sardin, BigSoundBank (CC0) · Kenney (CC0)',
    music: 'Music: RandomMind (CC0)',
    engine: 'Engine',
    fonts:
      'Typefaces: Alegreya, Juan Pablo del Peral · Grenze Gotisch, Renata Polastri and Omnibus-Type (OFL)',
    licences: 'All licences',
    back: 'Back',
  },
  end: {
    title: 'The light came back',
    named: 'Orthavel stands beside the beacon, and he knows for whom.',
    broken: 'The beacon burns alone. The village will take turns watching over it.',
    time: 'Time on the road',
    stones: 'Rubbings',
    stay: 'Stay in the valley',
    menu: 'To the title',
  },
  error: {
    title: 'The mist does not lift',
    webgl:
      'This browser cannot draw the valley. The game needs WebGL 2: try another browser, or turn on hardware acceleration.',
    load: 'Something could not be loaded. Check your connection and try again.',
    lost: 'The graphics card stopped answering. Your journey is saved.',
    retry: 'Try again',
  },
};

const es: Strings = {
  meta: { title: 'Arennull' },
  title: {
    tagline: 'La baliza de Valdabruma',
    continue: 'Continuar',
    fresh: 'Nueva partida',
    settings: 'Ajustes',
    credits: 'Créditos',
    language: 'English',
    sure: '¿Empezar de nuevo?',
    sureText: 'Se escribirá encima de tu viaje actual.',
    yes: 'Empezar de nuevo',
    no: 'Conservarlo',
    damaged: 'Tu viaje guardado no se puede leer. Se ha apartado una copia y puedes empezar otro.',
    newer: 'Tu viaje guardado es de una versión más nueva del juego. Se ha apartado una copia.',
    touch: 'Este viaje necesita teclado o mando.',
  },
  loading: 'Se levanta la bruma',
  names: { mara: 'Mara', edric: 'Edric', sentinel: 'El guardián' },
  act: {
    talk: 'Hablar con',
    rub: 'Calcar la inscripción',
    loaf: 'Coger el pan',
    look: 'Mirar',
    sentinel: 'Acercarte al guardián',
    stone: 'Coger la piedra de señal',
    altar: 'Colocar la piedra',
  },
  objective: {
    find_mara: 'Baja a la aldea',
    see_edric: 'Habla con Edric, el cantero',
    learn_name: 'Busca las tres partes del nombre',
    face_sentinel: 'Sube a la colina de la baliza',
    take_stone: 'Coge la piedra de señal',
    light_beacon: 'Lleva la piedra al altar',
    return_to_mara: 'Vuelve con Mara',
    explore: 'El valle es tuyo',
  },
  hint: {
    find_mara: 'El camino baja entre las casas. Alguien guarda el puente.',
    see_edric: 'El taller del farol, a levante del pozo. Sigue el martillo.',
    learn_name: 'Al pie del puente; en la arboleda, a poniente; en el mirador, a levante.',
    face_sentinel: 'Pasado el puente, el camino sube al norte. También se le puede pelear.',
    take_stone: 'Está delante del guardián.',
    light_beacon: 'El altar está al fondo del claustro.',
    return_to_mara: 'Espera junto al puente.',
    explore: 'Ya no hay prisa.',
  },
  encounter: {
    name: 'Llamarlo por su nombre',
    force: 'Tomar la piedra por la fuerza',
    leave: 'Dar un paso atrás',
  },
  naming: {
    title: 'Di su nombre',
    help: 'Los versos dicen el orden.',
    back: 'Callar',
  },
  hud: {
    health: 'Salud',
    stamina: 'Aliento',
    bread: 'Pan',
    goOn: 'Seguir',
    leave: 'Irse',
    saved: 'Viaje guardado',
    unsaved: 'Tu navegador no deja guardar la partida',
    rubbed: 'Un calco nuevo en tu diario',
    gotBread: 'Pan para el camino',
    gotStone: 'La piedra de señal',
    eaten: 'Te sientes mejor',
    fight: 'atacar · bloquear · esquivar',
  },
  journal: {
    title: 'Diario',
    quest: 'La baliza de Valdabruma',
    rubbings: 'Calcos',
    noRubbing: 'Papel en blanco',
    bag: 'Bolsa',
    empty: 'Papel, carbón y una espada.',
    bread: 'Pan',
    breadText: 'Devuelve algo de salud.',
    stone: 'Piedra de señal',
    stoneText: 'Fría, y encendida por dentro.',
    map: 'Mapa',
    you: 'Tú',
    close: 'Cerrar',
    places: {
      village: 'Valdabruma',
      workshop: 'Taller',
      bridge: 'Puente',
      grove: 'Arboleda',
      lookout: 'Mirador',
      hill: 'Baliza',
    },
  },
  pause: {
    title: 'Un alto en el camino',
    resume: 'Seguir',
    settings: 'Ajustes',
    controls: 'Controles',
    quit: 'Guardar y salir',
  },
  settings: {
    title: 'Ajustes',
    quality: 'Imagen',
    auto: 'Automática',
    qualities: { low: 'Ligera', normal: 'Normal', high: 'Alta' },
    sound: 'Sonido',
    mixes: {
      master: 'General',
      music: 'Música',
      ambience: 'Entorno',
      effects: 'Efectos',
      interface: 'Interfaz',
    },
    muted: 'Silenciarlo todo',
    comfort: 'Comodidad',
    sensitivity: 'Velocidad de la cámara',
    invertY: 'Invertir la cámara en vertical',
    shake: 'Temblor de cámara',
    calm: 'Menos movimiento y destellos',
    textSize: 'Tamaño del texto',
    keys: 'Teclas',
    press: 'Pulsa una tecla…',
    reset: 'Teclas de siempre',
    actions: {
      forward: 'Adelante',
      back: 'Atrás',
      left: 'Izquierda',
      right: 'Derecha',
      run: 'Correr',
      interact: 'Usar, hablar',
      attack: 'Atacar',
      block: 'Bloquear',
      dodge: 'Esquivar',
      eat: 'Comer pan',
      journal: 'Diario',
    },
    mouse:
      'Ratón: mirar alrededor. El botón izquierdo ataca, el derecho bloquea y la rueda acerca la cámara. También funciona un mando.',
    back: 'Volver',
  },
  credits: {
    title: 'Créditos',
    made: 'Un juego de Arennull',
    models: 'Aldea, naturaleza, objetos, personajes y animaciones: Quaternius (CC0)',
    sound: 'Sonidos: Joseph Sardin, BigSoundBank (CC0) · Kenney (CC0)',
    music: 'Música: RandomMind (CC0)',
    engine: 'Motor',
    fonts:
      'Tipografías: Alegreya, Juan Pablo del Peral · Grenze Gotisch, Renata Polastri y Omnibus-Type (OFL)',
    licences: 'Todas las licencias',
    back: 'Volver',
  },
  end: {
    title: 'La luz ha vuelto',
    named: 'Orthavel sigue en pie junto a la baliza, y sabe para quién.',
    broken: 'La baliza arde sola. La aldea se turnará para velarla.',
    time: 'Tiempo de camino',
    stones: 'Calcos',
    stay: 'Quedarte en el valle',
    menu: 'Al título',
  },
  error: {
    title: 'La bruma no se levanta',
    webgl:
      'Este navegador no puede dibujar el valle. El juego necesita WebGL 2: prueba con otro navegador o activa la aceleración por hardware.',
    load: 'No se ha podido cargar algo. Revisa la conexión y vuelve a intentarlo.',
    lost: 'La tarjeta gráfica ha dejado de responder. Tu viaje está guardado.',
    retry: 'Volver a intentarlo',
  },
};

export const strings: Record<Lang, Strings> = { en, es };
