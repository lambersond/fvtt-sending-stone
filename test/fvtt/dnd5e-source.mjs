// Methods cut out of dnd5e's own files by their name, for its classes that can't be loaded here whole, as
// Item5e and Actor5e, which stand on much of Foundry's. A method is found by its first line and ends at the
// brace that closes it, so that a release that only moves it changes nothing, and one that renames it, or
// takes something else, says so. (dnd5e's dice, messages and activities load whole: dnd5e-hooks.mjs.)
import { readFileSync } from 'node:fs'
import { DND5E } from './paths.mjs'

/**
 * @param {string} path   The file, in dnd5e's `module/`.
 * @param {string} head   The method's first line, without its indent and its brace.
 * @returns {string}      The method's own text.
 */
export function methodOf(path, head) {
  const source = readFileSync(`${DND5E}/module/${path}`, 'utf8')
  const from = source.indexOf(`\n  ${head} {\n`)
  const to = source.indexOf('\n  }\n', from)
  if ((from < 0) || (to < 0)) throw new Error(`dnd5e's module/${path} has no "${head}" any more`)
  return source.slice(from + 1, to + 4)
}

/**
 * dnd5e's Item5e, as far as moving items uses it: its own `createWithContents`, on a harness's items.
 * @param {typeof Item} Item
 * @returns {typeof Item}
 */
export function itemWithContents(Item) {
  const method = methodOf('documents/item.mjs', 'static async createWithContents(items, { container, keepId=false, transformAll, transformFirst }={})')
  return new Function('Item', 'PhysicalItemTemplate', `return class Item5e extends Item {\n${method}\n}`)(Item, { MAX_DEPTH: 5 })
}
