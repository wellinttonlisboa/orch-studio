import { z } from "zod";
import { t } from "../../i18n/index.ts";
import type { CardType } from "../../../domain/card.ts";
import type { NewCardSeverity, NewCardSource } from "../../../domain/new-card.ts";

export const newCardFormSchema = z
  .object({
    source: z.enum(["write", "tracker"]),
    type: z.enum(["feature", "bug", "hotfix"]),
    title: z.string(),
    sprint: z.string(),
    trackerKey: z.string().nullable(),
    description: z.string(),
  })
  .superRefine((data, ctx) => {
    if (!data.title.trim()) {
      ctx.addIssue({ code: "custom", message: t("ui.enter.a.title"), path: ["title"] });
    }
    if (!data.sprint) {
      ctx.addIssue({ code: "custom", message: t("ui.choose.a.sprint"), path: ["sprint"] });
    }
    if (data.source === "tracker" && !data.trackerKey) {
      ctx.addIssue({ code: "custom", message: t("ui.select.a.tracker.card"), path: ["trackerKey"] });
    }
  });

export type NewCardFormValues = {
  source: NewCardSource;
  type: CardType;
  title: string;
  sprint: string;
  size: "auto" | "small" | "medium" | "large";
  severity: NewCardSeverity;
  description: string;
  trackerKey: string | null;
};
