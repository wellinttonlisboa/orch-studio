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
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { usePrefs } from "../../prefs.ts";
import { byFolder } from "../../../domain/change.ts";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { ALL, CommitList, FindingList, TestList, matchLayerFile, plainTitle, statusLabel } from "./review-shared.tsx";

type Tab = "changes" | "tests" | "findings" | "commits" | "prompt";

export function Guided({
  pid,
  card,
  review,
  layerId,
  file,
  mobile,
}: {
  pid: string;
  card: CardDetail;
  review: CardReview;
  layerId: string | null;
  file: string | null;
  mobile?: boolean;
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
      <EmptyState icon="code" title={t("ui.nothing.to.review.yet")} text={t("ui.the.guided.review.starts.once.the")} />
    );
  }

  const ordered = byFolder(current.files).flatMap((g) => g.files);
  const selected = ordered.find((f) => f.path === file) ?? ordered[0];
  const layerName = (l: Layer) =>
    l.id === ALL ? t("ui.all.files") : l.id === OUTSIDE ? t("ui.outside.the.plan.2") : plainTitle(l.title) || l.id;
  const done = list.filter((l) => seen.has(l.id)).length;
  const runs = current.activities;
  const fixes = runs.filter((a) => a.rework).length;

  const tabItems = (
    [
      ["changes", t("ui.changes"), current.files.length],
      ["tests", t("ui.tests"), current.tests.length],
      ["findings", t("ui.findings"), current.findings.length + current.issues.length],
      ["commits", t("ui.commits"), current.commits.length],
      ...(current.prompt ? [["prompt", t("ui.prompt"), null] as const] : []),
    ] as [Tab, string, number | null][]
  ).filter(([key, , n]) => key === "changes" || n !== 0);

  return (
    <div className="review-guided">
      {mobile ? (
        <Banner
          icon="monitor"
          title={t("ui.files.mobile.commit_on_desktop.title")}
          role="status"
          data-testid="review-mobile-readonly-banner"
        >
          {t("ui.files.mobile.commit_on_desktop.text")}
        </Banner>
      ) : null}
      <Panel
        title={t("ui.layers")}
        icon="layers"
        sub={t("ui.of.reviewed", { done, total: list.length })}
        className="review-guided-layers [&>div:last-child]:p-2"
      >
        <ProgressBar
          pct={list.length ? (done / list.length) * 100 : 0}
          tone="ok"
          label={t("ui.layers.reviewed")}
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
                {seen.has(l.id) ? <DsIcon name="check" size={16} /> : isAll ? <DsIcon name="file" size={16} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 text-left">
                {l.id !== ALL && l.id !== OUTSIDE && <span className="block font-mono text-xs text-faint">{l.id}</span>}
                <span
                  className={`block truncate text-[13px] font-semibold ${isOutside ? "text-you-ink" : "text-text"}`}
                >
                  {layerName(l)}
                </span>
                <span className="block font-mono text-xs text-faint">
                  {t("ui.file.files", { n: l.files.length })}
                  {l.files.length > 0 && (
                    <>
                      {" "}
                      · <span className="text-ok">+{l.added}</span> <span className="text-bad">−{l.removed}</span>
                    </>
                  )}
                </span>
              </span>
              {l.findings.some((f) => f.status === "open") && (
                <span className="size-2 shrink-0 rounded-full bg-you" title={t("ui.open.finding")} />
              )}
            </button>
          );
        })}
        <div className="review-layer-keys text-faint">
          <span>
            <Kbd>J</Kbd>
            <Kbd>K</Kbd> {t("ui.layer")}
          </span>
          <span>
            <Kbd>V</Kbd> {t("ui.reviewed.2")}
          </span>
        </div>
      </Panel>

      <div className="flex min-w-0 flex-col gap-3">
        {current.id !== ALL && (
          <div className="review-fact-grid">
            <FactCard
              head={t("ui.what.it.proves")}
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
              head={t("ui.how.it.was.done")}
              body={
                runs.length
                  ? [
                      t("ui.run.runs", { n: runs.length }),
                      [...new Set(runs.map((a) => a.model).filter(Boolean))].join(", "),
                      money(runs.reduce((n, a) => n + a.cost, 0)),
                      fixes ? t("ui.fix.requested.fixes.requested", { n: fixes }) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : t("ui.no.run.recorded")
              }
            />
            <FactCard
              head={t("ui.tests")}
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
                {seen.has(current.id) ? t("ui.unmark") : t("ui.mark.as.reviewed")}
              </Button>
            )}
            {index < options.length - 1 && (
              <Button variant="neutral" size={32} iconRight="arrow" onClick={() => pick(options[index + 1]!.id)}>
                {t("ui.next")}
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
              ? t("ui.files.that.changed.without.being.in")
              : current.id === ALL
                ? t("ui.every.file.of.the.card.at")
                : t("ui.one.task.at.a.time.the.2")}
          </p>
        </header>

        <SegGroup
          tabs
          label={t("ui.what.to.see")}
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
              title={t("ui.this.task.hasn.t.changed.files")}
              text={
                current.status === "done"
                  ? t("ui.the.task.was.finished.without.changing")
                  : t("ui.files.show.up.here.once.this")
              }
            />
          ))}
        {tab === "tests" &&
          (current.tests.length ? (
            <TestList tests={current.tests} />
          ) : (
            <EmptyState
              icon="check"
              title={t("ui.no.tests.linked.to.this.layer")}
              text={t("ui.no.test.is.linked.to.this")}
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
              title={t("ui.no.findings.in.this.layer")}
              text={t("ui.code.review.recorded.no.findings.here")}
            />
          ))}
        {tab === "commits" &&
          (current.commits.length ? (
            <CommitList commits={current.commits} />
          ) : (
            <EmptyState
              icon="branch"
              title={t("ui.no.commit.mentions.this.layer")}
              text={t("ui.no.commit.mentions.this.task.yet")}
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
      <div className="text-xs font-semibold tracking-wide text-faint uppercase">{head}</div>
      <div className="mt-1 truncate text-[13px] font-semibold text-text">{body}</div>
    </div>
  );
}
