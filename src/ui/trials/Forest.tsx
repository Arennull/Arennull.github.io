import { useEffect, useState } from 'react';
import { RIDDLES } from '../../../content/story';
import { runes } from '../../../content/runes';
import { ECHO_IDS, FULL, bestPairs, cast, type Blow } from '../../game/spell';
import { useI18n } from '../../i18n';
import type { EchoId } from '../../world/cast';
import { play } from '../sfx';
import { useStage } from '../stage';
import { Trial, type TrialProps } from './Trial';

interface Cast extends Blow {
  words: [string, string];
}

const HINT_AFTER = 3;
const verdictOf = (damage: number) => (damage < 35 ? 0 : damage < 70 ? 1 : 2);

/** Embeddings: name things by burning two words whose meaning lands close to them. */
export function Forest({ onDone, onLeave }: TrialProps) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [casts, setCasts] = useState<Cast[]>([]);
  const [flying, setFlying] = useState(false);
  const echo = ECHO_IDS[round]!;
  const { riddle, named } = RIDDLES[echo]!;
  const memory = Math.min(
    FULL,
    casts.reduce((sum, c) => sum + c.damage, 0),
  );
  const known = memory >= FULL;
  const wordOf = (id: string) => runes.find((r) => r.id === id)!.word[lang];
  const burnt = casts.some(
    (c) => picked.length === 2 && picked.every((id) => c.words.includes(id)),
  );
  const last = casts.at(-1);

  useEffect(() => realm?.showEcho(echo as EchoId), [realm, echo]);
  useEffect(() => () => realm?.showEcho(null), [realm]);

  const pick = (id: string) => {
    play('step');
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now.slice(-1), id]));
  };

  const burn = () => {
    const words = picked as [string, string];
    const blow = cast(words, echo);
    const land = () => {
      play(blow.damage >= 35 ? 'hit' : 'fail');
      setCasts((now) => [...now, { ...blow, words }]);
      setPicked([]);
      setFlying(false);
    };
    setFlying(true);
    play('cast');
    if (realm) realm.cast(blow.damage / FULL, Math.min(1, (memory + blow.damage) / FULL), land);
    else land();
  };

  const next = () => {
    if (round + 1 === ECHO_IDS.length) return onDone();
    setRound(round + 1);
    setCasts([]);
  };

  return (
    <Trial id="forest" onLeave={onLeave}>
      <blockquote>{riddle[lang]}</blockquote>
      <Meter label={t.forest.memory} value={memory} />
      <div className="live" aria-live="polite">
        {known && <p className="verdict good">{named[lang]}</p>}
      </div>
      {known ? (
        <>
          <button type="button" className="main" autoFocus onClick={next}>
            {round + 1 === ECHO_IDS.length ? t.talk.next : t.forest.next}
          </button>
        </>
      ) : (
        <>
          <ul className="runes">
            {runes.map((rune) => (
              <li key={rune.id}>
                <button
                  type="button"
                  aria-pressed={picked.includes(rune.id)}
                  disabled={flying}
                  onClick={() => pick(rune.id)}
                >
                  {rune.word[lang]}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="main"
            disabled={picked.length < 2 || burnt || flying}
            onClick={burn}
          >
            {burnt ? t.forest.used : t.forest.cast}
          </button>
          <p className="verdict" aria-live="polite">
            {!last
              ? t.forest.help
              : casts.length >= HINT_AFTER
                ? t.forest.hint(wordOf(bestPairs(echo)[0]!.runes[casts.length % 2]!))
                : t.forest.verdicts[verdictOf(last.damage)]}
          </p>
        </>
      )}
      {casts.length > 0 && (
        <ol className="casts">
          {[...casts]
            .sort((a, b) => b.score - a.score)
            .map((c) => (
              <li key={c.words.join()}>
                <span>
                  {wordOf(c.words[0])} + {wordOf(c.words[1])}
                </span>
                <span>
                  {t.forest.closeness} {c.score.toFixed(2)}
                </span>
              </li>
            ))}
        </ol>
      )}
    </Trial>
  );
}

const CELLS = 24;

/** A bar made of letters. */
function Meter({ label, value }: { label: string; value: number }) {
  const full = Math.round((value / 100) * CELLS);
  return (
    <p className="meter">
      <span>{label}</span>
      <span
        role="meter"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i aria-hidden>{'#'.repeat(full)}</i>
        <u aria-hidden>{'.'.repeat(CELLS - full)}</u>
      </span>
    </p>
  );
}
