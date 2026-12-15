import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { PairedDevice } from "../../../application/ports.ts";
import { devicesQueryOptions } from "../../../infrastructure/query/devices.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { clearDevicePaired, TokenStore } from "../../../infrastructure/http.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog } from "../../../shared/ui/ds/dialog.tsx";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { useDeviceMetaLine } from "../../devices/device-meta.ts";
import { t } from "../../i18n/index.ts";
import { useChromeStore } from "../../chrome-store.ts";
import { useViewportTier } from "../../shell/viewport.ts";

type ConfirmKind = { kind: "revoke"; device: PairedDevice } | { kind: "sign_out" };

function DeviceListRow({
  device,
  currentDeviceId,
  showRevoke,
  onRevoke,
}: {
  device: PairedDevice;
  currentDeviceId: string | null | undefined;
  showRevoke: boolean;
  onRevoke: (device: PairedDevice) => void;
}) {
  const isCurrent = !!currentDeviceId && device.id === currentDeviceId;
  const meta = useDeviceMetaLine(device, currentDeviceId);

  return (
    <div className="flex items-center gap-3 border-b border-line px-3 py-3 last:border-b-0">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-[12px] border border-line-2 bg-raised text-muted"
        aria-hidden
      >
        <DsIcon name="monitor" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[14.5px] font-semibold text-text">{device.label}</span>
          {isCurrent && (
            <span className="shrink-0 rounded-md border border-line-2 bg-raised px-2 py-0.5 text-[11.5px] font-semibold text-muted">
              {t("ui.devices.badge.this_device")}
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-[12.5px] text-muted">{meta}</p>
      </div>
      {showRevoke && !isCurrent && (
        <Button
          type="button"
          variant="neutral"
          size={36}
          className="shrink-0"
          onClick={() => onRevoke(device)}
          aria-label={t("ui.devices.revoke.aria", { label: device.label })}
        >
          {t("ui.devices.revoke")}
        </Button>
      )}
    </div>
  );
}

function DevicesConfirm({
  kind,
  device,
  pending,
  onClose,
  onConfirm,
  useSheet,
}: {
  kind: ConfirmKind;
  device?: PairedDevice;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
  useSheet: boolean;
}) {
  const title =
    kind.kind === "sign_out" ? t("ui.devices.sign_out.confirm.title") : t("ui.devices.revoke.confirm.title");
  const body =
    kind.kind === "sign_out"
      ? t("ui.devices.sign_out.confirm.body")
      : t("ui.devices.revoke.confirm.body", { label: device?.label ?? "" });
  const action =
    kind.kind === "sign_out" ? t("ui.devices.sign_out.confirm.action") : t("ui.devices.revoke.confirm.action");
  const footer = (
    <>
      <Button type="button" variant="neutral" size={36} className="flex-1 md:flex-none" onClick={onClose}>
        {t("ui.cancel")}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size={36}
        icon={kind.kind === "sign_out" ? "logout" : "trash"}
        className="flex-1 md:flex-none"
        disabled={pending}
        onClick={onConfirm}
      >
        {action}
      </Button>
    </>
  );

  if (useSheet) {
    return (
      <Sheet open onOpenChange={(open) => !open && onClose()} title={title} footer={footer}>
        <p className="text-[14px] leading-relaxed text-text-2">{body}</p>
      </Sheet>
    );
  }

  return (
    <Dialog title={title} icon={<DsIcon name="alert" size={20} />} onClose={onClose} footer={footer}>
      <p className="text-[14px] leading-relaxed text-text-2">{body}</p>
    </Dialog>
  );
}

export function SettingsDevicesSection() {
  const studio = useStudio();
  const tier = useViewportTier();
  const openPairing = useChromeStore((s) => s.openPairing);
  const queryClient = useQueryClient();
  const q = useQuery(devicesQueryOptions(studio.api));
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const isStudio = TokenStore.has();
  const showDesktopRevoke = tier !== "phone" && isStudio;
  const currentDeviceId = q.data?.currentDeviceId ?? null;
  const devices = q.data?.devices ?? [];
  const showSignOut = tier === "phone" && !!currentDeviceId;

  const revokeMutation = useMutation({
    mutationFn: (deviceId: string) => studio.api.devicesRevoke(deviceId),
    onSuccess: async (_data, deviceId) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.devices });
      setConfirm(null);
      if (deviceId === currentDeviceId) {
        clearDevicePaired();
        window.location.reload();
      }
    },
  });

  const signOutMutation = useMutation({
    mutationFn: () => studio.api.devicesSignOut(),
    onSuccess: () => {
      setConfirm(null);
      clearDevicePaired();
      window.location.assign("/");
    },
  });

  const onConfirm = () => {
    if (!confirm) return;
    if (confirm.kind === "sign_out") {
      if (currentDeviceId) void signOutMutation.mutate();
      return;
    }
    void revokeMutation.mutate(confirm.device.id);
  };

  const showEmpty = tier !== "phone" && !q.isLoading && !q.isError && devices.length === 0;

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.devices.title")}</h3>
        <p className="mt-1 text-[13px] text-muted">{t("ui.devices.sub")}</p>
      </div>

      {tier !== "phone" && (
        <SettingsRow
          icon="monitor"
          title={t("ui.pairing.settings.row.title")}
          description={t("ui.pairing.settings.row.description")}
        >
          <Button type="button" variant="neutral" className="shrink-0" onClick={openPairing}>
            {t("ui.pairing.settings.row.action")}
          </Button>
        </SettingsRow>
      )}

      {q.isLoading && (
        <div className="overflow-hidden rounded-[14px] border border-line bg-panel">
          <div className="h-16 animate-pulse border-b border-line bg-white/[0.03] last:border-b-0" />
          <div className="h-16 animate-pulse bg-white/[0.03]" />
        </div>
      )}

      {q.isError && (
        <div
          role="alert"
          className="rounded-[14px] border border-bad-ink/30 bg-bad-ink/10 px-3 py-2.5 text-[13px] text-text"
        >
          {t("ui.devices.load_error")}
        </div>
      )}

      {!q.isLoading && !q.isError && devices.length > 0 && (
        <section aria-label={t("ui.devices.list.aria")}>
          <div className="overflow-hidden rounded-[14px] border border-line bg-panel">
            {devices.map((device) => (
              <DeviceListRow
                key={device.id}
                device={device}
                currentDeviceId={currentDeviceId}
                showRevoke={showDesktopRevoke}
                onRevoke={(d) => setConfirm({ kind: "revoke", device: d })}
              />
            ))}
          </div>
        </section>
      )}

      {showEmpty && (
        <div className="rounded-[14px] border border-dashed border-line-2 bg-panel px-4 py-8 text-center" role="status">
          <DsIcon name="monitor" size={24} className="mx-auto text-muted" aria-hidden />
          <p className="mt-3 text-[15px] font-semibold text-text">{t("ui.devices.empty.title")}</p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">{t("ui.devices.empty.body")}</p>
          <Button type="button" variant="primary" size={36} className="mt-4" onClick={openPairing}>
            {t("ui.pairing.settings.row.action")}
          </Button>
        </div>
      )}

      {showSignOut && (
        <div className="pt-2">
          <Button
            type="button"
            variant="neutral"
            size={36}
            className="w-full"
            onClick={() => setConfirm({ kind: "sign_out" })}
          >
            {t("ui.devices.sign_out")}
          </Button>
        </div>
      )}

      {confirm && (
        <DevicesConfirm
          kind={confirm}
          device={confirm.kind === "revoke" ? confirm.device : undefined}
          pending={revokeMutation.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={onConfirm}
          useSheet={tier !== "desktop"}
        />
      )}
    </>
  );
}
