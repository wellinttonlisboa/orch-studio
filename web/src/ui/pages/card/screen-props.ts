import type { CardDetail, Decision, PhaseKey } from "../../../domain/card.ts";

export interface ScreenProps {
  pid: string;
  card: CardDetail;
  decision: Decision | null;
  here: boolean;
  selected: string[];
  setSelected: (t: string[]) => void;
  step: PhaseKey;
  root: string;
}
