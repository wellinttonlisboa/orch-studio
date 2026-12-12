// The hint beside a button of the side bar: what the shortcut opens, in a word and a line.
export function RailTip({ label, sub }: { label: string; sub?: string }) {
  return (
    <span className="rail-tip" role="tooltip">
      <b>{label}</b>
      {sub && <span>{sub}</span>}
    </span>
  );
}
