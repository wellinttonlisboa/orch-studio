import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import type { Studio } from "../../../application/studio.ts";
import type { AttentionItem } from "../../../domain/attention.ts";
import { formatAttentionAge } from "../../../domain/attention.ts";
import {
  decisionLabel,
  documentsOf,
  openQuestions,
  pendingDecision,
  PHASE_LABEL,
  type CardDetail,
  type PhaseKey,
  type Screen,
} from "../../../domain/card.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { cardQueryOptions } from "../../../infrastructure/query/options.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip, type CardType } from "../../../shared/ui/ds/type-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { DialogFooterActions } from "../../../shared/ui/ds/dialog.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { Markdown, QuestionCard } from "../../components/common.tsx";
import { useStudio } from "../../context.tsx";
import { locale, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { usePrefs } from "../../prefs.ts";
import { RejectDialog } from "../card/RejectDialog.tsx";

function toneForItem(item: AttentionItem): "you" | "bad" | "agent" {
  if (item.kind === "failure") return "bad";
  if (item.kind === "workflow" || item.kind === "wait") return "agent";
  return "you";
}

function SkeletonBar({ className }: { className?: string }) {
  return <div className={`h-3 animate-pulse rounded-md bg-line-2/80 ${className ?? ""}`} />;
}

function SheetSkeleton() {
  return (
    <div className="flex flex-col gap-3 py-4" role="status" aria-label={t("ui.loading")}>
      <SkeletonBar className="w-full" />
      <SkeletonBar className="w-[85%]" />
      <SkeletonBar className="w-[70%]" />
    </div>
  );
}

export function AttentionDecisionSheet({
  item,
  open,
  onClose,
}: {
  item: AttentionItem | null;
  open: boolean;
  onClose: () => void;
}) {
  const studio = useStudio();
  const queryClient = useQueryClient();
  const { autoContinue: andRun } = usePrefs();
  const busy = studio.store.get().busy;
  const [rejecting, setRejecting] = useState(false);

  const pid = item?.pid ?? "";
  const cardId = item?.card ?? "";
  const enabled = open && !!pid && !!cardId;

  const cardQ = useQuery({ ...cardQueryOptions(studio.api, pid, cardId), enabled });
  const card = cardQ.data;
  const decision = card ? pendingDecision(card) : null;
  const screen: Screen = decision?.screen ?? "specify";

  const approveTargets =
    decision?.kind === "approve" ? decision.targets : decision?.kind === "failing-tests" ? decision.targets : [];
  const screenDocs = decision?.kind === "approve" && card ? documentsOf(card, screen).map((d) => d.name) : [];
  const questions =
    decision?.kind === "approve" && card ? openQuestions(card, [...new Set([...approveTargets, ...screenDocs])]) : [];

  const subtitle = useMemo(() => {
    if (!item) return "";
    const parts = [item.projectName, item.card, formatAttentionAge(item.ageSeconds, locale())].filter(Boolean);
    return parts.join(" · ");
  }, [item]);

  let body: ReactNode;
  if (!item) {
    body = null;
  } else if (!item.card) {
    body = <p className="text-[13px] leading-relaxed text-text-2">{item.ask}</p>;
  } else if (cardQ.isLoading && !card) {
    body = <SheetSkeleton />;
  } else if (cardQ.isError || !card) {
    body = (
      <Banner
        tone="bad"
        icon="alert"
        title={t("ui.attention.sheet.load.error")}
        sub={item.ask}
        actions={
          <Button variant="neutral" onClick={() => navigate(item.href)}>
            {t("ui.open.card")}
          </Button>
        }
      />
    );
  } else {
    const phaseKey = card.phase as PhaseKey;
    const phaseLabel = phaseKey in PHASE_LABEL ? t(PHASE_LABEL[phaseKey]) : card.phase;
    const summaryDoc = documentsOf(card, screen)[0];
    body = (
      <div className="flex flex-col gap-4" data-attention-sheet="">
        <div className="flex flex-wrap items-center gap-2">
          <TypeChip type={card.type as CardType} />
          <span className="font-mono text-[12px] text-faint">{card.id}</span>
          <StatusChip tone={toneForItem(item)}>{phaseLabel}</StatusChip>
        </div>
        <p className="text-[13.5px] font-medium leading-relaxed text-you-ink">{item.ask}</p>
        {summaryDoc?.body ? (
          <LabelBlock title={t("ui.summary")}>
            <Markdown text={summaryDoc.body} />
          </LabelBlock>
        ) : null}
        {questions.map((q) => (
          <QuestionCard
            key={`${q.id}-${q.document}`}
            question={q}
            busy={!!busy}
            onAnswer={(text) =>
              void studio.answer(pid, cardId, q.id, q.document, text).then(() => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.card(pid, cardId) });
              })
            }
          />
        ))}
      </div>
    );
  }

  const footer = buildFooter({
    item,
    card,
    decision,
    approveTargets,
    questions,
    busy,
    andRun,
    onClose,
    onReject: () => setRejecting(true),
    studio,
    queryClient,
    pid,
    cardId,
  });

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(v) => !v && onClose()}
        title={item?.title ?? t("ui.needs.you")}
        subtitle={subtitle}
        icon={<DsIcon name="hand" size={20} className="text-you-ink" />}
        footer={footer}
      >
        {body}
      </Sheet>
      {rejecting && card && decision?.kind === "approve" && approveTargets.length > 0 && (
        <RejectDialog
          pid={pid}
          card={card}
          targets={approveTargets}
          andRun={andRun}
          onClose={() => {
            setRejecting(false);
            void queryClient.invalidateQueries({ queryKey: queryKeys.attention });
            onClose();
          }}
        />
      )}
    </>
  );
}

function LabelBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[12px] font-semibold uppercase tracking-wide text-faint">{title}</span>
      {children}
    </div>
  );
}

function buildFooter(opts: {
  item: AttentionItem | null;
  card: CardDetail | undefined;
  decision: ReturnType<typeof pendingDecision>;
  approveTargets: string[];
  questions: ReturnType<typeof openQuestions>;
  busy: string | null;
  andRun: boolean;
  onClose: () => void;
  onReject: () => void;
  studio: Studio;
  queryClient: ReturnType<typeof useQueryClient>;
  pid: string;
  cardId: string;
}): ReactNode {
  const {
    item,
    card,
    decision,
    approveTargets,
    questions,
    busy,
    andRun,
    onClose,
    onReject,
    studio,
    queryClient,
    pid,
    cardId,
  } = opts;
  if (!item) return null;

  const row = (nodes: ReactNode) => <DialogFooterActions className="w-full">{nodes}</DialogFooterActions>;

  if (!item.card) {
    return row(
      <Button variant="primary" className="min-h-11" onClick={() => navigate(item.href)}>
        {t("ui.open.project")}
      </Button>,
    );
  }

  if (!card || !decision) {
    return row(
      <>
        <Button variant="neutral" className="min-h-11" onClick={() => navigate(href.card(pid, cardId))}>
          {t("ui.open.card")}
        </Button>
        <Button variant="primary" className="min-h-11" onClick={() => navigate(item.href)}>
          {t("ui.attention.open.review")}
        </Button>
      </>,
    );
  }

  if (decision.kind === "blocked" || item.kind === "failure") {
    return row(
      <>
        <Button variant="danger" icon="alert" className="min-h-11" onClick={() => navigate(href.live(pid, cardId))}>
          {t("ui.see.what.happened")}
        </Button>
        <Button variant="neutral" className="min-h-11" onClick={() => navigate(href.card(pid, cardId))}>
          {t("ui.open.card")}
        </Button>
      </>,
    );
  }

  if (decision.kind === "approve" || decision.kind === "failing-tests") {
    return row(
      <>
        <Button variant="danger" icon="undo" className="min-h-11" onClick={onReject}>
          {t("ui.send.back")}
        </Button>
        <Button
          variant="primary"
          className="min-h-11"
          disabled={!!questions.length || !approveTargets.length || busy === "approve"}
          onClick={() =>
            void studio.approve(pid, cardId, approveTargets, andRun).then(() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.attention });
              onClose();
            })
          }
        >
          {decision.kind === "failing-tests"
            ? t("ui.proceed.with.failing.cases")
            : questions.length
              ? t("ui.answer.question.before.approving.answer.questions", { n: questions.length })
              : approveTargets.length > 1
                ? t("ui.approve.2", { n: approveTargets.length })
                : t("ui.approve")}
        </Button>
      </>,
    );
  }

  if (decision.kind === "commit") {
    return row(
      <>
        <Button variant="neutral" className="min-h-11" onClick={() => navigate(href.card(pid, cardId, "implement"))}>
          {t("ui.read.the.diff.before.committing")}
        </Button>
        <Button
          variant="primary"
          className="min-h-11"
          disabled={busy === "commit"}
          onClick={() =>
            void studio
              .commit(pid, cardId, card.commit?.message ?? "", andRun)
              .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.attention }))
              .then(onClose)
          }
        >
          {t("ui.commit")}
        </Button>
      </>,
    );
  }

  return row(
    <>
      <Button variant="neutral" className="min-h-11" onClick={() => navigate(href.card(pid, cardId))}>
        {t("ui.open.card")}
      </Button>
      <Button variant="primary" className="min-h-11" onClick={() => navigate(href.card(pid, cardId, decision.screen))}>
        {t(decisionLabel(decision))}
      </Button>
    </>,
  );
}
