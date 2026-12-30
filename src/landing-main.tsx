import '@fontsource-variable/dm-sans'
import '@fontsource/dm-mono/400.css'
import './landing.css'
import { createRoot } from 'react-dom/client'
import { useLanguage } from './i18n'
import { Landing } from './Landing'

/** Written again in the language that is picked. */
function Root() {
  const lang = useLanguage()
  return <Landing key={lang} />
}

createRoot(document.getElementById('root')!).render(<Root />)
