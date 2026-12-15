// What a terminal shows: a grid of cells fed by the bytes of a shell (ANSI/VT100). It understands what shells and
// line-based programs use: colors (16, 256 and true color), bold, italic, underline, inverse, carriage return, line
// feed, backspace, tab, cursor moves, erasing the line or the screen, inserting and deleting characters, the
// scroll region and the alternate screen. Titles (OSC) and modes it does not draw are read and dropped.

export interface TerminalInfo {
  id: string;
  project: string;
  cwd: string;
  title: string;
  kind: string;
  card: string;
  started: number;
  running: boolean;
  exit: number | null;
}
export type JournalActor = "developer" | "agent";
export type JournalSort = "recent" | "oldest" | "duration" | "cost";
export const JOURNAL_SORTS: JournalSort[] = ["recent", "oldest", "duration", "cost"];
export const JOURNAL_PAGE_SIZE = 100;

export interface JournalRow {
  id: string;
  ts: string;
  who: string;
  name: string;
  command: string;
  where: string;
  terminal: string;
  card: string;
  cardTitle: string;
  result: string;
  seconds: number | null;
  origin: string;
  cost?: number | null;
  /** Project id; empty for the home folder. */
  project: string;
  projectName: string;
  detail?: Record<string, unknown>;
}

/** One page of the journal: the server filters, searches, sorts and counts. */
export interface JournalPage {
  rows: JournalRow[];
  total: number;
  offset: number;
  limit: number;
  nextOffset: number | null;
}

/** What the journal asks the server for. Projects hold ids ("" = the home folder); cards hold "<project>/<card>". */
export interface JournalQuery {
  projects: string[];
  cards: string[];
  actor: JournalActor | null;
  terminal: string | null;
  q: string;
  sort: JournalSort;
  offset: number;
  limit: number;
}

export interface JournalProjectOption {
  id: string;
  name: string;
  count: number;
}

export interface JournalCardOption {
  key: string;
  project: string;
  projectName: string;
  card: string;
  title: string;
  count: number;
}

export interface JournalOptions {
  projects: JournalProjectOption[];
  cards: JournalCardOption[];
}

/** The query string of a journal page: repeated keys for the filters that take several values. */
export function journalSearch(q: JournalQuery): string {
  const params = new URLSearchParams();
  for (const p of q.projects) params.append("project", p);
  for (const c of q.cards) params.append("card", c);
  if (q.actor) params.append("actor", q.actor);
  if (q.terminal) params.append("terminal", q.terminal);
  if (q.q.trim()) params.append("q", q.q.trim());
  params.append("sort", q.sort);
  params.append("limit", String(q.limit));
  params.append("offset", String(q.offset));
  return params.toString();
}

/** The query string of the filter options: the cards of the chosen projects. */
export function journalOptionsSearch(projects: string[]): string {
  const params = new URLSearchParams();
  for (const p of projects) params.append("project", p);
  return params.toString();
}

/** How many filters are on (the terminal chip and the sort are not filters). */
export function activeJournalFilters(q: Pick<JournalQuery, "projects" | "cards" | "actor" | "q">): number {
  return q.projects.length + q.cards.length + (q.actor ? 1 : 0) + (q.q.trim() ? 1 : 0);
}

/** The selected cards that still belong to the chosen projects (all of them with no project chosen). */
export function cardsInProjects(cards: string[], projects: string[]): string[] {
  if (!projects.length) return cards;
  return cards.filter((key) => projects.includes(key.slice(0, key.lastIndexOf("/"))));
}

export interface Style {
  fg: string | null;
  bg: string | null;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  inverse: boolean;
}
export interface Cell {
  ch: string;
  style: Style;
}
export type Line = Cell[];

const PLAIN: Style = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };
const BASE = [
  "#1b2240",
  "#f87171",
  "#4ade80",
  "#fbbf24",
  "#60a5fa",
  "#c084fc",
  "#22d3ee",
  "#d3d7e6",
  "#4d5778",
  "#fca5a5",
  "#86efac",
  "#fde68a",
  "#93c5fd",
  "#d8b4fe",
  "#67e8f9",
  "#ffffff",
];

export function color256(n: number): string {
  if (n < 16) return BASE[n]!;
  if (n < 232) {
    const v = n - 16,
      steps = [0, 95, 135, 175, 215, 255];
    const r = steps[Math.floor(v / 36)]!,
      g = steps[Math.floor(v / 6) % 6]!,
      b = steps[v % 6]!;
    return `rgb(${r},${g},${b})`;
  }
  const g = 8 + (n - 232) * 10;
  return `rgb(${g},${g},${g})`;
}

export class Screen {
  private replies: string[] = [];
  cols: number;
  rows: number;
  lines: Line[] = []; // scrollback + screen: the screen is the last `rows` lines
  row = 0;
  col = 0; // cursor, relative to the screen
  style: Style = { ...PLAIN };
  title = "";
  version = 0; // goes up on every change, for redrawing
  private saved: { row: number; col: number } = { row: 0, col: 0 };
  private top = 0;
  private bottom = 0; // scroll region (screen rows)
  private alt: { lines: Line[]; row: number; col: number } | null = null;
  private pending = ""; // an escape sequence cut between two chunks
  readonly limit: number;

  constructor(cols = 120, rows = 32, limit = 5000) {
    this.cols = cols;
    this.rows = rows;
    this.limit = limit;
    this.bottom = rows - 1;
    for (let i = 0; i < rows; i++) this.lines.push([]);
  }

  /** The first line of the screen inside `lines`. */
  get offset(): number {
    return Math.max(0, this.lines.length - this.rows);
  }

  resize(cols: number, rows: number): void {
    this.cols = cols;
    if (rows > this.rows) for (let i = this.rows; i < rows; i++) this.lines.push([]);
    this.rows = rows;
    this.top = 0;
    this.bottom = rows - 1;
    this.row = Math.min(this.row, rows - 1);
    this.col = Math.min(this.col, cols - 1);
    this.version++;
  }

  write(text: string): void {
    let s = this.pending + text;
    this.pending = "";
    let i = 0;
    while (i < s.length) {
      const ch = s[i]!;
      if (ch === "\x1b") {
        const used = this.escape(s, i);
        if (used < 0) {
          this.pending = s.slice(i);
          break;
        }
        i += used;
        continue;
      }
      i++;
      if (ch === "\r") this.col = 0;
      else if (ch === "\n" || ch === "\x0b" || ch === "\x0c") this.feed();
      else if (ch === "\b") this.col = Math.max(0, this.col - 1);
      else if (ch === "\t") this.col = Math.min(this.cols - 1, (Math.floor(this.col / 8) + 1) * 8);
      else if (ch === "\x07" || ch < " ") continue;
      else this.put(ch);
    }
    s = "";
    this.version++;
  }

  private line(row: number): Line {
    const index = this.offset + row;
    while (this.lines.length <= index) this.lines.push([]);
    return this.lines[index]!;
  }

  private put(ch: string): void {
    if (this.col >= this.cols) {
      this.col = 0;
      this.feed();
    }
    const line = this.line(this.row);
    while (line.length < this.col) line.push({ ch: " ", style: PLAIN });
    line[this.col] = { ch, style: this.style };
    this.col++;
  }

  private feed(): void {
    if (this.row === this.bottom) this.scrollUp(1);
    else this.row = Math.min(this.rows - 1, this.row + 1);
  }

  private scrollUp(n: number): void {
    for (let k = 0; k < n; k++) {
      if (this.top === 0 && this.bottom === this.rows - 1 && !this.alt) {
        this.lines.push([]); // the top line goes to the scrollback
        if (this.lines.length > this.limit + this.rows)
          this.lines.splice(0, this.lines.length - this.limit - this.rows);
      } else {
        const start = this.offset;
        this.lines.splice(start + this.top, 1);
        this.lines.splice(start + this.bottom, 0, []);
      }
    }
  }

  private scrollDown(n: number): void {
    const start = this.offset;
    for (let k = 0; k < n; k++) {
      this.lines.splice(start + this.bottom, 1);
      this.lines.splice(start + this.top, 0, []);
    }
  }

  /** Reads one escape sequence at `i`; returns how many characters it used, or -1 when it is not complete yet. */
  private escape(s: string, i: number): number {
    const next = s[i + 1];
    if (next === undefined) return -1;
    if (next === "[") {
      let j = i + 2;
      while (j < s.length && !/[@-~]/.test(s[j]!)) j++;
      if (j >= s.length) return -1;
      this.csi(s.slice(i + 2, j), s[j]!);
      return j - i + 1;
    }
    if (next === "]" || next === "P" || next === "_" || next === "^") {
      // OSC / DCS: up to BEL or ST
      let j = i + 2;
      while (j < s.length && s[j] !== "\x07" && !(s[j] === "\x1b" && s[j + 1] === "\\")) j++;
      if (j >= s.length) return -1;
      if (next === "]") {
        const body = s.slice(i + 2, j);
        const m = /^(0|2);(.*)$/.exec(body);
        if (m) this.title = m[2]!;
        const color = /^(10|11);\?$/.exec(body); // the foreground / background color, asked by fish and others
        if (color)
          this.replies.push(
            `\x1b]${color[1]};${color[1] === "10" ? "rgb:d3d3/d7d7/e6e6" : "rgb:0b0b/1010/2222"}\x1b\\`,
          );
      }
      return j - i + (s[j] === "\x07" ? 1 : 2);
    }
    if (next === "(" || next === ")" || next === "#") return s[i + 2] === undefined ? -1 : 3;
    if (next === "7") {
      this.saved = { row: this.row, col: this.col };
      return 2;
    }
    if (next === "8") {
      this.row = this.saved.row;
      this.col = this.saved.col;
      return 2;
    }
    if (next === "M") {
      if (this.row === this.top) this.scrollDown(1);
      else this.row = Math.max(0, this.row - 1);
      return 2;
    }
    if (next === "D") {
      this.feed();
      return 2;
    }
    if (next === "E") {
      this.col = 0;
      this.feed();
      return 2;
    }
    if (next === "c") {
      this.reset();
      return 2;
    }
    return 2;
  }

  private reset(): void {
    this.lines = [];
    for (let i = 0; i < this.rows; i++) this.lines.push([]);
    this.row = 0;
    this.col = 0;
    this.style = { ...PLAIN };
    this.top = 0;
    this.bottom = this.rows - 1;
  }

  /** What the terminal answers to the programs' queries (sent back to the shell): taken once. */
  takeReplies(): string {
    const out = this.replies.join("");
    this.replies = [];
    return out;
  }

  private csi(params: string, final: string): void {
    // queries: who are you (DA1, DA2), status and cursor position. fish, vim and others wait for these answers.
    if (final === "c" && (params === "" || params === "0")) {
      this.replies.push("\x1b[?62;22c");
      return;
    }
    if (final === "c" && params.startsWith(">")) {
      this.replies.push("\x1b[>1;10;0c");
      return;
    }
    if (final === "n" && params === "5") {
      this.replies.push("\x1b[0n");
      return;
    }
    if (final === "n" && params === "6") {
      this.replies.push(`\x1b[${this.row + 1};${this.col + 1}R`);
      return;
    }
    if (final === "q" && params.startsWith(">")) {
      this.replies.push("\x1bP>|Orch Studio\x1b\\");
      return;
    }
    if (params.startsWith(">") || params.startsWith("=") || params.startsWith("<")) return;
    const priv = params.startsWith("?");
    const nums = (priv ? params.slice(1) : params).split(";").map((x) => (x === "" ? NaN : Number(x)));
    const n = (k: number, d = 1) => (Number.isFinite(nums[k]!) && nums[k]! > 0 ? nums[k]! : d);
    if (priv) {
      if ((final === "h" || final === "l") && nums.some((x) => x === 1049 || x === 47 || x === 1047))
        this.altScreen(final === "h");
      return;
    }
    const line = () => this.line(this.row);
    switch (final) {
      case "A":
        this.row = Math.max(0, this.row - n(0));
        break;
      case "B":
        this.row = Math.min(this.rows - 1, this.row + n(0));
        break;
      case "C":
        this.col = Math.min(this.cols - 1, this.col + n(0));
        break;
      case "D":
        this.col = Math.max(0, this.col - n(0));
        break;
      case "E":
        this.row = Math.min(this.rows - 1, this.row + n(0));
        this.col = 0;
        break;
      case "F":
        this.row = Math.max(0, this.row - n(0));
        this.col = 0;
        break;
      case "G":
      case "`":
        this.col = Math.min(this.cols - 1, n(0) - 1);
        break;
      case "d":
        this.row = Math.min(this.rows - 1, n(0) - 1);
        break;
      case "H":
      case "f":
        this.row = Math.min(this.rows - 1, n(0) - 1);
        this.col = Math.min(this.cols - 1, n(1) - 1);
        break;
      case "J": {
        const mode = Number.isFinite(nums[0]!) ? nums[0]! : 0;
        if (mode === 2 || mode === 3) {
          for (let r = 0; r < this.rows; r++) this.line(r).length = 0;
          if (mode === 3) this.lines.splice(0, this.offset);
        } else if (mode === 0) {
          line().length = Math.min(line().length, this.col);
          for (let r = this.row + 1; r < this.rows; r++) this.line(r).length = 0;
        } else if (mode === 1) {
          for (let r = 0; r < this.row; r++) this.line(r).length = 0;
          const l = line();
          for (let c = 0; c <= this.col && c < l.length; c++) l[c] = { ch: " ", style: PLAIN };
        }
        break;
      }
      case "K": {
        const mode = Number.isFinite(nums[0]!) ? nums[0]! : 0,
          l = line();
        if (mode === 0) l.length = Math.min(l.length, this.col);
        else if (mode === 1) {
          for (let c = 0; c <= this.col && c < l.length; c++) l[c] = { ch: " ", style: PLAIN };
        } else l.length = 0;
        break;
      }
      case "P":
        line().splice(this.col, n(0));
        break;
      case "@": {
        const l = line();
        while (l.length < this.col) l.push({ ch: " ", style: PLAIN });
        l.splice(this.col, 0, ...Array.from({ length: n(0) }, () => ({ ch: " ", style: PLAIN })));
        l.length = Math.min(l.length, this.cols);
        break;
      }
      case "X": {
        const l = line();
        for (let c = this.col; c < this.col + n(0) && c < l.length; c++) l[c] = { ch: " ", style: PLAIN };
        break;
      }
      case "L": {
        const start = this.offset;
        for (let k = 0; k < n(0); k++) {
          this.lines.splice(start + this.bottom, 1);
          this.lines.splice(start + this.row, 0, []);
        }
        break;
      }
      case "M": {
        const start = this.offset;
        for (let k = 0; k < n(0); k++) {
          this.lines.splice(start + this.row, 1);
          this.lines.splice(start + this.bottom, 0, []);
        }
        break;
      }
      case "S":
        this.scrollUp(n(0));
        break;
      case "T":
        this.scrollDown(n(0));
        break;
      case "r":
        this.top = Math.max(0, n(0) - 1);
        this.bottom = Math.min(this.rows - 1, n(1, this.rows) - 1);
        this.row = 0;
        this.col = 0;
        break;
      case "s":
        this.saved = { row: this.row, col: this.col };
        break;
      case "u":
        this.row = this.saved.row;
        this.col = this.saved.col;
        break;
      case "m":
        this.sgr(params);
        break;
      default:
        break;
    }
  }

  private altScreen(on: boolean): void {
    if (on && !this.alt) {
      this.alt = { lines: this.lines, row: this.row, col: this.col };
      this.lines = [];
      for (let i = 0; i < this.rows; i++) this.lines.push([]);
      this.row = 0;
      this.col = 0;
    } else if (!on && this.alt) {
      this.lines = this.alt.lines;
      this.row = this.alt.row;
      this.col = this.alt.col;
      this.alt = null;
    }
  }

  private sgr(params: string): void {
    const p = params === "" ? [0] : params.split(/[;:]/).map((x) => Number(x) || 0);
    let st = { ...this.style };
    for (let k = 0; k < p.length; k++) {
      const v = p[k]!;
      if (v === 0) st = { ...PLAIN };
      else if (v === 1) st.bold = true;
      else if (v === 2) st.dim = true;
      else if (v === 3) st.italic = true;
      else if (v === 4) st.underline = true;
      else if (v === 7) st.inverse = true;
      else if (v === 22) {
        st.bold = false;
        st.dim = false;
      } else if (v === 23) st.italic = false;
      else if (v === 24) st.underline = false;
      else if (v === 27) st.inverse = false;
      else if (v >= 30 && v <= 37) st.fg = BASE[v - 30]!;
      else if (v >= 90 && v <= 97) st.fg = BASE[v - 90 + 8]!;
      else if (v >= 40 && v <= 47) st.bg = BASE[v - 40]!;
      else if (v >= 100 && v <= 107) st.bg = BASE[v - 100 + 8]!;
      else if (v === 39) st.fg = null;
      else if (v === 49) st.bg = null;
      else if (v === 38 || v === 48) {
        let c: string | null = null;
        if (p[k + 1] === 5) {
          c = color256(p[k + 2] ?? 0);
          k += 2;
        } else if (p[k + 1] === 2) {
          c = `rgb(${p[k + 2] ?? 0},${p[k + 3] ?? 0},${p[k + 4] ?? 0})`;
          k += 4;
        }
        if (v === 38) st.fg = c;
        else st.bg = c;
      }
    }
    this.style = st;
  }

  /** The text of the screen and the scrollback, for copying and for tests. */
  text(): string {
    return this.lines
      .map((l) =>
        l
          .map((c) => c.ch)
          .join("")
          .replace(/\s+$/, ""),
      )
      .join("\n")
      .replace(/\n+$/, "");
  }
}

/** The bytes a key sends to the shell, as a terminal sends them. null: the key is not for the shell. */
export function keyBytes(e: {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): string | null {
  if (e.metaKey) return null;
  const k = e.key;
  if (e.ctrlKey && k.length === 1) {
    const c = k.toLowerCase();
    if (c >= "a" && c <= "z") return String.fromCharCode(c.charCodeAt(0) - 96);
    if (c === "[") return "\x1b";
    if (c === "\\") return "\x1c";
    if (c === "]") return "\x1d";
    if (c === " ") return "\x00";
    return null;
  }
  const map: Record<string, string> = {
    Enter: "\r",
    Backspace: "\x7f",
    Tab: "\t",
    Escape: "\x1b",
    ArrowUp: "\x1b[A",
    ArrowDown: "\x1b[B",
    ArrowRight: "\x1b[C",
    ArrowLeft: "\x1b[D",
    Home: "\x1b[H",
    End: "\x1b[F",
    Delete: "\x1b[3~",
    PageUp: "\x1b[5~",
    PageDown: "\x1b[6~",
    Insert: "\x1b[2~",
  };
  if (k === "Tab" && e.shiftKey) return "\x1b[Z";
  if (map[k]) return (e.altKey && k.startsWith("Arrow") ? "\x1b" : "") + map[k]!;
  if (k.length === 1) return (e.altKey ? "\x1b" : "") + k;
  return null;
}
