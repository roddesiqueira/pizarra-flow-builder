const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

/** Shortcuts are written with the Mac symbols; everywhere else ⌘ is Ctrl. */
export const keys = (text: string, mac = isMac) =>
  mac ? text : text.replaceAll('⇧⌘', 'Ctrl+Shift+').replace(/⌘ ?/g, 'Ctrl+').replaceAll('⌫', 'Delete or Backspace')
