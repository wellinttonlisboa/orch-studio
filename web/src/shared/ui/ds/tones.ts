export type StatusTone = "you" | "agent" | "ok" | "bad" | "neutral" | "violet";

export const STATUS_TONE: Record<StatusTone, { dot: string; ink: string; bg: string; bd: string }> = {
  you: { dot: "#f5a524", ink: "#f5c46a", bg: "#f5a52414", bd: "#f5a52455" },
  agent: { dot: "#60a5fa", ink: "#93c5fd", bg: "#60a5fa14", bd: "#60a5fa50" },
  ok: { dot: "#4ade80", ink: "#86efac", bg: "#4ade8012", bd: "#4ade8048" },
  bad: { dot: "#f87171", ink: "#fca5a5", bg: "#f8717114", bd: "#f8717150" },
  neutral: { dot: "#8a93b8", ink: "#c5cbe0", bg: "transparent", bd: "#3a4570" },
  violet: { dot: "#8b7bff", ink: "#e3e7f3", bg: "#1c2444", bd: "#8b7bff50" },
};
