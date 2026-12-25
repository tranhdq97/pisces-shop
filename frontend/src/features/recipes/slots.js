import { withKey } from '../../lib/keyed'

/**
 * The editor shows a recipe as slots: one needed ingredient each, with its alternatives in
 * order of preference. The API stores the same thing as flat lines with a group number.
 */
export const emptyOption = () => withKey({ stock_item_id: '', quantity: '', notes: '' })
export const newSlot = () => withKey({ options: [emptyOption()] })

const toOption = (line) =>
  withKey({ stock_item_id: line.stock_item_id, quantity: String(line.quantity), notes: line.notes ?? '' })

export function toSlots(lines) {
  const slots = [] // { group, lines }
  for (const line of lines) {
    const group = line.substitute_group
    const slot = group != null && slots.find((s) => s.group === group)
    if (slot) slot.lines.push(line)
    else slots.push({ group, lines: [line] })
  }
  for (const slot of slots) slot.lines.sort((a, b) => a.priority - b.priority)

  // A one-option group means the main ingredient was saved without its group number. The server
  // counts main lines of the same quantity as preferred options (see substitutes.py): show that.
  const groups = slots.filter((s) => s.group != null)
  const first = groups.sort((a, b) => a.group - b.group)[0]
  if (first?.lines.length === 1) {
    const mains = slots.filter((s) => s.group == null && s.lines[0].quantity === first.lines[0].quantity)
    first.lines.unshift(...mains.map((s) => s.lines[0]))
    return build(slots.filter((s) => !mains.includes(s)))
  }
  return build(slots)
}

const build = (slots) => slots.map((s) => withKey({ options: s.lines.map(toOption) }))

const isBlank = (option) => !option.stock_item_id && option.quantity === ''
export const isIncomplete = (option) => !isBlank(option) && !(option.stock_item_id && Number(option.quantity) > 0)

/** Flat lines for the API; untouched rows are left out. */
export const toLines = (slots) =>
  slots
    .map((slot) => slot.options.filter((o) => !isBlank(o)))
    .flatMap((options, slotIndex) =>
      options.map((option, i) => ({
        stock_item_id: option.stock_item_id,
        quantity: Number(option.quantity),
        notes: option.notes.trim() || null,
        substitute_group: options.length > 1 ? slotIndex + 1 : null,
        priority: i,
      })),
    )
