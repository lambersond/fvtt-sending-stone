// Where the harness finds what it loads but doesn't hold: dnd5e's two pinned releases and the module's
// own older releases. DND5E5_DIR and DND5E6_DIR point at other checkouts of dnd5e (its own layout, the
// root holding module/, lang/ and templates/); unset, they are the copies test/dnd5e.sh fetched by
// pinned SHA into the module's .cache/dnd5e, their tags read from test/pins.env. The APP repository's
// e2e reaches this folder through its e2e/fvtt link, and these paths stay this checkout's.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const cache = name => fileURLToPath(new URL(`../../.cache/${name}`, import.meta.url))
// pins.env's KEY=value lines, as dnd5e.sh sources them: the tags the cache is named by.
const pins = Object.fromEntries(
  readFileSync(new URL('../pins.env', import.meta.url), 'utf8')
    .split('\n')
    .map(line => /^(\w+)=(.*)$/.exec(line)?.slice(1))
    .filter(Boolean),
)
if (!pins.DND5E5_TAG || !pins.DND5E6_TAG) throw new Error('test/pins.env names no dnd5e tag')

/** dnd5e's 5.x root, at pins.env's DND5E5_TAG: `${DND5E5}/module/dice`, `${DND5E5}/lang/en.json`. */
export const DND5E5 = process.env.DND5E5_DIR || cache(`dnd5e/${pins.DND5E5_TAG}`)
/** dnd5e's 6.x root, at pins.env's DND5E6_TAG. */
export const DND5E6 = process.env.DND5E6_DIR || cache(`dnd5e/${pins.DND5E6_TAG}`)
/** A module release from the module's own history, as test/old-module.sh extracts it: `oldModule('0.29.0')`. */
export const oldModule = version => cache(`module-${version}`)
