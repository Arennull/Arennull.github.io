import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  COLOR_NAMES,
  EMBLEM_NAMES,
  HELM_NAMES,
  METAL_NAMES,
  NAME_IDEAS,
  OATH_TEXT,
  WEAPON_NAMES,
  titled,
} from '../../content/hero';
import {
  COLOR_INK,
  CHOICES,
  METAL_INK,
  NAME_LENGTH,
  cleanName,
  defaultHero,
  randomHero,
  type Emblem,
  type Hero,
  type Trait,
} from '../game/hero';
import { useI18n } from '../i18n';
import type { Lang, L10n } from '../lib/types';
import type { Act } from '../world/knight';
import { Crest, ink } from './Crest';
import { play } from './sfx';
import { Panel, useScene, useStage } from './stage';

/** What the knight does to show off each thing that is picked. */
const SHOWS: Partial<Record<Trait, Act>> = {
  weapon: 'flourish',
  color: 'admire',
  emblem: 'brace',
  oath: 'raise',
};
const QUARTER = Math.PI / 4;

/** Any idea for a name, whichever language it was made in, gives way to one in the current one. */
const isIdea = (name: string) => Object.values(NAME_IDEAS).some((names) => names.includes(name));

const greet = (lang: Lang) => defaultHero(NAME_IDEAS[lang][0]!);

/** A list to pick one thing from: real radio buttons, so the arrows of the keyboard work. */
function Options<T extends Trait>({
  trait,
  label,
  hero,
  onPick,
  children,
}: {
  trait: T;
  label: string;
  hero: Hero;
  onPick: (trait: T, value: Hero[T]) => void;
  children: (value: Hero[T]) => ReactNode;
}) {
  return (
    <fieldset className={`options options-${trait}`}>
      <legend>{label}</legend>
      <div>
        {CHOICES[trait].map((value) => (
          <label key={value}>
            <input
              type="radio"
              name={trait}
              checked={hero[trait] === value}
              onChange={() => onPick(trait, value)}
            />
            <span>{children(value)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Swatch = ({ color, name }: { color: string; name: L10n }) => {
  const { lang } = useI18n();
  return (
    <>
      <i className="swatch" style={{ '--ink': color } as CSSProperties} aria-hidden />
      {name[lang]}
    </>
  );
};

/** Before the tale: who the visitor is going to be in it. */
export function HeroMaker({
  start,
  onDress,
  onDone,
  onLeave,
  again,
}: {
  start: Hero | null;
  /** Called with every change, so the picture can follow. */
  onDress: (hero: Hero) => void;
  onDone: (hero: Hero) => void;
  onLeave: () => void;
  /** The tale has already begun: this only changes the looks. */
  again: boolean;
}) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const [hero, setHero] = useState(() => start ?? greet(lang));
  useScene({ kind: 'hero' });
  useEffect(() => onDress(hero), [onDress, hero]);

  // The names people have not typed themselves change with the language.
  const [spoken, setSpoken] = useState(lang);
  if (spoken !== lang) {
    setSpoken(lang);
    if (isIdea(hero.name)) setHero({ ...hero, name: greet(lang).name });
  }

  const pick = <T extends Trait>(trait: T, value: Hero[T]) => {
    play('choose');
    setHero((now) => ({ ...now, [trait]: value }));
    const act = SHOWS[trait];
    if (act) realm?.act(act);
  };
  const surprise = () => {
    play('cast');
    setHero(randomHero(NAME_IDEAS[lang], Math.random));
    realm?.act('flourish');
  };
  const name = cleanName(hero.name) || greet(lang).name;
  const finished = { ...hero, name };

  return (
    <Panel className="trial maker" label={again ? t.maker.again : t.maker.title}>
      <header>
        <h2>
          {again ? t.maker.again : t.maker.title}
          <small>{titled(finished, lang)}</small>
        </h2>
        <button type="button" onClick={onLeave}>
          {t.talk.leave}
        </button>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          play('kindle');
          onDone(finished);
        }}
      >
        <div className="naming">
          <label htmlFor="hero-name">{t.maker.name}</label>
          <input
            id="hero-name"
            type="text"
            value={hero.name}
            maxLength={NAME_LENGTH}
            placeholder={greet(lang).name}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setHero({ ...hero, name: e.target.value })}
          />
          <button type="button" onClick={surprise}>
            {t.maker.random}
          </button>
        </div>
        <Options trait="helm" label={t.maker.helm} hero={hero} onPick={pick}>
          {(helm) => HELM_NAMES[helm][lang]}
        </Options>
        <Options trait="weapon" label={t.maker.weapon} hero={hero} onPick={pick}>
          {(weapon) => WEAPON_NAMES[weapon][lang]}
        </Options>
        <Options trait="metal" label={t.maker.metal} hero={hero} onPick={pick}>
          {(metal) => <Swatch color={ink(METAL_INK[metal])} name={METAL_NAMES[metal]} />}
        </Options>
        <Options trait="color" label={t.maker.color} hero={hero} onPick={pick}>
          {(color) => <Swatch color={ink(COLOR_INK[color].cloth)} name={COLOR_NAMES[color]} />}
        </Options>
        <Options trait="emblem" label={t.maker.emblem} hero={hero} onPick={pick}>
          {(emblem: Emblem) => (
            <>
              <Crest emblem={emblem} color={hero.color} />
              {EMBLEM_NAMES[emblem][lang]}
            </>
          )}
        </Options>
        <Options trait="oath" label={t.maker.oath} hero={hero} onPick={pick}>
          {(oath) => (
            <>
              <b>{OATH_TEXT[oath].name[lang]}</b>
              <small>{OATH_TEXT[oath].vow[lang]}</small>
            </>
          )}
        </Options>
        <footer>
          {realm && (
            <div className="turning">
              <button type="button" aria-label={t.maker.left} onClick={() => realm.turn(-QUARTER)}>
                {'<'}
              </button>
              <button type="button" aria-label={t.maker.right} onClick={() => realm.turn(QUARTER)}>
                {'>'}
              </button>
            </div>
          )}
          <button type="submit" className="main">
            {again ? t.maker.save : t.maker.begin}
          </button>
        </footer>
      </form>
    </Panel>
  );
}
