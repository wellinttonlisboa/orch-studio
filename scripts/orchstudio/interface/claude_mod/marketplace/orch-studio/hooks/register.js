// orch-studio: the orch flow inside Claude Code in the terminal, without spending tokens.
//
// - /orch-next, /orch-lint, /orch-trace, /orch-report and /orch-doctor run the CLI at once and print its answer for the
//   developer only: Claude does not read it, so they cost no tokens.
// - /orch-new, /orch-reject, /orch-workflow, /orch-tracker, /orch-test-run, /orch-code-scan, /orch-verify and /orch-skills
//   ask what is missing in Claude Code dialogs (the questions of `orch ask`), confirm what changes the flow and run
//   the command: no turn of Claude.
// - /clarify asks the open questions of the card one by one and records exactly what the developer chose or typed.
// - /orch-run takes the card to the next gate: it starts `orch run --detach` (agents work in the background, the band
//   follows them, a notification comes when the run stops) and, at a gate, asks the decision in dialogs (questions,
//   approve with a 3-line summary by a quick model, commit, findings, verdict, failing tests, deploy, validation,
//   blocked, send back). Each choice leaves the grant the regular command spends (`orch mod grant`).
// - /orch-commit-msg writes the commit message in the flow's pattern with a quick model and copies it.
// - /orch-decide, and the button in the band, approve what waits for the developer after a confirmation in a Claude Code
//   dialog, which no agent can answer.
// - The band above the prompt shows the card of the branch, its stage, the next step, the lint and the tokens spent
//   on it in the terminal. A change made outside the session (an approval in Orch Studio) shows a toast.
// - Each turn's tokens are added to the card (orch mod usage); a long turn ends with a notification of the terminal.
//
// Everything goes through the orch CLI (`orch mod ...`), the single source of truth of the flow.

import { BAR_COLOR, NEXT_TYPE, PERIODS, TABS, TYPE_ICON, barSegments, clipText, diffLines, fileCode, filterCards,
  groupCards, meter, seconds, short, sparkline, statusText } from './pane.js'

const VIEWERS = {
  'orch-next': { args: ['next'], card: true, description: 'Onde o card parou e o que vem depois (sem tokens)' },
  'orch-lint': { args: ['lint'], card: true, description: 'Valida os artefatos, gates e aprovações (sem tokens)' },
  'orch-trace': { args: ['trace'], card: true, description: 'Matriz de rastreio do card (sem tokens)' },
  'orch-report': { args: ['report'], card: false, description: 'Métricas do fluxo, incluindo DORA (sem tokens)' },
  'orch-doctor': { args: ['doctor'], card: false, description: 'Confere a máquina e o repositório (sem tokens)' },
}
// Commands that take their missing values from `orch ask`. confirm: what to ask before running (null: run at once).
const ASKED = {
  'orch-new': { cmd: 'new', description: 'Cria o card: pergunta tipo, título e sprint nos diálogos (sem tokens)', confirm: null },
  'orch-reject': { cmd: 'reject', description: 'Devolve um artefato para rascunho, com motivo (sem tokens)', confirm: () => 'Devolver' },
  'orch-workflow': { cmd: 'workflow', description: 'Status, histórico, cancelar, repetir ou destravar o workflow (sem tokens)',
    confirm: (argv) => (['cancel', 'retry', 'unlock'].includes(argv[1]) ? 'Confirmar' : null) },
  'orch-tracker': { cmd: 'tracker', description: 'Mostra ou atualiza o card na ferramenta de gestão (sem tokens)',
    confirm: (argv) => (argv[1] === 'sync' ? 'Atualizar' : null) },
  'orch-test-run': { cmd: 'test-run', description: 'Roda uma suíte de testes com a aplicação de pé (sem tokens)', confirm: null },
  'orch-code-scan': { cmd: 'code-scan', description: 'Roda a análise estática do card (sem tokens)', confirm: null },
  'orch-verify': { cmd: 'verify', description: 'Verifica uma task: só fica done se o comando sair com 0 (sem tokens)', confirm: null },
  'orch-skills': { cmd: 'skills', description: 'Lista, confere e mostra o histórico das skills (sem tokens)', confirm: null },
}
const CANCEL = 'Cancelar'
// Claude Code stops a process of a mod after 10 minutes: a longer suite runs in the terminal (orch test-run).
const LONG_RUN_MS = 10 * 60_000
const LONG_TURN_MS = 60_000
const REFRESH_MS = 20_000      // while a run works; otherwise every third tick
const CHOICE_LABEL = { approve: 'aprovar', commit: 'commit', verdict: 'veredito', 'failing-tests': 'testes falhando',
  deploy: 'deploy', validate: 'validação', blocked: 'bloqueado' }
const MAX_OUTPUT = 8_000

let state = null        // the last `orch mod state` of an orch repository, or null
let isAgentRun = false  // a run of the orch orchestrator (Orch Studio): it records its own costs
let lastSeen = ''       // stage and waiting targets, to tell a change made elsewhere
let ticks = 0

function words(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean)
}

function clip(text) {
  const t = String(text || '').trim()
  return t.length > MAX_OUTPUT ? t.slice(0, MAX_OUTPUT) + '\n…' : t
}

function seen(s) {
  if (!s || !s.card) return ''
  return [s.card, s.stage || '', (s.waiting || []).map((w) => w.target).join(','), s.run && s.run.running ? 'run' : ''].join('|')
}

function thousands(n) {
  const v = Number(n) || 0
  return v >= 1000 ? Math.round(v / 1000) + 'k' : String(v)
}

function cleanLine(text) {
  const first = String(text || '').trim().split('\n')[0] || ''
  return first.replace(/^#\S+(\s+TASK-\d+)?:\s*/, '').replace(/^["'`]+|["'`]+$/g, '').replace(/\.$/, '').slice(0, 100)
}

async function orch($, args, timeoutMs) {
  try {
    return await $.process.run(['orch', ...args], { timeoutMs: timeoutMs || 30_000 })
  } catch (error) {
    return { exitCode: 127, stdout: '', stderr: String((error && error.message) || error) }
  }
}

async function refresh($, fromElsewhere) {
  const r = await orch($, ['mod', 'state'], 20_000)
  if (r.exitCode !== 0) return
  let next = null
  try {
    next = JSON.parse(r.stdout)
  } catch {
    return
  }
  const before = lastSeen
  const wasRunning = Boolean(state && state.run && state.run.running)
  state = next && next.orch ? next : null
  lastSeen = seen(state)
  const stopped = wasRunning && state && !(state.run && state.run.running)
  if (stopped) {
    const choice = state.gate && state.gate.choice
    const why = state.gate && state.gate.status === 'done' ? 'terminou' : 'parou' + (choice ? ' (' + (CHOICE_LABEL[choice] || choice) + ')' : '')
    $.ui.notify('#' + state.card + ' ' + why + ': /orch-run para seguir').catch(() => {})
    $.ui.toast('#' + state.card + ' ' + why + ': /orch-run para seguir')
  } else if (fromElsewhere && before && lastSeen && before !== lastSeen && before.split('|')[0] === state.card) {
    $.ui.toast('#' + state.card + ' agora em ' + state.stage + (state.waiting && state.waiting.length ? ': esperando você' : ''))
  }
  $.ui.invalidate('ui.render')
}

async function decide($) {
  if (!state || !state.card) return 'Nenhum card nesta branch.'
  if (isAgentRun) return 'Agentes não aprovam.'
  const waiting = (state.waiting || []).map((w) => w.target)
  if (!waiting.length) return 'Nada de #' + state.card + ' espera aprovação agora.'
  if (state.lint_errors) return '#' + state.card + ' tem ' + state.lint_errors + ' erro(s) de lint: rode /orch-lint antes de aprovar.'
  let answer = 'Agora não'
  try {
    answer = await $.ui.ask('Confirma a aprovação de ' + waiting.join(', ') + ' em #' + state.card + '?', ['Aprovar', 'Agora não'])
  } catch {
    return 'Nada aprovado.'
  }
  if (answer !== 'Aprovar') return 'Nada aprovado.'
  const r = await orch($, ['mod', 'approve', state.card], 120_000)
  await refresh($, false)
  return clip(r.exitCode === 0 ? r.stdout : r.stderr || r.stdout)
}

async function commitMessage($, session) {
  const r = await orch($, ['mod', 'commit-context', ...(session ? ['--session', session] : [])])
  if (r.exitCode !== 0) return clip(r.stderr || r.stdout)
  let ctx = null
  try {
    ctx = JSON.parse(r.stdout)
  } catch {
    return 'Não consegui ler o que mudou.'
  }
  if (!ctx.files || !ctx.files.length) return 'Nada mudou para commitar.'
  let line = ctx.fallback
  try {
    const reply = await $.model.complete({ model: 'haiku', prompt: ctx.prompt, maxTokens: 80, timeoutMs: 30_000 })
    if (reply.isAnswered) line = cleanLine(reply.text) || line
  } catch {
    // the fallback line lists the files
  }
  const message = ctx.prefix + line
  let copied = false
  try {
    const done = await $.ui.copy({ text: message })
    copied = Boolean(done && done.isCopied)
  } catch {
    copied = false
  }
  return message + '\n' + (copied ? '(copiada) ' : '') + 'Confira e faça o commit você mesmo: agentes não commitam.'
}

function shellWords(text) {
  const out = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let m
  while ((m = re.exec(String(text || ''))) !== null) out.push(m[1] ?? m[2] ?? m[3])
  return out
}

function optionsFor(q) {
  const seen = []
  for (const value of [q.default, ...(q.choices || [])]) {
    if (value === undefined || value === null || value === '') continue
    const label = String(value)
    if (!seen.includes(label)) seen.push(label)
  }
  return [...seen.slice(0, 3), CANCEL]
}

async function askOne($, q) {
  if (q.kind === 'bool') {
    const answer = await $.ui.ask(q.question, ['Sim', 'Não', CANCEL])
    return answer === CANCEL ? null : answer === 'Sim'
  }
  const more = (q.choices || []).length > 3 ? ' (as outras opções, digite)' : ''
  const typed = q.choices && q.choices.length ? '' : ' (digite a resposta)'
  const answer = await $.ui.ask(q.question + more + typed, optionsFor(q))
  return !answer || answer === CANCEL ? null : String(answer)
}

// Ask what `orch ask` says is missing, one question at a time (the next ones depend on the answers), and return the
// full command, or null when the developer cancels.
async function fillCommand($, cmd, given) {
  const argv = [cmd, ...given]
  let tail = []
  for (let round = 0; round < 10; round += 1) {
    const r = await orch($, ['ask', ...argv])
    let ask = null
    try {
      ask = JSON.parse(r.stdout)
    } catch {
      return { error: (r.stderr || r.stdout || 'orch ask falhou').trim() }
    }
    // Ready: only what is optional but worth confirming is still asked (the sprint, when there is a choice).
    const pending = ask.questions || []
    const q = ask.ready ? pending.find((x) => x.confirm) : pending[0]
    if (!q) return { argv: [...argv, ...tail] }
    let value = null
    try {
      value = await askOne($, q)
    } catch {
      return null
    }
    if (value === null) return null
    if (q.kind === 'bool') {
      if (value) argv.push(q.argument)
      else if (!q.required) return { argv: [...argv, ...tail] }
    } else if (q.kind === 'argv') {
      tail = ['--', ...shellWords(value)]
      return { argv: [...argv, ...tail] }
    } else if (String(q.argument).startsWith('--')) {
      argv.push(q.argument, value)
    } else {
      argv.push(value)
    }
  }
  return { error: 'perguntas demais: rode o comando completo' }
}

async function runAsked($, name, given) {
  const spec = ASKED[name]
  if (isAgentRun) return 'Agentes não usam os comandos do mod.'
  if (spec.cmd === 'skills' && given[0] === 'release') {
    return 'Liberar versão de skill é no seu terminal: orch skills release <skill> --bump minor --note "..."'
  }
  const filled = await fillCommand($, spec.cmd, given)
  if (!filled) return 'Nada foi feito.'
  if (filled.error) return filled.error
  if (spec.cmd === 'skills' && filled.argv[1] === 'release') {
    return 'Liberar versão de skill é no seu terminal: orch skills release <skill> --bump minor --note "..."'
  }
  const verb = spec.confirm ? spec.confirm(filled.argv) : null
  if (verb) {
    let answer = CANCEL
    try {
      answer = await $.ui.ask('Rodar: orch ' + filled.argv.join(' ') + '?', [verb, CANCEL])
    } catch {
      answer = CANCEL
    }
    if (answer !== verb) return 'Nada foi feito.'
  }
  const r = await orch($, filled.argv, LONG_RUN_MS)
  await refresh($, false)
  return clip(['$ orch ' + filled.argv.join(' '), r.stdout, r.stderr].filter(Boolean).join('\n'))
}

async function clarify($, card) {
  if (isAgentRun) return 'Agentes não respondem dúvidas.'
  const r = await orch($, ['questions', card, '--json'])
  if (r.exitCode !== 0) return clip(r.stderr || r.stdout)
  let open = []
  try {
    open = (JSON.parse(r.stdout).questions || []).filter((q) => q.status === 'open')
  } catch {
    return 'Não consegui ler as dúvidas do card.'
  }
  if (!open.length) return '#' + card + ': nenhuma dúvida em aberto.'
  const lines = []
  for (const q of open) {
    const options = [...(q.options || []).slice(0, 3), 'Pular']
    let answer = 'Pular'
    try {
      answer = await $.ui.ask(q.id + ': ' + q.question + (q.options && q.options.length ? '' : ' (digite a resposta)'), options)
    } catch {
      break
    }
    if (!answer || answer === 'Pular') {
      lines.push(q.id + ': aberta')
      continue
    }
    const done = await orch($, ['mod', 'answer', card, q.id, '--text', String(answer)])
    lines.push(done.exitCode === 0 ? q.id + ': ' + answer : q.id + ': ' + (done.stderr || done.stdout).trim())
  }
  await refresh($, false)
  return lines.join('\n')
}

async function readBrief($, card) {
  const r = await orch($, ['mod', 'brief', card])
  if (r.exitCode !== 0) return { error: (r.stderr || r.stdout || '').trim() }
  try {
    return JSON.parse(r.stdout)
  } catch {
    return { error: 'não consegui ler o gate do card' }
  }
}

async function pick($, question, options) {
  try {
    const answer = await $.ui.ask(question, options)
    return answer ? String(answer) : null
  } catch {
    return null
  }
}

async function decided($, card, action, targets, value, argv) {
  const g = await orch($, ['mod', 'grant', card, action, ...(targets && targets.length ? ['--targets', ...targets] : []),
    ...(value ? ['--value', value] : [])])
  if (g.exitCode !== 0) return (g.stderr || g.stdout).trim()
  const r = await orch($, argv, 120_000)
  return ('$ orch ' + argv.join(' ') + '\n' + (r.stdout || r.stderr || '').trim()).trim()
}

async function summarize($, documents) {
  const text = (documents || []).map((d) => '## ' + d.target + ' (' + d.what + ')\n' + d.text).join('\n\n')
  if (!text.trim()) return ''
  try {
    const reply = await $.model.complete({ model: 'haiku', maxTokens: 220, timeoutMs: 30_000, prompt:
      'Um desenvolvedor vai aprovar um gate de um fluxo de desenvolvimento. Em até 3 linhas curtas, em português, diga o que ' +
      'ele deve conferir nestes documentos: critérios testáveis, decisões ligadas aos critérios, lacunas e riscos. ' +
      'Sem introdução.\n\n' + text.slice(0, 12_000) })
    return reply.isAnswered ? String(reply.text || '').trim() : ''
  } catch {
    return ''
  }
}

async function sendBack($, card, targets) {
  let target = targets[0]
  if (targets.length > 1) {
    target = await pick($, 'Devolver qual artefato de #' + card + '?', [...targets.slice(0, 3), CANCEL])
    if (!target || target === CANCEL) return { text: 'Nada foi devolvido.', next: 'stop' }
  }
  const reason = await pick($, 'Motivo para devolver ' + target + ' de #' + card + '? (digite)', [CANCEL])
  if (!reason || reason === CANCEL) return { text: 'Nada foi devolvido.', next: 'stop' }
  const r = await orch($, ['reject', card, target, '--reason', reason])
  return { text: (r.stdout || r.stderr).trim(), next: r.exitCode === 0 ? 'again' : 'stop' }
}

async function findingsFlow($, card, findings) {
  const fix = []
  const lines = []
  for (const f of findings) {
    const options = ['Corrigir no código', 'Aceitar', 'Deixar aberto']
    const answer = await pick($, 'Achado ' + f.id + ' de #' + card + ' [' + f.severity + ']: ' + String(f.line || '').slice(0, 160), options)
    if (!answer) return { text: lines.join('\n') || 'Nada foi decidido.', next: 'stop' }
    if (answer === 'Corrigir no código') fix.push(f.id)
    else if (answer === 'Aceitar') lines.push(await decided($, card, 'accept', [f.id], null, ['accept', card, f.id]))
    else lines.push(f.id + ': aberto' + (f.blocking ? ' (mantém o review parado)' : ''))
  }
  if (fix.length) {
    const r = await orch($, ['fix', card, ...fix])
    lines.push((r.stdout || r.stderr).trim())
  }
  return { text: lines.join('\n'), next: fix.length ? 'again' : 'stop' }
}

async function gateFlow($, card, b) {
  const g = b.gate
  const waiting = (g.waiting || []).map((w) => w.target)
  if ((g.open_findings || []).length && (g.gate === 'review' || g.choice === 'blocked')) {
    return findingsFlow($, card, g.open_findings)
  }
  if (g.choice === 'approve') {
    const summary = await summarize($, b.documents)
    const entry = waiting.some((t) => ['feature', 'bug', 'spec'].includes(t))
    $.ui.log(['#' + card + ': esperando ' + waiting.join(', '), entry ? 'Tamanho: ' + b.size + (b.size_reason ? ' (' + b.size_reason + ')' : '') : '', summary]
      .filter(Boolean).join('\n'))
    const answer = await pick($, 'Gate de #' + card + ': aprovar ' + waiting.join(', ') + '?', ['Aprovar', 'Devolver', 'Agora não'])
    if (answer === 'Aprovar') {
      const text = await decided($, card, 'approve', waiting, null, ['approve', card, '--yes'])
      return { text, next: 'again' }
    }
    if (answer === 'Devolver') return sendBack($, card, waiting)
    return { text: 'Nada foi aprovado.', next: 'stop' }
  }
  if (g.choice === 'commit') {
    const c = b.commit || {}
    $.ui.log(['#' + card + ': ' + (c.message || 'mudanças sem commit'), ...(c.files || []).map((f) => '  ' + f)].join('\n'))
    const answer = await pick($, 'Commitar #' + card + ' (' + (c.scope || 'mudanças') + ')?', ['Commitar', 'Agora não'])
    if (answer !== 'Commitar') return { text: 'Nada foi commitado: ajuste numa conversa ou commite depois.', next: 'stop' }
    return { text: await decided($, card, 'commit', null, null, ['commit', card, '--yes']), next: 'again' }
  }
  if (g.choice === 'verdict') {
    const values = { Aprovado: 'approved', 'Aprovado com ressalva': 'approved_with_reservations', Reprovado: 'rejected' }
    const proposed = Object.keys(values).find((k) => values[k] === (b.verdict || {}).proposed)
    const options = proposed ? [proposed, ...Object.keys(values).filter((k) => k !== proposed)] : Object.keys(values)
    const answer = await pick($, 'Veredito de #' + card + '?' + (proposed ? ' (o auditor propôs: ' + proposed + ')' : ''), options)
    if (!answer || !values[answer]) return { text: 'Nenhum veredito.', next: 'stop' }
    const argv = ['verdict', card, values[answer]]
    if (values[answer] !== 'approved') {
      const reason = await pick($, 'Por quê? (digite)', [CANCEL])
      if (!reason || reason === CANCEL) return { text: 'Nenhum veredito.', next: 'stop' }
      argv.push('--reason', reason)
    }
    return { text: await decided($, card, 'verdict', null, values[answer], argv), next: 'again' }
  }
  if (g.choice === 'failing-tests') {
    $.ui.log('#' + card + ': casos falhando: ' + (g.failed_cases || []).join(', '))
    const answer = await pick($, 'Casos falhando em #' + card + '?', ['Mais uma rodada de correção', 'Seguir para o parecer com ressalva', 'Devolver o relatório'])
    if (answer === 'Mais uma rodada de correção') {
      const r = await orch($, ['workflow', 'retry', card])
      return { text: (r.stdout || r.stderr).trim(), next: 'again' }
    }
    if (answer === 'Seguir para o parecer com ressalva') {
      return { text: await decided($, card, 'approve', ['test-report'], null, ['approve', card, 'test-report', '--yes']), next: 'again' }
    }
    if (answer === 'Devolver o relatório') return sendBack($, card, ['test-report'])
    return { text: 'Nada foi decidido.', next: 'stop' }
  }
  if (g.choice === 'deploy') {
    const env = g.gate === 'homolog' || !((b.rollout || {}).homolog) ? 'homolog' : 'production'
    const label = env === 'homolog' ? 'Publicado em homologação' : 'Publicado em produção'
    const answer = await pick($, 'Deploy de #' + card + '?', [label, 'Ainda não'])
    if (answer !== label) return { text: 'Nada foi registrado.', next: 'stop' }
    const version = await pick($, 'Qual versão foi publicada? (ou digite)', [...(b.version ? [b.version] : []), CANCEL])
    if (!version || version === CANCEL) return { text: 'Nada foi registrado.', next: 'stop' }
    return { text: await decided($, card, 'deploy', null, env, ['deploy', card, '--env', env, '--version', version]), next: 'again' }
  }
  if (g.choice === 'validate') {
    const items = ((b.rollout || {}).items || []).filter((i) => i.state !== 'ok')
    const lines = []
    for (const item of items) {
      const answer = await pick($, 'Validação de #' + card + ': ' + item.item + ' ' + String(item.text || '').slice(0, 120) + '?', ['Validei', 'Falhou', 'Pular'])
      if (!answer || answer === 'Pular') continue
      const note = await pick($, (answer === 'Validei' ? 'Evidência (arquivo ou link)' : 'O que falhou') + '? (digite)', ['Sem evidência', CANCEL])
      if (!note || note === CANCEL) break
      const argv = ['validate', card, item.item]
      if (answer === 'Falhou') argv.push('--failed', '--note', note === 'Sem evidência' ? 'falhou' : note)
      else if (note !== 'Sem evidência') argv.push('--evidence', note)
      lines.push(await decided($, card, 'validate', [item.item], null, argv))
    }
    return { text: lines.join('\n') || 'Nada foi validado.', next: lines.length ? 'again' : 'stop' }
  }
  // blocked, or a gate the mod does not know: say why and offer what is safe.
  $.ui.log('#' + card + ': ' + (g.reason || g.status))
  const answer = await pick($, 'O que fazer com #' + card + '?', ['Tentar de novo', 'Devolver um artefato', 'Cancelar o workflow', 'Agora não'])
  if (answer === 'Tentar de novo') {
    const r = await orch($, ['workflow', 'retry', card])
    return { text: (r.stdout || r.stderr).trim(), next: 'again' }
  }
  if (answer === 'Devolver um artefato') {
    const targets = waiting.length ? waiting : ['feature', 'analysis', 'tasks', 'review']
    return sendBack($, card, targets)
  }
  if (answer === 'Cancelar o workflow') {
    const r = await orch($, ['workflow', 'cancel', card])
    return { text: (r.stdout || r.stderr).trim(), next: 'stop' }
  }
  return { text: 'Nada foi feito.', next: 'stop' }
}

// Which model a run uses: Auto (each step its own, by the rules) or one model for the whole run.
const MODEL_KEYS = [
  { name: 'auto', label: 'Auto', hotkey: 'a' },
  { name: 'haiku', label: 'Haiku', hotkey: 'h' },
  { name: 'sonnet', label: 'Sonnet', hotkey: 'n' },
  { name: 'opus', label: 'Opus', hotkey: 'p' },
  { name: 'fable', label: 'Fable', hotkey: 'f' },
]

function runArgv(card, model) {
  return model && model !== 'auto' ? ['run', card, '--detach', '--model', model] : ['run', card, '--detach']
}

async function orchRun($, card) {
  if (isAgentRun) return 'Agentes não rodam /orch-run.'
  const lines = []
  for (let round = 0; round < 15; round += 1) {
    const b = await readBrief($, card)
    if (b.error) {
      lines.push(b.error)
      break
    }
    const g = b.gate
    if (b.run && b.run.running) {
      lines.push('#' + card + ' rodando' + (b.run.activity ? ': ' + b.run.activity : '') + '. A faixa acompanha e avisa quando parar.')
      break
    }
    if (g.status === 'done') {
      lines.push('#' + card + ' terminou.')
      break
    }
    if ((g.open_questions || []).length) {
      lines.push(await clarify($, card))
      const again = await readBrief($, card)
      if (!again.error && (again.gate.open_questions || []).length) {
        lines.push('Ainda há dúvidas abertas: o gate só passa com todas respondidas.')
        break
      }
      continue
    }
    if (g.status === 'ready') {
      const r = await orch($, runArgv(card, 'auto'))
      lines.push((r.stdout || r.stderr).trim())
      break
    }
    const outcome = await gateFlow($, card, b)
    if (outcome.text) lines.push(outcome.text)
    if (outcome.next !== 'again') break
  }
  await refresh($, false)
  return lines.filter(Boolean).join('\n')
}

async function recordTurn($, e) {
  const u = e.usage || {}
  const pick = (a, b) => Number(u[a] ?? u[b] ?? 0) || 0
  await orch($, ['mod', 'usage', state.card,
    '--tokens-in', String(pick('input_tokens', 'inputTokens')),
    '--tokens-out', String(pick('output_tokens', 'outputTokens')),
    '--cache-read', String(pick('cache_read_input_tokens', 'cacheReadInputTokens')),
    '--cache-write', String(pick('cache_creation_input_tokens', 'cacheCreationInputTokens')),
    '--ms', String(Math.round(Number(e.durationMs) || 0)),
    ...(u.model ? ['--model', String(u.model)] : [])])
}

// ------------------------------------------------------------------------------------------- the Orch Studio pane
// /orch-studio opens a pane (a sidebar on a wide terminal, above the prompt otherwise) with five tabs: Board, Card,
// Runs, Commit and Usage. Every tab is `orch mod pane <view>`; actions run the regular commands. No tokens.
const PANE = 'orch-studio'
const PANE_FRESH_MS = 60_000
const pane = {
  tab: 'board', card: null, data: {}, loading: '', message: '', renderedAt: 0,
  mineOnly: false, type: 'all', allSteps: false, rejecting: false, picking: false,
  open: null, diff: null, commitText: null,
  usage: { period: 'sprint', sprint: null, start: '', end: '' }, customOpen: false,
}

function paneArgs(view) {
  if (view === 'card') return pane.card ? ['mod', 'pane', 'card', pane.card] : null
  if (view === 'usage') {
    const u = pane.usage
    return ['mod', 'pane', 'usage', '--period', u.period, ...(u.period === 'sprint' && u.sprint ? ['--sprint', u.sprint] : []),
      ...(u.period === 'custom' ? ['--start', u.start, '--end', u.end || u.start] : [])]
  }
  return ['mod', 'pane', view]
}

async function paneLoad($, view) {
  const args = paneArgs(view)
  if (!args) return
  pane.loading = view
  $.ui.invalidate('ui.render')
  const r = await orch($, args, 60_000)
  pane.loading = ''
  if (r.exitCode !== 0) {
    pane.message = (r.stderr || r.stdout || 'orch failed').trim().split('\n').pop()
  } else {
    try {
      pane.data[view] = JSON.parse(r.stdout)
    } catch {
      pane.message = 'could not read orch mod pane ' + view
    }
  }
  $.ui.invalidate('ui.render')
}

async function paneRefresh($) {
  await paneLoad($, pane.tab)
  if (pane.tab !== 'board') await paneLoad($, 'board')   // the badges of the tabs come from the board
  setStatus($)
}

function setStatus($) {
  const board = pane.data.board
  const live = ((pane.data.runs || {}).live || [])[0] || (state && state.run && state.run.running ? { card: state.card, activity: state.run.activity } : null)
  const text = statusText(board, live)
  if (!text) return
  try {
    $.ui.status(text)
  } catch {
    // an app without a status line under the prompt
  }
}

async function openPane($, tab) {
  if (tab) pane.tab = tab
  if (!pane.card && state && state.card && !state.missing) pane.card = state.card
  pane.message = ''
  await $.ui.open({ id: PANE, title: 'Orch Studio', focus: true, closeOnEscape: true })
  await paneRefresh($)
}

async function paneTab($, tab) {
  pane.tab = tab
  pane.message = ''
  pane.rejecting = false
  $.ui.invalidate('ui.render')
  await paneRefresh($)
}

async function paneRun($, argv, timeoutMs) {
  pane.message = '… orch ' + argv.join(' ')
  $.ui.invalidate('ui.render')
  const r = await orch($, argv, timeoutMs || 120_000)
  const text = (r.exitCode === 0 ? r.stdout : r.stderr || r.stdout || '').trim()
  pane.message = text.split('\n').filter(Boolean).pop() || (r.exitCode === 0 ? 'done' : 'failed')
  await refresh($, false)
  await paneRefresh($)
  return r
}

async function paneRunModel($, card, model) {
  pane.picking = false
  return paneRun($, runArgv(card, model))
}

async function paneDecide($, card) {
  const text = await orchRun($, card)
  if (text) $.ui.log(text)
  pane.message = (text || '').split('\n').filter(Boolean).pop() || ''
  await paneRefresh($)
}

async function paneApprove($, card, targets) {
  const text = await decided($, card, 'approve', targets, null, ['approve', card, '--yes'])
  pane.message = text.split('\n').filter(Boolean).pop() || ''
  await refresh($, false)
  await paneRefresh($)
}

async function paneReject($, card, target, reason) {
  if (!String(reason || '').trim()) {
    pane.message = 'say why it goes back'
    $.ui.invalidate('ui.render')
    return
  }
  pane.rejecting = false
  await paneRun($, ['reject', card, target, '--reason', String(reason).trim()])
}

async function paneGit($, action, paths, text) {
  const r = await orch($, ['mod', 'git', action, ...(paths && paths.length ? ['--targets', ...paths] : []), ...(text ? ['--text', text] : [])], 120_000)
  if (r.exitCode !== 0) {
    pane.message = (r.stderr || r.stdout || 'git failed').trim().split('\n').pop()
  } else {
    try {
      const out = JSON.parse(r.stdout)
      pane.data.git = out
      pane.message = out.done || ''
      if (action === 'commit') pane.commitText = null
    } catch {
      pane.message = 'could not read the result'
    }
  }
  if (pane.open && action !== 'commit') await paneDiff($, pane.open.path, pane.open.staged, true)
  else pane.open = null
  await refresh($, false)
  $.ui.invalidate('ui.render')
}

async function paneDiff($, path, staged, keep) {
  if (!keep && pane.open && pane.open.path === path && pane.open.staged === staged) {
    pane.open = null
    pane.diff = null
    $.ui.invalidate('ui.render')
    return
  }
  pane.open = { path, staged }
  const r = await orch($, ['mod', 'pane', 'diff', path, ...(staged ? ['--staged'] : [])])
  try {
    pane.diff = r.exitCode === 0 ? JSON.parse(r.stdout) : { text: (r.stderr || '').trim(), more: 0 }
  } catch {
    pane.diff = { text: 'could not read the diff', more: 0 }
  }
  $.ui.invalidate('ui.render')
}

async function paneConfirm($, question, yes) {
  const answer = await pick($, question, [yes, CANCEL])
  return answer === yes
}

async function paneDiscard($) {
  if (!pane.open) {
    pane.message = 'open a file first (Enter on it), then x discards its changes'
    $.ui.invalidate('ui.render')
    return
  }
  if (await paneConfirm($, 'Discard every change in ' + pane.open.path + '? It cannot be undone.', 'Discard')) {
    await paneGit($, 'discard', [pane.open.path])
    pane.open = null
  }
}

async function panePush($) {
  const git = pane.data.git || {}
  if (await paneConfirm($, 'Push ' + (git.branch || 'the branch') + (git.ahead ? ' (' + git.ahead + ' commit(s))' : '') + '?', 'Push')) {
    await paneGit($, 'push', [], '')
  }
}

async function paneCommit($) {
  const git = pane.data.git || {}
  const text = (pane.commitText ?? ((git.pending || {}).message || '')).trim()
  if (!(git.staged || []).length) {
    pane.message = 'nothing staged: + on a file, or s stages everything'
    $.ui.invalidate('ui.render')
    return
  }
  if (!text) {
    pane.message = 'write the commit message'
    $.ui.invalidate('ui.render')
    return
  }
  await paneGit($, 'commit', [], text)
}

async function paneStudio($) {
  const view = pane.tab === 'git' ? 'commit' : pane.tab
  const r = await orch($, ['mod', 'open', view, ...(pane.card ? [pane.card] : [])], 30_000)
  if (r.exitCode !== 0) {
    pane.message = (r.stderr || r.stdout || '').trim().split('\n').pop()
  } else {
    let opened = {}
    try {
      opened = JSON.parse(r.stdout)
    } catch {
      opened = {}
    }
    // the Orch Studio app when it is installed (macOS): it comes to the front, so nothing is printed;
    // the browser otherwise
    pane.message = opened.app ? '' : 'opened the studio in the browser'
    if (!opened.app) $.ui.toast('Orch Studio opened in the browser')
  }
  $.ui.invalidate('ui.render')
}

async function paneNewCard($) {
  const text = await runAsked($, 'orch-new', [])
  if (text) $.ui.log(text)
  pane.message = (text || '').split('\n').filter(Boolean).pop() || ''
  await paneRefresh($)
}

async function paneAnswer($, card) {
  const text = await clarify($, card)
  if (text) $.ui.log(text)
  await paneRefresh($)
}

async function paneCancel($, card) {
  if (await paneConfirm($, 'Cancel the run of #' + card + '?', 'Cancel the run')) {
    await paneRun($, ['workflow', 'cancel', card])
  }
}

async function paneLog($, card) {
  const runs = pane.data.runs || {}
  const live = (runs.live || []).find((x) => x.card === card)
  const r = await orch($, ['workflow', 'history', card])
  $.ui.log(['#' + card + ' · ' + ((live && live.activity) || 'history'), ...((live && live.lines) || []), (r.stdout || '').trim().split('\n').slice(-20).join('\n')]
    .filter(Boolean).join('\n'))
}

async function paneUsage($, change) {
  Object.assign(pane.usage, change)
  pane.customOpen = pane.usage.period === 'custom' && !pane.usage.start
  if (pane.customOpen) {
    $.ui.invalidate('ui.render')
    return
  }
  await paneLoad($, 'usage')
}

// ------------------------------------------------------------------------------------------- drawing the tabs
function line(E, children, gap) {
  return E.Box({ flexDirection: 'row', columnGap: gap ?? 1, children })
}

function text(E, value, style) {
  return E.Text({ ...(style || {}), wrap: 'truncate', children: [String(value ?? '')] })
}

function drawBars(E, bars) {
  return line(E, barSegments(bars).map((s) => E.Text({ ...(s.color ? { color: s.color } : {}), ...(s.dim ? { dimColor: true } : {}), children: [s.text] })), 0)
}

function drawHeader(E, $) {
  const board = pane.data.board || {}
  const runs = pane.data.runs || {}
  const tabs = TABS.map((t) => {
    let badge = ''
    if (t.key === 'board' && board.waiting) badge = ' ' + board.waiting
    if (t.key === 'card' && pane.card) badge = ' #' + pane.card
    if (t.key === 'runs' && (board.running || (runs.live || []).length)) badge = ' ● ' + (board.running || runs.live.length)
    if (t.key === 'git' && pane.data.git) badge = ' ' + ((pane.data.git.staged || []).length || '')
    if (t.key === 'usage' && board.sprint) badge = ' ' + short(board.sprint.tokens)
    return E.Button({ key: 'tab-' + t.key, label: t.icon + ' ' + t.label + badge.trimEnd(), hotkey: t.hotkey, plain: true,
      dimColor: pane.tab !== t.key, onPress: () => paneTab($, t.key) })
  })
  return [
    line(E, [text(E, 'Orch Studio', { bold: true }), E.Box({ flexGrow: 1, children: [] }),
      E.Button({ key: 'open-studio', label: '↗ Open in Studio', hotkey: 'o', plain: true, onPress: () => paneStudio($) })], 1),
    line(E, tabs, 2),
  ]
}

// While orch doctor has something pending, orch runs nothing: the board shows what and the way out first.
function drawHealth(E, $, health) {
  const items = health.pending || []
  const rows = [text(E, '⛔ orch is stopped' + (items.length ? ': ' + items.length + ' pending' : ': not checked since this version'), { bold: true, color: 'red' })]
  for (const item of items) {
    const where = item.scope === 'machine' ? 'machine' : 'repo'
    const how = item.how === 'auto' ? 'x fixes it' : item.how === 'partial' ? 'x asks, then fixes' : item.fix
    rows.push(line(E, [text(E, '✗ ' + item.name, { bold: true }), text(E, where, { dimColor: true }), text(E, clipText(how, 60), { dimColor: true })]))
  }
  rows.push(line(E, [
    E.Button({ key: 'health-fix', label: '⚡ Fix what orch can (x)', hotkey: 'x', onPress: () => paneFixHealth($, health) }),
    E.Button({ key: 'health-check', label: '↻ Check again (c)', hotkey: 'c', plain: true, onPress: () => paneRun($, ['doctor', '--no-input']) }),
  ], 2))
  return E.Box({ flexDirection: 'column', borderStyle: 'round', borderColor: 'red', paddingX: 1, children: rows })
}

async function paneFixHealth($, health) {
  const argv = ['doctor', '--fix', '--no-input']
  if (health.sprint) {
    const s = health.sprint
    const open = 'Open ' + s.name + ' (' + s.start + ' → ' + s.end + ')'
    const answer = await $.ui.ask('No sprint covers today and every card needs one. Open ' + s.name + ', ' + s.days + ' working days?', [open, 'Leave it for now'])
    if (answer === open) argv.push('--yes')
  }
  return paneRun($, argv)
}

function drawBoard(E, $) {
  const board = pane.data.board
  if (!board) return [text(E, pane.loading ? 'loading…' : 'no data yet', { dimColor: true })]
  const out = []
  if (board.health) out.push(drawHealth(E, $, board.health))
  if (board.sprint) {
    const s = board.sprint
    out.push(line(E, [text(E, '◷ Sprint ' + s.id, { bold: true, color: 'cyan' }), text(E, 'day ' + s.day + ' of ' + s.days),
      text(E, meter(s.day, s.days, 10), { color: 'cyan' }), text(E, s.open + ' open · ' + s.shipped + ' shipped · ' + short(s.tokens) + ' tok', { dimColor: true })]))
  } else {
    out.push(text(E, 'no sprint covers today: orch sprint add', { color: 'yellow' }))
  }
  const mine = (board.cards || []).filter((c) => c.mine).length
  out.push(line(E, [
    E.Button({ key: 'filter-mine', label: pane.mineOnly ? 'Mine ' + mine : 'Team ' + (board.cards || []).length, hotkey: 'm', plain: true, onPress: () => { pane.mineOnly = !pane.mineOnly; $.ui.invalidate('ui.render') } }),
    E.Button({ key: 'filter-type', label: pane.type === 'all' ? 'All types' : pane.type, hotkey: 'f', plain: true, onPress: () => { pane.type = NEXT_TYPE[pane.type]; $.ui.invalidate('ui.render') } }),
    E.Button({ key: 'new-card', label: '+ New card', hotkey: 'n', plain: true, onPress: () => paneNewCard($) }),
  ], 3))
  const shown = filterCards(board.cards, pane.mineOnly, pane.type)
  if (!shown.length) out.push(text(E, 'no cards here', { dimColor: true }))
  for (const group of groupCards(shown)) {
    out.push(text(E, group.title + ' · ' + group.cards.length, { bold: true, ...(group.color ? { color: group.color } : { dimColor: true }) }))
    for (const card of group.cards) {
      out.push(E.Box({ flexDirection: 'column', children: [
        line(E, [
          E.Button({ key: 'card-' + card.id, label: (TYPE_ICON[card.type] || '•') + ' #' + card.id + ' ' + clipText(card.title, 34), plain: true,
            onPress: () => { pane.card = card.id; return paneTab($, 'card') } }),
          E.Box({ flexGrow: 1, children: [] }), drawBars(E, card.bars)]),
        line(E, [text(E, '   ' + card.status, card.situation === 'you' || card.situation === 'blocked' ? { color: 'yellow' } : card.situation === 'agent' ? { color: 'cyan' } : { dimColor: true }),
          E.Box({ flexGrow: 1, children: [] }), text(E, [card.initials, card.age].filter(Boolean).join(' · '), { dimColor: true })]),
      ] }))
    }
  }
  out.push(text(E, 'bars: Define · Plan · Build · Deliver  (green done, yellow you, cyan agents)', { dimColor: true }))
  return out
}

function drawCard(E, $) {
  if (!pane.card) return [text(E, 'pick a card on the Board (1)', { dimColor: true })]
  const card = (pane.data.card && pane.data.card.id === pane.card) ? pane.data.card : null
  if (!card) return [text(E, pane.loading ? 'loading #' + pane.card + '…' : 'no data for #' + pane.card, { dimColor: true })]
  const out = [text(E, (TYPE_ICON[card.type] || '•') + ' #' + card.id + ' ' + card.title, { bold: true })]
  out.push(text(E, [card.type, card.size, card.tasks ? card.tasks + ' tasks' : '', card.sprint ? '◷ Sprint ' + card.sprint.id + ' · day ' + card.sprint.day + ' of ' + card.sprint.days : 'no sprint']
    .filter(Boolean).join(' · '), { dimColor: true }))
  out.push(line(E, card.groups.map((g) => E.Box({ flexDirection: 'column', children: [
    drawBars(E, [g.state, g.state, g.state, g.state]),
    text(E, (g.state === 'done' ? '✓ ' : g.state === 'you' ? '◆ ' : g.state === 'agents' ? '▶ ' : '○ ') + g.label,
      { bold: g.state === 'you' || g.state === 'agents', ...(BAR_COLOR[g.state] ? { color: BAR_COLOR[g.state] } : { dimColor: true }) }),
  ] })), 3))
  const groups = pane.allSteps ? card.groups : [card.groups[card.group]]
  for (const g of groups) {
    out.push(line(E, [text(E, g.label.toUpperCase() + ' · steps', { bold: true, dimColor: true }), E.Box({ flexGrow: 1, children: [] }),
      E.Button({ key: 'all-steps', label: pane.allSteps ? 'current part' : 'all steps', hotkey: 'l', plain: true, onPress: () => { pane.allSteps = !pane.allSteps; $.ui.invalidate('ui.render') } })]))
    if (!g.steps.length) out.push(text(E, '   nothing ran here yet', { dimColor: true }))
    for (const s of g.steps) {
      out.push(line(E, [text(E, s.running ? '▶' : s.ok ? '✓' : '✗', { color: s.running ? 'cyan' : s.ok ? 'green' : 'red' }),
        text(E, s.name, { bold: true }), text(E, s.detail || '', { dimColor: true }), E.Box({ flexGrow: 1, children: [] }),
        text(E, [s.model, seconds(s.seconds)].filter(Boolean).join(' · '), { dimColor: true })]))
    }
  }
  const gate = card.gate
  if (gate) {
    const waiting = (gate.waiting || []).map((w) => w.target)
    const box = [text(E, '◆ ' + (gate.name || 'gate') + ' · ' + (CHOICE_LABEL[gate.choice] || gate.choice || 'your decision'), { bold: true, color: 'yellow' })]
    if (gate.reason) box.push(text(E, gate.reason, { dimColor: true }))
    for (const d of ((card.brief || {}).documents || [])) box.push(text(E, '• ' + d.target + ' (' + d.what + ')'))
    const buttons = []
    if (gate.choice === 'approve' && !(gate.openQuestions || []).length) {
      buttons.push(E.Button({ key: 'gate-approve', label: '✓ Approve (a)', hotkey: 'a', onPress: () => paneApprove($, card.id, waiting) }))
      buttons.push(E.Button({ key: 'gate-reject', label: '✕ Reject (r)', hotkey: 'r', onPress: () => { pane.rejecting = !pane.rejecting; $.ui.invalidate('ui.render') } }))
    } else {
      buttons.push(E.Button({ key: 'gate-decide', label: '◆ Decide (d)', hotkey: 'd', onPress: () => paneDecide($, card.id) }))
    }
    buttons.push(E.Button({ key: 'gate-view', label: '≡ View in Studio (v)', hotkey: 'v', onPress: () => paneStudio($) }))
    box.push(line(E, buttons, 1))
    if (pane.rejecting && waiting.length) {
      box.push(E.Input({ key: 'reject-reason', label: 'Why does ' + waiting[0] + ' go back', placeholder: 'the skill reads it on the next run', value: '',
        submitLabel: 'send back', autoFocus: true, onSubmit: (value) => paneReject($, card.id, waiting[0], value) }))
    }
    out.push(E.Box({ flexDirection: 'column', borderStyle: 'round', children: box }))
  } else if (card.situation === 'ready') {
    const models = card.models || { auto: [], catalog: [] }
    const openPicker = () => { pane.picking = !pane.picking; $.ui.invalidate('ui.render') }
    out.push(line(E, [text(E, 'ready for the agents'),
      E.Button({ key: 'card-run', label: '▶ Run agents (s)', hotkey: 's', onPress: () => paneRunModel($, card.id, 'auto') }),
      E.Button({ key: 'card-model', label: '✦ Model (m)', hotkey: 'm', onPress: openPicker })], 1))
    if (pane.picking) out.push(drawModelPick(E, $, card.id, models))
  } else if (card.blocked) {
    out.push(line(E, [text(E, '! ' + card.blocked, { color: 'yellow' }), E.Button({ key: 'gate-decide', label: '◆ Decide (d)', hotkey: 'd', onPress: () => paneDecide($, card.id) })]))
  }
  return out
}

function drawModelPick(E, $, card, models) {
  const auto = (models.auto || []).map((a) => a.skill + ' → ' + a.model + (a.mine ? ' ●' : '')).join(' · ')
  const box = [text(E, '✦ Model for this run', { bold: true }), text(E, 'applies to this run only and is recorded in it', { dimColor: true })]
  for (const m of MODEL_KEYS) {
    const info = (models.catalog || []).find((c) => c.name === m.name)
    const off = info && info.available === false
    const detail = m.name === 'auto' ? auto : info ? '$'.repeat(info.cost || 1) + (off ? ' · not enabled' : '') : ''
    box.push(line(E, [E.Button({ key: 'model-' + m.name, label: m.label + ' (' + m.hotkey + ')', hotkey: m.hotkey, dimColor: off,
      onPress: () => (off ? undefined : paneRunModel($, card, m.name)) }), text(E, detail, { dimColor: true })]))
  }
  box.push(text(E, 'Settings › Models in the Studio sets the default', { dimColor: true }))
  return E.Box({ flexDirection: 'column', borderStyle: 'round', children: box })
}

function drawRuns(E, $) {
  const runs = pane.data.runs
  if (!runs) return [text(E, pane.loading ? 'loading…' : 'no data yet', { dimColor: true })]
  const out = []
  if (!(runs.live || []).length) out.push(text(E, 'no agent is running now', { dimColor: true }))
  for (const r of runs.live || []) {
    const box = [line(E, [text(E, '▶ #' + r.card + ' ' + (r.activity || ''), { bold: true, color: 'cyan' }), E.Box({ flexGrow: 1, children: [] }), text(E, r.since, { dimColor: true })])]
    for (const l of r.lines || []) box.push(text(E, '  ' + l, { dimColor: true }))
    box.push(line(E, [
      E.Button({ key: 'run-log-' + r.card, label: '≡ Log (l)', hotkey: 'l', onPress: () => paneLog($, r.card) }),
      E.Button({ key: 'run-cancel-' + r.card, label: '■ Cancel (x)', hotkey: 'x', onPress: () => paneCancel($, r.card) }),
    ]))
    out.push(E.Box({ flexDirection: 'column', borderStyle: 'round', children: box }))
  }
  for (const w of runs.waiting || []) {
    out.push(line(E, [text(E, '? #' + w.card + ' needs ' + w.questions + ' answer(s) from you', { color: 'yellow' }),
      E.Button({ key: 'answer-' + w.card, label: 'Answer (c)', hotkey: 'c', onPress: () => paneAnswer($, w.card) })]))
  }
  if ((runs.recent || []).length) out.push(text(E, 'RECENT', { bold: true, dimColor: true }))
  for (const a of runs.recent || []) {
    out.push(line(E, [text(E, a.ok ? '✓' : '✗', { color: a.ok ? 'green' : 'red' }), text(E, '#' + a.card + ' ' + a.name),
      E.Box({ flexGrow: 1, children: [] }), text(E, [a.age, a.tokens ? short(a.tokens) + ' tok' : ''].filter(Boolean).join(' · '), { dimColor: true })]))
  }
  out.push(text(E, 'When a run stops, a notification tells you. None of this goes through the model.', { dimColor: true }))
  return out
}

function drawFiles(E, $, title, color, files, staged, groupButton) {
  const out = [line(E, [text(E, title + ' · ' + files.length, { bold: true, ...(color ? { color } : { dimColor: true }) }), E.Box({ flexGrow: 1, children: [] }), ...(groupButton ? [groupButton] : [])])]
  for (const f of files) {
    const isOpen = pane.open && pane.open.path === f.path && pane.open.staged === staged
    out.push(line(E, [
      text(E, fileCode(f), { bold: true, ...(color ? { color } : {}) }),
      E.Button({ key: (staged ? 'staged-' : 'work-') + f.path, label: clipText(f.path, 40), plain: true, onPress: () => paneDiff($, f.path, staged) }),
      E.Box({ flexGrow: 1, children: [] }),
      text(E, '+' + (f.added || 0), { color: 'green' }), text(E, '−' + (f.removed || 0), { color: 'red' }),
      E.Button({ key: (staged ? 'unstage-' : 'stage-') + f.path, label: staged ? '−' : '+', onPress: () => paneGit($, staged ? 'unstage' : 'stage', [f.path]) }),
    ]))
    if (isOpen && pane.diff) {
      const rows = diffLines(pane.diff.text, 40).map((d) => E.Text({ ...(d.color ? { color: d.color } : {}), ...(d.dim ? { dimColor: true } : {}), wrap: 'truncate', children: [d.text] }))
      if (pane.diff.more) rows.push(text(E, pane.diff.more + ' more line(s) · o opens it in the Studio', { dimColor: true }))
      out.push(E.Box({ flexDirection: 'column', borderStyle: 'round', children: rows.length ? rows : [text(E, '(no text changes)', { dimColor: true })] }))
    }
  }
  return out
}

function drawGit(E, $) {
  const git = pane.data.git
  if (!git) return [text(E, pane.loading ? 'loading…' : 'no data yet', { dimColor: true })]
  const out = [line(E, [text(E, '⎇ ' + git.branch, { bold: true }), text(E, (git.ahead ? '↑' + git.ahead + ' to push' : 'up to date') + (git.upstream ? ' · ' + git.upstream : ''), { dimColor: true })])]
  if (git.pending) out.push(text(E, '#' + git.pending.card + ' waits for a commit (' + git.pending.scope + ')', { color: 'yellow' }))
  const staged = git.staged || []
  const changed = git.changed || []
  const untracked = git.untracked || []
  out.push(...drawFiles(E, $, 'STAGED', 'green', staged, true,
    staged.length ? E.Button({ key: 'unstage-all', label: '− Unstage all (u)', hotkey: 'u', plain: true, onPress: () => paneGit($, 'unstage', ['*']) }) : null))
  out.push(...drawFiles(E, $, 'CHANGES', 'yellow', changed, false,
    changed.length || untracked.length ? E.Button({ key: 'stage-all', label: '+ Stage all (s)', hotkey: 's', plain: true, onPress: () => paneGit($, 'stage', ['*']) }) : null))
  out.push(...drawFiles(E, $, 'UNTRACKED', undefined, untracked.slice(0, 30), false, null))
  if (untracked.length > 30) out.push(text(E, (untracked.length - 30) + ' more untracked file(s)', { dimColor: true }))
  const message = pane.commitText ?? ((git.pending || {}).message || '')
  out.push(E.Input({ key: 'commit-message', label: 'Message', placeholder: 'what this commit does', value: message, rows: 3, submitLabel: 'commit',
    onInput: (value) => { pane.commitText = value }, onSubmit: (value) => { pane.commitText = value; return paneCommit($) } }))
  out.push(line(E, [
    E.Button({ key: 'commit', label: '⎇ Commit ' + staged.length + ' staged (c)', hotkey: 'c', onPress: () => paneCommit($) }),
    E.Button({ key: 'push', label: '⇡ Push (p)', hotkey: 'p', onPress: () => panePush($) }),
    E.Button({ key: 'discard', label: '✕ Discard open file (x)', hotkey: 'x', onPress: () => paneDiscard($) }),
  ]))
  out.push(text(E, 'Enter on a file opens its diff · only you commit and push', { dimColor: true }))
  return out
}

// The sprint's own numbers, the same as the studio's Sprints screen.
function drawSprintNumbers(E, s) {
  const rows = []
  if (s.goal) rows.push(text(E, '◎ ' + s.goal))
  const state = s.state === 'current' ? 'day ' + s.day + ' of ' + s.workingDays
    : s.state === 'planned' ? 'planned · ' + s.workingDays + ' working days' : 'ended · ' + s.workingDays + ' working days'
  const days = s.state === 'current'
    ? Array.from({ length: s.workingDays }, (_, i) => (i < s.day ? '▰' : '▱')).join('') : ''
  rows.push(line(E, [text(E, state, { dimColor: true }), text(E, days, { color: 'blue' })], 2))
  rows.push(line(E, [
    text(E, s.cards + ' card(s)', { bold: true }), text(E, '✓ ' + s.shipped + ' shipped', { color: 'green' }),
    text(E, '◆ ' + s.waiting + ' waiting on you', { color: 'yellow' }), text(E, '▶ ' + s.agents + ' with agents', { color: 'blue' }),
  ], 2))
  const first = s.decided ? Math.round((100 * s.firstTime) / s.decided) + '% (' + s.firstTime + '/' + s.decided + ')' : '—'
  rows.push(line(E, [
    text(E, 'first time ' + first), text(E, 'cycle ' + (s.cycleDays === null || s.cycleDays === undefined ? '—' : s.cycleDays + ' d')),
    text(E, 'US$ ' + Number(s.cost || 0).toFixed(2)), ...(s.carried ? [text(E, '↪ ' + s.carried + ' from another sprint', { dimColor: true })] : []),
  ], 2))
  if ((s.open || []).length > 1) {
    rows.push(line(E, [text(E, 'open per day', { dimColor: true }), text(E, sparkline(s.open), { color: 'blue' }), text(E, String(s.open[s.open.length - 1]) + ' open now', { dimColor: true })]))
  }
  return [E.Box({ flexDirection: 'column', borderStyle: 'round', paddingX: 1, children: rows })]
}

function drawUsage(E, $) {
  const out = [line(E, PERIODS.map((p) => E.Button({ key: 'period-' + p.key, label: p.label, hotkey: p.hotkey, plain: true,
    dimColor: pane.usage.period !== p.key, onPress: () => paneUsage($, p.key === 'custom' ? { period: 'custom', start: '', end: '' } : { period: p.key, sprint: null }) })), 2)]
  if (pane.customOpen) {
    out.push(E.Input({ key: 'usage-range', label: 'From → to', placeholder: 'YYYY-MM-DD YYYY-MM-DD', value: '', submitLabel: 'show', autoFocus: true,
      onSubmit: (value) => { const [start, end] = String(value || '').trim().split(/[\s,→]+/); return paneUsage($, { period: 'custom', start: start || '', end: end || start || '' }) } }))
    return out
  }
  const u = pane.data.usage
  if (!u) return [...out, text(E, pane.loading ? 'loading…' : 'no data yet', { dimColor: true })]
  const label = u.period === 'sprint' ? 'Sprint ' + u.label + ' · ' + u.start + ' → ' + u.end : u.label
  const nav = u.period === 'sprint' ? [
    E.Button({ key: 'sprint-prev', label: '‹ prev (h)', hotkey: 'h', plain: true, dimColor: !u.previous, onPress: () => (u.previous ? paneUsage($, { sprint: u.previous }) : undefined) }),
    E.Button({ key: 'sprint-next', label: 'next › (k)', hotkey: 'k', plain: true, dimColor: !u.next, onPress: () => (u.next ? paneUsage($, { sprint: u.next }) : undefined) }),
  ] : []
  out.push(line(E, [text(E, label, { bold: true, color: 'cyan' }), E.Box({ flexGrow: 1, children: [] }), ...nav], 2))
  if (u.sprint) out.push(...drawSprintNumbers(E, u.sprint))
  out.push(text(E, short(u.total) + ' tokens · ' + u.cards + ' card(s) · ' + u.runs + ' run(s)', { bold: true }))
  out.push(line(E, [text(E, '⚙ Agents ' + short(u.agents)), text(E, '› Terminal ' + short(u.terminal)), text(E, '◧ Pane 0 · ' + u.decisions + ' decision(s)', { color: 'green' })], 3))
  const days = u.perDay || []
  if (days.length > 1) {
    out.push(text(E, 'PER DAY', { bold: true, dimColor: true }))
    out.push(line(E, [text(E, days[0].day.slice(5), { dimColor: true }), text(E, sparkline(days.map((d) => d.agents + d.terminal)), { color: 'cyan' }), text(E, days[days.length - 1].day.slice(5), { dimColor: true })]))
  }
  const top = (u.byCard[0] || {}).tokens || 0
  if (u.byCard.length) out.push(text(E, 'BY CARD', { bold: true, dimColor: true }))
  for (const c of u.byCard.slice(0, 6)) out.push(line(E, [text(E, ('#' + c.card).padEnd(7)), text(E, meter(c.tokens, top, 16), { color: 'cyan' }), text(E, short(c.tokens))]))
  const topStep = (u.byStep[0] || {}).tokens || 0
  if (u.byStep.length) out.push(text(E, 'BY STEP (AGENTS)', { bold: true, dimColor: true }))
  for (const s of u.byStep.slice(0, 6)) out.push(line(E, [text(E, s.step.padEnd(12)), text(E, meter(s.tokens, topStep, 16), { color: 'yellow' }), text(E, short(s.tokens))]))
  if (!u.total) out.push(text(E, 'nothing spent in this period', { dimColor: true }))
  return out
}

function drawPane(E, $) {
  pane.renderedAt = Date.now()
  const body = pane.tab === 'board' ? drawBoard(E, $) : pane.tab === 'card' ? drawCard(E, $) : pane.tab === 'runs' ? drawRuns(E, $)
    : pane.tab === 'git' ? drawGit(E, $) : drawUsage(E, $)
  const footer = pane.message ? [text(E, pane.message, { dimColor: true })] : []
  return E.Box({ flexDirection: 'column', children: [...drawHeader(E, $), text(E, ' '), ...body, ...footer] })
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    isAgentRun = Boolean(await $.env.get('ORCH_AGENT'))
    for (const [name, viewer] of Object.entries(VIEWERS)) {
      await $.command.register(viewer.card ? { name, description: viewer.description, argumentHint: '[card]' } : { name, description: viewer.description })
    }
    for (const [name, spec] of Object.entries(ASKED)) {
      await $.command.register({ name, description: spec.description, argumentHint: '[valores que você já sabe]' })
    }
    await $.command.register({ name: 'orch-run', description: 'Leva o card ao próximo gate: agentes em segundo plano, decisões em diálogos (sem tokens)', argumentHint: '[card]' })
    await $.command.register({ name: 'clarify', description: 'Responde as dúvidas em aberto do card, uma a uma (sem tokens)', argumentHint: '[card]' })
    await $.command.register({ name: 'orch-decide', description: 'Aprova o que espera você no card da branch, com confirmação' })
    await $.command.register({ name: 'orch-studio', description: 'Abre o painel Orch Studio: board, card, runs, commit e usage (sem tokens)', argumentHint: '[board|card|runs|commit|usage]', immediate: true })
    await $.command.register({ name: 'orch-commit-msg', description: 'Mensagem de commit no padrão do fluxo, copiada (sem commitar)', argumentHint: '[SESSION-n]' })
    if (e.isInteractive) {
      await refresh($, false)
      $.clock.every(REFRESH_MS, () => {
        ticks += 1
        const paneShown = Date.now() - pane.renderedAt < PANE_FRESH_MS
        if (paneShown) paneRefresh($).catch(() => {})
        if ((state && state.run && state.run.running) || ticks % 3 === 0) return refresh($, true)
        return undefined
      })
    }
    return next(e)
  })

  on('command.run', { command: ['orch-next', 'orch-lint', 'orch-trace', 'orch-report', 'orch-doctor'] }, async ($, e) => {
    const viewer = VIEWERS[e.command]
    let args = words(e.args)
    if (viewer.card && !args.length) {
      if (!state) await refresh($, false)
      if (state && state.card) args = [state.card]
    }
    try {
      const r = await orch($, [...viewer.args, ...args], 120_000)
      const text = clip([r.stdout, r.stderr].filter(Boolean).join('\n')) || '(sem saída)'
      return { text, isTextDisplayOnly: true, exitCode: r.exitCode === 0 ? 0 : 1 }
    } catch (error) {
      return { text: 'orch falhou: ' + String((error && error.message) || error), isTextDisplayOnly: true, exitCode: 1 }
    }
  })

  on('command.run', { command: ['orch-new', 'orch-reject', 'orch-workflow', 'orch-tracker', 'orch-test-run', 'orch-code-scan', 'orch-verify', 'orch-skills'] }, async ($, e) => {
    if (!state) await refresh($, false)
    let given = shellWords(e.args)
    // The card of the branch is the first answer of the commands that start with a card.
    if (!given.length && state && state.card && ['reject', 'test-run', 'code-scan', 'verify'].includes(ASKED[e.command].cmd)) {
      given = [state.card]
    }
    try {
      return { text: await runAsked($, e.command, given), isTextDisplayOnly: true }
    } catch (error) {
      return { text: 'orch falhou: ' + String((error && error.message) || error), isTextDisplayOnly: true, exitCode: 1 }
    }
  })

  on('command.run', { command: 'orch-run' }, async ($, e) => {
    if (!state) await refresh($, false)
    const card = shellWords(e.args)[0] || (state && state.card)
    if (!card) return { text: 'Qual card? /orch-run <card>', isTextDisplayOnly: true }
    try {
      return { text: await orchRun($, card), isTextDisplayOnly: true }
    } catch (error) {
      return { text: 'orch falhou: ' + String((error && error.message) || error), isTextDisplayOnly: true, exitCode: 1 }
    }
  })

  on('command.run', { command: 'clarify' }, async ($, e) => {
    if (!state) await refresh($, false)
    const card = shellWords(e.args)[0] || (state && state.card)
    if (!card) return { text: 'Qual card? /clarify <card>', isTextDisplayOnly: true }
    return { text: await clarify($, card), isTextDisplayOnly: true }
  })

  on('command.run', { command: 'orch-decide' }, async ($) => {
    if (!state) await refresh($, false)
    return { text: await decide($), isTextDisplayOnly: true }
  })

  on('command.run', { command: 'orch-commit-msg' }, async ($, e) => {
    return { text: await commitMessage($, words(e.args)[0]), isTextDisplayOnly: true }
  })

  on('turn.complete', async ($, e, next) => {
    const out = await next(e)
    if (e.agentId === undefined && state && state.card && !state.missing && !isAgentRun) {
      recordTurn($, e).catch(() => {})
      if (!e.isAborted && Number(e.durationMs) >= LONG_TURN_MS) {
        $.ui.notify('#' + state.card + ': o Claude terminou (' + Math.round(e.durationMs / 60000) + ' min)').catch(() => {})
      }
    }
    if (e.agentId === undefined) refresh($, false).catch(() => {})
    return out
  })

  on('command.run', { command: 'orch-studio' }, async ($, e) => {
    if (isAgentRun) return { text: 'Agentes não usam o painel.', isTextDisplayOnly: true }
    if (!state) await refresh($, false)
    const asked = words(e.args)[0]
    const tab = { commit: 'git', git: 'git', board: 'board', card: 'card', runs: 'runs', usage: 'usage' }[asked || '']
    await openPane($, tab)
    return {}
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    return drawPane($.ui.resolve(e), $)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!state || !state.card) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const parts = [Text({ bold: true, color: 'cyan', children: ['orch #' + state.card] })]
    if (state.missing) {
      parts.push(Text({ dimColor: true, wrap: 'truncate', children: ['sem card ainda: /orch-new ' + state.card] }))
      return Box({ flexDirection: 'row', columnGap: 2, children: parts })
    }
    parts.push(Text({ children: [state.type + ' · ' + state.stage] }))
    if (state.lint_errors) parts.push(Text({ color: 'yellow', children: ['⚠ ' + state.lint_errors + ' lint'] }))
    const usage = state.usage || {}
    if (usage.turns) {
      parts.push(Text({ dimColor: true, children: [thousands((usage.tokens_in || 0) + (usage.cache_read || 0) + (usage.cache_write || 0) + (usage.tokens_out || 0)) + ' tokens aqui'] }))
    }
    const run = state.run || {}
    const gate = state.gate || {}
    if (run.running) {
      parts.push(Text({ color: 'green', wrap: 'truncate', children: ['▶ rodando' + (run.activity ? ': ' + run.activity : '')] }))
    } else if (!isAgentRun && (gate.status === 'gate' || gate.status === 'blocked')) {
      parts.push(Button({
        key: 'orch-decide-gate',
        label: 'Decidir: ' + (CHOICE_LABEL[gate.choice] || gate.choice || 'gate'),
        onPress: async () => {
          const text = await orchRun($, state.card)
          $.ui.log(text)
        },
      }))
    } else {
      parts.push(Text({ dimColor: true, wrap: 'truncate', children: [state.hint || ''] }))
    }
    return Box({ flexDirection: 'row', columnGap: 2, children: parts })
  })
}
