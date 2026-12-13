import { t as tr } from "../i18n/index.ts";
import { useEffect, useRef, useState } from "react";
import { EMAIL, initials, type Profile } from "../../domain/profile.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";

/** The developer's photo, or the initials when there is none. */
export function Avatar({
  profile,
  size = 28,
}: {
  profile: Pick<Profile, "name" | "email" | "avatar"> | null;
  size?: number;
}) {
  const label = profile?.name || profile?.email || "";
  if (profile?.avatar) {
    return (
      <img
        className="avatar"
        src={profile.avatar}
        alt={label}
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="avatar initials"
      role="img"
      aria-label={label}
      style={{ width: size, height: size, fontSize: Math.round(size / 2.8) }}
    >
      {initials(profile?.name ?? "", profile?.email ?? "")}
    </span>
  );
}

/** The file as a data URL: the studio's content policy takes images from itself and data: only (no blob:). */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result || ""));
    reader.onerror = () => fail(new Error(tr("Não deu para ler esta imagem")));
    reader.readAsDataURL(file);
  });
}

/** Square crop of the center, 256 px, as WebP (PNG where the browser cannot write WebP). */
async function shrink(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(tr("Use uma imagem PNG, JPG ou WebP"));
  const source = await readAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(tr("Não deu para ler esta imagem")));
    img.src = source;
  });
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) throw new Error(tr("Não deu para ler esta imagem"));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(tr("Não deu para ler esta imagem"));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
  const webp = canvas.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}

/** Settings › Perfil: name and e-mail of the global git config (every repository of this machine) and the avatar. */
export function ProfileSettings() {
  const studio = useStudio();
  const profile = useStudioState((s) => s.profile);
  const busy = useStudioState((s) => s.busy);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined); // undefined: unchanged; null: removed
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void studio.loadProfile(null);
  }, []);
  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setEmail(profile.email);
      setAvatar(undefined);
    }
  }, [profile]);

  if (!profile)
    return (
      <div className="faint">
        <Icon name="spinner" size={13} className="spin" /> {tr("Carregando…")}
      </div>
    );
  const shown = avatar === undefined ? profile.avatar : avatar;
  const gitChanged = name.trim() !== profile.name || email.trim().toLowerCase() !== profile.email;
  const dirty = gitChanged || avatar !== undefined;
  const emailOk = EMAIL.test(email.trim());

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError("");
    try {
      setAvatar(await shrink(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const save = async () => {
    const body: Record<string, unknown> = {};
    if (gitChanged) Object.assign(body, { name: name.trim(), email: email.trim(), scope: "global" });
    if (avatar === null) body.removeAvatar = true;
    else if (avatar) body.avatar = avatar;
    await studio.saveProfile(body);
  };

  return (
    <div className="settings profile">
      <div className="col" style={{ gap: 2 }}>
        <h2 style={{ fontSize: 18 }}>{tr("Perfil")}</h2>
        <span className="faint">
          {tr("Quem assina cada card, decisão e execução. Nome e e-mail vêm do git; a foto fica no Orch Studio.")}
        </span>
      </div>

      <section className="settings-card profile-card">
        <Avatar profile={{ name, email, avatar: shown }} size={84} />
        <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: 17 }}>{name || tr("Sem nome no git")}</b>
          <span className="faint">{email || tr("Sem e-mail no git")}</span>
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={() => file.current?.click()}>
              <Icon name="camera" size={14} />
              {tr("Trocar foto")}
            </button>
            {shown && (
              <button type="button" className="btn ghost sm" onClick={() => setAvatar(null)}>
                <Icon name="trash" size={14} />
                {tr("Remover")}
              </button>
            )}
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
          {error && (
            <span className="bad-ink" style={{ fontSize: 12 }}>
              {error}
            </span>
          )}
        </div>
      </section>

      <section className="col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <Icon name="branch" size={16} />
          <h3 style={{ flex: 1 }}>{tr("Do git")}</h3>
          <span className="faint" style={{ fontSize: 12 }}>
            {tr("vale para todos os repositórios desta máquina")}
          </span>
        </div>
        <div className="profile-fields">
          <label className="col" style={{ gap: 6 }}>
            <span className="field-label">{tr("Nome")}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <span className="faint mono" style={{ fontSize: 11.5 }}>
              git config --global user.name
            </span>
          </label>
          <label className="col" style={{ gap: 6 }}>
            <span className="field-label">{tr("E-mail")}</span>
            <input
              className={`input ${email && !emailOk ? "invalid" : ""}`}
              value={email}
              type="email"
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              aria-invalid={!!email && !emailOk}
            />
            <span className="faint" style={{ fontSize: 11.5 }}>
              <span className="mono">git config --global user.email</span> · {tr("é o seu id no orch")}
            </span>
          </label>
        </div>
        {email.trim().toLowerCase() !== profile.email && profile.email && (
          <div className="notice you">
            <Icon name="warn" size={15} />
            {tr(
              "Trocar o e-mail muda quem você é no orch: os registros antigos continuam no e-mail anterior. Os commits novos passam a sair com o e-mail novo.",
            )}
          </div>
        )}
      </section>

      <section className="col" style={{ gap: 10 }}>
        <h3>{tr("Este terminal")}</h3>
        <div className="profile-facts">
          <div className="settings-card fact">
            <span className="faint">{tr("Máquina")}</span>
            <span>
              <Icon name="monitor" size={14} /> {profile.host} · {profile.login}
            </span>
          </div>
          <div className="settings-card fact">
            <span className="faint">{tr("Terminal")}</span>
            <span className="mono">{profile.client.slice(0, 8)}</span>
          </div>
          <div className="settings-card fact">
            <span className="faint">{tr("Desde")}</span>
            <span>{profile.since ? new Date(profile.since).toLocaleDateString() : "—"}</span>
          </div>
        </div>
      </section>

      <div className="row profile-actions">
        <button
          type="button"
          className="btn ghost"
          disabled={!dirty}
          onClick={() => {
            setName(profile.name);
            setEmail(profile.email);
            setAvatar(undefined);
          }}
        >
          {tr("Descartar")}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!dirty || !name.trim() || !emailOk || busy === "profile"}
          onClick={save}
        >
          <Icon
            name={busy === "profile" ? "spinner" : "check"}
            size={14}
            className={busy === "profile" ? "spin" : undefined}
          />
          {gitChanged ? tr("Salvar no git") : tr("Salvar")}
        </button>
      </div>
    </div>
  );
}
