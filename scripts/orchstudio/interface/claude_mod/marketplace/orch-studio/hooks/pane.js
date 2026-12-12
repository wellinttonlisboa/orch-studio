// What the Orch Studio pane draws, without the mods API: plain functions over the data `orch mod pane <view>` gives.
// register.js owns the state, the actions and the hooks; these only turn data into lines and labels.

export const TABS = [
  { key: 'board', label: 'Board', icon: '▦', hotkey: '1' },
  { key: 'card', label: 'Card', icon: '◧', hotkey: '2' },
  { key: 'runs', label: 'Runs', icon: '▶', hotkey: '3' },
  { key: 'git', label: 'Commit', icon: '⎇', hotkey: '4' },
  { key: 'usage', label: 'Usage', icon: '◔', hotkey: '5' },
]

export const TYPE_ICON = { feature: '✦', bug: '✱', hotfix: '⚡' }
export const BAR_COLOR = { done: 'green', you: 'yellow', agents: 'cyan', next: 'white', todo: undefined }
export const PERIODS = [
  { key: 'today', label: 'Today', hotkey: 't' },
  { key: '7d', label: '7 days', hotkey: 'w' },
  { key: '30d', label: '30 days', hotkey: 'm' },
  { key: 'sprint', label: 'Sprint', hotkey: 's' },
  { key: 'custom', label: 'Custom', hotkey: 'c' },
]
const SPARK = '▁▂▃▄▅▆▇█'

export function short(n) {
  const v = Number(n) || 0
  const one = (x) => x.toFixed(1).replace(/\.0$/, '')
  if (v >= 1_000_000) return one(v / 1_000_000) + 'M'
  if (v >= 1000) return (v >= 100_000 ? String(Math.round(v / 1000)) : one(v / 1000)) + 'k'
  return String(v)
}

export function clipText(text, width) {
  const t = String(text || '')
  return t.length > width ? t.slice(0, Math.max(1, width - 1)) + '…' : t
}

// One bar per part of the journey (Define, Plan, Build, Deliver), as text the terminal colors.
export function barSegments(bars) {
  return (bars || []).map((b) => ({ text: b === 'todo' ? '▱' : '▰', color: BAR_COLOR[b], dim: b === 'todo' }))
}

export function meter(value, max, width) {
  const n = max > 0 ? Math.round((Number(value) || 0) / max * width) : 0
  return '█'.repeat(Math.max(0, Math.min(width, n))) + '·'.repeat(Math.max(0, width - n))
}

export function sparkline(values) {
  const max = Math.max(0, ...values)
  return values.map((v) => (max ? SPARK[Math.min(7, Math.round(v / max * 7))] : SPARK[0])).join('')
}

export function filterCards(cards, mineOnly, type) {
  return (cards || []).filter((c) => (!mineOnly || c.mine) && (type === 'all' || c.type === type))
}

export function groupCards(cards) {
  const groups = [
    { key: 'you', title: 'WAITING ON YOU', color: 'yellow', cards: [] },
    { key: 'agent', title: 'RUNNING', color: 'cyan', cards: [] },
    { key: 'ready', title: 'QUEUED', color: undefined, cards: [] },
    { key: 'done', title: 'SHIPPED THIS SPRINT', color: 'green', cards: [] },
  ]
  const where = { you: 0, blocked: 0, agent: 1, ready: 2, done: 3 }
  for (const card of cards || []) groups[where[card.situation] ?? 2].cards.push(card)
  return groups.filter((g) => g.cards.length)
}

export const NEXT_TYPE = { all: 'feature', feature: 'bug', bug: 'hotfix', hotfix: 'all' }

export function seconds(s) {
  if (s === null || s === undefined) return ''
  const v = Number(s) || 0
  return v >= 3600 ? Math.round(v / 3600) + 'h' : v >= 60 ? Math.round(v / 60) + 'm' : v + 's'
}

export function fileCode(f) {
  return f.code === '?' ? 'U' : f.code
}

// The lines of a diff with the color of each: green added, red removed, dim context and hunk heads.
export function diffLines(text, limit) {
  return String(text || '').split('\n').slice(0, limit).map((line) => ({
    text: line || ' ',
    color: line.startsWith('+') ? 'green' : line.startsWith('-') ? 'red' : undefined,
    dim: !line.startsWith('+') && !line.startsWith('-'),
  }))
}

export function statusText(board, running) {
  if (!board) return ''
  if (board.health) {
    const n = (board.health.pending || []).length
    return 'orch · ⛔ stopped: ' + (n ? n + ' pending · ' : 'run the doctor · ') + '/orch-studio to fix'
  }
  const parts = []
  if (running) parts.push('▶ #' + running.card + ' ' + (running.activity || 'running'))
  if (board.waiting) parts.push(board.waiting + ' waiting on you')
  if (board.sprint) parts.push('Sprint ' + board.sprint.id + ' · day ' + board.sprint.day + '/' + board.sprint.days)
  return parts.length ? 'orch · ' + parts.join(' · ') : ''
}
