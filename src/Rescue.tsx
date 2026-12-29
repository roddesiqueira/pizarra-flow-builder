import { Component, type ReactNode } from 'react'
import { exportJson } from './exporting'
import { t } from './i18n'
import { useBoard } from './store'

/** If a board cannot be drawn, the others must stay within reach: without this, every reload would fail the same way. */
export class Rescue extends Component<{ children: ReactNode }, { broken: boolean; message: string }> {
  state = { broken: false, message: '' }
  static getDerivedStateFromError = () => ({ broken: true })
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="rescue" role="alert">
        <h1>{t('This board could not be shown')}</h1>
        <p>{t('Nothing has been deleted. Start a new board to get back in; your others are in the Boards tab.')}</p>
        {this.state.message && <p>{this.state.message}</p>}
        <div>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              try {
                useBoard.getState().newBoard()
                this.setState({ broken: false, message: '' })
              } catch (e) {
                this.setState({ message: e instanceof Error ? e.message : t('A new board could not be opened.') })
              }
            }}
          >
            {t('New board')}
          </button>
          <button type="button" className="ghost" onClick={exportJson}>
            {t('Export this one as JSON')}
          </button>
        </div>
      </div>
    )
  }
}
