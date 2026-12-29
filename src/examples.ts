import batch from '../examples/template-1-batch.json?raw'
import realTime from '../examples/template-2-real-time.json?raw'
import mixed from '../examples/template-3-mixed.json?raw'
import discovery from '../examples/template-4-discovery.json?raw'
import orders from '../examples/orders-lakehouse.json?raw'

/** Ready-made designs. Opening one makes a copy, so they are never changed. */
export const EXAMPLES: { name: string; json: string }[] = [
  { name: 'Batch', json: batch },
  { name: 'Real time', json: realTime },
  { name: 'Batch + real time', json: mixed },
  { name: 'Discovery + design', json: discovery },
  { name: 'Orders lakehouse (example)', json: orders },
]
