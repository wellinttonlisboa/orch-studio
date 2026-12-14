// The terminals of the studio while the page is open: one Screen per terminal, fed by a reading loop that keeps
// going when the developer moves to another screen, so coming back shows everything that happened meanwhile. The
// terminals belong to the studio, not to a project: one can run in the home folder with no project open.
import { Screen, type TerminalInfo } from "../domain/terminal.ts";
import type { StudioApi } from "./ports.ts";

interface Live {
  info: TerminalInfo;
  screen: Screen;
  next: number;
  running: boolean;
  stopped: boolean;
  decoder: TextDecoder;
  replay: boolean;
}

type Listener = () => void;

export interface OpenTerminal {
  project?: string;
  where: string;
  card?: string;
  run?: string;
}

export class TerminalHub {
  private live = new Map<string, Live>();
  private listeners = new Set<Listener>();
  private items: TerminalInfo[] = [];
  private outbox = new Map<string, { pending: string; busy: boolean }>();
  available = true;

  constructor(private readonly api: StudioApi) {}

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  list(): TerminalInfo[] {
    return this.items;
  }
  screen(id: string): Screen | null {
    return this.live.get(id)?.screen ?? null;
  }
  running(id: string): boolean {
    return this.live.get(id)?.running ?? false;
  }
  count(): number {
    return this.items.length;
  }
  runningCount(): number {
    let n = 0;
    for (const t of this.list()) if (this.running(t.id)) n++;
    return n;
  }

  /** What the server has (terminals keep running when the page reloads), each with its reading loop. */
  async load(): Promise<void> {
    try {
      const out = await this.api.terminals();
      this.available = out.available;
      this.items = out.terminals;
      for (const t of out.terminals) this.follow(t, undefined, true);
      for (const [id, l] of this.live)
        if (!out.terminals.some((t) => t.id === id)) {
          l.stopped = true;
          this.live.delete(id);
        }
      this.emit();
    } catch {
      /* the server is restarting: the next load gets them */
    }
  }

  async open(body: OpenTerminal, size: { cols: number; rows: number }): Promise<TerminalInfo> {
    const info = await this.api.openTerminal({ ...body, ...size });
    this.items = [...this.items, info];
    this.follow(info, size);
    this.emit();
    return info;
  }

  /** `replay`: the terminal was already running (the page reloaded), so the first read is old output, whose
   * queries were answered back then and must not be answered again. */
  private follow(info: TerminalInfo, size = { cols: 120, rows: 32 }, replay = false): void {
    const known = this.live.get(info.id);
    if (known) {
      // A load that raced the open saw the new shell first: its queries are fresh and still wait for their replies.
      if (!replay) known.replay = false;
      return;
    }
    const l: Live = {
      info,
      screen: new Screen(size.cols, size.rows),
      next: 0,
      running: info.running,
      stopped: false,
      decoder: new TextDecoder(),
      replay,
    };
    this.live.set(info.id, l);
    void this.loop(l);
  }

  private async loop(l: Live): Promise<void> {
    let failures = 0;
    while (!l.stopped) {
      try {
        const out = await this.api.readTerminal(l.info.id, l.next, 15);
        failures = 0;
        if (out.data) {
          const bytes = Uint8Array.from(atob(out.data), (c) => c.charCodeAt(0));
          l.screen.write(l.decoder.decode(bytes, { stream: true }));
        }
        const replies = l.screen.takeReplies();
        if (replies && !l.replay && out.running) this.send(l.info.id, replies);
        l.replay = false;
        l.next = out.next;
        l.running = out.running;
        this.emit();
        if (!out.running && !out.data) break;
      } catch {
        failures++;
        if (failures > 20) break; // the terminal is gone (closed or the server restarted)
        await new Promise((r) => setTimeout(r, Math.min(5000, 300 * failures)));
      }
    }
  }

  /** Input goes out one request at a time per terminal, in order: the server handles requests in parallel, so keys
   * sent as separate requests could reach the shell out of order. What is typed meanwhile goes in the next request. */
  send(id: string, data: string): void {
    const out = this.outbox.get(id) ?? { pending: "", busy: false };
    out.pending += data;
    this.outbox.set(id, out);
    if (!out.busy) void this.flush(id, out);
  }
  private async flush(id: string, out: { pending: string; busy: boolean }): Promise<void> {
    out.busy = true;
    while (out.pending) {
      const data = out.pending;
      out.pending = "";
      await this.api.terminalDo(id, "input", { data }).catch(() => undefined);
    }
    out.busy = false;
    this.outbox.delete(id);
  }
  interrupt(id: string): void {
    void this.api.terminalDo(id, "interrupt").catch(() => undefined);
  }

  resize(id: string, cols: number, rows: number): void {
    const l = this.live.get(id);
    if (!l || (l.screen.cols === cols && l.screen.rows === rows)) return;
    l.screen.resize(cols, rows);
    void this.api.terminalDo(id, "resize", { cols, rows }).catch(() => undefined);
    this.emit();
  }

  async close(id: string): Promise<void> {
    const l = this.live.get(id);
    if (l) l.stopped = true;
    this.live.delete(id);
    this.items = this.items.filter((t) => t.id !== id);
    this.emit();
    await this.api.terminalDo(id, "close").catch(() => undefined);
  }
}
