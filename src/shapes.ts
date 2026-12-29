import { tk } from './i18n'
import type { CardShape } from './model'

export const SHAPE_NAME: Record<CardShape, string> = { wide: tk('Horizontal'), tile: tk('Upright'), box: tk('Box') }
