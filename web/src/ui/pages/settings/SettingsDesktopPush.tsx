import { useQuery } from "@tanstack/react-query";
import type { PairedDevice } from "../../../application/ports.ts";
import { devicesQueryOptions } from "../../../infrastructure/query/devices.ts";
import { Badge } from "../../../shared/ui/ds/badge.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useChromeStore } from "../../chrome-store.ts";
import { useStudio } from "../../context.tsx";
import { deviceIconFor } from "../../devices/device-kind.ts";
import { useDeviceMetaLine } from "../../devices/device-meta.ts";
import { t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";

function PushDeviceRow({ device }: { device: PairedDevice }) {
  const meta = useDeviceMetaLine(device, null);
  return (
    <div className="flex items-center gap-3 border-b border-line px-3 py-3 last:border-b-0">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted"
        aria-hidden
      >
        <DsIcon name={deviceIconFor(device.label)} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold text-text">{device.label}</span>
        <p className="mt-0.5 truncate text-[12.5px] text-muted">{meta}</p>
      </div>
      <Badge tone={device.pushEnabled ? "ok" : "neutral"} filled={device.pushEnabled}>
        {device.pushEnabled ? t("ui.push.devices.on") : t("ui.push.devices.off")}
      </Badge>
    </div>
  );
}

/** Settings > Notifications in the desktop session: which paired devices get push, and a way to manage them. */
export function SettingsDesktopPush() {
  const studio = useStudio();
  const tier = useViewportTier();
  const openSettings = useChromeStore((s) => s.openSettings);
  const q = useQuery(devicesQueryOptions(studio.api));
  const devices = q.data?.devices ?? [];
  const receiving = devices.filter((d) => d.pushEnabled).length;

  const openDevices = () => {
    if (tier === "desktop") openSettings("devices");
    else navigate(href.settings("devices"));
  };

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.notifications")}</h3>
        <p className="mt-1 text-[13px] text-muted">{t("ui.push.settings.studio_only.sub")}</p>
      </div>

      <SettingsRow
        icon="bell"
        title={t("ui.push.settings.master.title")}
        description={
          devices.length > 0
            ? t("ui.push.devices.summary", { n: devices.length, on: receiving })
            : t("ui.push.devices.summary.none")
        }
      >
        <Button type="button" variant="neutral" size={36} iconRight="arrow" onClick={openDevices}>
          {t("ui.push.devices.open")}
        </Button>
      </SettingsRow>

      {q.isLoading && (
        <div className="overflow-hidden rounded-[10px] border border-line bg-panel">
          <Skeleton className="h-16 rounded-none border-b border-line" />
          <Skeleton className="h-16 rounded-none" />
        </div>
      )}

      {q.isError && (
        <div
          role="alert"
          className="rounded-[10px] border border-bad-ink/30 bg-bad-ink/10 px-3 py-2.5 text-[13px] text-text"
        >
          {t("ui.devices.load_error")}
        </div>
      )}

      {!q.isLoading && !q.isError && devices.length > 0 && (
        <section aria-label={t("ui.devices.list.aria")}>
          <div className="overflow-hidden rounded-[10px] border border-line bg-panel">
            {devices.map((device) => (
              <PushDeviceRow key={device.id} device={device} />
            ))}
          </div>
        </section>
      )}

      {!q.isLoading && !q.isError && devices.length === 0 && (
        <EmptyState compact icon="phone" title={t("ui.devices.empty.title")} text={t("ui.push.devices.empty.text")}>
          <Button type="button" variant="neutral" size={36} onClick={openDevices}>
            {t("ui.push.devices.pair")}
          </Button>
        </EmptyState>
      )}
    </>
  );
}
