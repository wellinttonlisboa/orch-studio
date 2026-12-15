import { cn } from "../../../shared/lib/cn.ts";
import type { CodeTheme } from "../../prefs.ts";

export function CodeThemePreview({ theme, className }: { theme: CodeTheme; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[10px] border border-line bg-bg font-mono text-[12.5px] leading-5 text-text-2",
        `code-theme-${theme}`,
        className,
      )}
      data-code-theme={theme}
    >
      <pre className="hljs m-0 whitespace-pre-wrap p-3.5">
        <code>
          <span className="hljs-keyword">def</span> <span className="hljs-title function_">gerar_br_code</span>
          (chave, valor):
          {"\n"}
          {"    "}
          <span className="hljs-keyword">return</span> montar_payload(chave, valor) + crc16(
          <span className="hljs-string">"6304"</span>)
        </code>
      </pre>
    </div>
  );
}
