import { ArrowRight, Check, CodeXml } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { LANGS, type Lang, language, setLanguage, t, tParts } from './i18n'

const REPO = 'https://github.com/roddesiqueira/pizarra-flow-builder'
/** The tool itself, in the folder next to this page. */
const APP = 'app/'

/** The screenshots that `npm run shots` takes: one of each for every language. */
const SHOTS = import.meta.glob<string>('./shots/*.png', { eager: true, import: 'default', query: '?url' })
const shot = (name: string) => SHOTS[`./shots/${name}-${language()}.png`] ?? SHOTS[`./shots/${name}-en.png`]

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden>
      <path d="M8 11h6v10h10" stroke="#11171c" strokeWidth="2.5" fill="none" />
      <circle cx="8" cy="11" r="3.5" fill="#ff3621" />
      <circle cx="24" cy="21" r="3.5" fill="#11171c" />
    </svg>
  )
}

function Open({ quiet }: { quiet?: boolean }) {
  return (
    <a className={quiet ? 'button is-small' : 'button'} href={APP}>
      {t('Open the whiteboard')} {!quiet && <ArrowRight size={18} aria-hidden />}
    </a>
  )
}

type FeatureProps = { n: string; kicker: string; title: string; body: string; points: ReactNode[]; image: string; alt: string; narrow?: boolean }

function Feature({ n, kicker, title, body, points, image, alt, narrow }: FeatureProps) {
  return (
    <section className="feature">
      <div className="feature-text">
        <p className="kicker">
          <span>{n}</span> {kicker}
        </p>
        <h2>{title}</h2>
        <p>{body}</p>
        <ul>
          {points.map((point, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, never reordered
            <li key={i}>
              <Check size={16} aria-hidden /> <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
      <figure className={narrow ? 'shot is-narrow' : 'shot'}>
        <img src={image} alt={alt} loading="lazy" />
      </figure>
    </section>
  )
}

/** The page that presents the tool, before it is opened. */
export function Landing() {
  useEffect(() => {
    document.title = t('Pizarra · Design data pipelines on a whiteboard')
  })

  return (
    <div className="landing">
      <header className="top">
        <a className="brand" href="./" aria-label="Pizarra">
          <Logo />
          <strong>Pizarra</strong>
        </a>
        <nav>
          <select className="lang" aria-label={t('Language')} value={language()} onChange={(e) => setLanguage(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <a className="plain" href={REPO}>
            <CodeXml size={16} aria-hidden /> <span>{t('Code')}</span>
          </a>
          <Open quiet />
        </nav>
      </header>

      <main>
        <section className="hero">
          <h1>{t('Design data pipelines on a whiteboard')}</h1>
          <p className="lead">
            {t('Draw the flow, write down the decision behind each piece and explain it step by step. It runs in your browser: no account, nothing to install.')}
          </p>
          <div className="actions">
            <Open />
            <a className="plain" href="#what">
              {t('See what it does')}
            </a>
          </div>
          <p className="fine">{t('Free and open source. Your boards stay in your browser.')}</p>
          <figure className="shot is-main">
            <img
              src={shot('tool')}
              width={2880}
              height={1440}
              alt={t('Pizarra with an orders pipeline drawn on it: the sources, a lakehouse with its bronze, silver and gold tables, and who reads them.')}
            />
          </figure>
        </section>

        <div id="what" className="features">
          <Feature
            n="01"
            kicker={t('Draw')}
            title={t('Draw it as fast as you think it')}
            body={t('Components for every step, from the sources to who reads the data: generic ones and the Databricks ones, joined by batch, streaming or control arrows.')}
            points={[
              tParts('From a bronze table, {key} adds its silver one and then its gold one, connected and already named.', { key: <kbd key="key">L</kbd> }),
              t('Select a pipeline and repeat it for other tables: customers, products…'),
              t('Drop a component on an arrow and it goes in the middle.'),
            ]}
            image={shot('layers')!}
            alt={t('Three pipelines of bronze, silver and gold tables, for orders, customers and products, with the names written by the tool.')}
          />
          <Feature
            n="02"
            kicker={t('Decide')}
            title={t('Write down the decisions, not only the boxes')}
            body={t('How it is loaded, how fresh it has to be, what happens when it fails, who can read it. Each component, arrow and zone keeps its own decisions, and the board shows them.')}
            points={[
              t('The panel suggests what is usual for the selected piece. One click writes it down; nothing is added on its own.'),
              t('Copy the decisions of one piece and paste them on many.'),
              t('A checklist shows what is still undecided and takes you to it.'),
            ]}
            image={shot('decisions')!}
            alt={t('The decisions panel of a bronze table, with what is usual for it suggested above the list.')}
            narrow
          />
          <Feature
            n="03"
            kicker={t('Explain')}
            title={t('Explain it to someone else')}
            body={t('Present the board zone by zone with the panels hidden, or follow the data from any table to see everything before and after it.')}
            points={[
              t('Export a PNG, a JSON that opens again, or a Markdown document with every decision.'),
              t('Stages keep earlier versions of a design next to the current one.'),
              t('Practise architecture questions with prompts, notes and a timer.'),
            ]}
            image={shot('present')!}
            alt={t('The lakehouse zone of the board while presenting, with the other zones out of view.')}
          />
        </div>

        <section className="more" aria-label={t('Also')}>
          <div>
            <h3>{t('Nothing leaves your browser')}</h3>
            <p>{t('No server and no account. Boards are saved in your browser, and one file backs them all up.')}</p>
          </div>
          <div>
            <h3>{t('Templates to start from')}</h3>
            <p>{t('Batch, real time, both together, and a worked example of an orders lakehouse.')}</p>
          </div>
          <div>
            <h3>{t('Volume calculator')}</h3>
            <p>{t('Events and their size, turned into MB/s, TB a day and TB a year.')}</p>
          </div>
          <div>
            <h3>{t('In English or Spanish')}</h3>
            <p>{t('It follows your browser, and it also works on a tablet or a phone.')}</p>
          </div>
        </section>

        <section className="closing">
          <h2>{t('Start from a blank board or from a template')}</h2>
          <p>{t('It opens straight away: there is nothing to sign up for.')}</p>
          <Open />
        </section>
      </main>

      <footer>
        <span className="brand">
          <Logo />
          <strong>Pizarra</strong>
        </span>
        <p>
          <a href={REPO}>{t('Code on GitHub')}</a> · <a href={`${REPO}/blob/main/LICENSE`}>{t('MIT licence')}</a> ·{' '}
          {tParts('Built with {flow}.', { flow: <a key="flow" href="https://reactflow.dev">React Flow</a> })} {t('Not affiliated with Databricks.')}
        </p>
      </footer>
    </div>
  )
}
