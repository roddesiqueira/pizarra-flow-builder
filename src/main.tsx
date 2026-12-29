import '@fontsource-variable/dm-sans'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import '@xyflow/react/dist/style.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import { useLanguage } from './i18n'
import { Rescue } from './Rescue'

/** Everything is drawn again in the language that is picked; the board itself is in the store, so nothing of it is lost. */
function Root() {
  const lang = useLanguage()
  return (
    <Rescue key={lang}>
      <App />
    </Rescue>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)

// Lets the running app be inspected from the console while developing.
if (import.meta.env.DEV) {
  const [{ useBoard }, { renderPng }] = await Promise.all([import('./store'), import('./exporting')])
  Object.assign(window, { pizarra: { useBoard, renderPng } })
}
