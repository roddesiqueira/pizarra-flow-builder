import { tk } from './i18n'
import batch from '../examples/template-1-batch.json?raw'
import realTime from '../examples/template-2-real-time.json?raw'
import mixed from '../examples/template-3-mixed.json?raw'
import discovery from '../examples/template-4-discovery.json?raw'
import orders from '../examples/orders-lakehouse.json?raw'

/** Ready-made designs. Opening one makes a copy, so they are never changed. */
export const EXAMPLES: { name: string; json: string }[] = [
  { name: tk('Batch'), json: batch },
  { name: tk('Real time'), json: realTime },
  { name: tk('Batch + real time'), json: mixed },
  { name: tk('Discovery + design'), json: discovery },
  { name: tk('Orders lakehouse (example)'), json: orders },
]
