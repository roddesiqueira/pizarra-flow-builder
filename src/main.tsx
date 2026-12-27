import '@fontsource-variable/dm-sans'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import '@xyflow/react/dist/style.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Rescue } from './Rescue'

createRoot(document.getElementById('root')!).render(
  <Rescue>
    <App />
  </Rescue>,
)

// Lets the running app be inspected from the console while developing.
if (import.meta.env.DEV) {
  const [{ useBoard }, { renderPng }] = await Promise.all([import('./store'), import('./exporting')])
  Object.assign(window, { pizarra: { useBoard, renderPng } })
}
