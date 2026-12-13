import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Health } from "../../../domain/health.ts";
import { healthTone } from "../../../domain/health.ts";
import type { Profile } from "../../../domain/profile.ts";
import { initials as profileInitials } from "../../../domain/profile.ts";
import { DsIcon } from "../icons/index.ts";
import { Button } from "./button.tsx";
import { IconButton } from "./icon-button.tsx";
import { SegGroup } from "./seg-group.tsx";
import { Kbd } from "./kbd.tsx";
import { cn } from "../../lib/cn.ts";

export type AppThemeMode = "dark" | "light" | "system";

export type TopActionsProps = {
  profile: Profile | null;
  version: string;
  health?: Health | null;
  busyHealth?: boolean;
  notifications: ReactNode;
  appTheme: AppThemeMode;
  onAppTheme: (mode: AppThemeMode) => void;
  onSettings: () => void;
  onProfile: () => void;
  onCheckHealth?: () => void;
  onOpenHealthDialog?: () => void;
  showDoctor?: boolean;
  className?: string;
};

type DocUi = "ok" | "warn" | "bad";

function mapDoc(health: Health | null | undefined): { ui: DocUi; count: number; title: string; color: string } {
  const tone = healthTone(health);
  if (tone === "bad") {
    const n = health?.pending.length ?? 1;
    return { ui: "bad", count: n, title: `${n} pendência(s)`, color: "#f87171" };
  }
  if (tone === "warn") {
    const n = health?.checks.filter((c) => !c.ok).length ?? 1;
    return { ui: "warn", count: n, title: `${n} aviso(s)`, color: "#f5a524" };
  }
  return { ui: "ok", count: 0, title: "Tudo em dia", color: "#4ade80" };
}

function DoctorPopover({
  health,
  open,
  onClose,
  onRun,
  onOpenDialog,
  busy,
}: {
  health?: Health | null;
  open: boolean;
  onClose: () => void;
  onRun?: () => void;
  onOpenDialog?: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const info = mapDoc(health);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onClose]);

  if (!open) return null;
  const checks = health?.checks ?? [];
  return (
    <div
      ref={ref}
      className="absolute top-[calc(100%+8px)] right-0 z-50 flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col gap-2.5 rounded-2xl border border-line bg-[#161c36] p-3.5 text-text-2 shadow-[0_18px_48px_-16px_#000000b3]"
      role="dialog"
      aria-label="Saúde do projeto (Doctor)"
    >
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: info.color }} aria-hidden />
        <span className="flex-1 text-sm font-semibold text-text">Doctor · {info.title}</span>
        <IconButton icon="x" label="Fechar o Doctor" size={32} onClick={onClose} />
      </div>
      <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
        {checks.length === 0 ? (
          <p className="text-xs text-muted">Ainda não verificado nesta sessão.</p>
        ) : (
          checks.map((c) => (
            <div key={c.key} className="flex gap-2.5 rounded-[10px] border border-line/50 bg-bg/30 p-2">
              <span
                className="mt-0.5 grid size-[18px] place-items-center rounded-full text-[10px]"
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
            Abrir detalhes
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
            Rodar Doctor
          </Button>
        )}
      </div>
    </div>
  );
}

export function TopActions({
  profile,
  version,
  health,
  busyHealth,
  notifications,
  appTheme,
  onAppTheme,
  onSettings,
  onProfile,
  onCheckHealth,
  onOpenHealthDialog,
  showDoctor = false,
  className,
}: TopActionsProps) {
  const [docOpen, setDocOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const acctRef = useRef<HTMLDivElement>(null);
  const doc = mapDoc(health);

  useEffect(() => {
    if (!acctOpen) return;
    const onDown = (e: MouseEvent) => {
      if (acctRef.current && !acctRef.current.contains(e.target as Node)) setAcctOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setAcctOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [acctOpen]);

  const initials = profile ? profileInitials(profile.name, profile.email) : "?";

  const themeSeg = appTheme === "light" ? "claro" : appTheme === "system" ? "sistema" : "escuro";

  return (
    <div className={cn("flex items-center gap-1", className)} role="group" aria-label="Status e conta">
      {showDoctor && (
        <div className="relative">
          <IconButton
            icon="doc"
            label={`Doctor: ${doc.title}`}
            kbd="G D"
            open={docOpen}
            onClick={() => setDocOpen((v) => !v)}
          />
          {doc.count > 0 ? (
            <span
              className="pointer-events-none absolute top-0.5 right-0 grid min-w-[15px] place-items-center rounded-lg px-1 text-[9.5px] font-bold text-bg"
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
          <DoctorPopover
            health={health}
            open={docOpen}
            busy={busyHealth}
            onClose={() => setDocOpen(false)}
            onRun={() => {
              onCheckHealth?.();
              setDocOpen(false);
            }}
            onOpenDialog={() => {
              setDocOpen(false);
              onOpenHealthDialog?.();
            }}
          />
        </div>
      )}
      {notifications}
      <IconButton icon="gear" label="Configurações" kbd="⌘ ," onClick={onSettings} className="group/gear" />
      <span className="mx-1.5 h-5 w-px bg-line" aria-hidden />
      <div className="relative" ref={acctRef}>
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-full border-[1.5px] border-text text-[12.5px] font-semibold text-[#c4b5fd] hover:bg-white/[0.08]"
          aria-label="Conta"
          aria-haspopup="menu"
          aria-expanded={acctOpen}
          onClick={() => setAcctOpen((v) => !v)}
        >
          {profile?.avatar ? (
            <img src={profile.avatar} alt="" className="size-8 rounded-full object-cover" width={32} height={32} />
          ) : (
            initials
          )}
        </button>
        {acctOpen && (
          <div
            className="absolute top-[calc(100%+8px)] right-0 z-50 w-[272px] rounded-2xl border border-line bg-[#161c36] p-2 shadow-[0_18px_48px_-16px_#000000b3]"
            role="menu"
            aria-label="Conta"
          >
            <div className="flex items-center gap-2.5 px-2 py-1.5 pb-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-full border-[1.5px] border-text text-[12px] font-semibold text-[#c4b5fd]">
                {initials}
              </span>
              <span className="min-w-0">
                <b className="block truncate text-[13.5px] text-text">{profile?.name ?? "—"}</b>
                <span className="block truncate text-xs text-faint">
                  {profile?.email ?? ""} · orch {version}
                </span>
              </span>
            </div>
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              role="menuitem"
              className="menu-item-ds"
              onClick={() => {
                setAcctOpen(false);
                onProfile();
              }}
            >
              <DsIcon name="user" size={16} />
              Perfil
              <Kbd className="ml-auto">G P</Kbd>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item-ds"
              onClick={() => {
                setAcctOpen(false);
                onSettings();
              }}
            >
              <DsIcon name="gear" size={16} />
              Configurações
              <Kbd className="ml-auto">⌘ ,</Kbd>
            </button>
            <div className="flex h-11 items-center gap-2.5 px-2.5">
              <DsIcon
                name={appTheme === "light" ? "sun" : appTheme === "system" ? "monitor" : "moon"}
                size={16}
                className="text-muted"
              />
              <span className="flex-1 text-[13px] text-text-2">Tema</span>
              <SegGroup<"escuro" | "claro" | "sistema">
                label="Tema"
                value={themeSeg}
                onChange={(k) => {
                  const next = k === "claro" ? "light" : k === "sistema" ? "system" : "dark";
                  onAppTheme(next);
                }}
                items={[
                  { k: "escuro", icon: <DsIcon name="moon" size={14} />, aria: "Escuro" },
                  { k: "claro", icon: <DsIcon name="sun" size={14} />, aria: "Claro" },
                  { k: "sistema", icon: <DsIcon name="monitor" size={14} />, aria: "Sistema" },
                ]}
              />
            </div>
            <div className="my-1 h-px bg-line" />
            <button type="button" role="menuitem" className="menu-item-ds" onClick={() => setAcctOpen(false)}>
              <DsIcon name="logout" size={16} />
              Sair
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
