import type { ReactNode } from "react";
import { LEVEL_LABEL, RefChip, RichText } from "../../components/blocks.tsx";
import { CodeLog } from "../../../shared/ui/ds/code-log.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import type { CardReview, Layer, ReviewFinding, ReviewTest } from "../../../domain/review.ts";
import { t, when } from "../../i18n/index.ts";
import { useState } from "react";
import { sameFile } from "../../components/diff.tsx";

export const ALL = "all";

export const STATUS_LABEL: Record<string, import("../../i18n/index.ts").I18nKey> = {
  passed: "ui.passed",
  failed: "ui.failed",
  "not run": "ui.not.run",
  skipped: "ui.skipped",
  open: "ui.open.4",
  fixed: "ui.fixed",
  accepted: "ui.accepted.2",
  done: "ui.done",
  pending: "ui.pending",
  doing: "ui.in.progress",
  approved: "ui.approved",
  draft: "ui.draft",
};

export const statusLabel = (s: string) => t(STATUS_LABEL[s] ?? s);

export const testStatusTone = (status: string): StatusTone => {
  if (status === "passed") return "ok";
  if (status === "failed") return "bad";
  return "neutral";
};

export const findingTone = (status: string): StatusTone => {
  if (status === "open") return "you";
  if (status === "fixed") return "ok";
  return "neutral";
};

export function criterionMark(id: string, statuses: string[]): { marker: ReactNode; tone: StatusTone; label: string } {
  const n = /-(\d+)$/.exec(id)?.[1] ?? "";
  if (!statuses.length) return { marker: n, tone: "bad", label: "sem teste" };
  if (statuses.some((s) => s === "failed"))
    return { marker: <DsIcon name="x" size={10} />, tone: "bad", label: "teste falhando" };
  if (statuses.every((s) => s === "passed"))
    return { marker: <DsIcon name="check" size={11} />, tone: "ok", label: "provado" };
  return { marker: n, tone: "neutral", label: t("ui.tests.not.run") };
}

export function TestRefChip({ id, status }: { id: string; status: string }) {
  const tone = testStatusTone(status || "not run");
  return (
    <span className="inline-flex items-center gap-1.5" title={statusLabel(status || "not run")}>
      <span className="size-1.5 rounded-full" style={{ background: STATUS_TONE[tone].dot }} />
      <RefChip id={id} />
    </span>
  );
}

export function TestList({ tests }: { tests: ReviewTest[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!tests.length) return null;
  return (
    <DataTable className="border-0">
      <DataTableHead
        className="grid-cols-[100px_80px_minmax(0,1fr)_100px_1fr] normal-case"
        columns={[t("ui.test"), t("ui.level"), t("ui.scenario"), t("ui.result"), ""]}
      />
      {tests.map((row) => (
        <TestExpandRow
          key={row.id}
          test={row}
          open={open === row.id}
          onToggle={() => setOpen(open === row.id ? null : row.id)}
        />
      ))}
    </DataTable>
  );
}

function TestExpandRow({ test, open, onToggle }: { test: ReviewTest; open: boolean; onToggle: () => void }) {
  return (
    <div className="border-t border-line first:border-t-0">
      <DataTableRow
        className="grid-cols-[100px_80px_minmax(0,1fr)_100px_24px] min-h-[48px]"
        onClick={test.log ? onToggle : undefined}
      >
        <span className="font-mono text-xs text-faint">{test.id}</span>
        <span className="text-xs text-muted">
          {test.level ? t(LEVEL_LABEL[test.level] ?? test.level.toUpperCase()) : "—"}
        </span>
        <span className="truncate text-[13px] text-text">{test.scenario}</span>
        <StatusChip tone={testStatusTone(test.status)} noBar>
          {statusLabel(test.status)}
        </StatusChip>
        {test.log ? (
          <span className="grid place-items-center text-faint">
            <DsIcon name={open ? "chevdown" : "chev"} size={14} />
          </span>
        ) : (
          <span />
        )}
      </DataTableRow>
      {open && test.log && <CodeLog>{test.log}</CodeLog>}
      {(test.suite || test.ranAt) && (
        <div className="px-4 pb-2 text-[11.5px] text-faint">
          {[test.suite, when(test.ranAt)].filter(Boolean).join(" · ")}
        </div>
      )}
    </div>
  );
}

export function FindingList({
  findings,
  issues,
  onOpen,
}: {
  findings: ReviewFinding[];
  issues: CardReview["issues"];
  onOpen: (f: { file: string; line: number | null }) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {findings.length > 0 && (
        <Panel title={t("ui.findings")} icon="bug" className="[&>div:last-child]:p-0">
          {findings.map((f) => (
            <div
              key={f.id}
              className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-t border-line px-4 py-3 first:border-t-0"
            >
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold">{f.id}</span>
                  {f.severity && <StatusChip tone="neutral">{f.severity}</StatusChip>}
                  <StatusChip tone={findingTone(f.status)}>{statusLabel(f.status)}</StatusChip>
                  {f.step && <RefChip id={f.step} />}
                </div>
                <RichText text={f.text} />
              </div>
              {f.file && (
                <button
                  type="button"
                  className="shrink-0 border-0 bg-transparent font-mono text-xs text-agent hover:underline"
                  onClick={() => onOpen(f)}
                  title={t("ui.view.in.the.guided.review")}
                >
                  {f.file}
                  {f.line ? `:${f.line}` : ""}
                </button>
              )}
            </div>
          ))}
        </Panel>
      )}
      {issues.length > 0 && (
        <Panel title={t("ui.static.analysis")} icon="alert" className="[&>div:last-child]:p-0">
          {issues.map((i, n) => (
            <button
              key={n}
              type="button"
              className="grid w-full min-h-[48px] grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-line bg-transparent px-4 py-2 text-left text-[12.5px] text-text first:border-t-0 hover:bg-white/[0.03]"
              onClick={() => onOpen(i)}
            >
              <StatusChip tone="neutral">{i.severity || i.tool}</StatusChip>
              <span className="font-mono text-[11.5px] text-faint">{i.rule}</span>
              <span className="truncate">{i.message}</span>
              <span className="font-mono text-[11.5px] text-faint whitespace-nowrap">
                {i.file}
                {i.line ? `:${i.line}` : ""}
              </span>
            </button>
          ))}
        </Panel>
      )}
    </div>
  );
}

export function CommitList({ commits }: { commits: CardReview["commits"] }) {
  if (!commits.length) return null;
  return (
    <DataTable>
      <DataTableHead
        className="grid-cols-[72px_minmax(0,1fr)_auto_auto] normal-case"
        columns={[t("ui.hash"), t("ui.message"), t("ui.refs"), t("ui.when")]}
      />
      {commits.map((c) => (
        <DataTableRow key={c.short} className="grid-cols-[72px_minmax(0,1fr)_auto_auto] min-h-[44px]">
          <span className="font-mono text-xs text-faint">{c.short}</span>
          <span className="truncate text-[13px]">{c.subject}</span>
          <span className="flex flex-wrap gap-1">
            {c.steps.map((s) => (
              <RefChip key={s} id={s} />
            ))}
          </span>
          <span className="text-[11.5px] text-faint whitespace-nowrap">
            {[c.author, when(c.date)].filter(Boolean).join(" · ")}
          </span>
        </DataTableRow>
      ))}
    </DataTable>
  );
}

export const plainTitle = (text: string) =>
  text
    .replace(/[`*_]/g, "")
    .split(/(?<=[.:;])\s/)[0]!
    .replace(/[.:;]$/, "");

export const matchLayerFile = (layer: Layer, mention: string) =>
  layer.files.find((f) => mention && sameFile(f.path, mention))?.path;
