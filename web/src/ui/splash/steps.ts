export type SplashStepKey = "token" | "server" | "projects" | "profile" | "doctor";

export type SplashStep = {
  key: SplashStepKey;
  title: string;
  detail: string;
};

export const SPLASH_STEPS: SplashStep[] = [
  {
    key: "token",
    title: "ui.splash.step.read.session.key",
    detail: "ui.splash.step.read.session.key.detail",
  },
  {
    key: "server",
    title: "ui.splash.step.connect.orch.serve",
    detail: "ui.splash.step.connect.detail",
  },
  {
    key: "projects",
    title: "ui.loading.your.projects",
    detail: "ui.splash.step.load.projects.detail",
  },
  {
    key: "profile",
    title: "ui.splash.step.read.profile",
    detail: "ui.splash.step.read.profile.detail",
  },
  {
    key: "doctor",
    title: "ui.splash.step.check.doctor",
    detail: "ui.splash.step.check.doctor.detail",
  },
];
