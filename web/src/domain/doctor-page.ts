import { automatic, healthTone, ordered, workBlock, type Health, type HealthCheck, type Scope } from "./health.ts";

export type DoctorHeadTone = "ok" | "warn" | "bad" | "unknown" | "violet";

export function flatChecks(health: Health): HealthCheck[] {
  return (["machine", "repo"] as Scope[]).flatMap((scope) => ordered(health.checks, scope));
}

export function warningCount(health: Health): number {
  return health.checks.filter((c) => !c.ok && !c.required).length;
}

export function doctorHeadline(health: Health): {
  tone: DoctorHeadTone;
  title: string;
  text: string;
  icon: "lock" | "shield" | "heart" | "alert" | "sparkle";
} {
  const tone = healthTone(health);
  const work = workBlock(health);
  const warnings = warningCount(health);
  const unchecked = !health.ok && !health.pending.length;

  if (unchecked) {
    const never = health.reasons.includes("never");
    return {
      tone: "violet",
      icon: "shield",
      title: never ? "Esta máquina ainda não foi verificada" : "O orch ou o Python mudaram",
      text: never
        ? "Depois de instalar ou atualizar o orch, o doctor roda uma vez antes de qualquer comando. Leva alguns segundos."
        : "Desde a última verificação, o orch ou o Python mudaram: o doctor roda de novo antes de qualquer comando.",
    };
  }
  if (health.pending.length) {
    const n = health.pending.length;
    return {
      tone: "bad",
      icon: "lock",
      title: "O orch está parado neste projeto",
      text: `${n === 1 ? "1 pendência obrigatória" : `${n} pendências obrigatórias`}. Enquanto ${n === 1 ? "ela existir" : "elas existirem"}, nenhum card anda e nenhum comando do orch roda: nem no studio, nem no terminal, nem pelos agentes.`,
    };
  }
  if (work?.key === "context") {
    return {
      tone: "warn",
      icon: "lock",
      title: "Falta o contexto do projeto",
      text: "O orch roda, mas nenhum card e nenhuma sessão começam antes da análise: é ela que faz os agentes entenderem o código antes de escrever.",
    };
  }
  if (tone === "warn" || warnings > 0) {
    return {
      tone: "warn",
      icon: "alert",
      title: warnings === 1 ? "Em dia, com 1 aviso" : `Em dia, com ${warnings} avisos`,
      text: "Nada bloqueia o trabalho. Os avisos abaixo melhoram o que os agentes fazem.",
    };
  }
  return {
    tone: "ok",
    icon: "shield",
    title: "Tudo em dia",
    text: "Máquina e repositório verificados: cards e sessões podem começar.",
  };
}

export function doctorHeadlineChecking(
  done: number,
  total: number,
): {
  tone: DoctorHeadTone;
  title: string;
  text: string;
  icon: "heart";
} {
  return {
    tone: "violet",
    icon: "heart",
    title: "Verificando a máquina e o repositório",
    text: `${done} de ${total} verificações prontas. Leva alguns segundos.`,
  };
}

export function checksDoneWhileRunning(health: Health, checking: boolean): number {
  if (!checking) return flatChecks(health).filter((c) => c.ok).length;
  return flatChecks(health).filter((c) => c.ok).length;
}

export function automaticKeys(health: Health): string[] {
  return automatic(health);
}
