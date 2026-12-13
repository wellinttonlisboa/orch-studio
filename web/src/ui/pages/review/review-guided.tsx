import type { CardDetail } from "../../../domain/card.ts";
import { layers, markSeen, OUTSIDE, seenLayers, type CardReview, type Layer } from "../../../domain/review.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { RefChip, RichText } from "../../components/blocks.tsx";
import { FileDiff, FileList, sameFile } from "../../components/diff.tsx";
import { money, t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { usePrefs } from "../../prefs.ts";
import { byFolder } from "../../../domain/change.ts";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ALL, CommitList, FindingList, TestList, matchLayerFile, plainTitle, statusLabel } from "./review-shared.tsx";

type Tab = "changes" | "tests" | "findings" | "commits" | "prompt";

export function Guided({
  pid,
  card,
  review,
  layerId,
  file,
}: {
  pid: string;
  card: CardDetail;
  review: CardReview;
  layerId: string | null;
  file: string | null;
}) {
  const list = useMemo(() => layers(review), [review]);
  const [seen, setSeen] = useState(() => seenLayers(card.id));
  const [tab, setTab] = useState<Tab>("changes");
  const { codeTheme } = usePrefs();
  const all: Layer = useMemo(
    () => ({
      id: ALL,
      title: "",
      status: "",
      files: review.files,
      criteria: [],
      tests: review.tests,
      findings: review.findings,
      issues: review.issues,
      commits: review.commits,
      activities: [],
      prompt: null,
      added: review.files.reduce((n, f) => n + f.added, 0),
      removed: review.files.reduce((n, f) => n + f.removed, 0),
    }),
    [review],
  );
  const options = [...list, all];
  const current = options.find((l) => l.id === layerId) ?? (file ? all : (list.find((l) => l.files.length) ?? all));
  const index = options.indexOf(current);
  const pick = (id: string, path?: string) =>
    navigate(href.review(pid, card.id, { s: "guided", layer: id, file: path }), true);

  useEffect(() => setTab("changes"), [current.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input,textarea,select,[contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" && index < options.length - 1) pick(options[index + 1]!.id);
      if (e.key === "k" && index > 0) pick(options[index - 1]!.id);
      if (e.key === "v" && current.id !== ALL) setSeen(markSeen(card.id, current.id, !seen.has(current.id)));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!review.files.length) {
    return (
      <EmptyState
        icon="code"
        title={tr("Nada para revisar ainda")}
        text={tr(
          "A revisão guiada começa quando a implementação mudar arquivos: cada task vira uma camada, com o diff, os testes e os achados dela.",
        )}
      />
    );
  }

  const ordered = byFolder(current.files).flatMap((g) => g.files);
  const selected = ordered.find((f) => f.path === file) ?? ordered[0];
  const layerName = (l: Layer) =>
    l.id === ALL ? tr("Todos os arquivos") : l.id === OUTSIDE ? tr("Fora do plano") : plainTitle(l.title) || l.id;
  const done = list.filter((l) => seen.has(l.id)).length;
  const runs = current.activities;
  const fixes = runs.filter((a) => a.rework).length;

  const tabItems = (
    [
      ["changes", tr("Mudanças"), current.files.length],
      ["tests", tr("Testes"), current.tests.length],
      ["findings", tr("Achados"), current.findings.length + current.issues.length],
      ["commits", tr("Commits"), current.commits.length],
      ...(current.prompt ? [["prompt", tr("Prompt"), null] as const] : []),
    ] as [Tab, string, number | null][]
  ).filter(([key, , n]) => key === "changes" || n !== 0);

  return (
    <div className="review-guided">
      <Panel
        title={tr("Camadas")}
        icon="layers"
        sub={tr("{done} de {total} revisadas", { done, total: list.length })}
        className="review-guided-layers [&>div:last-child]:p-2"
      >
        <ProgressBar
          pct={list.length ? (done / list.length) * 100 : 0}
          tone="ok"
          label={tr("Camadas revisadas")}
          className="mb-2"
        />
        {options.map((l, i) => {
          const on = l.id === current.id;
          const isAll = l.id === ALL;
          const isOutside = l.id === OUTSIDE;
          return (
            <button
              key={l.id}
              type="button"
              className={`review-layer${on ? " review-layer--on" : ""}${isAll ? " review-layer--all" : ""}`}
              onClick={() => pick(l.id)}
            >
              <span
                className={`review-layer-mark${seen.has(l.id) ? " review-layer-mark--seen" : ""}`}
                style={isOutside && !seen.has(l.id) ? { color: "var(--you)" } : undefined}
              >
                {seen.has(l.id) ? <DsIcon name="check" size={12} /> : isAll ? <DsIcon name="file" size={11} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 text-left">
                {l.id !== ALL && l.id !== OUTSIDE && (
                  <span className="block font-mono text-[11.5px] text-faint">{l.id}</span>
                )}
                <span
                  className={`block truncate text-[13px] font-semibold ${isOutside ? "text-you-ink" : "text-text"}`}
                >
                  {layerName(l)}
                </span>
                <span className="block font-mono text-[11px] text-faint">
                  {tr("{n} arquivo(s)", { n: l.files.length })}
                  {l.files.length > 0 && (
                    <>
                      {" "}
                      · <span className="text-ok">+{l.added}</span> <span className="text-bad">−{l.removed}</span>
                    </>
                  )}
                </span>
              </span>
              {l.findings.some((f) => f.status === "open") && (
                <span className="size-2 shrink-0 rounded-full bg-you" title={tr("Achado aberto")} />
              )}
            </button>
          );
        })}
        <div className="review-layer-keys text-faint">
          <span>
            <Kbd>J</Kbd>
            <Kbd>K</Kbd> {tr("camada")}
          </span>
          <span>
            <Kbd>V</Kbd> {tr("revisada")}
          </span>
        </div>
      </Panel>

      <div className="flex min-w-0 flex-col gap-3">
        {current.id !== ALL && (
          <div className="review-fact-grid">
            <FactCard
              head={tr("O que prova")}
              body={
                current.criteria.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {current.criteria.map((c) => (
                      <RefChip key={c} id={c} />
                    ))}
                  </span>
                ) : (
                  "—"
                )
              }
            />
            <FactCard
              head={tr("Como foi feita")}
              body={
                runs.length
                  ? [
                      tr("{n} execução(ões)", { n: runs.length }),
                      [...new Set(runs.map((a) => a.model).filter(Boolean))].join(", "),
                      money(runs.reduce((n, a) => n + a.cost, 0)),
                      fixes ? tr("{n} correção(ões) pedida(s)", { n: fixes }) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : tr("sem execução registrada")
              }
            />
            <FactCard
              head={tr("Testes")}
              body={
                current.tests.length ? current.tests.map((t) => `${t.id} ${statusLabel(t.status)}`).join(", ") : "—"
              }
            />
          </div>
        )}

        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {current.id !== ALL && current.id !== OUTSIDE ? (
              <RefChip id={current.id} />
            ) : (
              <span className="font-semibold">{layerName(current)}</span>
            )}
            {current.status && (
              <StatusChip tone={current.status === "done" ? "ok" : "neutral"}>{statusLabel(current.status)}</StatusChip>
            )}
            {current.id !== ALL && current.files.length > 0 && (
              <Button
                variant={seen.has(current.id) ? "neutral" : "primary"}
                size={32}
                icon={seen.has(current.id) ? "x" : "check"}
                onClick={() => setSeen(markSeen(card.id, current.id, !seen.has(current.id)))}
              >
                {seen.has(current.id) ? tr("Desmarcar") : tr("Marcar como revisada")}
              </Button>
            )}
            {index < options.length - 1 && (
              <Button variant="neutral" size={32} iconRight="chev" onClick={() => pick(options[index + 1]!.id)}>
                {tr("Próxima")}
              </Button>
            )}
          </div>
          {current.id !== ALL && current.id !== OUTSIDE && current.title && (
            <p className="m-0 text-sm leading-relaxed text-text">
              <RichText inline text={current.title} />
            </p>
          )}
          <p className="m-0 text-xs leading-relaxed text-faint">
            {current.id === OUTSIDE
              ? tr(
                  "Arquivos que mudaram sem estar no plano de nenhuma task: confira se deviam mudar, ou se algo escapou do plano.",
                )
              : current.id === ALL
                ? tr("Todos os arquivos do card de uma vez, como num diff comum.")
                : tr(
                    "Uma task por vez: o critério que ela prova, como os agentes a fizeram e o diff. J/K troca de camada; V marca como revisada.",
                  )}
          </p>
        </header>

        <SegGroup
          tabs
          label={tr("O que ver")}
          value={tab}
          onChange={setTab}
          items={tabItems.map(([k, label, n]) => ({
            k,
            label,
            count: n ?? undefined,
          }))}
        />

        {tab === "changes" &&
          (selected ? (
            <div className="code-review">
              <FileList files={current.files} selected={selected.path} onPick={(p) => pick(current.id, p)} />
              <FileDiff
                key={selected.path}
                pid={pid}
                file={selected}
                theme={codeTheme}
                findings={review.findings.filter((f) => f.file && sameFile(selected.path, f.file))}
              />
            </div>
          ) : (
            <EmptyState
              icon="code"
              title={tr("Esta task ainda não mudou arquivos")}
              text={
                current.status === "done"
                  ? tr("A task foi concluída sem alterar arquivos.")
                  : tr("Os arquivos aparecem aqui quando a implementação desta task começar.")
              }
            />
          ))}
        {tab === "tests" &&
          (current.tests.length ? (
            <TestList tests={current.tests} />
          ) : (
            <EmptyState
              icon="check"
              title={tr("Nenhum teste ligado a esta camada")}
              text={tr("Nenhum teste está ligado a esta task.")}
            />
          ))}
        {tab === "findings" &&
          (current.findings.length || current.issues.length ? (
            <FindingList
              findings={current.findings}
              issues={current.issues}
              onOpen={(f) => pick(current.id, matchLayerFile(current, f.file))}
            />
          ) : (
            <EmptyState
              icon="check"
              title={tr("Sem achados nesta camada")}
              text={tr("O code review não registrou achados aqui.")}
            />
          ))}
        {tab === "commits" &&
          (current.commits.length ? (
            <CommitList commits={current.commits} />
          ) : (
            <EmptyState
              icon="branch"
              title={tr("Nenhum commit cita esta camada")}
              text={tr("Nenhum commit menciona esta task ainda.")}
            />
          ))}
        {tab === "prompt" && current.prompt && (
          <Panel title={current.prompt.title || current.prompt.name} icon="scroll">
            <StatusChip tone="neutral">{statusLabel(current.prompt.status)}</StatusChip>
            <div className="mt-3">
              <RichText text={current.prompt.text.replace(/^---\n[\s\S]*?\n---\n/, "")} />
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

function FactCard({ head, body }: { head: string; body: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2.5">
      <div className="text-[11px] font-semibold tracking-wide text-faint uppercase">{head}</div>
      <div className="mt-1 truncate text-[13px] font-semibold text-text">{body}</div>
    </div>
  );
}
