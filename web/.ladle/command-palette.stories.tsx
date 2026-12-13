import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Studio } from "../src/application/studio.ts";
import { buildPaletteItems } from "../src/domain/command-palette.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { STATUS_TONE } from "../src/shared/ui/ds/tones.ts";
import { DsIcon } from "../src/shared/ui/icons/index.ts";
import { Kbd } from "../src/shared/ui/ds/kbd.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import { t as tr } from "../src/ui/i18n/index.ts";

type Mode = "aberta" | "busca" | "bloqueado" | "nada" | "erro" | "teclado";

const project = {
  id: "orch-demo",
  name: "orch-demo",
  path: "~/code/orch-demo",
  initialized: true,
  exists: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "wl@test",
  ownerName: "WL",
};

const board = [
  {
    id: "34",
    title: "Corrigir arredondamento",
    type: "feature",
    phase: "implement",
    situation: "agent",
    owner: "wl@test",
    ownerName: "WL",
    cost: 0,
    blocked: "",
    gate: null,
    facts: {},
    runningBy: "agent",
    updatedAt: "",
    live: null,
  },
  {
    id: "32",
    title: "Exportar relatório em CSV",
    type: "feature",
    phase: "specify",
    situation: "ready",
    owner: "wl@test",
    ownerName: "WL",
    cost: 0,
    blocked: "",
    gate: null,
    facts: {},
    runningBy: "",
    updatedAt: "",
    live: null,
  },
] as never;

const attention = [
  {
    pid: "orch-demo",
    projectName: "orch-demo",
    card: "33",
    title: "Pagamento por Pix",
    type: "feature",
    phase: "homolog",
    kind: "decision",
    ask: "validar homologação",
    since: "",
    ageSeconds: 600,
    href: "/p/orch-demo/c/33",
  },
  {
    pid: "orch-demo",
    projectName: "orch-demo",
    card: "31",
    title: "Somar dois números",
    type: "feature",
    phase: "specify",
    kind: "decision",
    ask: "2 dúvidas",
    since: "",
    ageSeconds: 1200,
    href: "/p/orch-demo/c/31",
  },
] as never;

function StaticPalette({ mode }: { mode: Mode }) {
  const q = mode === "busca" ? "pix" : mode === "nada" ? "kubernetes" : "";
  const workBlock = mode === "bloqueado" ? tr("Analise o projeto antes") : null;
  const searchRows =
    mode === "busca"
      ? [
          {
            id: "f1",
            group: "Arquivos",
            label: "src/pix/qrcode.py",
            hint: "alterado",
            icon: "file",
            href: "/p/orch-demo/files?path=src/pix/qrcode.py",
            tone: null,
            pid: "orch-demo",
          },
        ]
      : [];
  const items = buildPaletteItems({
    project,
    projects: [project],
    board,
    attention,
    workBlock,
    query: q,
    searchRows,
    tr,
  });
  const idx = mode === "teclado" ? 2 : 0;
  let last = "";
  return (
    <div className="cmd-pal-overlay" style={{ position: "relative", inset: "auto", minHeight: 720 }}>
      <div className="cmd-pal-dialog" role="dialog" aria-label={tr("Paleta de comandos")}>
        <div className="cmd-pal-head">
          <DsIcon name="search" size={18} className="text-muted" />
          <input
            className="cmd-pal-input"
            defaultValue={q}
            placeholder={tr("Buscar card, arquivo, projeto ou ação…")}
            readOnly
          />
          <Kbd>esc</Kbd>
        </div>
        {mode === "erro" && (
          <div className="cmd-pal-error" role="alert">
            <DsIcon name="alert" size={16} className="text-bad-ink" />
            <span className="flex-1 text-[13px]">{tr("Não foi possível buscar agora. Tente de novo.")}</span>
            <button type="button" className="cmd-pal-retry">
              {tr("Tentar de novo")}
            </button>
          </div>
        )}
        <div className="cmd-pal-list">
          {mode === "nada" && (
            <div className="cmd-pal-empty">
              <p>{tr("Nada encontrado para “{q}”.", { q: "kubernetes" })}</p>
              <p className="cmd-pal-empty-sub">{tr("Busque pelo número do card, um arquivo ou uma ação.")}</p>
            </div>
          )}
          {mode !== "nada" &&
            items.map((item, i) => {
              const head = item.group !== last;
              last = item.group;
              const tone = item.tone ? STATUS_TONE[item.tone] : null;
              const locked = Boolean(item.lock);
              return (
                <div key={item.id}>
                  {head && (
                    <div className={`cmd-pal-group ${item.groupTone === "you" ? "cmd-pal-group-you" : ""}`}>
                      {item.group}
                    </div>
                  )}
                  <div
                    className={`cmd-pal-row ${i === idx ? "cmd-pal-row-on" : ""}`}
                    style={{ opacity: locked ? 0.6 : 1, display: "grid" }}
                  >
                    <span
                      className="cmd-pal-row-icon"
                      style={tone ? { color: tone.ink, background: tone.bg } : undefined}
                    >
                      <DsIcon name={locked ? "lock" : item.icon} size={15} />
                    </span>
                    <span className="cmd-pal-row-label">{item.label}</span>
                    <span className={`cmd-pal-row-hint ${locked ? "text-you-ink" : "text-faint"}`}>
                      {locked ? item.lock : item.hint}
                    </span>
                  </div>
                </div>
              );
            })}
        </div>
        <div className="cmd-pal-foot">
          <span>
            <Kbd>↑↓</Kbd> {tr("mover")}
          </span>
          <span>
            <Kbd>↵</Kbd> {tr("abrir")}
          </span>
          <span>
            <Kbd>esc</Kbd> {tr("fechar")}
          </span>
          <span className="ml-auto font-mono text-faint">orch 2.13.0</span>
        </div>
      </div>
    </div>
  );
}

function Shell({ mode }: { mode: Mode }) {
  const api = new HttpStudioApi("");
  const qc = createStudioQueryClient();
  const studio = {
    api,
    queryClient: qc,
    store: { get: () => ({}), subscribe: () => () => {} },
    toast: () => {},
  } as unknown as Studio;
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>
        <StaticPalette mode={mode} />
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Aberta: Story = () => <Shell mode="aberta" />;
export const Buscando: Story = () => <Shell mode="busca" />;
export const AcoesBloqueadas: Story = () => <Shell mode="bloqueado" />;
export const NadaEncontrado: Story = () => <Shell mode="nada" />;
export const Erro: Story = () => <Shell mode="erro" />;
export const Teclado: Story = () => <Shell mode="teclado" />;
