/**
 * Lexora house style for contracts.
 *
 * A contract paragraph carries its TYPE, never its number:
 *
 *   <p data-lx="h">Definitions</p>            → "1.  DEFINITIONS"
 *   <p data-lx="c1">…</p>                     → "1.1"
 *   <p data-lx="c2">…</p>                     → "1.1.1"
 *   <p data-lx="a">…</p>                      → "(a)"
 *   <p data-lx="r">…</p>                      → "(i)"
 *   <p data-lx="cont">…</p>                   → run-on text under a clause
 *   <p data-lx="sch">Fees</p>                 → "SCHEDULE 1: FEES" (new page)
 *
 * The numbers are worked out here, from the order of the paragraphs, and
 * written to `data-n` after every edit — so adding, moving or deleting a
 * clause renumbers everything, and a cross-reference
 * (<span data-lx-ref="id">4.2</span>) always shows the clause's current number.
 * The stylesheet (src/styles/houseStyle.css) draws `data-n` in a hanging
 * indent; the server's PDF renderer works the same numbers out for itself.
 *
 * Documents without `data-lx` are untouched — they are exactly as they were.
 *
 * The same module (and the same tests) live in the tenant and super-admin
 * apps; the numbering rules also exist, in the same form, in the engine
 * (src/common/utils/contract-house-style.util.ts).
 */

export type LxKind = "h" | "c1" | "c2" | "a" | "r" | "cont" | "sch";

export const LX_KINDS: LxKind[] = ["h", "c1", "c2", "a", "r", "cont", "sch"];

export const KIND_LABEL: Record<LxKind, string> = {
  h: "Clause heading",
  c1: "Clause 1.1",
  c2: "Sub-clause 1.1.1",
  a: "Paragraph (a)",
  r: "Sub-paragraph (i)",
  cont: "Run-on text",
  sch: "Schedule heading",
};

export const HOUSE = {
  font: "Aptos",
  fontStack: 'Aptos, "Aptos Display", Calibri, "Segoe UI", Arial, sans-serif',
  fontSizePt: 11,
  lineHeight: 1.15,
  paragraphAfterPt: 6,
  headingBeforePt: 12,
  headingAfterPt: 6,
  /** width of the number column, in twips (1/20 pt) */
  numberColumnTw: { c1: 720, c2: 864, a: 576, r: 648 },
  mergeFieldColour: "#6C5CE7",
};

const px = (tw: number) => tw / 15;
const W = {
  c1: px(HOUSE.numberColumnTw.c1),
  c2: px(HOUSE.numberColumnTw.c2),
  a: px(HOUSE.numberColumnTw.a),
  r: px(HOUSE.numberColumnTw.r),
};

/** One step deeper / shallower in the numbering (Tab / Shift+Tab). */
export const DEMOTE: Record<LxKind | "p", LxKind | "p"> = {
  h: "c1",
  c1: "a",
  c2: "a",
  a: "r",
  r: "r",
  cont: "a",
  sch: "sch",
  p: "c1",
};
export const PROMOTE: Record<LxKind | "p", LxKind | "p"> = {
  r: "a",
  a: "c1",
  c2: "c1",
  c1: "h",
  cont: "c1",
  h: "h",
  sch: "sch",
  p: "p",
};

const ROMAN = [
  "i",
  "ii",
  "iii",
  "iv",
  "v",
  "vi",
  "vii",
  "viii",
  "ix",
  "x",
  "xi",
  "xii",
  "xiii",
  "xiv",
  "xv",
  "xvi",
  "xvii",
  "xviii",
  "xix",
  "xx",
];

export function alphaLabel(n: number): string {
  let s = "";
  let k = n - 1;
  do {
    s = String.fromCharCode(97 + (k % 26)) + s;
    k = Math.floor(k / 26) - 1;
  } while (k >= 0);
  return s;
}
export const romanLabel = (n: number) => ROMAN[n - 1] ?? String(n);

// ─────────────────────────────────────────────────────────────
// Numbering — pure, identical to the engine's copy
// ─────────────────────────────────────────────────────────────

export interface KindInput {
  kind: LxKind;
  /** a schedule with a title gets a colon: "SCHEDULE 1: FEES" */
  hasTitle?: boolean;
  /** "SCHEDULE" (default), "ANNEX", "APPENDIX"… */
  word?: string;
}
export interface Numbered {
  /** what is printed in the margin: "1.", "1.1", "(a)", "SCHEDULE 1:" */
  num: string;
  /** how a cross-reference names it: "1", "1.1", "1(a)", "Schedule 1" */
  ref: string;
  /** left indent of the paragraph, px */
  np: number;
  /** width of the number column, px (0 where there is none) */
  w: number;
}

export function numberKinds(items: KindInput[]): Numbered[] {
  const out: Numbered[] = [];
  let h = 0,
    c1 = 0,
    c2 = 0,
    a = 0,
    r = 0,
    s = 0;
  let cText = 0; // where the text of the last clause starts
  let aPos = 0;
  let lastRef = ""; // reference of the last clause paragraph
  let aRef = "";
  for (const it of items) {
    switch (it.kind) {
      case "h":
        h++;
        c1 = c2 = a = r = 0;
        cText = 0;
        lastRef = String(h);
        out.push({ num: `${h}.`, ref: String(h), np: 0, w: 0 });
        break;
      case "sch": {
        s++;
        h = c1 = c2 = a = r = 0;
        cText = 0;
        lastRef = "";
        const word = (it.word || "SCHEDULE").toUpperCase();
        out.push({
          num: `${word} ${s}${it.hasTitle ? ":" : ""}`,
          ref: `${word.charAt(0)}${word.slice(1).toLowerCase()} ${s}`,
          np: 0,
          w: 0,
        });
        break;
      }
      case "c1": {
        c1++;
        c2 = a = r = 0;
        const n = h ? `${h}.${c1}` : `${c1}.`;
        lastRef = h ? n : String(c1);
        cText = W.c1;
        out.push({ num: n, ref: lastRef, np: 0, w: W.c1 });
        break;
      }
      case "c2": {
        c2++;
        a = r = 0;
        const n = `${h ? `${h}.${c1 || 1}` : c1 || 1}.${c2}`;
        lastRef = n;
        cText = W.c1 + W.c2;
        out.push({ num: n, ref: n, np: W.c1, w: W.c2 });
        break;
      }
      case "a": {
        a++;
        r = 0;
        const l = alphaLabel(a);
        aPos = cText;
        aRef = `${lastRef || h}(${l})`;
        out.push({ num: `(${l})`, ref: aRef, np: aPos, w: W.a });
        break;
      }
      case "r": {
        r++;
        const l = romanLabel(r);
        out.push({
          num: `(${l})`,
          ref: `${aRef}(${l})`,
          np: aPos + W.a,
          w: W.r,
        });
        break;
      }
      default: // cont
        out.push({ num: "", ref: "", np: cText, w: 0 });
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// Reading a document
// ─────────────────────────────────────────────────────────────

export const kindOf = (el: Element | null | undefined): LxKind | null => {
  const k = el?.getAttribute?.("data-lx");
  return k && (LX_KINDS as string[]).includes(k) ? (k as LxKind) : null;
};

/** Paragraphs that take part in the numbering (not those inside a table). */
export function lxBlocks(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-lx]")).filter(
    (el) => kindOf(el) && !el.closest("td,th,li"),
  );
}

export interface OutlineEntry {
  el: HTMLElement;
  kind: LxKind;
  id: string;
  num: string;
  ref: string;
  text: string;
}

const textOf = (el: Element) =>
  (el.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();

export const hasHouseStyle = (html: string) => /data-lx="/.test(html || "");

/**
 * Works out the numbers and indents, writes them onto the paragraphs, and
 * refreshes every cross-reference. Safe to call after every keystroke: it only
 * touches what has actually changed (so the caret never moves).
 */
export function annotate(root: HTMLElement): OutlineEntry[] {
  const blocks = lxBlocks(root);
  const nums = numberKinds(
    blocks.map((el) => ({
      kind: kindOf(el) as LxKind,
      hasTitle: !!textOf(el),
      word: el.getAttribute("data-lx-word") || undefined,
    })),
  );
  const entries: OutlineEntry[] = [];
  blocks.forEach((el, i) => {
    const kind = kindOf(el) as LxKind;
    const n = nums[i];
    if (n.num) {
      if (el.getAttribute("data-n") !== n.num) el.setAttribute("data-n", n.num);
    } else if (el.hasAttribute("data-n")) el.removeAttribute("data-n");
    setVar(el, "--np", n.np ? `${round(n.np)}px` : "");
    setVar(el, "--w", n.w ? `${round(n.w)}px` : "");
    entries.push({
      el,
      kind,
      id: el.getAttribute("data-lx-id") ?? "",
      num: n.num,
      ref: n.ref,
      text: textOf(el),
    });
  });
  dedupeIds(blocks);
  const byId = new Map<string, Numbered>();
  blocks.forEach((el, i) => {
    const id = el.getAttribute("data-lx-id");
    if (id) byId.set(id, nums[i]);
  });
  root.querySelectorAll<HTMLElement>("[data-lx-ref]").forEach((span) => {
    const target = byId.get(span.getAttribute("data-lx-ref") ?? "");
    const want = target ? target.ref : "[deleted reference]";
    if (span.textContent !== want) span.textContent = want;
  });
  return entries;
}

const round = (n: number) => Math.round(n * 100) / 100;

function setVar(el: HTMLElement, name: string, value: string) {
  if ((el.style.getPropertyValue(name) || "") === value) return;
  if (value) el.style.setProperty(name, value);
  else el.style.removeProperty(name);
  if (!el.getAttribute("style")) el.removeAttribute("style");
}

// Pressing Enter copies a paragraph's attributes onto the new one; an id must
// stay unique, so a copy loses it.
function dedupeIds(blocks: HTMLElement[]) {
  const seen = new Set<string>();
  for (const el of blocks) {
    const id = el.getAttribute("data-lx-id");
    if (!id) continue;
    if (seen.has(id)) el.removeAttribute("data-lx-id");
    else seen.add(id);
  }
}

// ─────────────────────────────────────────────────────────────
// Jumping to a clause
// ─────────────────────────────────────────────────────────────

/**
 * A brief highlight, so the eye finds the clause. It is drawn with the Web
 * Animations API rather than a class, because an editor that manages its own
 * DOM (TipTap) would redraw a paragraph whose attributes were changed.
 */
export function flashElement(el: HTMLElement) {
  if (typeof el.animate === "function") {
    el.animate(
      [
        { backgroundColor: "rgba(255, 214, 10, 0.45)" },
        { backgroundColor: "rgba(255, 214, 10, 0)" },
      ],
      { duration: 1600, easing: "ease-out" },
    );
    return;
  }
  el.classList.remove("lx-flash");
  void el.offsetWidth;
  el.classList.add("lx-flash");
  setTimeout(() => el.classList.remove("lx-flash"), 1500);
}

/** Scrolls a paragraph into view and flashes it so the eye finds it. */
export function jumpTo(el: HTMLElement) {
  el.scrollIntoView({ block: "start", behavior: "smooth" });
  flashElement(el);
}

/**
 * The paragraph a cross-reference points to: looked for in the reference's
 * own document first (the nearest ancestor that holds it), so two copies of a
 * contract on one page (an editor and a preview) each jump within themselves.
 */
export function findRefTarget(ref: Element): HTMLElement | null {
  const id = ref.getAttribute("data-lx-ref");
  if (!id) return null;
  const sel = `[data-lx-id="${id.replace(/["\\]/g, "")}"]`;
  let scope: Element | null = ref.parentElement;
  while (scope) {
    const hit = scope.querySelector<HTMLElement>(sel);
    if (hit) return hit;
    scope = scope.parentElement;
  }
  return null;
}

/**
 * Makes every cross-reference in the app clickable: one listener on the
 * document, so it covers editors, previews and read-only views alike.
 * Returns a function that removes it.
 */
export function installRefJump(doc: Document = document): () => void {
  const onClick = (e: MouseEvent) => {
    const t = e.target as Element | null;
    const ref = t?.closest?.("[data-lx-ref]");
    if (!ref || e.defaultPrevented) return;
    const target = findRefTarget(ref);
    if (!target) return;
    e.preventDefault();
    jumpTo(target);
  };
  doc.addEventListener("click", onClick);
  return () => doc.removeEventListener("click", onClick);
}

export const newId = () =>
  "b" +
  Math.random().toString(36).slice(2, 8) +
  Date.now().toString(36).slice(-3);

/** Contents entries: clause headings and schedules, optionally 1.1 clauses. */
export function outline(
  entries: OutlineEntry[],
  withSubClauses = false,
): OutlineEntry[] {
  return entries.filter(
    (e) =>
      e.kind === "h" ||
      e.kind === "sch" ||
      (withSubClauses && e.kind === "c1" && !!e.text),
  );
}

// ─────────────────────────────────────────────────────────────
// Changing a paragraph's type
// ─────────────────────────────────────────────────────────────

/** Gives a paragraph a type (or takes it away with "p"). */
export function setKind(el: HTMLElement, kind: LxKind | "p") {
  if (kind === "p") {
    el.removeAttribute("data-lx");
    el.removeAttribute("data-n");
    el.removeAttribute("data-lx-word");
    el.style.removeProperty("--np");
    el.style.removeProperty("--w");
    if (!el.getAttribute("style")) el.removeAttribute("style");
    return;
  }
  el.setAttribute("data-lx", kind);
  if (kind !== "sch") el.removeAttribute("data-lx-word");
}

/** A cross-reference to a numbered paragraph (it gets an id if it has none). */
export function referenceHtml(target: HTMLElement, label: string): string {
  let id = target.getAttribute("data-lx-id");
  if (!id) {
    id = newId();
    target.setAttribute("data-lx-id", id);
  }
  return `<span data-lx-ref="${id}" contenteditable="false">${escapeHtml(label)}</span>`;
}

// ─────────────────────────────────────────────────────────────
// Text clean-up shared by Format document and Import
// ─────────────────────────────────────────────────────────────

export const escapeHtml = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => escapeHtml(s).replace(/"/g, "&quot;");

const clean = (s: string) =>
  String(s)
    .replace(/ /g, " ")
    .replace(/[\t ]+/g, " ")
    .replace(/\s+([,.;:)])/g, "$1")
    .replace(/\(\s+/g, "(")
    .trim();

const plainText = (html: string) =>
  String(html || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");

const isUpperHeading = (t: string) =>
  /[A-Z]/.test(t) &&
  t === t.toUpperCase() &&
  t.length < 110 &&
  !/[.;:]$/.test(t);

/** "Term" → "<b>Term</b>" — a defined term is always in bold. */
export function boldDefinedTerms(html: string): { html: string; n: number } {
  let n = 0;
  const out = html.replace(
    /(["“])(?!<b>)([A-Z][A-Za-z0-9'’&;\- ]{0,70}?)(["”])/g,
    (m, o, w, c) => {
      if (w.split(" ").length > 7) return m;
      n++;
      return `${o}<b>${w}</b>${c}`;
    },
  );
  return { html: out, n };
}

/** Collapses double spaces and removes spaces before punctuation in text (not in tags). */
export function tidySpacing(html: string): string {
  return html
    .replace(/&nbsp;| /g, " ")
    .replace(
      /(>|^)([^<]*)/g,
      (_m, a, txt) => a + txt.replace(/[\t ]{2,}/g, " "),
    )
    .replace(
      /(>|^)([^<]*)/g,
      (_m, a, txt) => a + txt.replace(/ +([,.;:])/g, "$1"),
    )
    .trim();
}

// ─────────────────────────────────────────────────────────────
// Format document
// ─────────────────────────────────────────────────────────────

export interface FormatStats {
  /** typed numbers turned into automatic numbering */
  renumbered: number;
  /** spacing fixed */
  spacing: number;
  /** defined terms put in bold */
  terms: number;
  /** fonts / sizes / alignments reset to the house style */
  fonts: number;
}

const isBlockTag = /^(P|DIV|H1|H2|H3)$/;

/** Leading text blocks of the document (not table cells or list items). */
function textBlocks(root: HTMLElement): HTMLElement[] {
  // a browser's <div> line breaks become paragraphs first
  root.querySelectorAll<HTMLElement>("div").forEach((d) => {
    if (d.closest("td,th,li,[data-contract-part='toc']")) return;
    if (d.querySelector("p,div,table,ul,ol,h1,h2,h3,blockquote")) return;
    const p = d.ownerDocument.createElement("p");
    for (const a of Array.from(d.attributes)) p.setAttribute(a.name, a.value);
    while (d.firstChild) p.appendChild(d.firstChild);
    d.replaceWith(p);
  });
  return Array.from(root.querySelectorAll<HTMLElement>("p,h1,h2,h3")).filter(
    (el) =>
      isBlockTag.test(el.tagName) &&
      !el.closest("td,th,li,blockquote,[data-toc-entry]") &&
      !el.hasAttribute("data-toc-heading"),
  );
}

/** Removes the first `n` characters of an element's text, wherever they sit. */
function stripLeading(el: HTMLElement, n: number) {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let left = n;
  const dead: Node[] = [];
  let node: Node | null;
  while (left > 0 && (node = walker.nextNode())) {
    const t = node as Text;
    if (t.data.length <= left) {
      left -= t.data.length;
      dead.push(t);
    } else {
      t.data = t.data.slice(left);
      left = 0;
    }
  }
  dead.forEach((d) => {
    const parent = d.parentNode as HTMLElement | null;
    d.parentNode?.removeChild(d);
    // an inline wrapper left empty (<b></b>) goes too
    let p = parent;
    while (p && p !== el && !p.textContent && !p.querySelector("img,br")) {
      const up = p.parentNode as HTMLElement | null;
      p.remove();
      p = up;
    }
  });
  // text now starts with a space left over from "1.1 text"
  const first = el.ownerDocument
    .createTreeWalker(el, NodeFilter.SHOW_TEXT)
    .nextNode() as Text | null;
  if (first) first.data = first.data.replace(/^\s+/, "");
}

export function formatDocument(
  root: HTMLElement,
  opts: { houseFonts?: boolean } = { houseFonts: true },
): FormatStats {
  const st: FormatStats = { renumbered: 0, spacing: 0, terms: 0, fonts: 0 };
  const blocks = textBlocks(root);
  let lastA = 0; // the last (a) in the current run, to tell (i) from (a)…(h),(i)
  let inSchedule = false;

  blocks.forEach((el, idx) => {
    if (el.querySelector("img")) return;
    const text = (el.textContent ?? "").replace(/ /g, " ");
    if (!text.trim()) return;
    let kind: LxKind | "p" = kindOf(el) ?? "p";
    const isHeadingTag = /^H[1-3]$/.test(el.tagName);

    // ── spacing
    const before = el.innerHTML;
    const tidy = tidySpacing(before);
    if (tidy !== before) {
      el.innerHTML = tidy;
      st.spacing++;
    }

    // ── fonts and sizes
    if (opts.houseFonts) {
      let touched = false;
      el.querySelectorAll<HTMLElement>("[style],font").forEach((n) => {
        if (n.tagName === "FONT") {
          n.removeAttribute("face");
          n.removeAttribute("size");
          touched = true;
        }
        if (n.style?.fontFamily || n.style?.fontSize) {
          n.style.removeProperty("font-family");
          n.style.removeProperty("font-size");
          touched = true;
        }
        if (n.tagName === "SPAN" && !n.getAttribute("style"))
          n.removeAttribute("style");
      });
      el.querySelectorAll<HTMLElement>(
        "span:not([style]):not([data-merge]):not([data-lx-ref]):not([class]):not([data-tc]),font:not([color])",
      ).forEach((n) => {
        if (n.attributes.length === 0 || n.tagName === "FONT") {
          n.replaceWith(...Array.from(n.childNodes));
          touched = true;
        }
      });
      if (el.style.fontFamily || el.style.fontSize) {
        el.style.removeProperty("font-family");
        el.style.removeProperty("font-size");
        touched = true;
      }
      if (touched) st.fonts++;
    }

    const t = clean(el.textContent ?? "");
    let m: RegExpMatchArray | null;

    // ── schedules: "SCHEDULE 1: FEES", "Annex A"
    const sched = t.match(
      /^(SCHEDULE|ANNEX|ANNEXURE|APPENDIX|EXHIBIT)\s+([0-9A-Z]+)\s*[:.\-–]?\s*(.*)$/i,
    );
    if (
      sched &&
      (kind === "sch" ||
        ((isHeadingTag || isUpperHeading(t) || !sched[3]) && t.length < 110))
    ) {
      const word = sched[1].toUpperCase();
      const full = el.textContent ?? "";
      const lead = full.match(
        /^\s*(SCHEDULE|ANNEX|ANNEXURE|APPENDIX|EXHIBIT)\s+[0-9A-Za-z]+\s*[:.\-–]?\s*/i,
      );
      if (lead) stripLeading(el, lead[0].length);
      kind = "sch";
      el.setAttribute("data-lx-word", word);
      inSchedule = true;
      lastA = 0;
      st.renumbered++;
    } else if (kind === "h" || (kind === "p" && isHeadingTag)) {
      // a heading with a typed number: "1. DEFINITIONS"
      const lead = (el.textContent ?? "").match(/^\s*\d{1,2}\.?\s+/);
      if (lead && kind === "h") {
        stripLeading(el, lead[0].length);
        st.renumbered++;
      } else if (
        lead &&
        isHeadingTag &&
        !/^\s*\d/.test((el.textContent ?? "").slice(lead[0].length))
      ) {
        stripLeading(el, lead[0].length);
        kind = "h";
        st.renumbered++;
      }
      if (kind === "h") {
        inSchedule = false;
        lastA = 0;
      }
    } else if (kind !== "sch") {
      const nextText = (() => {
        for (let j = idx + 1; j < blocks.length; j++) {
          const x = clean(blocks[j].textContent ?? "");
          if (x) return x;
        }
        return "";
      })();
      const hm = t.match(/^(\d{1,2})\.?\s+(.+)$/);
      const looksHeading =
        kind === "p" &&
        hm &&
        !/^\d/.test(hm[2]) &&
        (isUpperHeading(hm[2]) ||
          (hm[2].split(" ").length <= 10 &&
            !/[.;:,]$/.test(hm[2]) &&
            /^[A-Z]/.test(hm[2]) &&
            nextText.startsWith(hm[1] + ".1")));
      const lead = (re: RegExp) =>
        ((el.textContent ?? "").replace(/ /g, " ").match(re) ?? [""])[0].length;
      if (looksHeading && hm) {
        stripLeading(el, lead(/^\s*\d{1,2}\.?\s+/));
        kind = "h";
        inSchedule = false;
        lastA = 0;
        st.renumbered++;
      } else if ((m = t.match(/^(\d+\.\d+\.\d+)\.?\s+\S/))) {
        stripLeading(el, lead(/^\s*\d+\.\d+\.\d+\.?\s+/));
        kind = "c2";
        lastA = 0;
        st.renumbered++;
      } else if ((m = t.match(/^(\d+\.\d+)\.?\s+\S/))) {
        stripLeading(el, lead(/^\s*\d+\.\d+\.?\s+/));
        kind = "c1";
        lastA = 0;
        st.renumbered++;
      } else if ((m = t.match(/^\(([a-z]{1,4})\)\s*\S/))) {
        const lab = m[1];
        let roman = ROMAN.includes(lab);
        if (roman && lab.length === 1)
          roman = !!lastA && alphaLabel(lastA + 1) !== lab;
        if (roman && !lastA) roman = false;
        stripLeading(el, lead(/^\s*\([a-z]{1,4}\)\s*/));
        if (roman) kind = "r";
        else {
          kind = "a";
          lastA =
            lab.length === 1
              ? lab.charCodeAt(0) - 96
              : 26 + lab.charCodeAt(1) - 96;
        }
        st.renumbered++;
      } else if (
        kind === "c1" ||
        kind === "c2" ||
        kind === "a" ||
        kind === "r"
      ) {
        /* already structured */
      }
    }

    if (kind !== "p") {
      if (isHeadingTag) {
        const p = el.ownerDocument.createElement("p");
        while (el.firstChild) p.appendChild(el.firstChild);
        for (const a of Array.from(el.attributes))
          p.setAttribute(a.name, a.value);
        el.replaceWith(p);
        el = p;
      }
      setKind(el, kind);
      if (kind === "h" || kind === "sch") {
        el.style.removeProperty("text-align");
        el.querySelectorAll("b,strong").forEach((b) =>
          b.replaceWith(...Array.from(b.childNodes)),
        );
      } else if (
        opts.houseFonts &&
        el.style.textAlign &&
        el.style.textAlign !== "justify"
      ) {
        el.style.removeProperty("text-align");
        st.fonts++;
      }
      if (!el.getAttribute("style")) el.removeAttribute("style");
      // defined terms in bold (clauses, not headings)
      if (kind !== "h" && kind !== "sch") {
        const r = boldDefinedTerms(el.innerHTML);
        if (r.n) {
          el.innerHTML = r.html;
          st.terms += r.n;
        }
      }
    } else if (
      !isHeadingTag &&
      (el.textContent ?? "").length > 120 &&
      el.style.textAlign &&
      el.style.textAlign !== "justify" &&
      opts.houseFonts
    ) {
      el.style.removeProperty("text-align");
      st.fonts++;
    }

    // run-on text after a clause (not in a schedule) is "cont"
    void inSchedule;
  });
  return st;
}

// ─────────────────────────────────────────────────────────────
// Import / paste: plain text or HTML → house-style HTML
// ─────────────────────────────────────────────────────────────

type Line = { text: string } | { table: string[][] };

function linesFrom(input: string): Line[] {
  const s = String(input || "");
  if (/<(p|div|h\d|li|table|br)\b/i.test(s)) {
    const doc = new DOMParser().parseFromString(s, "text/html");
    const out: Line[] = [];
    const walk = (el: Element) => {
      for (const n of Array.from(el.children)) {
        const tag = n.tagName.toLowerCase();
        if (tag === "table") {
          out.push({
            table: Array.from((n as HTMLTableElement).rows).map((r) =>
              Array.from(r.cells).map((c) => clean(c.textContent ?? "")),
            ),
          });
        } else if (
          /^(p|h\d|li)$/.test(tag) ||
          (tag === "div" && !n.querySelector("p,div,table,li,h1,h2,h3,h4"))
        ) {
          n.innerHTML.split(/<br\s*\/?>/i).forEach((part) => {
            const d = doc.createElement("div");
            d.innerHTML = part;
            out.push({ text: d.textContent ?? "" });
          });
        } else walk(n);
      }
    };
    walk(doc.body);
    return out;
  }
  return s.split(/\r?\n/).map((text) => ({ text }));
}

interface Parsed {
  id: string;
  k: LxKind | "body" | "bullet" | "table";
  html: string;
  word?: string;
  orig?: string;
  rows?: string[][];
}

export interface ImportResult {
  html: string;
  /** the opening lines (title, parties) when the text had a cover */
  cover: string[];
  stats: {
    clauses: number;
    schedules: number;
    tables: number;
    references: number;
    terms: number;
  };
}

export function parseImport(input: string): ImportResult {
  const lines = linesFrom(input).filter((l) => "table" in l || clean(l.text));
  const blocks: Parsed[] = [];
  const cover: string[] = [];
  let phase: "start" | "toc" | "body" = "start";
  let lastA: { n: number } | null = null;
  let inSchedule = false;
  let lastNumbered: Parsed | null = null;
  const tocTitles: string[] = [];
  let seq = 0;
  const push = (b: Omit<Parsed, "id">) => {
    const p = { ...b, id: "b" + (++seq).toString(36) } as Parsed;
    blocks.push(p);
    return p;
  };

  for (let li = 0; li < lines.length; li++) {
    const ln = lines[li];
    if ("table" in ln) {
      push({ k: "table", html: "", rows: ln.table });
      phase = "body";
      continue;
    }
    const t = clean(ln.text);
    let m: RegExpMatchArray | null;
    if (phase !== "body" && /^(table of )?contents$/i.test(t)) {
      phase = "toc";
      continue;
    }
    const nextText = (() => {
      for (let j = li + 1; j < lines.length; j++) {
        const l = lines[j];
        if ("text" in l && l.text) return clean(l.text);
      }
      return "";
    })();
    const hm = t.match(/^(\d{1,2})\.?\s+(.+)$/);
    const heading =
      hm &&
      !/^\d/.test(hm[2]) &&
      (isUpperHeading(hm[2]) ||
        (hm[2].split(" ").length <= 10 &&
          !/[.;:,]$/.test(hm[2]) &&
          /^[A-Z]/.test(hm[2]) &&
          nextText.startsWith(hm[1] + ".1")))
        ? hm
        : null;
    if (phase === "toc") {
      const entry = t.replace(/[\s.]+\d{1,3}$/, "");
      const looksEntry =
        /\s\d{1,3}$/.test(t) ||
        /\.{3,}/.test(t) ||
        /^(\d{1,2}\.?\s|SCHEDULE|ANNEX|APPENDIX)/i.test(t);
      const same =
        tocTitles.length &&
        clean(entry).toUpperCase() === clean(tocTitles[0]).toUpperCase();
      if (
        looksEntry &&
        !same &&
        !(heading && nextText.startsWith(heading[1] + ".1"))
      ) {
        tocTitles.push(entry);
        continue;
      }
      phase = "body";
    }
    const sched = t.match(
      /^(SCHEDULE|ANNEX|ANNEXURE|APPENDIX|EXHIBIT)\s+([0-9A-Z]+)\s*[:.\-–]?\s*(.*)$/i,
    );
    if (phase === "start" && !heading && !sched) {
      cover.push(t);
      continue;
    }
    phase = "body";
    if (sched && (isUpperHeading(t) || !sched[3])) {
      inSchedule = true;
      lastNumbered = null;
      push({
        k: "sch",
        word: sched[1].toUpperCase(),
        html: escapeHtml(sched[3] || ""),
        orig: `${sched[1]} ${sched[2]}`.toLowerCase(),
      });
      continue;
    }
    if (heading) {
      inSchedule = false;
      lastA = null;
      lastNumbered = null;
      push({ k: "h", html: escapeHtml(heading[2]), orig: heading[1] });
      continue;
    }
    if ((m = t.match(/^(\d+\.\d+\.\d+)\.?\s+(.*)$/))) {
      lastA = null;
      lastNumbered = push({ k: "c2", html: escapeHtml(m[2]), orig: m[1] });
      continue;
    }
    if ((m = t.match(/^(\d+\.\d+)\.?\s+(.*)$/))) {
      lastA = null;
      lastNumbered = push({ k: "c1", html: escapeHtml(m[2]), orig: m[1] });
      continue;
    }
    if ((m = t.match(/^\(([a-z]{1,4})\)\s*(.*)$/))) {
      const lab = m[1];
      let roman = ROMAN.includes(lab);
      if (roman && lab.length === 1)
        roman = !!lastA && alphaLabel(lastA.n + 1) !== lab;
      if (roman && !lastA) roman = false;
      if (roman) push({ k: "r", html: escapeHtml(m[2]), orig: lab });
      else {
        lastA = {
          n:
            lab.length === 1
              ? lab.charCodeAt(0) - 96
              : 26 + lab.charCodeAt(1) - 96,
        };
        push({ k: "a", html: escapeHtml(m[2]), orig: lab });
      }
      lastNumbered = lastNumbered || blocks[blocks.length - 1];
      continue;
    }
    if ((m = t.match(/^[•●▪\-*]\s+(.*)$/))) {
      push({ k: "bullet", html: escapeHtml(m[1]) });
      continue;
    }
    push({
      k: lastNumbered && !inSchedule ? "cont" : "body",
      html: escapeHtml(t),
    });
  }

  // a typed contents page that repeats the headings is dropped
  for (let i = 0; i < blocks.length; i++) {
    let j = i;
    while (j < blocks.length && blocks[j].k === "h") j++;
    if (j - i >= 3) {
      const titles = blocks
        .slice(i, j)
        .map((b) => plainText(b.html).toUpperCase());
      const later = blocks
        .slice(j)
        .filter((b) => b.k === "h")
        .map((b) => plainText(b.html).toUpperCase());
      if (titles.every((x) => later.includes(x))) blocks.splice(i, j - i);
    }
  }

  // ── numbers as typed in the source → ids, so "Clause 4.2" can be linked
  const structural = blocks.filter((b): b is Parsed & { k: LxKind } =>
    ["h", "sch", "c1", "c2", "a", "r", "cont"].includes(b.k),
  );
  const nums = numberKinds(
    structural.map((b) => ({
      kind: b.k,
      hasTitle: !!plainText(b.html),
      word: b.word,
    })),
  );
  const origToIdx = new Map<string, number>();
  {
    let oc = "",
      oa = "";
    structural.forEach((b, i) => {
      if (b.k === "h") {
        oc = b.orig || "";
        origToIdx.set(b.orig || "", i);
      } else if (b.k === "sch") origToIdx.set(b.orig || "", i);
      else if (b.k === "c1" || b.k === "c2") {
        oc = b.orig || "";
        origToIdx.set(oc, i);
      } else if (b.k === "a") {
        oa = oc + "(" + (b.orig || "") + ")";
        origToIdx.set(oa, i);
      } else if (b.k === "r") origToIdx.set(oa + "(" + (b.orig || "") + ")", i);
    });
  }
  const linked = new Set<number>();
  let references = 0;
  const refSpan = (idx: number) => {
    linked.add(idx);
    references++;
    const label = nums[idx].ref;
    return `<span data-lx-ref="${structural[idx].id}" contenteditable="false">${escapeHtml(label)}</span>`;
  };
  blocks.forEach((b) => {
    if (!b.html) return;
    b.html = b.html
      .replace(
        /\b(Clauses?|clauses?|paragraphs?|Paragraphs?)\s+(\d+(?:\.\d+)*(?:\([a-z]+\))*)/g,
        (m0, w, n) => {
          const idx = origToIdx.get(n);
          return idx !== undefined ? `${w} ${refSpan(idx)}` : m0;
        },
      )
      .replace(
        /\b(Schedule|Annex|Annexure|Appendix)\s+(\d+)\b/g,
        (m0, w, n) => {
          const idx = origToIdx.get((w + " " + n).toLowerCase());
          return idx !== undefined && b.k !== "sch" ? refSpan(idx) : m0;
        },
      );
  });

  // ── emit
  let terms = 0;
  let clauses = 0;
  let schedules = 0;
  let tables = 0;
  const out: string[] = [];
  cover.forEach((c, i) => {
    out.push(
      i === 0
        ? `<p style="text-align:center"><b>${escapeHtml(c.toUpperCase())}</b></p>`
        : `<p style="text-align:center">${escapeHtml(c)}</p>`,
    );
  });
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.k === "bullet") {
      const items: string[] = [];
      while (i < blocks.length && blocks[i].k === "bullet")
        items.push(`<li>${blocks[i++].html}</li>`);
      i--;
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    if (b.k === "table") {
      tables++;
      out.push(houseTableHtml(b.rows ?? [], true));
      continue;
    }
    let html = tidySpacing(b.html);
    if (b.k !== "h" && b.k !== "sch") {
      const r = boldDefinedTerms(html);
      html = r.html;
      terms += r.n;
    }
    const idAttr = linked.has(structural.findIndex((s) => s.id === b.id))
      ? ` data-lx-id="${b.id}"`
      : "";
    if (b.k === "body") out.push(`<p>${html}</p>`);
    else {
      if (b.k === "h") clauses++;
      if (b.k === "sch") schedules++;
      const word =
        b.k === "sch" && b.word && b.word !== "SCHEDULE"
          ? ` data-lx-word="${escAttr(b.word)}"`
          : "";
      out.push(`<p data-lx="${b.k}"${word}${idAttr}>${html}</p>`);
    }
  }
  return {
    html: out.join(""),
    cover,
    stats: { clauses, schedules, tables, references, terms },
  };
}

// ─────────────────────────────────────────────────────────────
// Tables in the house style
// ─────────────────────────────────────────────────────────────

export const HOUSE_TABLE_STYLE =
  "border-collapse:collapse;width:100%;margin:0 0 6pt;";
export const HOUSE_CELL_STYLE =
  "border:1px solid #000;padding:3pt 5pt;vertical-align:top;text-align:left;";
export const HOUSE_HEADER_CELL_STYLE = `${HOUSE_CELL_STYLE}font-weight:bold;`;

export function houseTableHtml(rows: string[][], header = true): string {
  let html = `<table style="${HOUSE_TABLE_STYLE}"><tbody>`;
  rows.forEach((r, i) => {
    html += "<tr>";
    r.forEach((c) => {
      const h = header && i === 0;
      html += `<${h ? "th" : "td"} style="${h ? HOUSE_HEADER_CELL_STYLE : HOUSE_CELL_STYLE}">${escapeHtml(c) || "<br/>"}</${h ? "th" : "td"}>`;
    });
    html += "</tr>";
  });
  return `${html}</tbody></table><p><br/></p>`;
}

export function makeHouseTableHtml(
  rows: number,
  cols: number,
  header = true,
): string {
  const r = Math.min(Math.max(Math.round(rows) || 1, 1), 50);
  const c = Math.min(Math.max(Math.round(cols) || 1, 1), 12);
  return houseTableHtml(
    Array.from({ length: r }, () => Array.from({ length: c }, () => "")),
    header,
  );
}

// ─────────────────────────────────────────────────────────────
// House-style check
// ─────────────────────────────────────────────────────────────

export interface StyleIssue {
  el: HTMLElement;
  message: string;
}

const CONTRACTION =
  /\b(don't|won't|can't|isn't|aren't|doesn't|didn't|shouldn't|wouldn't|couldn't|hasn't|haven't|it's|we're|they're|you're|we'll|that's|there's|I'm|let's)\b/i;

export function checkHouseStyle(root: HTMLElement): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const blocks = Array.from(
    root.querySelectorAll<HTMLElement>("p,h1,h2,h3,li"),
  ).filter((el) => !el.closest("[data-toc-entry]"));
  for (const el of blocks) {
    const text = (el.textContent ?? "").replace(/ /g, " ");
    if (/[—–]/.test(text))
      issues.push({ el, message: "Dash (use a comma, a colon or rephrase)" });
    const c = text.match(CONTRACTION);
    if (c) issues.push({ el, message: `Contraction "${c[0]}"` });
    if (/ {2,}/.test(text)) issues.push({ el, message: "Double space" });
    const k = kindOf(el);
    if ((k === "c1" || k === "c2" || k === "a" || k === "r") && !text.trim())
      issues.push({ el, message: "Empty numbered paragraph" });
    if (
      el.querySelector(
        "[style*='font-family'],[style*='font-size'],font[face],font[size]",
      ) ||
      el.style.fontFamily ||
      el.style.fontSize
    )
      issues.push({ el, message: "Font or size differs from house style" });
    if (k && /^\s*(\d+(\.\d+)*\.?|\([a-z]{1,4}\))\s+\S/.test(text))
      issues.push({
        el,
        message: "Number typed by hand (it is added automatically)",
      });
  }
  return issues;
}

/** "111 paragraphs · Aptos 11 pt · single spacing · justified" */
export function documentSummary(root: HTMLElement): string {
  const n = lxBlocks(root).length;
  return `${n} numbered paragraph${n === 1 ? "" : "s"} · ${HOUSE.font} ${HOUSE.fontSizePt} pt · single spacing · justified`;
}
