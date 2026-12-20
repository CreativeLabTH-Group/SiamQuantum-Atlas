import { common } from './common'
import { corpus } from './corpus'
import { catalog } from './catalog'

export const th: Record<string, string> = {
  ...common,
  ...corpus,
  ...catalog,
}
