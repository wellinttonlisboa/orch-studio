import type { DsIconName } from "../../../shared/ui/icons/index.ts";
import type { SettingsSection } from "./SettingsDialog.tsx";

export const SETTINGS_SECTIONS: {
  key: SettingsSection;
  icon: DsIconName;
  labelKey:
    | "ui.profile"
    | "ui.interface"
    | "ui.devices.nav"
    | "ui.notifications"
    | "ui.models"
    | "ui.agents.flow";
}[] = [
  { key: "profile", icon: "user", labelKey: "ui.profile" },
  { key: "ui", icon: "palette", labelKey: "ui.interface" },
  { key: "devices", icon: "monitor", labelKey: "ui.devices.nav" },
  { key: "notifications", icon: "bell", labelKey: "ui.notifications" },
  { key: "models", icon: "sparkle", labelKey: "ui.models" },
  { key: "flow", icon: "play", labelKey: "ui.agents.flow" },
];
