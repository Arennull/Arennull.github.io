import { useState } from 'react';
import { createPortal } from 'react-dom';
import { partOf, profile, projectFacts } from '../../content/project-facts';
import { projects, type Project } from '../../content/projects';
import { LANGUAGE_REPOS, languages } from '../../content/skills';
import { useI18n } from '../i18n';
import { CONTACT, STACK } from '../i18n/strings';
import type { Lang } from '../lib/types';
import { Dialog } from './Dialog';

/** 2026-05 → 05/2026, or 2026年5月 in Japanese. */
function month(date: string, lang: Lang): string {
  const [year, mm] = date.split('-');
  return lang === 'ja' ? `${year}年${Number(mm)}月` : `${mm}/${year}`;
}

/** My part in a project, as its version history tells it. */
function Role({ id }: { id: string }) {
  const { t, lang } = useI18n();
  const facts = projectFacts[id];
  if (!facts) return null;
  const [from, to] = facts.period;
  return (
    <span className="role">
      <b>{t.projects.parts[partOf(facts.commits)]}</b> ·{' '}
      {t.projects.commits(facts.commits.mine, facts.commits.total)} ·{' '}
      {from === to ? month(from, lang) : `${month(from, lang)} – ${month(to, lang)}`}
    </span>
  );
}

/** What is carved on one stone of the hall. */
function Stone({ project }: { project: Project }) {
  const { t, lang } = useI18n();
  const decisions = projectFacts[project.id]?.decisions;
  return (
    <article className="stone">
      <h3>{project.name}</h3>
      <Role id={project.id} />
      <p>{project.summary[lang]}</p>
      {project.metrics.length > 0 && (
        <>
          <h4>{t.chronicle.results}</h4>
          <dl>
            {project.metrics.map((m) => (
              <div key={m.value}>
                <dt>{m.value}</dt>
                <dd>{m.label[lang]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <ul className="points">
        {project.points[lang].map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      {decisions && (
        <>
          <h4>{t.projects.decisions}</h4>
          <ul className="points">
            {decisions[lang].map((decision) => (
              <li key={decision}>{decision}</li>
            ))}
          </ul>
        </>
      )}
      <h4>{t.chronicle.tools}</h4>
      <p>{project.stack.join(' · ')}</p>
      {project.url && (
        <a className="main" href={project.url} target="_blank" rel="noreferrer">
          {t.chronicle.open}
        </a>
      )}
    </article>
  );
}

function Works() {
  const { t, lang } = useI18n();
  const [shown, setShown] = useState(projects[0]!.id);
  const project = projects.find((p) => p.id === shown)!;
  return (
    <div className="works">
      <ul aria-label={t.chronicle.works}>
        {projects.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-current={p.id === shown}
              onClick={(e) => {
                setShown(p.id);
                // On a phone the stone is under the list.
                const stone = e.currentTarget.closest('.works')!.lastElementChild!;
                if (innerWidth < 820) stone.scrollIntoView({ block: 'start' });
                else stone.scrollTop = 0;
              }}
            >
              <b>
                {p.featured && <span aria-hidden>* </span>}
                {p.name}
              </b>
              <small>{p.tagline[lang]}</small>
            </button>
          </li>
        ))}
      </ul>
      <Stone project={project} />
    </div>
  );
}

/** What the CV says, shared by the window on screen and the copy that goes to paper. */
function CvBody() {
  const { t, lang } = useI18n();
  return (
    <>
      <h3>{t.cv.title}</h3>
      <p>{t.cv.seeking}</p>
      <p>{t.cv.location}</p>
      <ul className="points">
        {t.cv.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <h4>{t.cv.experience}</h4>
      <p>{t.cv.since(month(profile.since, lang))}</p>
      <h4>{t.cv.projects}</h4>
      <ul className="cv-projects">
        {projects.map((p) => (
          <li key={p.id}>
            <b>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.name}
                </a>
              ) : (
                p.name
              )}
            </b>{' '}
            — {p.tagline[lang]}
            <Role id={p.id} />
            {p.metrics.length > 0 && (
              <span className="role">
                {p.metrics.map((m) => `${m.value} ${m.label[lang]}`).join(' · ')}
              </span>
            )}
          </li>
        ))}
      </ul>
      <h4>{t.cv.spoken}</h4>
      <p>{t.cv.spokenList}</p>
      <h4>{t.cv.code}</h4>
      <p>{languages.map((l) => `${l.name} (${l.repos})`).join(' · ')}</p>
      <small>{t.cv.languagesNote(LANGUAGE_REPOS)}</small>
      <h4>{t.cv.stack}</h4>
      <p>{STACK.join(' · ')}</p>
    </>
  );
}

export type Chapter = 'works' | 'cv';

/** Everything real, for whoever has thirty seconds and no time to play. */
export function Chronicle({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const [chapter, setChapter] = useState<Chapter>('works');
  return (
    <>
      <Dialog open={open} onClose={onClose} className="chronicle" titleId="chronicle-title">
        <header>
          <h2 id="chronicle-title">{t.chronicle.title}</h2>
          <nav>
            {(['works', 'cv'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={chapter === id}
                onClick={() => setChapter(id)}
              >
                {t.chronicle[id]}
              </button>
            ))}
          </nav>
          <button type="button" onClick={onClose}>
            {t.chronicle.close}
          </button>
        </header>
        {chapter === 'works' ? (
          <Works />
        ) : (
          <div className="cv">
            <CvBody />
          </div>
        )}
        <footer className="row">
          <a className="main" href={`mailto:${CONTACT.email}`}>
            {CONTACT.email}
          </a>
          <a href={CONTACT.github} target="_blank" rel="noreferrer">
            {t.ending.github}
          </a>
          {chapter === 'cv' && (
            <button type="button" onClick={() => window.print()}>
              {t.cv.print}
            </button>
          )}
        </footer>
      </Dialog>
      {/* A modal window prints badly, so paper gets its own copy, outside the game. */}
      {open &&
        createPortal(
          <div className="cv-print" aria-hidden>
            <CvBody />
            <p>
              {CONTACT.email} · {CONTACT.github}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
