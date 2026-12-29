/**
 * A use's card as dnd5e draws it (templates/chat/usage-card.hbs, parts/card-face.hbs, card-buttons.hbs):
 * a typed message holds no content, so the card is made of its `system` as it's drawn, its buttons those
 * the client may see.
 */
const GENERIC = ['placeTemplate', 'consumeResource', 'refundResource']
const escaped = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
const kebab = key => key.replace(/[A-Z]+(?![a-z])|[A-Z]/g, (letters, at) => (at ? '-' : '') + letters.toLowerCase())

const button = ({ action, dataset, icon, index, label }) => `<li><button type="button" class="${label?.short ? 'labelled' : 'icon'}" data-tooltip aria-label="${
  escaped(game.i18n.localize(label?.value ?? ''))}" ${Object.entries(dataset ?? {}).map(([key, value]) => `data-${kebab(key)}="${escaped(value)}"`).join(' ')
} data-action="${action}" data-index="${index}"><i class="${icon}"></i>${label?.short ? `<span>${game.i18n.localize(label.short)}</span>` : ''}</button></li>`

const row = (buttons, icon) => (buttons.length
  ? `<section class="icon-row"><i class="fa-solid fa-fw ${icon}"></i><ul class="unlist">${buttons.map(button).join('')}</ul></section>` : '')

/**
 * @param {ChatMessage} message   A use's.
 * @returns {string}
 */
export function drawCard(message) {
  const { buttons = [], item } = message.system ?? {}
  const activity = message.getAssociatedActivity?.()
  const seen = buttons.map((each, index) => ({ ...each, index }))
    .filter(each => (each.visibility === 'all') || !activity?.shouldHideChatButton?.(each, message))
  return `<div class="chat-card"><section class="card-header no-description"><div class="name-stacked"><span class="title">${item?.name ?? ''}</span></div></section>${
    row(seen.filter(each => !GENERIC.includes(each.action)), 'fa-circle-play')}${row(seen.filter(each => GENERIC.includes(each.action)), 'fa-toolbox')}</div>`
}
