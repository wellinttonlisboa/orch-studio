import type { I18nKey } from "../i18n/index.ts";

export type SplashStepKey = "token" | "server" | "projects" | "profile" | "doctor";

export type SplashStep = {
  key: SplashStepKey;
  titleKey: I18nKey;
  detailKey: I18nKey;
};

export const SPLASH_STEPS: SplashStep[] = [
  {
    key: "token",
    titleKey: "ui.splash.step.read.session.key",
    detailKey: "ui.splash.step.read.session.key.detail",
  },
  {
    key: "server",
    titleKey: "ui.splash.step.connect.orch.serve",
    detailKey: "ui.splash.step.connect.detail",
  },
  {
    key: "projects",
    titleKey: "ui.loading.your.projects",
    detailKey: "ui.splash.step.load.projects.detail",
  },
  {
    key: "profile",
    titleKey: "ui.splash.step.read.profile",
    detailKey: "ui.splash.step.read.profile.detail",
  },
  {
    key: "doctor",
    titleKey: "ui.splash.step.check.doctor",
    detailKey: "ui.splash.step.check.doctor.detail",
  },
];
