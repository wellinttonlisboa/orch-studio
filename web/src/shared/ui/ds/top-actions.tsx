import { useState, type ReactNode } from "react";
import type { Health } from "../../../domain/health.ts";
import { t } from "../../../ui/i18n/index.ts";
import { healthTone, workBlock } from "../../../domain/health.ts";
import type { Profile } from "../../../domain/profile.ts";
import { initials as profileInitials } from "../../../domain/profile.ts";
import { DsIcon } from "../icons/index.ts";
import { Button } from "./button.tsx";
import { IconButton } from "./icon-button.tsx";
import { SegGroup } from "./seg-group.tsx";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuSeparator, MenuTrigger } from "./menu.tsx";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "./popover.tsx";
import { cn } from "../../lib/cn.ts";

export type AppThemeMode = "dark" | "light" | "system";

export type TopActionsProps = {
  profile: Profile | null;
  health?: Health | null;
  busyHealth?: boolean;
  notifications: ReactNode;
  appTheme: AppThemeMode;
  onAppTheme: (mode: AppThemeMode) => void;
  onSettings: () => void;
  onProfile: () => void;
  /** Paired remote devices only; omitted on the local studio session, which has no sign-in to leave. */
  onSignOut?: () => void;
  onCheckHealth?: () => void;
  onOpenHealthDialog?: () => void;
  showDoctor?: boolean;
  className?: string;
};

type DocUi = "ok" | "warn" | "bad";

function mapDoc(health: Health | null | undefined): { ui: DocUi; count: number; title: string; color: string } {
  const tone = healthTone(health);
  if (tone === "bad") {
    const pending = health?.pending.length ?? 0;
    const n = pending > 0 ? pending : workBlock(health) ? 1 : 1;
    return { ui: "bad", count: n, title: t("overlay.doctor.status.pending", { n }), color: "#f87171" };
  }
  if (tone === "warn") {
    const n = health?.checks.filter((c) => !c.ok).length ?? 1;
    return { ui: "warn", count: n, title: t("overlay.doctor.status.warnings", { n }), color: "#f5a524" };
  }
  return { ui: "ok", count: 0, title: t("overlay.doctor.status.allClear"), color: "#4ade80" };
}

function DoctorPopoverBody({
  health,
  onRun,
  onOpenDialog,
  busy,
}: {
  health?: Health | null;
  onRun?: () => void;
  onOpenDialog?: () => void;
  busy?: boolean;
}) {
  const info = mapDoc(health);
  const checks = health?.checks ?? [];
  return (
    <div className="flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col gap-2.5 p-1">
      <div className="flex items-center gap-2 px-1">
        <span className="size-2 rounded-full" style={{ background: info.color }} aria-hidden />
        <span className="flex-1 text-sm font-semibold text-text">Doctor · {info.title}</span>
      </div>
      <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
        {checks.length === 0 ? (
          <p className="px-1 text-xs text-muted">{t("overlay.doctor.notCheckedYet")}</p>
        ) : (
          checks.map((c) => (
            <div key={c.key} className="flex gap-2.5 rounded-[10px] border border-line/50 bg-bg/30 p-2">
              <span
                className="mt-0.5 grid size-[18px] place-items-center rounded-full text-xs"
                style={{
                  background: `${c.ok ? "#4ade80" : c.required ? "#f87171" : "#f5a524"}26`,
                  color: c.ok ? "#86efac" : c.required ? "#fca5a5" : "#f5c46a",
                }}
                aria-hidden
              >
                {c.ok ? "✓" : "!"}
              </span>
              <div className="min-w-0">
                <h4 className="text-[13px] font-semibold text-text">{c.name}</h4>
                <p className="text-xs text-muted">{c.detail}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="flex flex-col gap-2 pt-1">
        {onOpenDialog && (
          <Button variant="ghost" size={32} className="w-full justify-center" onClick={onOpenDialog}>
            {t("overlay.doctor.openDetails")}
          </Button>
        )}
        {onRun && (
          <Button
            variant="primary"
            size={36}
            icon="doc"
            className="w-full justify-center"
            disabled={busy}
            onClick={onRun}
          >
            {t("ui.run.doctor")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function TopActions({
  profile,
  health,
  busyHealth,
  notifications,
  appTheme,
  onAppTheme,
  onSettings,
  onProfile,
  onSignOut,
  onCheckHealth,
  onOpenHealthDialog,
  showDoctor = false,
  className,
}: TopActionsProps) {
  const [docOpen, setDocOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const doc = mapDoc(health);
  const initials = profile ? profileInitials(profile.name, profile.email) : "?";
  const themeSeg: "dark" | "light" | "system" = appTheme;

  return (
    <div
      className={cn("flex items-center gap-1", className)}
      role="group"
      aria-label={t("overlay.top.statusAndAccount")}
    >
      {showDoctor && (
        <PopoverRoot open={docOpen} onOpenChange={setDocOpen}>
          <div className="relative">
            <PopoverTrigger asChild>
              <IconButton icon="doc" label={`Doctor: ${doc.title}`} kbd="G D" open={docOpen} />
            </PopoverTrigger>
            {doc.count > 0 ? (
              <span
                className="pointer-events-none absolute top-0.5 right-0 grid min-w-[15px] place-items-center rounded-lg px-1 text-xs font-bold text-bg"
                style={{ background: doc.color, boxShadow: docOpen ? "0 0 0 2px #f7f8fc" : "0 0 0 2px #0b1020" }}
              >
                {doc.count}
              </span>
            ) : (
              <span
                className="pointer-events-none absolute top-1 right-1.5 size-2 rounded-full"
                style={{
                  background: doc.color,
                  boxShadow: `${docOpen ? "0 0 0 2px #f7f8fc" : "0 0 0 2px #0b1020"}, 0 0 6px 1px ${doc.color}80`,
                }}
                aria-hidden
              />
            )}
          </div>
          <PopoverContent
            align="end"
            className="gap-0 p-3.5"
            role="dialog"
            aria-label={t("overlay.doctor.popoverLabel")}
          >
            <DoctorPopoverBody
              health={health}
              busy={busyHealth}
              onRun={() => {
                onCheckHealth?.();
                setDocOpen(false);
              }}
              onOpenDialog={() => {
                setDocOpen(false);
                onOpenHealthDialog?.();
              }}
            />
          </PopoverContent>
        </PopoverRoot>
      )}
      {notifications}
      <IconButton icon="gear" label={t("overlay.top.settings")} kbd="⌘ ," onClick={onSettings} className="group/gear" />
      <span className="mx-1.5 h-5 w-px bg-line" aria-hidden />
      <MenuRoot open={acctOpen} onOpenChange={setAcctOpen}>
        <MenuTrigger asChild>
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center overflow-hidden rounded-full bg-transparent text-[12.5px] font-semibold text-[#c4b5fd] hover:bg-white/[0.08]"
            aria-label={t("overlay.account.aria")}
          >
            {profile?.avatar ? (
              <img src={profile.avatar} alt="" className="size-full rounded-full object-cover" width={36} height={36} />
            ) : (
              initials
            )}
          </button>
        </MenuTrigger>
        <MenuContent align="end" className="w-[272px]">
          <MenuLabel className="normal-case tracking-normal">
            <div className="flex items-center gap-2.5 py-0.5">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-transparent text-[12px] font-semibold text-[#c4b5fd]">
                {initials}
              </span>
              <span className="min-w-0">
                <b className="block truncate text-[13.5px] font-semibold text-text normal-case">
                  {profile?.name ?? "—"}
                </b>
                <span className="block truncate text-xs font-normal text-faint">{profile?.email ?? ""}</span>
              </span>
            </div>
          </MenuLabel>
          <MenuSeparator />
          <MenuItem
            onSelect={() => {
              setAcctOpen(false);
              onProfile();
            }}
          >
            <DsIcon name="user" size={16} />
            {t("overlay.account.profile")}
          </MenuItem>
          <MenuItem
            onSelect={() => {
              setAcctOpen(false);
              onSettings();
            }}
          >
            <DsIcon name="gear" size={16} />
            {t("overlay.account.settings")}
          </MenuItem>
          <div className="flex h-11 items-center gap-2.5 px-2.5">
            <DsIcon
              name={appTheme === "light" ? "sun" : appTheme === "system" ? "monitor" : "moon"}
              size={16}
              className="text-muted"
            />
            <span className="flex-1 text-[13px] text-text-2">{t("overlay.account.theme")}</span>
            <SegGroup<"dark" | "light" | "system">
              label={t("overlay.account.theme")}
              value={themeSeg}
              onChange={(k) => onAppTheme(k)}
              items={[
                { k: "dark", icon: <DsIcon name="moon" size={16} />, aria: t("overlay.account.theme.dark") },
                { k: "light", icon: <DsIcon name="sun" size={16} />, aria: t("overlay.account.theme.light") },
                { k: "system", icon: <DsIcon name="monitor" size={16} />, aria: t("overlay.account.theme.system") },
              ]}
            />
          </div>
          {onSignOut && (
            <>
              <MenuSeparator />
              <MenuItem
                onSelect={() => {
                  setAcctOpen(false);
                  onSignOut();
                }}
              >
                <DsIcon name="logout" size={16} />
                {t("overlay.account.signOut")}
              </MenuItem>
            </>
          )}
        </MenuContent>
      </MenuRoot>
    </div>
  );
}
