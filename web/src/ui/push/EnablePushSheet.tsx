import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { queryKeys } from "../../infrastructure/query/keys.ts";
import { subscribeDevicePush } from "../../pwa/push-client.ts";
import { isAndroidChrome, isIphoneLike, pushEnvironmentUsable } from "../../pwa/push-support.ts";
import { Button } from "../../shared/ui/ds/button.tsx";
import { Sheet } from "../../shared/ui/primitives/sheet.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { useStudio } from "../context.tsx";
import { t } from "../i18n/index.ts";
import { href, navigate } from "../router/index.ts";

export type EnablePushSheetMode = "ask" | "denied" | "unsupported";

function StepList({ platform }: { platform: "ios" | "android" }) {
  const keys =
    platform === "ios"
      ? ["ui.push.sheet.denied.ios.step1", "ui.push.sheet.denied.ios.step2", "ui.push.sheet.denied.ios.step3"]
      : ["ui.push.sheet.denied.android.step1", "ui.push.sheet.denied.android.step2"];
  return (
    <ol className="m-0 flex list-none flex-col gap-0 overflow-hidden rounded-[14px] border border-line bg-panel">
      {keys.map((key, i) => (
        <li key={key} className="flex gap-3 border-b border-line px-3 py-2.5 text-[13.5px] text-text last:border-b-0">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-line-2 bg-raised text-[12px] font-semibold text-muted">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 leading-snug">{t(key as never)}</span>
        </li>
      ))}
    </ol>
  );
}

export function EnablePushSheet({
  mode,
  onClose,
  onNotNow,
  onEnabled,
  onRecheck,
}: {
  mode: EnablePushSheetMode;
  onClose: () => void;
  onNotNow: () => void;
  onEnabled: () => void;
  onRecheck: () => void;
}) {
  const studio = useStudio();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const enable = useMutation({
    mutationFn: async () => {
      if (!pushEnvironmentUsable()) throw new Error("unsupported");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error(permission);
      await subscribeDevicePush(studio.api);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.pushPreferences });
      onEnabled();
    },
  });

  const title =
    mode === "denied"
      ? t("ui.push.sheet.denied.title")
      : mode === "unsupported"
        ? t("ui.push.sheet.unsupported.title")
        : t("ui.push.sheet.ask.title");

  const subtitle =
    mode === "denied"
      ? t("ui.push.sheet.denied.subtitle")
      : mode === "unsupported"
        ? t("ui.push.sheet.unsupported.subtitle")
        : undefined;

  const footer =
    mode === "ask" ? (
      <>
        <Button type="button" variant="neutral" size={36} className="flex-1 md:flex-none" onClick={onNotNow}>
          {t("ui.push.sheet.not_now")}
        </Button>
        <Button
          type="button"
          variant="primary"
          size={36}
          className="flex-1 md:flex-none"
          icon="bell"
          disabled={busy || enable.isPending}
          onClick={() => {
            setBusy(true);
            void enable.mutateAsync().finally(() => setBusy(false));
          }}
        >
          {t("ui.push.sheet.enable")}
        </Button>
      </>
    ) : mode === "denied" ? (
      <>
        <Button type="button" variant="neutral" size={36} className="flex-1 md:flex-none" onClick={onClose}>
          {t("ui.close")}
        </Button>
        <Button
          type="button"
          variant="primary"
          size={36}
          className="flex-1 md:flex-none"
          icon="refresh"
          onClick={onRecheck}
        >
          {t("ui.push.sheet.recheck")}
        </Button>
      </>
    ) : (
      <>
        <Button type="button" variant="neutral" size={36} className="flex-1 md:flex-none" onClick={onClose}>
          {t("ui.pwa.install.got.it")}
        </Button>
        <Button
          type="button"
          variant="primary"
          size={36}
          className="flex-1 md:flex-none"
          icon="home"
          onClick={() => {
            onClose();
            navigate(href.settings("ui"));
          }}
        >
          {t("ui.push.sheet.install_help")}
        </Button>
      </>
    );

  return (
    <Sheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={title}
      subtitle={subtitle}
      icon={<DsIcon name="bell" size={20} />}
      footer={footer}
    >
      {mode === "ask" ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-relaxed text-text-2">{t("ui.push.sheet.ask.body")}</p>
          <p className="m-0 text-[12.5px] leading-relaxed text-muted">{t("ui.push.sheet.ask.hint")}</p>
        </div>
      ) : null}
      {mode === "denied" ? (
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
              {isIphoneLike() ? t("ui.push.sheet.denied.ios.heading") : t("ui.push.sheet.denied.android.heading")}
            </p>
            <StepList platform={isIphoneLike() && !isAndroidChrome() ? "ios" : "android"} />
          </div>
          {isIphoneLike() && isAndroidChrome() ? null : isIphoneLike() ? (
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
                {t("ui.push.sheet.denied.android.heading")}
              </p>
              <StepList platform="android" />
            </div>
          ) : null}
        </div>
      ) : null}
      {mode === "unsupported" ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-relaxed text-text-2">{t("ui.push.sheet.unsupported.body")}</p>
          <div
            className="rounded-xl border border-line bg-panel px-3 py-2.5 text-[13px] leading-relaxed text-text-2"
            role="status"
          >
            <span className="mb-1 flex items-center gap-2 font-semibold text-text">
              <DsIcon name="bell" size={16} className="text-muted" aria-hidden />
              {t("ui.push.sheet.unsupported.meanwhile.title")}
            </span>
            {t("ui.push.sheet.unsupported.meanwhile.body")}
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
