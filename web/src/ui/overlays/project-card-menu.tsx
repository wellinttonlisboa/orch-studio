import { useState } from "react";
import { t as tr } from "../i18n/index.ts";
import type { Project } from "../../domain/project.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { IconButton } from "../../shared/ui/ds/icon-button.tsx";
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from "../../shared/ui/ds/menu.tsx";
import { resolveApiError } from "../i18n/resolve-api-message.ts";
import { useStudio } from "../context.tsx";

export function ProjectCardMenu({ project: p }: { project: Project }) {
  const studio = useStudio();
  const [updating, setUpdating] = useState(false);
  const [open, setOpen] = useState(false);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      studio.toast("error", resolveApiError(e));
    }
  };

  const run = (fn: () => Promise<unknown>) => {
    setOpen(false);
    void act(fn);
  };

  return (
    <MenuRoot open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <IconButton icon="more" label={tr("overlay.projectCard.moreActions", { name: p.name })} open={open} size={32} />
      </MenuTrigger>
      <MenuContent align="end" className="min-w-[280px]">
        {p.exists && (
          <MenuItem onSelect={() => run(() => studio.openInEditor(p.id))}>
            <DsIcon name="ext" size={16} />
            {tr("overlay.projectCard.openInEditor")}
          </MenuItem>
        )}
        {p.exists && (
          <MenuItem onSelect={() => run(() => studio.api.revealProject(p.id))}>
            <DsIcon name="eye" size={16} />
            {tr("overlay.projectCard.revealFolder")}
          </MenuItem>
        )}
        {p.initialized && (
          <MenuItem
            disabled={updating}
            onSelect={() => {
              setOpen(false);
              void act(async () => {
                setUpdating(true);
                try {
                  await studio.api.updateProjectFiles(p.id);
                  await studio.loadProjects();
                  studio.toast("ok", "overlay.projectCard.filesUpdated", undefined, {
                    name: p.name,
                  });
                } finally {
                  setUpdating(false);
                }
              });
            }}
          >
            <DsIcon name="refresh" size={16} />
            {updating ? tr("overlay.projectCard.updating") : tr("overlay.projectCard.updateStudioFiles")}
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem danger onSelect={() => run(() => studio.forgetProject(p.id))}>
          <DsIcon name="trash" size={16} className="text-bad-ink" />
          {tr("overlay.projectCard.removeFromList")}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
}
