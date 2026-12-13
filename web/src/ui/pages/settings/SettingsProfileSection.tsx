import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { t as tr } from "../../i18n/index.ts";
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
        e instanceof ApiError ? e.message : e instanceof Error ? e.message : tr("Não deu para salvar o perfil");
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
        <h3 className="m-0 text-xl font-semibold text-text">{tr("Perfil")}</h3>
        <p className="mt-1 text-[13px] text-muted">
          {tr("Quem assina cada card, decisão e execução. Nome e e-mail vêm do git; a foto fica no Orch Studio.")}
        </p>
      </div>

      <div className="flex items-center gap-4 rounded-[14px] border border-line bg-panel p-4">
        <SettingsAvatar profile={{ name, email: emailValue, avatar: shown }} size={64} />
        <div className="min-w-0 flex-1">
          <b className="text-[15px] text-text">{name || tr("Sem nome no git")}</b>
          <div className="text-[12.5px] text-faint">
            {emailValue || tr("Sem e-mail no git")} · {tr("é o seu id no orch")}
          </div>
        </div>
        <Button type="button" variant="neutral" size={36} icon="camera" onClick={() => file.current?.click()}>
          {tr("Trocar foto")}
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
        <SettingsField label={tr("Nome")} hint={tr("Do git · vale para todos os repositórios desta máquina")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label={tr("Nome")} />
        </SettingsField>
        <SettingsField
          label={tr("E-mail")}
          hint={tr("Trocar muda quem você é no orch; os registros antigos ficam no e-mail anterior.")}
        >
          <Input
            value={emailValue}
            type="email"
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-label={tr("E-mail")}
            aria-invalid={!!emailValue && !emailOk}
            className={emailValue && !emailOk ? "border-bad-ink/60" : undefined}
          />
        </SettingsField>
      </div>
      {emailValue.trim() && !emailOk && (
        <p className="text-xs text-bad-ink" role="alert">
          {tr("Use um e-mail válido")}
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
          {tr("Descartar")}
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
          {saving ? tr("Salvando…") : gitChanged ? tr("Salvar no git") : tr("Salvar")}
        </Button>
      </footer>
    </>
  );
}

function FactsTable({ profile, formatSince }: { profile: Profile; formatSince: (iso: string) => string }) {
  const rows: [string, string][] = [
    [tr("Máquina"), `${profile.host}${profile.login ? ` · ${profile.login}` : ""}`],
    [tr("Terminal"), profile.client],
    [tr("Desde"), formatSince(profile.since)],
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
