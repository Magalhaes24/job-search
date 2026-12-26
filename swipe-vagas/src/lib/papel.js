import { ADMIN } from '../firebase'

/** Texto que depende de quem lê: a Chancha (segunda pessoa) ou o admin (sobre ela). */
export const t = (chancha, admin) => (ADMIN ? admin : chancha)
