import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import type { CardType, Size } from "../../../domain/card.ts";
import {
  SEVERITY_LABELS,
  suggestCardId,
  sprintEndHint,
  type NewCardSeverity,
  type NewCardSource,
  type TrackerSearchItem,
} from "../../../domain/new-card.ts";
import { openSprints, sprintLabel, type Sprints } from "../../../domain/sprint.ts";
import {
  boardQueryOptions,
  sprintsQueryOptions,
  trackerSearchQueryOptions,
} from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { flexColumnBodyClass } from "../../../shared/ui/ds/scroll-fade-column.tsx";
import { FieldSelect, FieldTextarea } from "../../../shared/ui/ds/form-controls.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { FilterField, type FilterSection } from "../../../shared/ui/ds/filter-field.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { Input } from "../../../shared/ui/primitives/input.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { usePrefs } from "../../prefs.ts";
import { href, navigate } from "../../router/index.ts";
import { newCardFormSchema } from "./new-card-form.ts";

type SubmitPhase = "idle" | "submitting" | "success" | "error";

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function NewCardDialog({
  pid,
  sprint: wanted = null,
  blocked = null,
  onClose,
}: {
  pid: string;
  sprint?: string | null;
  blocked?: string | null;
  onClose: () => void;
}) {
  const studio = useStudio();
  const queryClient = useQueryClient();
  const { startOnCreate: start } = usePrefs();
  const [source, setSource] = useState<NewCardSource>("write");
  const [type, setType] = useState<CardType>("feature");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [size, setSize] = useState<"auto" | Size>("auto");
  const [severity, setSeverity] = useState<NewCardSeverity>("auto");
  const [sprint, setSprint] = useState("");
  const [trackerQuery, setTrackerQuery] = useState("");
  const [trackerScope, setTrackerScope] = useState<"open" | "all">("open");
  const [trackerTokens, setTrackerTokens] = useState<{ id: string; label: string }[]>([]);
  const [selectedTracker, setSelectedTracker] = useState<TrackerSearchItem | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const picker = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);

  const sprintsQ = useQuery(sprintsQueryOptions(studio.api, pid));
  const boardQ = useQuery(boardQueryOptions(studio.api, pid));
  const trackerQ = useQuery(
    trackerSearchQueryOptions(studio.api, pid, trackerQuery.trim(), trackerScope === "open" ? "open" : "all"),
  );

  const sprints = sprintsQ.data;
  const open = useMemo(() => (sprints ? openSprints(sprints) : []), [sprints]);
  useEffect(() => {
    if (!sprints) return;
    const pick = open.find((s) => s.id === wanted)?.id ?? sprints.current ?? open[0]?.id ?? "";
    setSprint(pick);
  }, [sprints, wanted, open]);

  const fileBytes = files.reduce((n, f) => n + f.size, 0);
  const tooBig = fileBytes > 20 * 1024 * 1024;

  const createMutation = useMutation({
    mutationFn: async () => {
      const cardIds = (boardQ.data ?? []).map((c) => c.id);
      const trackerKey = source === "tracker" ? (selectedTracker?.key ?? null) : null;
      const parsed = newCardFormSchema.safeParse({
        source,
        type,
        title,
        sprint,
        trackerKey,
        description,
      });
      if (!parsed.success) {
        const errors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "form");
          errors[key] =
            issue.message.startsWith("ui.") || issue.message.startsWith("overlay.")
              ? t(issue.message as import("../../i18n/index.ts").I18nKey)
              : issue.message;
        }
        setFieldErrors(errors);
        throw new z.ZodError(parsed.error.issues);
      }
      setFieldErrors({});
      if (tooBig) throw new Error(t("ui.attachments.go.over.20.mb"));
      const id = suggestCardId(cardIds, trackerKey);
      const attachments = await Promise.all(files.map(async (f) => ({ name: f.name, data: await toBase64(f) })));
      return studio.api.createCard(pid, {
        id,
        title: title.trim(),
        type,
        start,
        severity: type === "feature" ? undefined : severity,
        size: type === "feature" && size !== "auto" ? size : undefined,
        sprint: sprint || undefined,
        description: description.trim() || undefined,
        attachments: attachments.length ? attachments : undefined,
      });
    },
    onMutate: () => {
      setSubmitError(null);
      setPhase("submitting");
    },
    onSuccess: (created) => {
      if (!created) {
        setPhase("error");
        setSubmitError(t("ui.could.not.create.the.card.the"));
        return;
      }
      setPhase("success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.board(pid) });
      void queryClient.invalidateQueries({ queryKey: ["orch", "sprints"] });
      studio.toast("ok", start ? "ui.created.refinement.started" : "ui.created", undefined, { id: created.id });
      const dest = start ? href.card(pid, created.id) : `${href.home(pid)}?created=${encodeURIComponent(created.id)}`;
      window.setTimeout(() => navigate(dest, true), 400);
    },
    onError: (error) => {
      if (error instanceof z.ZodError) {
        setPhase("idle");
        return;
      }
      setPhase("error");
      setSubmitError(error instanceof Error && error.message ? error.message : t("ui.could.not.create.the.card.the"));
    },
  });

  const frozen = !!blocked || createMutation.isPending || phase === "success";

  const pickTracker = (item: TrackerSearchItem) => {
    setSelectedTracker(item);
    setTitle(item.title);
    if (item.type === "feature" || item.type === "bug" || item.type === "hotfix") setType(item.type);
    setFieldErrors((e) => ({ ...e, trackerKey: "" }));
  };

  const trackerSections: FilterSection[] = [
    {
      id: "scope",
      title: t("ui.state"),
      value: trackerScope,
      options: [
        { k: "open", label: t("ui.open.5") },
        { k: "all", label: t("ui.all") },
      ],
      onChange: (k) => setTrackerScope(k === "all" ? "all" : "open"),
    },
  ];

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((now) => [
      ...now,
      ...Array.from(list).filter((f) => !now.some((n) => n.name === f.name && n.size === f.size)),
    ]);
  };

  const footerHint = start ? t("ui.the.agents.start.the.refinement.as") : t("ui.the.card.is.created.and.waits");
  const tier = useViewportTier();
  const phoneShell = tier === "phone";
  const tabletShell = tier === "tablet";

  const shellTitle = t("ui.new.card");
  const shellSubtitle = t("ui.a.card.goes.from.refinement.to");
  const shellIcon = <DsIcon name="plus" size={20} />;

  const submitLabel = createMutation.isPending
    ? t("ui.creating")
    : start
      ? t("ui.create.and.start")
      : t("ui.create.card");

  const submitButton = (
    <Button
      type="button"
      variant="primary"
      icon={start ? "play" : "plus"}
      data-testid="new-card-submit"
      disabled={frozen || tooBig}
      className={phoneShell ? "mobile-touch min-h-11 w-full shrink-0" : "shrink-0"}
      onClick={() => createMutation.mutate()}
    >
      {submitLabel}
    </Button>
  );

  const cancelButton = (
    <Button
      type="button"
      variant="neutral"
      onClick={onClose}
      disabled={createMutation.isPending}
      className={phoneShell ? "mobile-touch min-h-11 w-full shrink-0" : "shrink-0"}
    >
      {t("ui.cancel")}
    </Button>
  );

  const footerHintEl = (
    <span className="min-w-0 flex-1 text-xs leading-snug text-faint line-clamp-2">{footerHint}</span>
  );

  const footer = phoneShell ? (
    <div className="flex w-full flex-col gap-2">
      {submitButton}
      {cancelButton}
      <span className="text-center text-xs leading-snug text-faint line-clamp-2">{footerHint}</span>
    </div>
  ) : (
    <div className="flex w-full min-w-0 items-center gap-2">
      {footerHintEl}
      <div className="flex shrink-0 items-center gap-2">
        {cancelButton}
        {submitButton}
      </div>
    </div>
  );

  const body = (
    <>
      {blocked && (
        <Banner
          tone="you"
          icon="lock"
          title={t("ui.needs.you")}
          actions={
            <Button
              type="button"
              variant="you"
              icon="sparkle"
              onClick={() =>
                void studio.api.analyzeProject(pid).then(() => studio.toast("ok", t("ui.project.analysis.started")))
              }
            >
              {t("ui.analyze")}
            </Button>
          }
        >
          {blocked}
        </Banner>
      )}

      {(submitError || phase === "error") && submitError && (
        <Banner tone="bad" icon="alert">
          {submitError}
        </Banner>
      )}

      {phase === "success" && (
        <Banner tone="ok" icon="check">
          {t("ui.card.created.opening")}
        </Banner>
      )}

      <div className="new-card-origin-type">
        <DialogField label={t("ui.where.the.card.comes.from")}>
          <SegGroup
            label={t("ui.origin")}
            fill
            disabled={frozen}
            value={source}
            onChange={(v) => {
              setSource(v);
              setSelectedTracker(null);
              setFieldErrors((e) => ({ ...e, trackerKey: "" }));
            }}
            items={[
              { k: "write", label: t("ui.write"), icon: <DsIcon name="edit" size={16} /> },
              { k: "tracker", label: t("ui.from.tracker"), icon: <DsIcon name="search" size={16} /> },
            ]}
          />
        </DialogField>
        <DialogField label={t("ui.type")}>
          <SegGroup
            label={t("ui.type")}
            fill
            disabled={frozen}
            value={type}
            onChange={setType}
            items={[
              { k: "feature", label: "feature", icon: <DsIcon name="sparkle" size={16} /> },
              { k: "bug", label: "bug", icon: <DsIcon name="bug" size={16} /> },
              { k: "hotfix", label: "hotfix", icon: <DsIcon name="bolt" size={16} /> },
            ]}
          />
        </DialogField>
      </div>

      {source === "tracker" ? (
        <div className="flex flex-col gap-3">
          <FilterField
            label={t("ui.fetch.from.tracker")}
            placeholder={t("ui.search.or.filter")}
            value={trackerQuery}
            onValue={setTrackerQuery}
            sections={trackerSections}
            tokens={trackerTokens.map((t) => ({
              id: t.id,
              label: t.label,
              onRemove: () => setTrackerTokens((x) => x.filter((i) => i.id !== t.id)),
            }))}
            onClear={() => {
              setTrackerQuery("");
              setTrackerTokens([]);
            }}
            inputRef={filterRef}
          />
          {fieldErrors.trackerKey && <p className="text-xs text-bad-ink">{fieldErrors.trackerKey}</p>}
          {trackerQ.data?.tracker === "none" && (
            <p className="text-[13px] text-muted">{t("ui.this.project.has.no.tracker.configured")}</p>
          )}
          {trackerQ.isFetching && <p className="text-xs text-faint">{t("ui.searching.2")}</p>}
          {trackerQ.data &&
            trackerQ.data.tracker !== "none" &&
            trackerQuery.trim() &&
            !trackerQ.isFetching &&
            trackerQ.data.items.length === 0 && (
              <p className="text-[13px] text-muted">{t("ui.nothing.found.for", { q: trackerQuery.trim() })}</p>
            )}
          {trackerQ.data && trackerQ.data.items.length > 0 && (
            <div className="new-card-tracker-table">
              <div className="new-card-tracker-head">
                <span>ID</span>
                <span>{t("ui.title")}</span>
                <span className="text-right">{t("ui.type")}</span>
              </div>
              {trackerQ.data.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`new-card-tracker-row ${selectedTracker?.key === item.key ? "is-selected" : ""}`}
                  onClick={() => !frozen && pickTracker(item)}
                >
                  <span className="font-mono text-xs text-faint">{item.key}</span>
                  <span className="truncate text-left">{item.title}</span>
                  <span className="flex justify-end">
                    <TypeChip type={item.type} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <DialogField label={t("ui.title")}>
            <Input
              className="h-9"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((err) => ({ ...err, title: "" }));
              }}
              placeholder={t("ui.what.changes.in.a.few.words")}
              disabled={frozen}
              aria-invalid={!!fieldErrors.title}
            />
            {fieldErrors.title && <p className="text-xs text-bad-ink">{fieldErrors.title}</p>}
          </DialogField>

          <div className="new-card-meta-row">
            {type === "feature" && (
              <DialogField label={t("ui.size")} hint={t("ui.agent.suggests.during.refinement")}>
                <FieldSelect value={size} disabled={frozen} onChange={(e) => setSize(e.target.value as typeof size)}>
                  <option value="auto">{t("ui.let.the.model.choose")}</option>
                  <option value="small">small</option>
                  <option value="medium">medium</option>
                  <option value="large">large</option>
                </FieldSelect>
              </DialogField>
            )}
            <SprintField
              sprints={sprints}
              value={sprint}
              onChange={setSprint}
              disabled={frozen}
              error={fieldErrors.sprint}
            />
            {(type === "bug" || type === "hotfix") && (
              <DialogField label={t("ui.severity")} hint={t("ui.changes.triage.order")}>
                <FieldSelect
                  value={severity}
                  disabled={frozen}
                  onChange={(e) => setSeverity(e.target.value as NewCardSeverity)}
                >
                  {(Object.keys(SEVERITY_LABELS) as NewCardSeverity[]).map((k) => (
                    <option key={k} value={k}>
                      {t(SEVERITY_LABELS[k])}
                    </option>
                  ))}
                </FieldSelect>
              </DialogField>
            )}
          </div>

          <DialogField label={t("ui.context.for.refinement")} hint={t("ui.the.more.the.agent.knows.the")}>
            <FieldTextarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={frozen}
              placeholder={t("ui.explain.the.request.as.you.would")}
            />
          </DialogField>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="neutral"
              icon="plus"
              disabled={frozen}
              onClick={() => picker.current?.click()}
            >
              {t("ui.attach")}
            </Button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {files.map((f) => (
              <span
                key={f.name + f.size}
                className="new-card-attach inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs"
              >
                <span className="max-w-[180px] truncate font-mono">{f.name}</span>
                <span className="text-faint">{(f.size / 1024).toFixed(f.size < 10240 ? 1 : 0)} KB</span>
                <button
                  type="button"
                  className="text-faint hover:text-text"
                  aria-label={t("ui.remove", { name: f.name })}
                  onClick={() => setFiles((now) => now.filter((n) => n !== f))}
                >
                  <DsIcon name="x" size={16} />
                </button>
              </span>
            ))}
            {tooBig && <span className="text-xs text-bad-ink">{t("ui.attachments.go.over.20.mb")}</span>}
          </div>
        </div>
      )}
    </>
  );

  if (phoneShell || tabletShell) {
    return (
      <Sheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={shellTitle}
        subtitle={shellSubtitle}
        icon={shellIcon}
        footer={footer}
        fullScreen={phoneShell}
        className="new-card-dialog-shell"
        scrollFade
        bodyClassName={flexColumnBodyClass}
        footerClassName={tabletShell ? "justify-end" : undefined}
      >
        {body}
      </Sheet>
    );
  }

  return (
    <Dialog
      size={640}
      scrollFade
      shellClassName="new-card-dialog-shell"
      title={shellTitle}
      subtitle={shellSubtitle}
      icon={shellIcon}
      onClose={onClose}
      footer={footer}
      footerClassName="flex-nowrap"
    >
      {body}
    </Dialog>
  );
}

function SprintField({
  sprints,
  value,
  onChange,
  disabled,
  error,
}: {
  sprints: Sprints | undefined;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const open = sprints ? openSprints(sprints) : [];
  const chosen = open.find((s) => s.id === value);
  const hint = chosen ? sprintEndHint(chosen.end) : "";
  if (!sprints) {
    return (
      <DialogField label={t("ui.sprint")}>
        <span className="text-xs text-faint">{t("ui.loading")}</span>
      </DialogField>
    );
  }
  return (
    <DialogField label={t("ui.sprint")} hint={hint || undefined}>
      <FieldSelect value={value} disabled={disabled || !open.length} onChange={(e) => onChange(e.target.value)}>
        {open.map((s) => (
          <option key={s.id} value={s.id}>
            {s.state === "current" ? t("ui.from.today", { name: s.name }) : sprintLabel(s)}
          </option>
        ))}
      </FieldSelect>
      {error && <p className="text-xs text-bad-ink">{error}</p>}
    </DialogField>
  );
}
