import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Une classes Tailwind sem conflito (padrão shadcn). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
