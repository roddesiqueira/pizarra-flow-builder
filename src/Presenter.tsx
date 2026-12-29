import { ChevronLeft, ChevronRight, Maximize, Minimize, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { t } from './i18n'

type Props = {
  /** What is being shown: the name of a zone, or the whole design. */
  title: string
  step: number
  steps: number
  clock: string | null
  onStep: (by: number) => void
  onExit: () => void
}

export function Presenter({ title, step, steps, clock, onStep, onExit }: Props) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  return (
    <div className="presenter" role="toolbar" aria-label={t('Presentation')}>
      <button type="button" className="icon" aria-label={t('Previous')} title={t('Previous (←)')} disabled={step === 0} onClick={() => onStep(-1)}>
        <ChevronLeft size={18} />
      </button>
      <div className="presenter-title" aria-live="polite">
        <strong>{title}</strong>
        <span>{steps > 1 ? t('{n} of {all}', { n: step + 1, all: steps }) : t('Add zones to go through the design part by part')}</span>
      </div>
      <button type="button" className="icon" aria-label={t('Next')} title={t('Next (→)')} disabled={step === steps - 1} onClick={() => onStep(1)}>
        <ChevronRight size={18} />
      </button>
      {clock && <output>{clock}</output>}
      <i />
      <button
        type="button"
        className="icon"
        aria-label={full ? t('Leave full screen') : t('Full screen')}
        title={full ? t('Leave full screen') : t('Full screen')}
        onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
      >
        {full ? <Minimize size={16} /> : <Maximize size={16} />}
      </button>
      <button type="button" className="icon" aria-label={t('Stop presenting')} title={t('Stop presenting (Esc)')} onClick={onExit}>
        <X size={17} />
      </button>
    </div>
  )
}
