import { t } from './i18n'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

/** Shortcuts are written with the Mac symbols; everywhere else ⌘ is Ctrl. */
export const keys = (text: string, mac = isMac) =>
  mac ? text : text.replaceAll('⇧⌘', `Ctrl+${t('Shift')}+`).replaceAll('⌥⌘', 'Ctrl+Alt+').replace(/⌘ ?/g, 'Ctrl+').replaceAll('⌫', t('Delete or Backspace'))
