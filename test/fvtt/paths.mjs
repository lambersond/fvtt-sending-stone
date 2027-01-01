// Where the harness finds what it loads but doesn't hold: dnd5e's pinned release and the module's own
// older releases. DND5E_DIR points at another checkout of dnd5e (its own layout, the root holding
// module/, lang/, templates/ and system.json); unset, it is the copy test/dnd5e.sh fetched by pinned
// SHA into the module's .cache/dnd5e, its tag read from test/pins.env. The APP repository's e2e reaches
// this folder through its e2e/fvtt link, and these paths stay this checkout's.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const cache = name => fileURLToPath(new URL(`../../.cache/${name}`, import.meta.url))
// pins.env's KEY=value lines, as dnd5e.sh sources them: the tag the cache is named by.
const pins = Object.fromEntries(
  readFileSync(new URL('../pins.env', import.meta.url), 'utf8')
    .split('\n')
    .map(line => /^(\w+)=(.*)$/.exec(line)?.slice(1))
    .filter(Boolean),
)
if (!pins.DND5E_TAG) throw new Error('test/pins.env names no dnd5e tag')

/** dnd5e's root, at pins.env's DND5E_TAG: `${DND5E}/module/dice`, `${DND5E}/lang/en.json`. */
export const DND5E = process.env.DND5E_DIR || cache(`dnd5e/${pins.DND5E_TAG}`)
/**
 * Which release that is, as its own system.json says: what `game.system.version` is in every harness, so
 * that nothing says another release than the one whose dice and messages are loaded.
 */
export const DND5E_VERSION = JSON.parse(readFileSync(`${DND5E}/system.json`, 'utf8')).version
/** A module release from the module's own history, as test/old-module.sh extracts it: `oldModule('0.29.0')`. */
export const oldModule = version => cache(`module-${version}`)
