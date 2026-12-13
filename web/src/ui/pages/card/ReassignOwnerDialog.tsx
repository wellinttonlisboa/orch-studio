import { useMemo, useState } from "react";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { PeopleCombo, type Person } from "../../../shared/ui/ds/people-combo.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";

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
      title={tr("Reatribuir dono")}
      subtitle={tr("O novo dono passa a ver o card em Meus cards e nas notificações.")}
      icon={<DsIcon name="user" size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" className="mr-auto" onClick={onClose}>
            {tr("Cancelar")}
          </Button>
          <Button type="button" variant="primary" disabled={!email} onClick={send}>
            {tr("Salvar")}
          </Button>
        </>
      }
    >
      <PeopleCombo
        id="reassign-owner"
        title={tr("Novo dono")}
        people={people}
        selected={owner}
        onChange={(ids) => setOwner(ids.slice(-1))}
      />
      <DialogField label={tr("Motivo")} hint={tr("Opcional; fica no histórico do card.")}>
        <textarea
          className="min-h-[72px] w-full resize-y rounded-[10px] border border-line-2 bg-panel px-3 py-2.5 text-sm text-text outline-none"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={tr("Transferência de sprint, férias…")}
        />
      </DialogField>
    </Dialog>
  );
}
