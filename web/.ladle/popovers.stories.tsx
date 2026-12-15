import type { Story } from "@ladle/react";
import { useState } from "react";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuSeparator, MenuTrigger } from "../src/shared/ui/ds/menu.tsx";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "../src/shared/ui/ds/popover.tsx";
import { Dialog } from "../src/shared/ui/ds/dialog.tsx";
import { Button } from "../src/shared/ui/ds/button.tsx";
import { DsIcon } from "../src/shared/ui/icons/index.ts";
import { Toast } from "../src/shared/ui/ds/toast.tsx";
import { setLang, t } from "../src/ui/i18n/index.ts";

setLang("en");

export const MenuNovo: Story = () => (
  <div className="flex min-h-[520px] items-start bg-bg p-10 color-scheme-dark">
    <MenuRoot defaultOpen>
      <MenuTrigger asChild>
        <Button variant="primary" icon="plus">
          {t("overlay.new.label")}
        </Button>
      </MenuTrigger>
      <MenuContent className="w-[340px]">
        <MenuLabel>{t("overlay.new.label")}</MenuLabel>
        <MenuItem className="min-h-[54px] items-start bg-raised py-2">
          <span className="grid size-8 place-items-center rounded-[9px] bg-raised">
            <DsIcon name="card" size={16} />
          </span>
          <span>
            <b className="block text-[13.5px]">{t("overlay.new.card.title")}</b>
            <span className="text-xs text-faint">{t("overlay.new.card.subtitle")}</span>
          </span>
        </MenuItem>
        <MenuItem className="min-h-[54px] items-start py-2">
          <span className="grid size-8 place-items-center rounded-[9px] bg-raised">
            <DsIcon name="chat" size={16} />
          </span>
          <span>
            <b className="block text-[13.5px]">{t("overlay.new.session.title")}</b>
            <span className="text-xs text-faint">{t("overlay.new.session.subtitle")}</span>
          </span>
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  </div>
);

export const MenuProjeto: Story = () => (
  <div className="flex min-h-[520px] bg-bg p-10 color-scheme-dark">
    <MenuRoot defaultOpen>
      <MenuTrigger asChild>
        <Button variant="neutral" icon="folder">
          orch-demo
        </Button>
      </MenuTrigger>
      <MenuContent className="w-[340px]">
        <MenuLabel>{t("overlay.project.openList")}</MenuLabel>
        <MenuItem size="lg" className="grid grid-cols-[18px_1fr_auto] gap-2">
          <DsIcon name="check" size={16} className="text-ok-ink" />
          <span>
            <b className="block">orch-demo</b>
            <span className="font-mono text-[11.5px] text-faint">~/code/orch-demo</span>
          </span>
          <span className="font-mono text-[11.5px] text-muted">
            <DsIcon name="branch" size={16} /> main
          </span>
        </MenuItem>
        <MenuSeparator />
        <MenuItem>
          <DsIcon name="folder" size={16} />
          {t("overlay.project.viewAll")}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  </div>
);

export const PopoverAtualizacao: Story = () => (
  <div className="flex min-h-[520px] items-end bg-bg p-10 color-scheme-dark">
    <PopoverRoot defaultOpen>
      <PopoverTrigger asChild>
        <Button variant="ghost" icon="update">
          {t("overlay.update.railLabel")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-[368px] gap-3 p-4"
        role="dialog"
        aria-label={t("overlay.update.railLabel")}
      >
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-line-2 bg-raised">
            <DsIcon name="update" size={20} />
          </span>
          <h4 className="text-sm font-semibold">{t("overlay.update.newVersion", { v: "2.13.0" })}</h4>
        </div>
        <p className="text-xs text-faint">{t("overlay.update.versionTo", { from: "2.12.0", to: "2.13.0" })}</p>
        <div className="flex gap-2">
          <Button variant="neutral" size={36} icon="refresh">
            {t("overlay.update.checkNow")}
          </Button>
          <Button variant="primary" size={36} icon="update">
            {t("overlay.update.upgradeTo", { v: "2.13.0" })}
          </Button>
        </div>
      </PopoverContent>
    </PopoverRoot>
  </div>
);

export const DialogDetalhes: Story = () => {
  const [open, setOpen] = useState(true);
  if (!open) return <Button onClick={() => setOpen(true)}>Reopen</Button>;
  return (
    <Dialog
      title="Pix payment"
      subtitle="#33"
      onClose={() => setOpen(false)}
      footer={
        <>
          <Button variant="neutral" icon="copy">
            Copy branch
          </Button>
          <Button variant="neutral" icon="ext">
            Open in editor
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">Card details popover (short sample for screenshot).</p>
    </Dialog>
  );
};

export const MenuConta: Story = () => (
  <div className="flex min-h-[520px] justify-end bg-bg p-10 color-scheme-dark">
    <MenuRoot defaultOpen>
      <MenuTrigger asChild>
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full border border-white/90 bg-transparent font-semibold text-[#c4b5fd]"
          aria-label={t("overlay.account.aria")}
        >
          WL
        </button>
      </MenuTrigger>
      <MenuContent className="w-[260px]" align="end">
        <MenuLabel>{t("overlay.account.aria")}</MenuLabel>
        <MenuItem>
          <DsIcon name="user" size={16} />
          {t("overlay.account.profile")}
        </MenuItem>
        <MenuItem>
          <DsIcon name="settings" size={16} />
          {t("overlay.account.settings")}
        </MenuItem>
        <MenuSeparator />
        <MenuItem>
          <DsIcon name="moon" size={16} />
          {t("overlay.account.theme.dark")}
        </MenuItem>
        <MenuItem>
          <DsIcon name="sun" size={16} />
          {t("overlay.account.theme.light")}
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger>
          <DsIcon name="logout" size={16} />
          {t("overlay.account.signOut")}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  </div>
);

export const DialogConfirmar: Story = () => {
  const [open, setOpen] = useState(true);
  if (!open) return <Button onClick={() => setOpen(true)}>Reopen</Button>;
  return (
    <Dialog
      title="Close terminal?"
      subtitle="The command is still running."
      onClose={() => setOpen(false)}
      footer={
        <>
          <Button variant="neutral" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="neutral" icon="stop" className="text-error">
            Close anyway
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">Closing will stop the background process.</p>
    </Dialog>
  );
};

export const ToastAviso: Story = () => (
  <div className="flex min-h-[320px] items-end justify-end bg-bg p-6 color-scheme-dark">
    <Toast text="Sprint 2 removed" />
  </div>
);
