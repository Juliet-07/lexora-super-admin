import { Extension, Node, mergeAttributes, type Editor } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import {
  DEMOTE,
  LX_KINDS,
  PROMOTE,
  newId,
  numberKinds,
  type LxKind,
  type Numbered,
} from "@/lib/houseStyle";

/**
 * The contract house style as a TipTap extension.
 *
 * A top-level paragraph gets a type (`lxKind`: h, c1, c2, a, r, cont, sch). The
 * number (`lxN`) and the indents (`lxNp`, `lxW`) are worked out from the order
 * of the paragraphs after every change and stored on the paragraph, so the
 * saved HTML is the same as the tenant editor's:
 *
 *   <p data-lx="c1" data-n="1.1" style="--w: 48px">…</p>
 *
 * Cross-references are inline atoms (`lxRef`) that show the current number of
 * the paragraph they point at.
 *
 * Paragraphs inside tables, lists and quotes are never numbered.
 */

const isKind = (v: unknown): v is LxKind =>
  typeof v === "string" && (LX_KINDS as string[]).includes(v);

const px = (v: unknown) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : null;
};

export const LxRef = Node.create({
  name: "lxRef",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      target: { default: "" },
      label: { default: "?" },
    };
  },
  parseHTML() {
    return [
      {
        tag: "span[data-lx-ref]",
        getAttrs: (el) => ({
          target: (el as HTMLElement).getAttribute("data-lx-ref") ?? "",
          label: (el as HTMLElement).textContent ?? "?",
        }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-lx-ref": node.attrs.target,
        contenteditable: "false",
      }),
      node.attrs.label,
    ];
  },
});

export interface HouseParagraph {
  pos: number;
  kind: LxKind;
  id: string;
  num: string;
  ref: string;
  text: string;
}

/** The numbered paragraphs of a document, in order. */
export function houseParagraphs(editor: Editor): HouseParagraph[] {
  const out: HouseParagraph[] = [];
  const items: { kind: LxKind; hasTitle: boolean; word?: string }[] = [];
  const raw: { pos: number; kind: LxKind; id: string; text: string }[] = [];
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name !== "paragraph" || !isKind(node.attrs.lxKind)) return;
    const text = node.textContent.replace(/\s+/g, " ").trim();
    raw.push({
      pos: offset,
      kind: node.attrs.lxKind,
      id: (node.attrs.lxId as string) || "",
      text,
    });
    items.push({
      kind: node.attrs.lxKind,
      hasTitle: !!text,
      word: (node.attrs.lxWord as string) || undefined,
    });
  });
  const nums = numberKinds(items);
  raw.forEach((r, i) => out.push({ ...r, num: nums[i].num, ref: nums[i].ref }));
  return out;
}

export const lxNumberingKey = new PluginKey("lxNumbering");
const numberingKey = lxNumberingKey;

export const HouseStyle = Extension.create({
  name: "houseStyle",
  // its Enter / Tab / Backspace come before the editor's own
  priority: 200,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          lxKind: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const k = el.getAttribute("data-lx");
              return isKind(k) ? k : null;
            },
            renderHTML: (a: { lxKind?: string | null }) =>
              a.lxKind ? { "data-lx": a.lxKind } : {},
          },
          lxN: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-n"),
            renderHTML: (a: { lxN?: string | null }) =>
              a.lxN ? { "data-n": a.lxN } : {},
          },
          lxId: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-lx-id"),
            renderHTML: (a: { lxId?: string | null }) =>
              a.lxId ? { "data-lx-id": a.lxId } : {},
          },
          lxWord: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-lx-word"),
            renderHTML: (a: { lxWord?: string | null }) =>
              a.lxWord ? { "data-lx-word": a.lxWord } : {},
          },
          lxNp: {
            default: null,
            parseHTML: (el: HTMLElement) =>
              px(el.style.getPropertyValue("--np")),
            renderHTML: (a: { lxNp?: number | null }) =>
              a.lxNp ? { style: `--np: ${a.lxNp}px` } : {},
          },
          lxW: {
            default: null,
            parseHTML: (el: HTMLElement) =>
              px(el.style.getPropertyValue("--w")),
            renderHTML: (a: { lxW?: number | null }) =>
              a.lxW ? { style: `--w: ${a.lxW}px` } : {},
          },
        },
      },
    ];
  },

  addExtensions() {
    return [LxRef];
  },

  addCommands() {
    return {
      /** Gives the selected top-level paragraphs a type (null = ordinary). */
      setLxKind:
        (kind: LxKind | null) =>
        ({ state, tr, dispatch }: any) => {
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node: any, pos: number) => {
            if (node.type.name !== "paragraph") return;
            if (state.doc.resolve(pos).depth !== 0) return;
            tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              lxKind: kind,
              ...(kind === null
                ? { lxN: null, lxNp: null, lxW: null, lxWord: null, lxId: null }
                : kind !== "sch"
                  ? { lxWord: null }
                  : {}),
            });
          });
          dispatch?.(tr);
          return true;
        },
      /** One numbering level down (+1) or up (-1). */
      moveLxLevel:
        (dir: 1 | -1) =>
        ({ editor, commands }: any) => {
          const cur = (editor.getAttributes("paragraph").lxKind ?? "p") as
            LxKind | "p";
          const next = (dir === 1 ? DEMOTE : PROMOTE)[cur];
          return commands.setLxKind(next === "p" ? null : next);
        },
      /** A cross-reference to the numbered paragraph at `pos`. */
      insertLxRef:
        (pos: number) =>
        ({ state, tr, dispatch }: any) => {
          const node = state.doc.nodeAt(pos);
          if (!node) return false;
          let id = node.attrs.lxId as string | null;
          if (!id) {
            id = newId();
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, lxId: id });
          }
          const ref = state.schema.nodes.lxRef.create({
            target: id,
            label: "…",
          });
          tr.replaceSelectionWith(ref, false);
          dispatch?.(tr);
          return true;
        },
    } as any;
  },

  addKeyboardShortcuts() {
    const inTopLevelParagraph = (editor: Editor) => {
      const { $from } = editor.state.selection;
      return $from.depth === 1 && $from.parent.type.name === "paragraph";
    };
    return {
      // Enter at the end of a heading starts a clause; after a schedule
      // heading, ordinary text. Everything else repeats its own type.
      Enter: ({ editor }) => {
        if (!inTopLevelParagraph(editor)) return false;
        const kind = editor.getAttributes("paragraph").lxKind as LxKind | null;
        if (!kind) return false;
        const next: LxKind | null =
          kind === "h" ? "c1" : kind === "sch" ? null : kind;
        return editor
          .chain()
          .splitBlock()
          .updateAttributes("paragraph", {
            lxKind: next,
            lxId: null,
            ...(next === null
              ? { lxN: null, lxNp: null, lxW: null, lxWord: null }
              : {}),
          })
          .run();
      },
      Tab: ({ editor }) => {
        if (!inTopLevelParagraph(editor)) return false;
        return (editor.commands as any).moveLxLevel(1);
      },
      "Shift-Tab": ({ editor }) => {
        if (!inTopLevelParagraph(editor)) return false;
        const kind = editor.getAttributes("paragraph").lxKind;
        if (!kind) return false;
        return (editor.commands as any).moveLxLevel(-1);
      },
      // Backspace at the start of (a), (i) or 1.1.1 lifts it one level
      Backspace: ({ editor }) => {
        const { empty, $from } = editor.state.selection;
        if (!empty || $from.parentOffset !== 0 || !inTopLevelParagraph(editor))
          return false;
        const kind = editor.getAttributes("paragraph").lxKind;
        if (kind === "a" || kind === "r" || kind === "c2")
          return (editor.commands as any).moveLxLevel(-1);
        return false;
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: numberingKey,
        // After every change: renumber, keep ids unique, refresh references.
        appendTransaction(trs, _old, state) {
          if (
            !trs.some((t) => t.docChanged) &&
            !trs.some((t) => t.getMeta(numberingKey))
          )
            return null;
          const { doc } = state;
          const paras: { pos: number; node: any }[] = [];
          doc.forEach((node, offset) => {
            if (node.type.name === "paragraph" && isKind(node.attrs.lxKind))
              paras.push({ pos: offset, node });
          });
          const nums: Numbered[] = numberKinds(
            paras.map((p) => ({
              kind: p.node.attrs.lxKind as LxKind,
              hasTitle: !!p.node.textContent.trim(),
              word: p.node.attrs.lxWord || undefined,
            })),
          );
          const tr = state.tr;
          let changed = false;
          const seen = new Set<string>();
          const byId = new Map<string, Numbered>();
          paras.forEach((p, i) => {
            const n = nums[i];
            const want = {
              lxN: n.num || null,
              lxNp: n.np ? Math.round(n.np * 100) / 100 : null,
              lxW: n.w ? Math.round(n.w * 100) / 100 : null,
            };
            let id = (p.node.attrs.lxId as string) || null;
            if (id && seen.has(id)) id = null; // a copy made by pressing Enter
            if (id) {
              seen.add(id);
              byId.set(id, n);
            }
            if (
              p.node.attrs.lxN !== want.lxN ||
              (p.node.attrs.lxNp ?? null) !== want.lxNp ||
              (p.node.attrs.lxW ?? null) !== want.lxW ||
              (p.node.attrs.lxId || null) !== id
            ) {
              tr.setNodeMarkup(p.pos, undefined, {
                ...p.node.attrs,
                ...want,
                lxId: id,
              });
              changed = true;
            }
          });
          doc.descendants((node, pos) => {
            if (node.type.name !== "lxRef") return;
            const t = byId.get(node.attrs.target);
            const label = t ? t.ref : "[deleted reference]";
            if (node.attrs.label !== label) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, label });
              changed = true;
            }
          });
          return changed ? tr : null;
        },
      }),
    ];
  },
});
