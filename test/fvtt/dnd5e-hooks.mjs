// Node loader hooks: lets dnd5e's own code load outside Foundry, its dice, its chat messages and their data
// models, its activities. What of it draws or listens (its applications, its canvas, its settings) is stood
// in for by the names each file exports, so that nothing else of it is changed: the checkout is only read.
// The dialogs a roll would open note that they were asked to, in `__dialogs`.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** What of dnd5e isn't loaded, by its path in `module/`. */
const STUBBED = /\/module\/(?:applications\/|canvas\/|(?:settings|migration|tooltips|drag-drop)\.mjs$)/
/** The dialogs of dnd5e's rolls, by file, as `__dialogs` names them. */
const DIALOGS = { 'roll-configuration-dialog.mjs': 'roll', 'd20-configuration-dialog.mjs': 'd20', 'damage-configuration-dialog.mjs': 'damage' }
const dialog = kind => `export default class { static async configure() { (globalThis.__dialogs ??= []).push(${JSON.stringify(kind)}); return [] } }`
/** dnd5e's placing of a use's template on the Gamemaster's canvas: `__placed` says what was placed, where a harness gives it. */
const PLACEMENT = 'export default class { static async fromActivity(activity) { return globalThis.__placed?.(activity) ?? [] } }'
/** Whether a key is held, as dnd5e's rolls ask it: never. */
const KEYS = 'export function areKeysPressed() { return false }'

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('.') && context.parentURL?.includes('/module/')) {
    const { href, pathname } = new URL(specifier, context.parentURL)
    if (STUBBED.test(pathname)) return { url: `stub:${href}`, shortCircuit: true }
    if (context.parentURL.includes('/module/dice/') && pathname.endsWith('/module/utils.mjs')) return { url: 'stub:keys', shortCircuit: true }
  }
  return next(specifier, context)
}

/** The names a script exports, but its default. */
function exported(text) {
  const names = [...text.matchAll(/^export\s+(?:async\s+)?(?:class|function\*?|const|let)\s+([\w$]+)/gm)].map(([, name]) => name)
  const listed = [...text.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap(([, list]) => list.split(','))
    .map(each => each.trim().split(/\s+as\s+/).at(-1)).filter(name => name && (name !== 'default'))
  return [...new Set([...names, ...listed])]
}

export async function load(url, context, next) {
  if (!url.startsWith('stub:')) return next(url, context)
  if (url === 'stub:keys') return { format: 'module', source: KEYS, shortCircuit: true }
  const file = fileURLToPath(url.slice('stub:'.length))
  const kind = DIALOGS[file.split('/').at(-1)]
  if (kind) return { format: 'module', source: dialog(kind), shortCircuit: true }
  if (file.endsWith('/template-placement.mjs')) return { format: 'module', source: PLACEMENT, shortCircuit: true }
  // A class that says nothing, whatever is asked of it: something of dnd5e's own may extend it or read a name of it.
  const source = [
    'const nothing = () => new Proxy(class {}, { get: (own, key) => ((key in own) || (typeof key === "symbol")) ? own[key] : nothing() })',
    'export default nothing()',
    ...exported(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).map(name => `export const ${name} = nothing()`),
  ].join('\n')
  return { format: 'module', source, shortCircuit: true }
}
