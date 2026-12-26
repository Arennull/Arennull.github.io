import { useEffect, useMemo, useState } from 'react';
import { ARCHIVE_ROUNDS, NAMES } from '../../../content/story';
import { askArchive, buildRound, SUGGESTED, type Reply } from '../../game/pages';
import { useI18n } from '../../i18n';
import { play } from '../sfx';
import { useStage } from '../stage';
import { Trial, type TrialProps } from './Trial';

type Verdict = 'open' | 'wrong' | 'missing' | 'right';

/** RAG: an answer is worth what the pages behind it are worth. */
export function Archive({ onDone, onLeave }: TrialProps) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const [number, setNumber] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<Verdict>('open');
  const round = useMemo(() => buildRound(ARCHIVE_ROUNDS[number]!), [number]);
  const right = verdict === 'right';

  useEffect(
    () =>
      realm?.showSky({
        shown: round.pages.map((n) => n.index),
        chosen: round.pages.filter((n) => picked.includes(n.node.id)).map((n) => n.index),
        joined: right,
      }),
    [realm, round, picked, right],
  );
  useEffect(() => () => realm?.showSky(null), [realm]);

  const pick = (id: string) => {
    play('step');
    setVerdict('open');
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  };
  const give = () => {
    const wrong = picked.some((id) => !round.right.includes(id));
    const result: Verdict = wrong
      ? 'wrong'
      : picked.length < round.right.length
        ? 'missing'
        : 'right';
    play(result === 'right' ? 'hit' : 'fail');
    setVerdict(result);
  };
  const next = () => {
    if (number + 1 === ARCHIVE_ROUNDS.length) return onDone();
    setNumber(number + 1);
    setPicked([]);
    setVerdict('open');
  };

  return (
    <Trial id="archive" onLeave={onLeave}>
      <h3>{round.question[lang]}</h3>
      <div className="live" aria-live="polite">
        {right && (
          <div className="answer">
            <h4>{t.archive.answer}</h4>
            <p>{round.answer[lang]}</p>
          </div>
        )}
      </div>
      {right ? (
        <>
          <ul className="pages">
            {round.pages
              .filter((n) => round.right.includes(n.node.id))
              .map((n) => (
                <li key={n.node.id} className="cited">
                  * {n.node.title[lang]}
                </li>
              ))}
          </ul>
          <button type="button" className="main" autoFocus onClick={next}>
            {number + 1 === ARCHIVE_ROUNDS.length ? t.talk.next : t.archive.next}
          </button>
        </>
      ) : (
        <>
          <blockquote className="voice">
            <b>{t.archive.voice}</b>
            {round.voice[lang]}
          </blockquote>
          <p>{t.archive.pick}</p>
          <ul className="pages">
            {round.pages.map((n) => {
              const on = picked.includes(n.node.id);
              const off = verdict === 'wrong' && on && !round.right.includes(n.node.id);
              return (
                <li key={n.node.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={off ? 'off' : ''}
                    onClick={() => pick(n.node.id)}
                  >
                    <b>{n.node.title[lang]}</b>
                    <span>{off ? t.archive.wrong : n.node.text[lang]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <footer>
            <p className="verdict" aria-live="polite">
              {verdict === 'wrong' && `${NAMES.ilse[lang]}: ${t.archive.wrong}`}
              {verdict === 'missing' && `${NAMES.ilse[lang]}: ${t.archive.missing}`}
            </p>
            <button type="button" className="main" disabled={picked.length === 0} onClick={give}>
              {t.archive.give}
            </button>
          </footer>
        </>
      )}
    </Trial>
  );
}

/** Once its fire burns, the Archive answers whatever it is asked, or says it does not know. */
export function Ask({ onLeave }: { onLeave: () => void }) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Reply | null>(null);
  useEffect(
    () =>
      realm?.showSky({
        shown: [],
        chosen: reply?.pages.map((n) => n.index) ?? [],
        joined: (reply?.pages.length ?? 0) > 1,
      }),
    [realm, reply],
  );
  useEffect(() => () => realm?.showSky(null), [realm]);
  const ask = (question: string) => {
    if (!question.trim()) return;
    const found = askArchive(question, lang);
    play(found.pages.length ? 'hit' : 'fail');
    setText(question);
    setReply(found);
  };
  return (
    <Trial id="archive" onLeave={onLeave}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <label htmlFor="ask">{t.archive.ask}</label>
        <div className="ask">
          <input
            id="ask"
            value={text}
            autoComplete="off"
            placeholder={t.archive.placeholder}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="main">
            {t.archive.search}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {reply?.pages.length === 0 && <p className="verdict">{t.archive.unknown}</p>}
        {reply && reply.pages.length > 0 && (
          <>
            {reply.answer && <p className="reply">{reply.answer}</p>}
            <h4>{reply.answer ? t.archive.sources : t.archive.found}</h4>
            <ul className="pages read">
              {reply.pages.map((n) => (
                <li key={n.node.id}>
                  <b>{n.node.title[lang]}</b>
                  <span>{n.node.text[lang]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <ul className="suggested">
        {SUGGESTED.map(({ id, question }) => (
          <li key={id}>
            <button
              type="button"
              disabled={question[lang] === text}
              onClick={() => ask(question[lang])}
            >
              {question[lang]}
            </button>
          </li>
        ))}
      </ul>
    </Trial>
  );
}
