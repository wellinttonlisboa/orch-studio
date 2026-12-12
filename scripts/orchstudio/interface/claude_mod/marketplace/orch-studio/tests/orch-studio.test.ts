import { expect, test } from 'claude-code/testing'
import { statusText } from '../hooks/pane.js'

const CARD_STATE = {
  orch: true, version: '1.31.0', branch: 'feature/600-saque', card: '600', type: 'feature', stage: 'specify',
  hint: 'run the spec skill (or orch run 600); then: orch approve 600', unblocked: null, lint_errors: 0,
  waiting: [{ target: 'spec', what: 'feature.md' }], run: { running: false, activity: null },
  gate: { status: 'gate', choice: 'approve' }, usage: { turns: 2, tokens_in: 1500, tokens_out: 500, cache_read: 0, cache_write: 0 },
}

const BAND = {
  plugin: 'orch-studio',
  component: 'AbovePrompt',
  viewport: { columns: 120, rows: 40 },
  props: { bodyColumns: 110 },
} as const

function stubs(on, runs: string[][], state: object, extra: Record<string, { exitCode: number, stdout: string, stderr?: string }> = {}, agent = '') {
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const key = e.argv.slice(1, 3).join(' ')
    if (extra[key]) return { value: { stderr: '', ...extra[key] } }
    if (key === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(state), stderr: '' } }
    return { value: { exitCode: 0, stdout: 'ran ' + e.argv.slice(1).join(' '), stderr: '' } }
  })
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: agent || undefined }))
  on('session.start', () => ({ cwd: '/work' }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
}

test('/orch-next runs the CLI for the card of the branch and Claude does not read it', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  const answer = await $.command.run({ command: 'orch-next', args: '' })
  expect(runs.map((r) => r.join(' '))).toContain('orch next 600')
  expect(answer.text).toBe('ran next 600')
  expect(answer.isTextDisplayOnly).toBe(true)
})

test('a viewer passes the arguments the developer typed', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  const answer = await $.command.run({ command: 'orch-lint', args: '700 --strict' })
  expect(answer.text).toBe('ran lint 700 --strict')
})

test('/orch-decide approves only after the developer confirms', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE, { 'mod approve': { exitCode: 0, stdout: 'approved: spec' } })
  on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: 'Aprovar' } } }))
  const answer = await $.command.run({ command: 'orch-decide', args: '' })
  expect(runs.map((r) => r.join(' '))).toContain('orch mod approve 600')
  expect(answer.text).toBe('approved: spec')
})

test('/orch-decide approves nothing when the developer says no', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: 'Agora não' } } }))
  const answer = await $.command.run({ command: 'orch-decide', args: '' })
  expect(runs.map((r) => r.join(' '))).not.toContain('orch mod approve 600')
  expect(answer.text).toBe('Nada aprovado.')
})

test('/orch-decide refuses while the lint fails', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, { ...CARD_STATE, lint_errors: 2 })
  const answer = await $.command.run({ command: 'orch-decide', args: '' })
  expect(answer.text).toMatch(/2 erro\(s\) de lint/)
})

test('the band shows the card, its stage and the approve button', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  on('clock.every', () => ({ value: { cancel() {} } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'orch #600' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'feature · specify' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '2k tokens aqui' })).toBeDefined()
  expect(await ui.find({ key: 'orch-decide-gate' })).toBeDefined()
})

test('the band draws nothing outside an orch repository', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, { orch: false })
  on('clock.every', () => ({ value: { cancel() {} } }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'orch #600' })).toBeUndefined()
})

test('a turn adds its tokens to the card', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  on('clock.every', () => ({ value: { cancel() {} } }))
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: 'ok', durationMs: 4000, isAborted: false,
    usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 0 } })
  await new Promise((r) => setTimeout(r, 20))
  const usage = runs.find((r) => r[1] === 'mod' && r[2] === 'usage')
  expect(usage).toEqual(['orch', 'mod', 'usage', '600', '--tokens-in', '10', '--tokens-out', '5', '--cache-read', '100', '--cache-write', '0', '--ms', '4000'])
})

test('/orch-commit-msg writes the line with the quick model and the trace prefix', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE, { 'mod commit-context': { exitCode: 0, stdout: JSON.stringify({ files: ['a.java'], prefix: '#600 TASK-1: ', fallback: 'atualiza a.java', prompt: 'diff' }) } })
  on('model.complete', () => ({ value: { isAnswered: true, text: 'valida o limite de saque.', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }))
  on('ui.copy', () => ({ value: { isCopied: true } }))
  const answer = await $.command.run({ command: 'orch-commit-msg', args: '' })
  expect(answer.text.split('\n')[0]).toBe('#600 TASK-1: valida o limite de saque')
  expect(answer.text).toMatch(/\(copiada\)/)
})

test('a long turn ends with a notification of the terminal', async ($, on) => {
  const runs: string[][] = []
  const notes: string[] = []
  stubs(on, runs, CARD_STATE)
  on('clock.every', () => ({ value: { cancel() {} } }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.notify', ($, e) => {
    notes.push(e.text)
    return { value: { isSent: true, channel: 'terminal_bell' } }
  })
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: 'ok', durationMs: 180000, isAborted: false })
  await new Promise((r) => setTimeout(r, 20))
  expect(notes).toEqual(['#600: o Claude terminou (3 min)'])
})

test('an agent run of Orch Studio neither approves nor records usage', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE, {}, '1')
  on('clock.every', () => ({ value: { cancel() {} } }))
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ surface: 'terminal', isInteractive: false, cwd: '/work' })
  const answer = await $.command.run({ command: 'orch-decide', args: '' })
  expect(answer.text).toBe('Agentes não aprovam.')
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: 'ok', durationMs: 4000, isAborted: false })
  await new Promise((r) => setTimeout(r, 20))
  expect(runs.some((r) => r[2] === 'usage' || r[2] === 'approve')).toBe(false)
})

function askStub(on, script: Record<string, string>, asked: string[]) {
  on('tool.call', ($, e) => {
    const question = e.questions[0].question
    asked.push(question)
    const key = Object.keys(script).find((k) => question.startsWith(k))
    return { result: { answers: { [question]: key ? script[key] : 'Cancelar' } } }
  })
}

test('/orch-reject asks what orch ask lists, confirms and runs the full command', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(CARD_STATE), stderr: '' } }
    if (words === 'ask reject 600') return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: false, questions: [
      { name: 'target', argument: '<target>', question: 'What goes back to draft', kind: 'text', required: true, choices: ['feature', 'analysis'] }] }) } }
    if (words === 'ask reject 600 feature') return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: false, questions: [
      { name: 'reason', argument: '--reason', question: 'Why', kind: 'text', required: true }] }) } }
    if (words.startsWith('ask reject 600 feature --reason')) return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: true, questions: [] }) } }
    return { value: { exitCode: 0, stdout: 'back to draft: feature', stderr: '' } }
  })
  askStub(on, { 'What goes back': 'feature', 'Why': 'falta o limite', 'Rodar: orch reject': 'Devolver' }, asked)
  const answer = await $.command.run({ command: 'orch-reject', args: '' })
  expect(runs.map((r) => r.join(' '))).toContain('orch reject 600 feature --reason falta o limite')
  expect(answer.text).toMatch(/back to draft: feature/)
  expect(answer.isTextDisplayOnly).toBe(true)
})

test('/orch-new asks the sprint when there is more than one open, after what is required', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  const sprint = { name: 'sprint', argument: '--sprint', question: 'Sprint', kind: 'text', required: false,
    choices: ['24', '25'], default: '24', confirm: true }
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(CARD_STATE), stderr: '' } }
    if (words === 'ask new 601 --type feature --title Extrato') {
      return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: true, questions: [sprint] }) } }
    }
    if (words.startsWith('ask new')) return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: true, questions: [] }) } }
    return { value: { exitCode: 0, stdout: 'feature task created at specs/601 (sprint 25)', stderr: '' } }
  })
  askStub(on, { 'Sprint': '25' }, asked)
  const answer = await $.command.run({ command: 'orch-new', args: '601 --type feature --title Extrato' })
  expect(asked).toEqual(['Sprint'])
  expect(runs.map((r) => r.join(' '))).toContain('orch new 601 --type feature --title Extrato --sprint 25')
  expect(answer.text).toMatch(/sprint 25/)
})

test('/orch-workflow cancel does nothing when the developer does not confirm', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(CARD_STATE), stderr: '' } }
    if (words.startsWith('ask workflow')) return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ ready: true, questions: [] }) } }
    return { value: { exitCode: 0, stdout: 'cancelled', stderr: '' } }
  })
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  askStub(on, {}, asked)
  const answer = await $.command.run({ command: 'orch-workflow', args: 'cancel 600' })
  expect(asked[0]).toBe('Rodar: orch workflow cancel 600?')
  expect(runs.map((r) => r.join(' '))).not.toContain('orch workflow cancel 600')
  expect(answer.text).toBe('Nada foi feito.')
})

test('/clarify records exactly what the developer chose, question by question', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(CARD_STATE), stderr: '' } }
    if (words === 'questions 600 --json') return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ card: '600', questions: [
      { id: 'QUESTION-1', status: 'open', question: 'O limite é por dia?', options: ['Sim, por dia', 'Não'] },
      { id: 'QUESTION-2', status: 'open', question: 'Quem aprova?', options: [] }] }) } }
    return { value: { exitCode: 0, stdout: 'answered', stderr: '' } }
  })
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  askStub(on, { 'QUESTION-1': 'Sim, por dia', 'QUESTION-2': 'Pular' }, asked)
  const answer = await $.command.run({ command: 'clarify', args: '' })
  expect(runs.map((r) => r.join(' '))).toContain('orch mod answer 600 QUESTION-1 --text Sim, por dia')
  expect(runs.some((r) => r.includes('QUESTION-2'))).toBe(false)
  expect(answer.text).toBe('QUESTION-1: Sim, por dia\nQUESTION-2: aberta')
})

test('/orch-skills release stays in the developer\'s terminal', async ($, on) => {
  const runs: string[][] = []
  stubs(on, runs, CARD_STATE)
  const answer = await $.command.run({ command: 'orch-skills', args: 'release review' })
  expect(answer.text).toMatch(/no seu terminal/)
})

function brief(gate: object, extra: object = {}) {
  return JSON.stringify({ gate: { card: '600', stage: 'specify', status: 'gate', choice: 'approve', waiting: [], open_questions: [],
    open_findings: [], failed_cases: [], ...gate }, run: { running: false, activity: null }, size: 'medium', size_reason: '', ...extra })
}

function runStubs(on, runs: string[][], briefs: string[], asked: string[], script: Record<string, string>, state: object = CARD_STATE) {
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(state), stderr: '' } }
    if (words === 'mod brief 600') return { value: { exitCode: 0, stdout: briefs.shift() || brief({ status: 'done' }), stderr: '' } }
    return { value: { exitCode: 0, stdout: 'ran ' + words, stderr: '' } }
  })
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('model.complete', () => ({ value: { isAnswered: true, text: 'Confira se cada critério é testável.', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }))
  askStub(on, script, asked)
}

test('/orch-run starts the run in the background when agents have work', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  runStubs(on, runs, [brief({ status: 'ready', choice: null })], asked, {})
  const answer = await $.command.run({ command: 'orch-run', args: '' })
  expect(runs.map((r) => r.join(' '))).toContain('orch run 600 --detach')
  expect(answer.text).toBe('ran run 600 --detach')
  expect(asked).toEqual([])
})

test('/orch-run at a gate: the developer approves in a dialog, the grant is left and the run goes on', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  runStubs(on, runs, [
    brief({ waiting: [{ target: 'spec', what: 'feature.md' }] }, { documents: [{ target: 'spec', what: 'feature.md', text: 'CRITERION-1' }] }),
    brief({ status: 'ready', choice: null }),
  ], asked, { 'Gate de #600': 'Aprovar' })
  const answer = await $.command.run({ command: 'orch-run', args: '' })
  const calls = runs.map((r) => r.join(' '))
  expect(calls).toContain('orch mod grant 600 approve --targets spec')
  expect(calls.indexOf('orch approve 600 --yes')).toBeGreaterThan(calls.indexOf('orch mod grant 600 approve --targets spec'))
  expect(calls).toContain('orch run 600 --detach')
  expect(asked[0]).toBe('Gate de #600: aprovar spec?')
  expect(answer.text).toMatch(/ran run 600 --detach/)
})

test('/orch-run leaves the commit to the developer and stops when they say not now', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  runStubs(on, runs, [brief({ stage: 'implement', choice: 'commit' }, { commit: { scope: 'TASK-1', message: '#600 TASK-1: valida', files: ['A.java'] } })],
    asked, { 'Commitar #600': 'Agora não' })
  const answer = await $.command.run({ command: 'orch-run', args: '' })
  expect(runs.some((r) => r.includes('commit') && r.includes('--yes'))).toBe(false)
  expect(runs.some((r) => r.join(' ').startsWith('orch mod grant'))).toBe(false)
  expect(answer.text).toMatch(/Nada foi commitado/)
})

test('/orch-run sends review findings to the code or accepts them, one by one', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  runStubs(on, runs, [
    brief({ stage: 'review', gate: 'review', choice: 'approve', open_findings: [
      { id: 'FINDING-1', severity: 'blocker', blocking: true, line: 'falta validar' },
      { id: 'FINDING-2', severity: 'minor', blocking: false, line: 'nome' }] }),
    brief({ status: 'ready', choice: null }),
  ], asked, { 'Achado FINDING-1': 'Corrigir no código', 'Achado FINDING-2': 'Aceitar' })
  await $.command.run({ command: 'orch-run', args: '' })
  const calls = runs.map((r) => r.join(' '))
  expect(calls).toContain('orch mod grant 600 accept --targets FINDING-2')
  expect(calls).toContain('orch accept 600 FINDING-2')
  expect(calls).toContain('orch fix 600 FINDING-1')
  expect(calls).toContain('orch run 600 --detach')
})

test('/orch-run does not start a second run while one works', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  runStubs(on, runs, [JSON.stringify({ gate: { status: 'ready' }, run: { running: true, activity: 'implement:TASK-2' } })], asked, {})
  const answer = await $.command.run({ command: 'orch-run', args: '' })
  expect(answer.text).toBe('#600 rodando: implement:TASK-2. A faixa acompanha e avisa quando parar.')
  expect(runs.some((r) => r.includes('--detach'))).toBe(false)
})

// ------------------------------------------------------------------------------------------- the Orch Studio pane
const PANE = {
  plugin: 'orch-studio', component: 'Pane', requestId: 'orch-studio', viewport: { columns: 160, rows: 50 },
  props: { title: 'Orch Studio', isFocused: true, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 45 }, view: {} },
} as const

const BOARD = {
  me: 'ana@example.com', waiting: 1, running: 1,
  sprint: { id: '24', name: 'Sprint 24', start: '2026-11-30', end: '2026-12-11', day: 8, days: 10, open: 2, shipped: 0, tokens: 41200 },
  cards: [
    { id: '612', title: 'Statement by period', type: 'feature', situation: 'you', group: 1, bars: ['done', 'you', 'todo', 'todo'],
      status: '◆ plan · approve plan', sprint: '24', owner: 'ana@example.com', ownerName: 'Ana Dev', initials: 'AD', mine: true, age: '12m', tokens: 30000 },
    { id: '615', title: 'Balance doubled after refund', type: 'bug', situation: 'agent', group: 2, bars: ['done', 'done', 'agents', 'todo'],
      status: '▶ implement:TASK-3', sprint: '24', owner: 'bia@example.com', ownerName: 'Bia Reis', initials: 'BR', mine: false, age: '1d', tokens: 11200 },
  ],
}
const CARD = {
  id: '612', title: 'Statement by period', type: 'feature', size: 'medium', situation: 'you', group: 1,
  bars: ['done', 'you', 'todo', 'todo'], status: '◆ plan · approve plan', tasks: 6, sprint: { id: '24', name: 'Sprint 24', day: 8, days: 10 },
  groups: [
    { key: 'define', label: 'Define', state: 'done', steps: [{ name: 'specify', ok: true, model: 'opus', seconds: 600, detail: 'feature' }] },
    { key: 'plan', label: 'Plan', state: 'you', steps: [{ name: 'plan', ok: true, model: 'opus', seconds: 1080, detail: 'analysis' }] },
    { key: 'build', label: 'Build', state: 'todo', steps: [] },
    { key: 'deliver', label: 'Deliver', state: 'todo', steps: [] },
  ],
  gate: { name: 'plan', choice: 'approve', reason: '', waiting: [{ target: 'plan', what: 'plan.md' }], openQuestions: [] },
  brief: { documents: [{ target: 'plan', what: 'plan.md', text: '...' }] }, run: { running: false }, blocked: null,
}
const GIT = {
  branch: 'feature/609-daily-limit', ahead: 2, behind: 0, upstream: 'origin/feature/609-daily-limit',
  staged: [{ path: 'pix/DailyLimitPolicy.java', code: 'M', added: 64, removed: 12 }],
  changed: [{ path: 'pix/TransferController.java', code: 'M', added: 9, removed: 2 }],
  untracked: [{ path: 'db/V42__daily_limit.sql', code: 'U', added: 14, removed: 0 }],
  pending: { card: '609', scope: 'TASK-2', message: '#609 TASK-2: daily limit' },
}
const USAGE = {
  period: 'sprint', label: '24', start: '2026-11-30', end: '2026-12-11', today: '2026-12-09', previous: '23', next: null,
  total: 54000, agents: 41700, terminal: 12300, decisions: 9, runs: 11, cards: 2,
  byCard: [{ card: '612', tokens: 30000 }, { card: '615', tokens: 24000 }], byStep: [{ step: 'implement', tokens: 20000 }],
  perDay: [{ day: '2026-11-30', agents: 1000, terminal: 0 }, { day: '2026-12-01', agents: 4000, terminal: 500 }],
  sprint: { name: 'Sprint 24', goal: 'Extrato por período', state: 'current', day: 8, workingDays: 10, cards: 8, shipped: 3, waiting: 2,
    agents: 1, carried: 1, firstTime: 5, decided: 7, cycleDays: 2.4, cost: 18.4, open: [8, 7, 6, 5] },
}

function paneStubs(on, runs: string[][], replies: Record<string, unknown> = {}, opened: unknown[] = []) {
  on('process.run', ($, e) => {
    runs.push(e.argv)
    const words = e.argv.slice(1).join(' ')
    if (words === 'mod state') return { value: { exitCode: 0, stdout: JSON.stringify(CARD_STATE), stderr: '' } }
    for (const [prefix, reply] of Object.entries(replies)) {
      if (words.startsWith(prefix)) return { value: { exitCode: 0, stdout: typeof reply === 'string' ? reply : JSON.stringify(reply), stderr: '' } }
    }
    if (words === 'mod pane board') return { value: { exitCode: 0, stdout: JSON.stringify(BOARD), stderr: '' } }
    if (words.startsWith('mod pane card')) return { value: { exitCode: 0, stdout: JSON.stringify({ ...CARD, id: e.argv[4] }), stderr: '' } }
    if (words === 'mod pane runs') return { value: { exitCode: 0, stdout: JSON.stringify({ live: [{ card: '615', activity: 'implement:TASK-3', since: '4m', lines: ['Edit Reversal.java'] }], recent: [], waiting: [{ card: '620', questions: 2 }] }), stderr: '' } }
    if (words === 'mod pane git') return { value: { exitCode: 0, stdout: JSON.stringify(GIT), stderr: '' } }
    if (words.startsWith('mod pane diff')) return { value: { exitCode: 0, stdout: JSON.stringify({ path: 'x', text: '@@ -1 +1 @@\n-old\n+new', more: 0 }), stderr: '' } }
    if (words.startsWith('mod pane usage')) return { value: { exitCode: 0, stdout: JSON.stringify(USAGE), stderr: '' } }
    if (words.startsWith('mod git')) return { value: { exitCode: 0, stdout: JSON.stringify({ ...GIT, done: 'committed abc123: x' }), stderr: '' } }
    return { value: { exitCode: 0, stdout: 'ran ' + words, stderr: '' } }
  })
  on('command.register', () => ({ value: undefined }))
  on('env.get', () => ({ value: undefined }))
  on('ui.open', ($, e) => { opened.push(e); return { value: { isPlaced: true } } })
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
}

test('/orch-studio opens the pane on the board: sprint, cards by situation and the four bars', async ($, on) => {
  const runs: string[][] = []
  const opened: unknown[] = []
  paneStubs(on, runs, {}, opened)
  await $.command.run({ command: 'orch-studio', args: '' })
  expect(opened.length).toBe(1)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Sprint 24/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /WAITING ON YOU · 1/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /RUNNING · 1/ })).toBeDefined()
  expect(await ui.find({ key: 'card-612' })).toBeDefined()
  await ui.press({ key: 'filter-mine' })
  expect(await ui.find({ key: 'card-615' })).toBeUndefined()   // Bia's card leaves when only mine show
  await ui.unmount()
})

test('a card on the board opens the Card tab; the gate approves through the grant and the regular command', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: '' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'card-612' })
  expect(await ui.find({ type: 'Text', text: /#612 Statement by period/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /PLAN · steps/ })).toBeDefined()
  await ui.press({ key: 'gate-approve' })
  const lines = runs.map((r) => r.join(' '))
  expect(lines).toContain('orch mod grant 612 approve --targets plan')
  expect(lines).toContain('orch approve 612 --yes')
  await ui.unmount()
})

test('reject asks the reason in the pane and sends the artifact back with it', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: 'card' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'gate-reject' })
  await ui.input({ key: 'reject-reason', text: 'falta o limite de 90 dias' })
  expect(runs.map((r) => r.join(' '))).toContain('orch reject 600 plan --reason falta o limite de 90 dias')
  await ui.unmount()
})

test('the Commit tab stages, shows a diff and commits what is staged with the message', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: 'commit' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /STAGED · 1/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /UNTRACKED · 1/ })).toBeDefined()
  await ui.press({ key: 'stage-db/V42__daily_limit.sql' })
  await ui.press({ key: 'staged-pix/DailyLimitPolicy.java' })
  expect(await ui.find({ type: 'Text', text: '+new' })).toBeDefined()
  await ui.press({ key: 'commit' })
  const lines = runs.map((r) => r.join(' '))
  expect(lines).toContain('orch mod git stage --targets db/V42__daily_limit.sql')
  expect(lines).toContain('orch mod pane diff pix/DailyLimitPolicy.java --staged')
  expect(lines).toContain('orch mod git commit --text #609 TASK-2: daily limit')
  await ui.unmount()
})

test('push and discard ask first; saying no runs nothing', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  askStub(on, {}, [])
  await $.command.run({ command: 'orch-studio', args: 'commit' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'push' })
  await ui.press({ key: 'work-pix/TransferController.java' })
  await ui.press({ key: 'discard' })
  const lines = runs.map((r) => r.join(' '))
  expect(lines.some((l) => l.startsWith('orch mod git push'))).toBe(false)
  expect(lines.some((l) => l.startsWith('orch mod git discard'))).toBe(false)
  await ui.unmount()
})

test('the Usage tab moves between periods and sprints', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: 'usage' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /54k tokens/ })).toBeDefined()
  await ui.press({ key: 'sprint-prev' })
  await ui.press({ key: 'period-7d' })
  await ui.press({ key: 'period-custom' })
  await ui.input({ key: 'usage-range', text: '2026-12-01 2026-12-05' })
  const lines = runs.map((r) => r.join(' '))
  expect(lines).toContain('orch mod pane usage --period sprint --sprint 23')
  expect(lines).toContain('orch mod pane usage --period 7d')
  expect(lines).toContain('orch mod pane usage --period custom --start 2026-12-01 --end 2026-12-05')
  await ui.unmount()
})

test('the Runs tab shows the live run and answers waiting questions; Open in Studio opens the same view', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs, { 'mod open': { url: 'http://127.0.0.1:4318/p/x/c/600/live', started: true } })
  await $.command.run({ command: 'orch-studio', args: 'runs' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /#615 implement:TASK-3/ })).toBeDefined()
  expect(await ui.find({ key: 'answer-620' })).toBeDefined()
  await ui.press({ key: 'open-studio' })
  expect(runs.map((r) => r.join(' '))).toContain('orch mod open runs 600')
  await ui.unmount()
})

test('the pane draws in the Desktop app too', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: '' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'tab-git' })).toBeDefined()
  await ui.unmount()
})

const READY = {
  ...CARD, id: '600', gate: null, situation: 'ready', brief: undefined,
  models: { auto: [{ skill: 'implement', model: 'sonnet', mine: false }, { skill: 'review', model: 'fable', mine: true }],
    catalog: [{ name: 'haiku', label: 'Haiku', cost: 1, available: true }, { name: 'sonnet', label: 'Sonnet', cost: 2, available: true },
      { name: 'opus', label: 'Opus', cost: 3, available: true }, { name: 'fable', label: 'Fable', cost: 4, available: false }] },
}

test('the Card tab picks the model of a run with m; a model Claude Code cannot use is not offered', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs, { 'mod pane card': READY })
  await $.command.run({ command: 'orch-studio', args: 'card' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'card-model' })
  expect(await ui.find({ type: 'Text', text: /implement → sonnet · review → fable ●/ })).toBeDefined()
  await ui.press({ key: 'model-fable' })
  expect(runs.some((r) => r.join(' ').startsWith('orch run'))).toBe(false)
  await ui.press({ key: 'model-haiku' })
  expect(runs.map((r) => r.join(' '))).toContain('orch run 600 --detach --model haiku')
  await ui.unmount()
})

test('Run agents runs with the model of each step', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs, { 'mod pane card': READY })
  await $.command.run({ command: 'orch-studio', args: 'card' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'card-run' })
  expect(runs.map((r) => r.join(' '))).toContain('orch run 600 --detach')
  await ui.unmount()
})

const STOPPED = {
  ...BOARD,
  health: { reasons: ['pending'], checked: '2026-12-10T01:20:00',
    pending: [{ key: 'git-user', name: 'git user', scope: 'machine', how: 'manual', fix: 'git config --global user.email "you@company.com"', detail: '' },
      { key: 'sprint', name: 'sprint', scope: 'repo', how: 'partial', fix: 'orch sprint add', detail: '' }],
    sprint: { id: '25', name: 'Sprint 25', start: '2026-12-14', end: '2026-12-25', days: 10 } },
}

test('while orch doctor has something pending, the board shows it first and x fixes what orch can', async ($, on) => {
  const runs: string[][] = []
  const asked: string[] = []
  paneStubs(on, runs, { 'mod pane board': STOPPED, doctor: 'Ready: nothing pending. orch runs.' })
  askStub(on, { 'No sprint covers today': 'Open Sprint 25 (2026-12-14 → 2026-12-25)' }, asked)
  await $.command.run({ command: 'orch-studio', args: '' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /orch is stopped: 2 pending/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /git config --global user.email/ })).toBeDefined()
  await ui.press({ key: 'health-fix' })
  expect(asked[0]).toMatch(/Open Sprint 25, 10 working days/)
  expect(runs.map((r) => r.join(' '))).toContain('orch doctor --fix --no-input --yes')
  await ui.unmount()
})

test('the status line says orch is stopped instead of the sprint', () => {
  expect(statusText(STOPPED, null)).toBe('orch · ⛔ stopped: 2 pending · /orch-studio to fix')
  expect(statusText(BOARD, null)).toMatch(/^orch · 1 waiting on you/)
})

test('Open in Studio opens the Orch Studio app when it is installed', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs, { 'mod open': { app: '/Users/ana/Applications/Orch Studio.app', path: '/p/x/c/600', started: false } })
  await $.command.run({ command: 'orch-studio', args: 'card' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'open-studio' })
  expect(runs.map((r) => r.join(' '))).toContain('orch mod open card 600')
  expect(await ui.find({ type: 'Text', text: /opened/ })).toBeUndefined()   // the app comes to the front: nothing printed
  await ui.unmount()
})

test('the Usage tab of a sprint shows the sprint numbers of the studio too', async ($, on) => {
  const runs: string[][] = []
  paneStubs(on, runs)
  await $.command.run({ command: 'orch-studio', args: 'usage' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Extrato por período/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /3 shipped/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /first time 71% \(5\/7\)/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /5 open now/ })).toBeDefined()
  await ui.unmount()
})
