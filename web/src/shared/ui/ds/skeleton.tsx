import { cn } from "../../lib/cn.ts";

export function Skeleton({
  h = 16,
  w = "100%",
  r = 10,
  className,
}: {
  h?: number;
  w?: number | string;
  r?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-shimmer bg-[linear-gradient(90deg,#111832_25%,#18203d_50%,#111832_75%)] bg-size-[600px_100%]",
        className,
      )}
      style={{ height: h, width: w, borderRadius: r }}
    />
  );
}
