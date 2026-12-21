import { useMemo, useState } from "react";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { PeopleCombo, type Person } from "../../../shared/ui/ds/people-combo.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";

export function ReassignOwnerDialog({
  pid,
  cardId,
  summary,
  onClose,
}: {
  pid: string;
  cardId: string;
  summary: ProjectSummary | undefined;
  onClose: () => void;
}) {
  const studio = useStudio();
  const people: Person[] = useMemo(() => {
    const map = new Map<string, Person>();
    for (const d of summary?.developers ?? []) {
      const id = d.user.toLowerCase();
      map.set(id, { id, name: d.name || d.user });
    }
    return [...map.values()];
  }, [summary?.developers]);

  const [owner, setOwner] = useState<string[]>(people[0] ? [people[0].id] : []);
  const [reason, setReason] = useState("");
  const email = owner[0] ?? "";

  const send = async () => {
    if (!email) return;
    if (await studio.reassignOwner(pid, cardId, email, reason.trim())) onClose();
  };

  return (
    <Dialog
      title={t("ui.reassign.owner")}
      subtitle={t("ui.the.new.owner.will.see.the")}
      icon={<DsIcon name="user" size={20} />}
      onClose={onClose}
      footer={
        <DialogFooter>
          <Button type="button" variant="neutral" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button type="button" variant="primary" size={36} disabled={!email} onClick={send}>
            {t("ui.save")}
          </Button>
        </DialogFooter>
      }
    >
      <PeopleCombo
        id="reassign-owner"
        title={t("ui.new.owner")}
        people={people}
        selected={owner}
        onChange={(ids) => setOwner(ids.slice(-1))}
      />
      <DialogField label={t("ui.reason")} hint={t("ui.optional.saved.in.the.card.history")}>
        <textarea
          className="min-h-[72px] w-full resize-y rounded-[10px] border border-line-2 bg-panel px-3 py-2.5 text-sm text-text outline-none"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("ui.sprint.transfer.time.off")}
        />
      </DialogField>
    </Dialog>
  );
}
