import { useEffect, useRef } from 'react';
import { actionOf } from '../app/settings';
import { GLYPHS } from '../../content/world';
import { useTyped } from '../hooks';
import { useI18n } from '../i18n';
import { useGame, useView } from './GameContext';

/** Words at the foot of the screen, and what can be answered. */
export function Talk() {
  const game = useGame();
  const { text, speaker, choices, encounter, scene } = useView();
  const { t, lang } = useI18n();
  const full = text?.[lang] ?? '';
  const typed = useTyped(full, !game.calm, full);
  const done = typed.length >= full.length;
  const first = useRef<HTMLButtonElement>(null);
  const answers = [
    ...choices.map((choice, i) => ({ label: choice.text[lang], act: () => game.next(i) })),
    ...encounter.map((choice) => ({
      label: t.encounter[choice],
      act: () => game.decide(choice),
    })),
  ];

  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, [full, answers.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        game.leave();
        return;
      }
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      const picked = digit ? answers[Number(digit) - 1] : undefined;
      if (picked) {
        e.preventDefault();
        picked.act();
      } else if (
        actionOf(game.settings.keys, e.code) === 'interact' &&
        e.code !== 'Enter' &&
        answers.length === 0
      ) {
        e.preventDefault();
        game.next();
      } else if (answers.length > 1 && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
        const all = [...document.querySelectorAll<HTMLButtonElement>('.answers button')];
        const at = all.indexOf(document.activeElement as HTMLButtonElement);
        const to = (at + (e.code === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
        e.preventDefault();
        all[to]?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (!text) return null;
  return (
    <section className={`talk ${speaker ? '' : 'narrated'}`}>
      {speaker && <h2>{t.names[speaker]}</h2>}
      <p aria-live="polite" aria-label={full}>
        <span aria-hidden="true">{typed}</span>
        <span aria-hidden="true" className="rest">
          {full.slice(typed.length)}
        </span>
      </p>
      {answers.length > 0 ? (
        <ol className={`answers ${done ? '' : 'waiting'}`}>
          {answers.map((answer, i) => (
            <li key={answer.label}>
              <button type="button" ref={i === 0 ? first : undefined} onClick={answer.act}>
                {answer.label}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <button type="button" className="go-on" ref={first} onClick={() => game.next()}>
          {t.hud.goOn}
        </button>
      )}
      {scene === 'talk' && (
        <button type="button" className="leave" onClick={() => game.leave()}>
          {t.hud.leave}
        </button>
      )}
    </section>
  );
}

/** The three letters, to be said in their order. */
export function Naming() {
  const game = useGame();
  const { naming } = useView();
  const { t, lang } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') game.leave();
      const digit = Number(/^Digit([1-3])$/.exec(e.code)?.[1] ?? 0);
      const id = game.look().naming?.order[digit - 1];
      if (id) game.say(id);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [game]);
  if (!naming) return null;
  return (
    <section className="naming" aria-label={t.naming.title}>
      <h2>{t.naming.title}</h2>
      <p className="said" aria-live="polite">
        {naming.said.map((id) => GLYPHS[id].glyph).join('·') || '…'}
      </p>
      <ul>
        {naming.order.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              autoFocus={i === 0}
              disabled={naming.said.includes(id)}
              onClick={() => game.say(id)}
            >
              <b>{GLYPHS[id].glyph}</b>
              <span>{GLYPHS[id].verse[lang]}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="note">{t.naming.help}</p>
      <button type="button" className="leave" onClick={() => game.leave()}>
        {t.naming.back}
      </button>
    </section>
  );
}
