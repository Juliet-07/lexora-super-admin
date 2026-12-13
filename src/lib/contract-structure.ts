// The parts of a contract template: a cover page, a table of contents and
// the body. The contents page is never typed — it is read off the body's
// Heading 1–3 lines — and, in a house-style body, its clause headings and
// schedules ("1. DEFINITIONS", "SCHEDULE 1: FEES") — so it cannot disagree
// with the text.

import { kindOf, numberKinds, type LxKind } from "@/lib/houseStyle";

export interface OutlineEntry {
  /** 1–3, relative to the shallowest heading in use. */
  level: number;
  /** The heading's html (text, plus any {{field}}). */
  html: string;
  text: string;
}

export function outlineOf(bodyHtml: string): OutlineEntry[] {
  if (!bodyHtml?.trim() || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(bodyHtml, "text/html");
  // numbers of the house-style paragraphs, worked out the way the editor and
  // the server do
  const house = Array.from(
    doc.querySelectorAll<HTMLElement>("[data-lx]"),
  ).filter((el) => kindOf(el) && !el.closest("td,th,li"));
  const nums = new Map<Element, string>();
  numberKinds(
    house.map((el) => ({
      kind: kindOf(el) as LxKind,
      hasTitle: !!(el.textContent ?? "").trim(),
      word: el.getAttribute("data-lx-word") || undefined,
    })),
  ).forEach((n, i) => nums.set(house[i], n.num));

  const rows = Array.from(
    doc.querySelectorAll('h1, h2, h3, [data-lx="h"], [data-lx="sch"]'),
  )
    .map((h) => {
      const k = kindOf(h);
      if (k === "h" || k === "sch") {
        const text =
          `${nums.get(h) ?? ""} ${(h.textContent ?? "").trim().toUpperCase()}`.trim();
        return { level: 1, html: text, text };
      }
      return {
        level: Number(h.tagName.slice(1)),
        html: h.innerHTML.trim(),
        text: (h.textContent ?? "").trim(),
      };
    })
    .filter((r) => r.text);
  if (!rows.length) return [];
  const top = Math.min(...rows.map((r) => r.level));
  return rows.map((r) => ({ ...r, level: r.level - top + 1 }));
}

export const hasText = (html: string) =>
  /<img\b/i.test(html) || !!html.replace(/<[^>]*>/g, "").trim();
