// The trace of a card drawn as a graph: tests → criteria → tasks → files → findings. Hover lights one chain;
// a click opens the item; whatever breaks the chain is red.
import { t as tr } from "../i18n/index.ts";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  TRACE_COLUMNS,
  traceChain,
  traceGraph,
  type CardReview,
  type TraceColumn,
  type TraceNode,
} from "../../domain/review.ts";
import { href, navigate } from "../router/index.ts";
import { refHref, useRefs } from "./blocks.tsx";

const COLUMN_LABEL: Record<TraceColumn, string> = {
  test: "Testes",
  criterion: "Critérios",
  task: "Tasks",
  file: "Arquivos",
  finding: "Achados",
};
const NODE_H = 30,
  GAP = 8,
  HEAD = 30,
  LINK = 44;

export function TraceGraphView({ review }: { review: CardReview }) {
  const refs = useRefs();
  const graph = useMemo(() => traceGraph(review), [review]);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const shown = graph.columns.map((col, i) => ({ key: TRACE_COLUMNS[i]!, nodes: col })).filter((c) => c.nodes.length);
  const colW = shown.length ? (width - LINK * (shown.length - 1)) / shown.length : 0;
  const pos = new Map<string, { x: number; y: number; col: number }>();
  shown.forEach((c, ci) =>
    c.nodes.forEach((n, ni) => pos.set(n.id, { x: ci * (colW + LINK), y: HEAD + ni * (NODE_H + GAP), col: ci })),
  );
  const height = HEAD + Math.max(0, ...shown.map((c) => c.nodes.length)) * (NODE_H + GAP);
  const chain = hover ? traceChain(graph, hover) : null;
  const broken = graph.columns.flat().filter((n) => n.broken);

  const open = (n: TraceNode) => {
    if (n.column === "file")
      return navigate(href.review(refs!.pid, refs!.card, { s: "guided", layer: "all", file: n.id }));
    if (n.column === "finding") return navigate(href.review(refs!.pid, refs!.card, { s: "findings" }));
    const to = refs ? refHref(refs, n.id) : null;
    if (to) navigate(to);
  };

  if (!shown.length) return null;
  return (
    <section className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 10 }}>
        <h3 className="rv-h">{tr("Grafo de rastreio")}</h3>
        <span className="faint" style={{ fontSize: 12 }}>
          {tr("Passe o mouse para ver a corrente; clique para abrir.")}
        </span>
        {broken.length > 0 && (
          <span className="chip bad spacer">{tr("{n} quebra(s) na corrente", { n: broken.length })}</span>
        )}
      </div>
      <div className="card tg-card">
        <div ref={box} className="tgraph" style={{ height }} onMouseLeave={() => setHover(null)}>
          {width > 0 && (
            <svg className="tg-links" width={width} height={height} aria-hidden="true">
              {graph.edges.map(([a, b]) => {
                const p = pos.get(a),
                  q = pos.get(b);
                if (!p || !q) return null;
                const x1 = p.x + colW,
                  y1 = p.y + NODE_H / 2,
                  x2 = q.x,
                  y2 = q.y + NODE_H / 2,
                  mid = (x1 + x2) / 2;
                const on = chain ? chain.has(a) && chain.has(b) : false;
                return (
                  <path
                    key={`${a}>${b}`}
                    d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
                    className={`tg-link ${on ? "on" : chain ? "dim" : ""}`}
                  />
                );
              })}
            </svg>
          )}
          {width > 0 &&
            shown.map((c, ci) => (
              <div key={c.key} className="tg-head" style={{ left: ci * (colW + LINK), width: colW }}>
                {tr(COLUMN_LABEL[c.key])} <span className="faint">{c.nodes.length}</span>
              </div>
            ))}
          {width > 0 &&
            shown.flatMap((c) =>
              c.nodes.map((n) => {
                const p = pos.get(n.id)!;
                const state = chain ? (chain.has(n.id) ? "on" : "dim") : "";
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`tg-node k-${n.column} ${n.tone} ${state} ${n.broken ? "broken" : ""}`}
                    style={{ left: p.x, top: p.y, width: colW, height: NODE_H }}
                    onMouseEnter={() => setHover(n.id)}
                    onFocus={() => setHover(n.id)}
                    onBlur={() => setHover(null)}
                    onClick={() => open(n)}
                    title={
                      [n.column === "file" ? n.id : "", n.broken ? tr(n.broken) : ""].filter(Boolean).join(" · ") ||
                      n.id
                    }
                  >
                    <span className={`tg-dot ${n.tone}`} />
                    <span className={`tg-label ${n.column === "file" ? "" : "mono"}`}>{n.label}</span>
                    {n.broken && <span className="tg-why">{tr(n.broken)}</span>}
                  </button>
                );
              }),
            )}
        </div>
      </div>
    </section>
  );
}
