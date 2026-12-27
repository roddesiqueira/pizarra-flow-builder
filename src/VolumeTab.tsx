import { type ReactNode } from 'react'
import { useBoard } from './store'
import { PERIODS, readNumber, SIZES, type Volume, volumeOf, withVolume } from './volume'

function Entry({ label, value, placeholder, onChange, children }: {
  label: string
  value: string
  placeholder: string
  onChange: (v: string) => void
  children?: ReactNode
}) {
  const wrong = value.trim() !== '' && readNumber(value) === null
  return (
    <div className="entry" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <input value={value} placeholder={placeholder} aria-label={label} aria-invalid={wrong} onChange={(e) => onChange(e.target.value)} />
        {children}
      </div>
      {wrong && <small>Write a number, such as 80k or 1.5M.</small>}
    </div>
  )
}

/** Turns events and their size into throughput and storage figures. */
export function VolumeTab() {
  const volume = useBoard((s) => s.practice.volume)
  const picked = useBoard((s) => {
    const edges = s.edges.filter((e) => e.selected)
    return edges.length === 1 && !s.nodes.some((n) => n.selected) ? edges[0]! : null
  })
  const { setPractice, patchEdge } = useBoard.getState()
  const change = (patch: Partial<Volume>) => setPractice({ volume: { ...volume, ...patch } })
  const total = volumeOf(volume)
  const rows: [string, string, string?][] = total
    ? [
        ['Events', total.events, total.peak?.events],
        ['Throughput', total.speed, total.peak?.speed],
        ['Per day', total.day],
        ['Per year', total.year],
      ]
    : []
  return (
    <div className="volume-tab">
      <div className="entries">
        <Entry label="Events" value={volume.count} placeholder="e.g. 80k" onChange={(count) => change({ count })}>
          <select aria-label="Events per" value={volume.per} onChange={(e) => change({ per: e.target.value as Volume['per'] })}>
            {Object.keys(PERIODS).map((p) => (
              <option key={p} value={p}>per {p}</option>
            ))}
          </select>
        </Entry>
        <Entry label="Size of each" value={volume.size} placeholder="e.g. 1.5" onChange={(size) => change({ size })}>
          <select aria-label="Unit of size" value={volume.unit} onChange={(e) => change({ unit: e.target.value as Volume['unit'] })}>
            {Object.keys(SIZES).map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Entry>
        <Entry label="Peak, times the average" value={volume.peak} placeholder="e.g. 3" onChange={(peak) => change({ peak })} />
      </div>
      {total ? (
        <div className="totals">
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">Average</th>
                {total.peak && <th scope="col">Peak</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, average, peak]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{average}</td>
                  {total.peak && <td>{peak}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            className="write"
            disabled={!picked}
            onClick={() => picked && patchEdge(picked.id, { label: withVolume(picked.data?.label ?? '', total) })}
          >
            Write it on the arrow
          </button>
          <p className="hint">
            {picked ? 'It goes in the label of the selected arrow.' : 'Select just one arrow on the board to write it there.'} Raw data, before it is
            compressed. 1 KB is 1,000 bytes.
          </p>
        </div>
      ) : (
        <p className="hint">Write how many events there are and how big each one is. You can use k, M and B, as in 80k or 200M.</p>
      )}
    </div>
  )
}
