// The primary action with a menu of the other ways to do it beside it (New: card or session; Commit: staged, all,
// amend, and push). One component, so every split button has the same size, colors, hint and menu.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../icons.tsx";

export function SplitButton({
  icon,
  label,
  onClick,
  disabled,
  hint,
  hintSub,
  submit = false,
  block = false,
  menuLabel,
  menu,
  menuClassName,
  menuStyle,
}: {
  icon: IconName;
  label: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  hint?: string;
  hintSub?: string;
  submit?: boolean; // the main button submits its form (⌘↵ in a message box)
  block?: boolean; // as wide as its column
  menuLabel: string; // what the arrow opens, for screen readers and its hint
  menu: (close: () => void) => ReactNode;
  menuClassName?: string;
  menuStyle?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className={`menu-anchor ${block ? "split-block" : ""}`} ref={box}>
      <div className="split-btn">
        <button
          type={submit ? "submit" : "button"}
          className="btn primary"
          onClick={onClick}
          disabled={disabled}
          data-hint={hint}
          data-hint-sub={hintSub}
        >
          <Icon name={icon} stroke={2.4} />
          {label}
        </button>
        <button
          type="button"
          className="btn primary split-arrow"
          aria-label={menuLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          data-hint={open ? undefined : menuLabel}
          onClick={() => setOpen(!open)}
        >
          <Icon name="down" size={13} stroke={2.4} />
        </button>
      </div>
      {open && (
        <div className={`menu ${menuClassName ?? ""}`} role="menu" style={menuStyle}>
          {menu(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
