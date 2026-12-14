import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { TokenStore, hadDeviceSession } from "../../infrastructure/http.ts";
import { pushPreferencesQueryOptions } from "../../infrastructure/query/push-preferences.ts";
import { dismissPushPrompt, shouldOfferAttentionPushPrompt } from "../../pwa/push-prompt.ts";
import { currentPushPermission, pushEnvironmentUsable } from "../../pwa/push-support.ts";
import { useStudio } from "../context.tsx";
import { useViewportTier } from "../shell/viewport.ts";
import { EnablePushSheet, type EnablePushSheetMode } from "./EnablePushSheet.tsx";

function resolveMode(enabled: boolean, subscribed: boolean): EnablePushSheetMode | null {
  if (enabled && subscribed && currentPushPermission() === "granted") return null;
  if (!pushEnvironmentUsable()) return "unsupported";
  if (currentPushPermission() === "denied") return "denied";
  return "ask";
}

export function useAttentionPushPrompt() {
  const studio = useStudio();
  const tier = useViewportTier();
  const deviceSession = !TokenStore.has() && hadDeviceSession();
  const prefsQ = useQuery({
    ...pushPreferencesQueryOptions(studio.api),
    enabled: deviceSession && tier !== "desktop",
  });
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<EnablePushSheetMode>("ask");

  useEffect(() => {
    if (tier === "desktop" || !deviceSession) return;
    if (!shouldOfferAttentionPushPrompt({ deviceSession })) return;
    if (prefsQ.isLoading || prefsQ.isError || !prefsQ.data) return;
    const next = resolveMode(prefsQ.data.enabled, prefsQ.data.subscribed);
    if (!next) return;
    setMode(next);
    setOpen(true);
  }, [tier, deviceSession, prefsQ.isLoading, prefsQ.isError, prefsQ.data]);

  const close = () => setOpen(false);

  const sheet = open ? (
    <EnablePushSheet
      mode={mode}
      onClose={close}
      onNotNow={() => {
        dismissPushPrompt();
        close();
      }}
      onEnabled={() => {
        dismissPushPrompt();
        close();
      }}
      onRecheck={() => {
        const next = resolveMode(prefsQ.data?.enabled ?? false, prefsQ.data?.subscribed ?? false);
        if (!next) close();
        else setMode(next);
      }}
    />
  ) : null;

  return { sheet };
}
