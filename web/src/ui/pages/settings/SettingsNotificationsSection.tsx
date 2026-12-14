import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { devicesQueryOptions } from "../../../infrastructure/query/devices.ts";
import { pushPreferencesQueryOptions } from "../../../infrastructure/query/push-preferences.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { TokenStore } from "../../../infrastructure/http.ts";
import { subscribeDevicePush, unsubscribeDevicePush } from "../../../pwa/push-client.ts";
import { readInAppBellEnabled, setInAppBellEnabled, subscribeInAppBell } from "../../../pwa/in-app-bell.ts";
import { currentPushPermission, pushEnvironmentUsable } from "../../../pwa/push-support.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { Toggle } from "../../../shared/ui/ds/toggle.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { EnablePushSheet, type EnablePushSheetMode } from "../../push/EnablePushSheet.tsx";
import { useState } from "react";

function CategoryRow({
  icon,
  title,
  meta,
  on,
  disabled,
  onChange,
}: {
  icon: "hand" | "alert" | "check";
  title: string;
  meta: string;
  on: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <SettingsRow icon={icon} title={title} description={meta}>
      {disabled ? (
        <span className="text-[12.5px] text-muted" aria-hidden>
          —
        </span>
      ) : (
        <Toggle label={title} checked={on} disabled={disabled} onCheckedChange={onChange} />
      )}
    </SettingsRow>
  );
}

export function SettingsNotificationsSection() {
  const studio = useStudio();
  const qc = useQueryClient();
  const isDevice = !TokenStore.has();
  const prefsQ = useQuery({ ...pushPreferencesQueryOptions(studio.api), enabled: isDevice });
  const devicesQ = useQuery({ ...devicesQueryOptions(studio.api), enabled: isDevice });
  const inAppBell = useSyncExternalStore(subscribeInAppBell, readInAppBellEnabled, () => true);
  const [sheet, setSheet] = useState<EnablePushSheetMode | null>(null);

  const patch = useMutation({
    mutationFn: (body: Partial<{ enabled: boolean; notifyYou: boolean; notifyBad: boolean; notifyOk: boolean }>) =>
      studio.api.pushPreferencesUpdate(body),
    onSuccess: (data) => qc.setQueryData(queryKeys.pushPreferences, data),
  });

  const currentLabel =
    devicesQ.data?.currentDeviceId && devicesQ.data.devices.find((d) => d.id === devicesQ.data?.currentDeviceId)?.label;

  const masterOn = !!prefsQ.data?.enabled && !!prefsQ.data?.subscribed;
  const blocked = currentPushPermission() === "denied";
  const masterDisabled = !isDevice || blocked || prefsQ.isLoading;

  const setMaster = async (next: boolean) => {
    if (!isDevice) return;
    if (next) {
      if (!pushEnvironmentUsable()) {
        setSheet("unsupported");
        return;
      }
      if (currentPushPermission() === "denied") {
        setSheet("denied");
        return;
      }
      try {
        await subscribeDevicePush(studio.api);
        await qc.invalidateQueries({ queryKey: queryKeys.pushPreferences });
      } catch {
        if (Notification.permission === "denied") setSheet("denied");
      }
      return;
    }
    await unsubscribeDevicePush(studio.api);
    await qc.invalidateQueries({ queryKey: queryKeys.pushPreferences });
  };

  if (!isDevice) {
    return (
      <>
        <div>
          <h3 className="m-0 text-xl font-semibold text-text">{t("ui.notifications")}</h3>
          <p className="mt-1 text-[13px] text-muted">{t("ui.push.settings.studio_only.sub")}</p>
        </div>
        <div className="rounded-[14px] border border-line bg-panel px-4 py-3 text-[13px] text-text-2" role="status">
          {t("ui.push.settings.studio_only.body")}
        </div>
      </>
    );
  }

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.notifications")}</h3>
        <p className="mt-1 text-[13px] text-muted">{t("ui.push.settings.sub")}</p>
      </div>

      {blocked ? (
        <div
          className="rounded-[14px] border border-bad-ink/30 bg-bad-ink/10 px-3 py-2.5 text-[13px] text-text"
          role="alert"
        >
          <p className="m-0 font-semibold">{t("ui.push.settings.blocked.title")}</p>
          <p className="mt-1 mb-0 text-text-2">{t("ui.push.settings.blocked.body")}</p>
          <Button
            type="button"
            variant="neutral"
            size={36}
            className="mt-2"
            icon="refresh"
            onClick={() => setSheet("denied")}
          >
            {t("ui.push.sheet.recheck")}
          </Button>
        </div>
      ) : null}

      <div className="rounded-[14px] border border-line bg-panel px-3 py-2.5 text-[12.5px] text-muted" role="note">
        {t("ui.push.settings.device_note")}
      </div>

      <SettingsRow
        icon="bell"
        title={t("ui.push.settings.master.title")}
        description={
          currentLabel
            ? blocked
              ? t("ui.push.settings.master.meta_blocked", { device: currentLabel })
              : masterOn
                ? t("ui.push.settings.master.meta_on", { device: currentLabel })
                : t("ui.push.settings.master.meta_off", { device: currentLabel })
            : t("ui.push.settings.master.meta")
        }
      >
        <Toggle
          label={t("ui.push.settings.master.aria")}
          checked={masterOn}
          disabled={masterDisabled}
          onCheckedChange={(v) => void setMaster(v)}
        />
      </SettingsRow>

      <h4 className="m-0 text-[13px] font-semibold text-muted">{t("ui.push.settings.categories.title")}</h4>

      <CategoryRow
        icon="hand"
        title={t("ui.needs.you")}
        meta={masterOn ? t("ui.push.settings.category.you.meta") : t("ui.push.settings.category.disabled")}
        on={prefsQ.data?.notifyYou ?? true}
        disabled={!masterOn}
        onChange={(v) => void patch.mutateAsync({ notifyYou: v })}
      />
      <CategoryRow
        icon="alert"
        title={t("ui.push.settings.category.bad.title")}
        meta={masterOn ? t("ui.push.settings.category.bad.meta") : t("ui.push.settings.category.disabled")}
        on={prefsQ.data?.notifyBad ?? true}
        disabled={!masterOn}
        onChange={(v) => void patch.mutateAsync({ notifyBad: v })}
      />
      <CategoryRow
        icon="check"
        title={t("ui.push.settings.category.ok.title")}
        meta={masterOn ? t("ui.push.settings.category.ok.meta") : t("ui.push.settings.category.disabled")}
        on={prefsQ.data?.notifyOk ?? false}
        disabled={!masterOn}
        onChange={(v) => void patch.mutateAsync({ notifyOk: v })}
      />

      <SettingsRow icon="bell" title={t("ui.push.settings.bell.title")} description={t("ui.push.settings.bell.meta")}>
        <Toggle
          label={t("ui.push.settings.bell.aria")}
          checked={inAppBell}
          onCheckedChange={(v) => setInAppBellEnabled(v)}
        />
      </SettingsRow>

      {sheet ? (
        <EnablePushSheet
          mode={sheet}
          onClose={() => setSheet(null)}
          onNotNow={() => setSheet(null)}
          onEnabled={() => setSheet(null)}
          onRecheck={() => {
            if (currentPushPermission() !== "denied" && pushEnvironmentUsable()) setSheet(null);
          }}
        />
      ) : null}
    </>
  );
}
