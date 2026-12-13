import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { t } from "../../i18n/index.ts";
import { EMAIL, type Profile } from "../../../domain/profile.ts";
import { useProfile, useStudio } from "../../context.tsx";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { ApiError } from "../../../application/ports.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { SettingsField } from "../../../shared/ui/ds/settings-field.tsx";
import { Input } from "../../../shared/ui/primitives/input.tsx";
import { SettingsAvatar } from "./settings-avatar.tsx";
import { shrinkProfileAvatar } from "./profile-media.ts";

export function SettingsProfileSection({
  onSaveError,
  onSaved,
  saving,
  setSaving,
  forceInvalidEmail,
}: {
  onSaveError: (msg: string) => void;
  onSaved: () => void;
  saving: boolean;
  setSaving: (v: boolean) => void;
  forceInvalidEmail?: boolean;
}) {
  const studio = useStudio();
  const profile = useProfile();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [pickError, setPickError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setEmail(profile.email);
      setAvatar(undefined);
    }
  }, [profile]);

  if (!profile) return null;

  const shown = avatar === undefined ? profile.avatar : avatar;
  const gitChanged = name.trim() !== profile.name || email.trim().toLowerCase() !== profile.email;
  const dirty = gitChanged || avatar !== undefined;
  const emailValue = forceInvalidEmail ? "e-mail-invalido" : email;
  const emailOk = EMAIL.test(emailValue.trim());

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setPickError("");
    try {
      setAvatar(await shrinkProfileAvatar(f));
    } catch (e) {
      setPickError(e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    if (!emailOk || !name.trim()) return;
    const body: Record<string, unknown> = {};
    if (gitChanged) Object.assign(body, { name: name.trim(), email: emailValue.trim(), scope: "global" });
    if (avatar === null) body.removeAvatar = true;
    else if (avatar) body.avatar = avatar;
    onSaveError("");
    setSaving(true);
    try {
      const next = await studio.api.changeProfile(body);
      queryClient.setQueryData(queryKeys.profile(null), next);
      setAvatar(undefined);
      onSaved();
    } catch (e) {
      const msg =
        e instanceof ApiError ? e.message : e instanceof Error ? e.message : t("ui.could.not.save.profile");
      onSaveError(msg);
    } finally {
      setSaving(false);
    }
  };

  const formatSince = (iso: string) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    } catch {
      return iso;
    }
  };

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.profile")}</h3>
        <p className="mt-1 text-[13px] text-muted">
          {t("ui.who.signs.every.card.decision.and.2")}
        </p>
      </div>

      <div className="flex items-center gap-4 rounded-[14px] border border-line bg-panel p-4">
        <SettingsAvatar profile={{ name, email: emailValue, avatar: shown }} size={64} />
        <div className="min-w-0 flex-1">
          <b className="text-[15px] text-text">{name || t("ui.no.name.in.git")}</b>
          <div className="text-[12.5px] text-faint">
            {emailValue || t("ui.no.e.mail.in.git")} · {t("ui.it.is.your.id.in.orch")}
          </div>
        </div>
        <Button type="button" variant="neutral" size={36} icon="camera" onClick={() => file.current?.click()}>
          {t("ui.change.photo")}
        </Button>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {pickError && (
        <p className="text-xs text-bad-ink" role="alert">
          {pickError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <SettingsField label={t("ui.name")} hint={t("ui.from.git.applies.to.every.repository")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label={t("ui.name")} />
        </SettingsField>
        <SettingsField
          label={t("ui.e.mail")}
          hint={t("ui.switching.changes.who.you.are.in")}
        >
          <Input
            value={emailValue}
            type="email"
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-label={t("ui.e.mail")}
            aria-invalid={!!emailValue && !emailOk}
            className={emailValue && !emailOk ? "border-bad-ink/60" : undefined}
          />
        </SettingsField>
      </div>
      {emailValue.trim() && !emailOk && (
        <p className="text-xs text-bad-ink" role="alert">
          {t("ui.use.a.valid.email")}
        </p>
      )}

      <FactsTable profile={profile} formatSince={formatSince} />

      <footer className="settings-footer mt-auto flex justify-end gap-2 border-t border-line pt-3">
        <Button
          type="button"
          variant="neutral"
          size={36}
          disabled={!dirty || saving}
          onClick={() => {
            setName(profile.name);
            setEmail(profile.email);
            setAvatar(undefined);
            setPickError("");
          }}
        >
          {t("ui.discard")}
        </Button>
        <Button
          type="button"
          variant="primary"
          size={36}
          icon="check"
          disabled={!dirty || !name.trim() || !emailOk || saving}
          aria-busy={saving}
          onClick={() => void save()}
        >
          {saving ? t("ui.saving") : gitChanged ? t("ui.save.to.git") : t("ui.save")}
        </Button>
      </footer>
    </>
  );
}

function FactsTable({ profile, formatSince }: { profile: Profile; formatSince: (iso: string) => string }) {
  const rows: [string, string][] = [
    [t("ui.machine"), `${profile.host}${profile.login ? ` · ${profile.login}` : ""}`],
    [t("ui.terminal"), profile.client],
    [t("ui.since"), formatSince(profile.since)],
  ];
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-panel px-4 py-1">
      {rows.map(([k, v], i) => (
        <div
          key={k}
          className="grid h-9 grid-cols-[140px_1fr] items-center text-[13px]"
          style={{ borderTop: i ? "1px solid var(--color-line)" : undefined }}
        >
          <span className="text-faint">{k}</span>
          <span className="truncate font-mono text-text">{v}</span>
        </div>
      ))}
    </div>
  );
}
