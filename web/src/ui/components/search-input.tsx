// The filter box of the studio: a search icon, the text, and a button that clears it (Esc clears too).
import { t as tr } from "../i18n/index.ts";
import { Icon } from "../icons.tsx";

export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`search-input ${className ?? ""}`}>
      <Icon name="search" size={13} />
      <input
        value={value}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
        }}
      />
      {value && (
        <button
          type="button"
          aria-label={tr("Limpar")}
          data-hint={tr("Limpar")}
          data-hint-sub="Esc"
          onClick={() => onChange("")}
        >
          <Icon name="clear" size={11} stroke={2.4} />
        </button>
      )}
    </div>
  );
}
