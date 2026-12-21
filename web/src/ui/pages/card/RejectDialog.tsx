import { useState } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";

export function RejectDialog({
  pid,
  card,
  targets,
  andRun,
  onClose,
}: {
  pid: string;
  card: CardDetail;
  targets: string[];
  andRun: boolean;
  onClose: () => void;
}) {
  const studio = useStudio();
  const [target, setTarget] = useState(targets[0] ?? "");
  const [reason, setReason] = useState("");
  const send = async () => {
    if (await studio.reject(pid, card.id, target, reason.trim(), andRun)) onClose();
  };
  return (
    <Dialog
      title={t("ui.send.back.with.reason")}
      subtitle={t("ui.the.agent.redoes.the.step.reading")}
      icon={<DsIcon name="undo" size={20} />}
      onClose={onClose}
      footer={
        <DialogFooter>
          <Button type="button" variant="neutral" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            type="button"
            variant="primary"
            size={36}
            icon="undo"
            disabled={!reason.trim() || !target}
            onClick={send}
          >
            {t("ui.send.back")}
          </Button>
        </DialogFooter>
      }
    >
      {targets.length > 1 && (
        <SegGroup
          label={t("ui.what.goes.back")}
          value={target}
          onChange={setTarget}
          items={targets.map((t) => ({ k: t, label: t }))}
        />
      )}
      <textarea
        className="min-h-[84px] w-full resize-y rounded-[10px] border border-line-2 bg-panel px-3 py-2.5 text-sm text-text outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-muted"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
        placeholder={t("ui.what.needs.to.change.with.ids")}
        aria-label={t("ui.reason")}
      />
    </Dialog>
  );
}
