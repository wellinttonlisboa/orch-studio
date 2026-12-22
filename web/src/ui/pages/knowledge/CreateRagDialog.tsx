import { useMemo, useState, type ReactNode } from "react";
import type { RagScaffoldResult } from "../../../domain/rag.ts";
import type { McpServer } from "../../../domain/mcp.ts";
import type { Project } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { cardClassName } from "../../../shared/ui/ds/surface.tsx";
import { Dialog, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { FieldSelect } from "../../../shared/ui/ds/form-controls.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { Toggle } from "../../../shared/ui/ds/toggle.tsx";
import { t, type I18nKey } from "../../i18n/index.ts";
import { useStudio, useStudioState } from "../../context.tsx";

const SOURCE_OPTIONS = [
  "folder",
  "internal-adrs",
  "internal-rules",
  "internal-memories",
  "internal-docs",
  "internal-cards",
  "mcp",
] as const;

const STEPS = ["create", "sources", "ingest", "expose", "delivery"] as const;
type Step = (typeof STEPS)[number];

export type CreateRagForm = {
  lang: "python" | "java";
  engine: "plain" | "framework";
  embeddings: "voyage" | "openai" | "ollama";
  target: string;
  reranker: boolean;
  sources: string[];
  exposeMcp: boolean;
  tokenEnv: string;
  createCard: boolean;
};

export const defaultCreateRagForm = (): CreateRagForm => ({
  lang: "python",
  engine: "plain",
  embeddings: "voyage",
  target: "rag-service",
  reranker: false,
  sources: ["folder"],
  exposeMcp: true,
  tokenEnv: "RAG_MCP_BEARER_TOKEN",
  createCard: false,
});

function engineFrameworkLabel(lang: CreateRagForm["lang"]): string {
  return lang === "python" ? t("rag.create.engine.framework.llamaindex") : t("rag.create.engine.framework.springai");
}

function sourceLabel(id: string): string {
  return t(`rag.create.sources.${id}` as I18nKey);
}

function formLangLabel(lang: CreateRagForm["lang"]): string {
  return lang === "python" ? t("rag.create.lang.python") : t("rag.create.lang.java");
}

function formEngineLabel(form: CreateRagForm): string {
  return form.engine === "plain" ? t("rag.create.engine.plain") : engineFrameworkLabel(form.lang);
}

function formEmbeddingsLabel(id: CreateRagForm["embeddings"]): string {
  return t(`rag.create.embeddings.${id}` as I18nKey);
}

function StepProgressBar({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  const total = STEPS.length;
  const stepKey = STEPS[step] as Step;
  const nextKey = step < total - 1 ? STEPS[step + 1] : null;
  return (
    <header className="flex flex-col gap-2.5" data-testid="create-rag-step-progress">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 text-xs font-semibold text-accent">
            {t("rag.create.progress.stepOf", { current: step + 1, total })}
          </p>
          <h3 className="m-0 text-[15px] font-semibold text-text">{t(`rag.create.step.${stepKey}`)}</h3>
        </div>
        <p className="m-0 max-w-[48%] text-right text-xs text-muted">
          {nextKey
            ? t("rag.create.progress.next", { title: t(`rag.create.step.${nextKey}`) })
            : t("rag.create.progress.final")}
        </p>
      </div>
      <ol className="m-0 grid list-none grid-cols-5 gap-1.5 p-0" aria-label={t("rag.create.progress.aria")}>
        {STEPS.map((key, i) => {
          const done = i < step;
          const active = i === step;
          const canJump = done;
          return (
            <li key={key}>
              <button
                type="button"
                disabled={!canJump}
                title={t(`rag.create.step.${key}`)}
                aria-current={active ? "step" : undefined}
                className={`h-1 w-full rounded-full border-0 p-0 transition-colors ${
                  active
                    ? "bg-accent"
                    : done
                      ? "bg-accent-soft cursor-pointer hover:bg-accent/60"
                      : "cursor-default bg-raised"
                }`}
                onClick={() => canJump && onJump(i)}
              />
            </li>
          );
        })}
      </ol>
    </header>
  );
}

function SnippetPreview({ snippets }: { snippets: Record<string, unknown> }) {
  const stdio = JSON.stringify(snippets.claudeCodeStdio ?? {}, null, 2);
  return (
    <pre
      className="m-0 max-h-40 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] text-text"
      data-testid="create-rag-mcp-snippet"
    >
      {stdio}
    </pre>
  );
}

export type CreateRagTarget =
  | { variant: "project"; pid: string }
  | {
      variant: "global";
      parentPath: string;
      registerProject?: boolean;
      onRegistered?: (project: Project) => void;
    };

export function CreateRagDialog({
  target,
  mcpServers = [],
  onClose,
  embedded = false,
  pinFooter = false,
}: {
  target: CreateRagTarget;
  mcpServers?: McpServer[];
  onClose: () => void;
  embedded?: boolean;
  /** When embedded, keep wizard actions visible while the step body scrolls. */
  pinFooter?: boolean;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<CreateRagForm>(defaultCreateRagForm);
  const [result, setResult] = useState<RagScaffoldResult | null>(null);

  const snippetsPreview = useMemo(() => {
    if (!form.exposeMcp)
      return { claudeCodeStdio: {}, claudeDesktopStdio: {}, claudeCodeHttp: {}, claudeDesktopHttp: {} };
    const serverName = form.target.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "rag-deliverable";
    const tokenRef = `\${${form.tokenEnv}}`;
    const cwd = form.target;
    const stdio =
      form.lang === "python"
        ? { command: "python", args: ["mcp/run.py"], cwd, env: { [form.tokenEnv]: tokenRef } }
        : {
            command: "mvn",
            args: ["-q", "exec:java", "-Dexec.mainClass=com.ragservice.mcp.McpMain"],
            cwd,
            env: { [form.tokenEnv]: tokenRef },
          };
    return { claudeCodeStdio: { mcpServers: { [serverName]: stdio } } };
  }, [form]);

  const toggleSource = (id: string) => {
    setForm((f) => {
      const on = f.sources.includes(id);
      const sources = on ? f.sources.filter((s) => s !== id) : [...f.sources, id];
      return { ...f, sources: sources.length ? sources : ["folder"] };
    });
  };

  const includeMcpFromProject = () => {
    if (!mcpServers.some((s) => s.status === "ok")) return;
    toggleSource("mcp");
  };

  const submit = () => {
    const body = {
      target: form.target.trim() || "rag-service",
      lang: form.lang,
      engine: form.engine,
      embeddings: form.embeddings,
      sources: form.sources,
      exposeMcp: form.exposeMcp,
      reranker: form.reranker,
      createCard: target.variant === "project" ? form.createCard : false,
    };
    const run =
      target.variant === "project"
        ? studio.ragScaffold(target.pid, body)
        : studio.ragScaffoldGlobal({
            ...body,
            parentPath: target.parentPath,
            registerProject: target.registerProject ?? true,
          });
    void run.then((data) => {
      if (data) {
        setResult(data);
        setStep(4);
        if (target.variant === "global" && data.project && target.onRegistered) {
          target.onRegistered(data.project as unknown as Project);
        }
      }
    });
  };

  const stepKey = STEPS[step] as Step;

  const footer = (
    <DialogFooter>
      <Button variant="ghost" onClick={onClose}>
        {t("ui.cancel")}
      </Button>
      {step > 0 ? (
        <Button variant="neutral" onClick={() => setStep((s) => Math.max(0, s - 1))}>
          {t("rag.create.back")}
        </Button>
      ) : null}
      {step < STEPS.length - 1 ? (
        <Button
          variant="primary"
          data-testid="create-rag-next"
          onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
        >
          {t("rag.create.next")}
        </Button>
      ) : (
        <Button variant="primary" disabled={!!busy || !!result} data-testid="create-rag-generate" onClick={submit}>
          {t("rag.create.generate")}
        </Button>
      )}
    </DialogFooter>
  );

  const stepBody = (
    <>
      <StepProgressBar step={step} onJump={setStep} />
      {stepKey === "create" ? (
        <section className="grid gap-3 sm:grid-cols-2" data-testid="create-rag-step-create">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.create.lang")}</span>
            <FieldSelect
              value={form.lang}
              onChange={(e) => setForm((f) => ({ ...f, lang: e.target.value as CreateRagForm["lang"] }))}
            >
              <option value="python">{t("rag.create.lang.python")}</option>
              <option value="java">{t("rag.create.lang.java")}</option>
            </FieldSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.create.engine")}</span>
            <FieldSelect
              value={form.engine}
              onChange={(e) => setForm((f) => ({ ...f, engine: e.target.value as CreateRagForm["engine"] }))}
            >
              <option value="plain">{t("rag.create.engine.plain")}</option>
              <option value="framework">{engineFrameworkLabel(form.lang)}</option>
            </FieldSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.create.embeddings")}</span>
            <FieldSelect
              value={form.embeddings}
              onChange={(e) => setForm((f) => ({ ...f, embeddings: e.target.value as CreateRagForm["embeddings"] }))}
            >
              <option value="voyage">{t("rag.create.embeddings.voyage")}</option>
              <option value="openai">{t("rag.create.embeddings.openai")}</option>
              <option value="ollama">{t("rag.create.embeddings.ollama")}</option>
            </FieldSelect>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-muted">{t("rag.create.target")}</span>
            <input
              className={inputClassName()}
              value={form.target}
              onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))}
            />
          </label>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Toggle
              checked={form.reranker}
              onCheckedChange={(on) => setForm((f) => ({ ...f, reranker: on }))}
              label={t("rag.create.reranker")}
            />
            <span className="text-[13px] text-text">{t("rag.create.reranker")}</span>
          </div>
        </section>
      ) : null}

      {stepKey === "sources" ? (
        <section data-testid="create-rag-step-sources">
          <p className="m-0 text-[13px] text-muted">{t("rag.create.sources.hint")}</p>
          <ul className="m-0 mt-3 list-none space-y-2 p-0">
            {SOURCE_OPTIONS.map((id) => (
              <li key={id} className="list-none">
                <label className="flex items-center gap-2 text-[13px] text-text">
                  <input type="checkbox" checked={form.sources.includes(id)} onChange={() => toggleSource(id)} />
                  <span>{t(`rag.create.sources.${id}`)}</span>
                </label>
              </li>
            ))}
          </ul>
          <Button
            variant="neutral"
            size={32}
            className="mt-3"
            disabled={!mcpServers.length}
            onClick={includeMcpFromProject}
          >
            {t("rag.create.sources.includeMcp")}
          </Button>
        </section>
      ) : null}

      {stepKey === "ingest" ? (
        <section className={cardClassName({ pad: true })} data-testid="create-rag-step-ingest">
          <p className="m-0 text-[13px] text-text">{t("rag.create.ingest.summary")}</p>
          <ul className="mt-2 list-disc pl-5 text-[13px] text-muted">
            <li>{t("rag.create.ingest.hash")}</li>
            <li>{t("rag.create.ingest.sensitive")}</li>
            <li>{t("rag.create.ingest.ignore")}</li>
          </ul>
          <p className="mt-3 text-xs text-faint">
            {t("rag.create.ingest.selected", { sources: form.sources.map(sourceLabel).join(", ") })}
          </p>
        </section>
      ) : null}

      {stepKey === "expose" ? (
        <section data-testid="create-rag-step-expose">
          <span className="flex items-center gap-2">
            <Toggle
              checked={form.exposeMcp}
              onCheckedChange={(on) => setForm((f) => ({ ...f, exposeMcp: on }))}
              label={t("rag.create.expose.enable")}
            />
            <span className="text-[13px] text-text">{t("rag.create.expose.enable")}</span>
          </span>
          {form.exposeMcp ? (
            <>
              <label className="mt-3 flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">{t("rag.create.expose.tokenEnv")}</span>
                <input
                  className={inputClassName()}
                  value={form.tokenEnv}
                  onChange={(e) => setForm((f) => ({ ...f, tokenEnv: e.target.value }))}
                />
              </label>
              <p className="mt-2 text-xs text-muted">{t("rag.create.expose.preview")}</p>
              <SnippetPreview snippets={snippetsPreview} />
            </>
          ) : null}
        </section>
      ) : null}

      {stepKey === "delivery" ? (
        <section data-testid="create-rag-step-delivery">
          <p className="m-0 text-[13px] text-muted">{t("rag.create.delivery.summary")}</p>
          <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-faint">{t("rag.create.lang")}</dt>
              <dd className="font-semibold text-text">{formLangLabel(form.lang)}</dd>
            </div>
            <div>
              <dt className="text-faint">{t("rag.create.engine")}</dt>
              <dd className="font-semibold text-text">{formEngineLabel(form)}</dd>
            </div>
            <div>
              <dt className="text-faint">{t("rag.create.embeddings")}</dt>
              <dd className="font-semibold text-text">{formEmbeddingsLabel(form.embeddings)}</dd>
            </div>
            <div>
              <dt className="text-faint">{t("rag.create.target")}</dt>
              <dd className="font-mono text-text">{form.target}</dd>
            </div>
          </dl>
          {result ? (
            <div className="mt-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone={result.doctor.ok ? "ok" : "bad"}>
                  {result.doctor.ok ? t("rag.doctor.ok") : t("rag.doctor.issue")}
                </StatusChip>
                <span className="text-[13px] text-muted">
                  {t("rag.create.delivery.generated", { count: result.files.length })}
                </span>
              </div>
              <pre className="m-0 max-h-36 overflow-auto rounded-lg border border-line bg-canvas p-2 font-mono text-[10px] text-faint">
                {result.files.slice(0, 40).join("\n")}
                {result.files.length > 40 ? `\n… +${result.files.length - 40}` : ""}
              </pre>
              {result.cardId ? (
                <p className="text-xs text-you-ink">{t("rag.create.delivery.card", { id: result.cardId })}</p>
              ) : null}
            </div>
          ) : null}
          {target.variant === "project" ? (
            <label className="mt-3 flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.createCard}
                onChange={(e) => setForm((f) => ({ ...f, createCard: e.target.checked }))}
              />
              <span className="text-[13px] text-text">{t("rag.create.delivery.createCard")}</span>
            </label>
          ) : null}
        </section>
      ) : null}
    </>
  );

  const inner =
    embedded && pinFooter ? (
      <div className="flex min-h-0 flex-1 flex-col gap-0" data-testid="create-rag-embedded-pinned">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">{stepBody}</div>
        <div className="shrink-0 border-t border-line bg-panel pt-3">{footer}</div>
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        {stepBody}
        {footer}
      </div>
    );

  if (embedded) return inner;
  return (
    <Dialog title={t("rag.create.title")} onClose={onClose} wide>
      {inner as ReactNode}
    </Dialog>
  );
}
