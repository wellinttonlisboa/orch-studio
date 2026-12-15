// The filter box of the studio: a search icon, the text, and a button that clears it (Esc clears too).
import { t } from "../i18n/index.ts";
import {
  filterFieldBoxClassName,
  filterFieldClearClassName,
  filterFieldInputClassName,
} from "../../shared/ui/ds/filter-field-box.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";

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
    <div className={filterFieldBoxClassName(className)}>
      <DsIcon name="search" size={16} />
      <input
        className={filterFieldInputClassName()}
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
          className={filterFieldClearClassName()}
          aria-label={t("ui.clear")}
          data-hint={t("ui.clear")}
          data-hint-sub="Esc"
          onClick={() => onChange("")}
        >
          <DsIcon name="x" size={16} />
        </button>
      )}
    </div>
  );
}
