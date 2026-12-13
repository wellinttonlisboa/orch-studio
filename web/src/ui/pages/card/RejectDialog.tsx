import { useState } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog } from "../../../shared/ui/ds/dialog.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";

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
      title={tr("Devolver com motivo")}
      subtitle={tr("O agente refaz a etapa lendo o seu motivo.")}
      icon={<DsIcon name="undo" size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" className="mr-auto" onClick={onClose}>
            {tr("Cancelar")}
          </Button>
          <Button type="button" variant="you" disabled={!reason.trim() || !target} onClick={send}>
            {tr("Devolver")}
          </Button>
        </>
      }
    >
      {targets.length > 1 && (
        <SegGroup
          label={tr("O que volta")}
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
        placeholder={tr("O que precisa mudar, com IDs quando ajudar (CRITERION-2 não cobre período vazio…)")}
        aria-label={tr("Motivo")}
      />
    </Dialog>
  );
}
