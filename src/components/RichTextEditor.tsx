import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  EditorContent,
  Extension,
  Mark,
  Node,
  mergeAttributes,
  useEditor,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  Bold,
  Italic,
  Strikethrough,
  Underline as UnderlineIcon,
  Indent,
  Outdent,
  Link2,
  RemoveFormatting,
  Table as TableIcon,
  List,
  ListOrdered,
  Quote,
  Undo2,
  Redo2,
  Code2,
  Minus,
  Braces,
  ChevronDown,
  Search,
  ImagePlus,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  IndentIncrease,
  IndentDecrease,
  Sparkles,
  ListTree,
  ClipboardPaste,
  Hash,
  Baseline,
  Highlighter,
} from "lucide-react";
import { toast } from "sonner";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  HouseStyle,
  lxNumberingKey,
} from "@/components/richtext/houseStyleExtension";
import {
  HouseButtons,
  HouseCheckBar,
  HouseTypeMenu,
  insertBlocks,
} from "@/components/richtext/HouseStyleControls";
import { HOUSE, parseImport } from "@/lib/houseStyle";
import { Toggle } from "@/components/ui/toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ImageUploadField } from "@/components/ImageUploadField";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { MergeFieldDef } from "@/lib/contract-merge-fields";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  className?: string;
  // When provided (and non-empty), the toolbar gains an "Insert
  // field" dropdown that types a {{token}} at the cursor — so a
  // template author doesn't have to know the exact spelling from
  // memory. Omit (or pass []) where no real generation pipeline
  // consumes these tokens yet.
  mergeFields?: MergeFieldDef[];
  // Adds an "Insert" group (image, quote, divider) to the toolbar —
  // for long-form public content such as Insights.
  images?: boolean;
  // When given, every {{token}} typed or inserted in the body is shown as
  // a chip — blue when it is in this set, amber when it isn't (a typo, or
  // a field this kind of template can't use).
  highlightTokens?: Set<string>;
  // Hands the editor to the parent once it exists (null when it goes
  // away) — lets a side panel insert at the cursor.
  onEditorReady?: (editor: Editor | null) => void;
  // Fill the parent's height and scroll the document inside, instead of
  // growing with the content.
  fill?: boolean;
  // The toolbar stays in view while the document scrolls (it sticks to the top
  // of whatever scrolls — the page, a dialog or a panel). Use this to leave room
  // when something else is pinned at the top of that scroller.
  stickyTop?: number;
  // The contract house style: paragraph types (clause, sub-clause, (a), (i),
  // schedule…) with automatic numbering, Format document, import, contents,
  // cross-references and style checks. The document shows as a page in the
  // house typeface. Without it the editor behaves exactly as before.
  houseStyle?: boolean;
}

// Shows each {{token}} as a chip. Purely visual — it adds a class around
// the characters and never changes the stored HTML, so a template saves
// exactly as typed. The set of known tokens lives in storage so the
// parent can change it (when the field list finishes loading) without
// rebuilding the editor.
const MergeTokenHighlight = Extension.create({
  name: "mergeTokenHighlight",
  addStorage() {
    return { known: undefined as Set<string> | undefined };
  },
  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: new PluginKey("mergeTokenHighlight"),
        props: {
          decorations(state) {
            const known = storage.known;
            if (!known) return DecorationSet.empty;
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return;
              for (const m of node.text.matchAll(/\{\{(\w+)\}\}/g)) {
                const from = pos + (m.index ?? 0);
                decorations.push(
                  Decoration.inline(from, from + m[0].length, {
                    class: known.has(m[1])
                      ? "merge-token"
                      : "merge-token merge-token-unknown",
                    title: known.has(m[1])
                      ? undefined
                      : "Not a known merge field — it will stay as {{" +
                        m[1] +
                        "}} in generated contracts",
                  }),
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

// Paragraph and heading alignment, stored as an inline `text-align`
// style on the block so it survives wherever the HTML is rendered or
// turned into a PDF. Left is the default and is stored as nothing.
const ALIGNABLE = ["paragraph", "heading"];
const TextAlign = Extension.create({
  name: "textAlign",
  addGlobalAttributes() {
    return [
      {
        types: ALIGNABLE,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el: HTMLElement) => el.style.textAlign || null,
            renderHTML: (attrs: { textAlign?: string | null }) =>
              attrs.textAlign
                ? { style: `text-align: ${attrs.textAlign}` }
                : {},
          },
        },
      },
    ];
  },
});

type Align = "left" | "center" | "right" | "justify";
const ALIGNMENTS: { value: Align; label: string; Icon: typeof AlignLeft }[] = [
  { value: "left", label: "Align left", Icon: AlignLeft },
  { value: "center", label: "Align center", Icon: AlignCenter },
  { value: "right", label: "Align right", Icon: AlignRight },
  { value: "justify", label: "Justify", Icon: AlignJustify },
];
const setAlign = (editor: Editor, value: Align) => {
  const textAlign = value === "left" ? null : value;
  editor
    .chain()
    .focus()
    .updateAttributes("paragraph", { textAlign })
    .updateAttributes("heading", { textAlign })
    .run();
};
const isAlign = (editor: Editor, value: Align) =>
  value === "left"
    ? !["center", "right", "justify"].some((a) =>
        editor.isActive({ textAlign: a }),
      )
    : editor.isActive({ textAlign: value });

// Font size and font family, stored as <span style="font-size: 18px;
// font-family: …"> — plain HTML that the tenant app's editor, previews, PDFs
// and emails already understand. Written here rather than pulled from a
// package so the editor needs no new dependency. Both live on ONE mark so a
// span carrying both parses back as one mark, not two competing ones.
const TextStyle = Mark.create({
  name: "textStyle",
  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (el: HTMLElement) => el.style.fontSize || null,
        renderHTML: (attrs: { size?: string | null }) =>
          attrs.size ? { style: `font-size: ${attrs.size}` } : {},
      },
      family: {
        default: null,
        parseHTML: (el: HTMLElement) => el.style.fontFamily || null,
        renderHTML: (attrs: { family?: string | null }) =>
          attrs.family ? { style: `font-family: ${attrs.family}` } : {},
      },
      color: {
        default: null,
        parseHTML: (el: HTMLElement) => el.style.color || null,
        renderHTML: (attrs: { color?: string | null }) =>
          attrs.color ? { style: `color: ${attrs.color}` } : {},
      },
      background: {
        default: null,
        parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
        renderHTML: (attrs: { background?: string | null }) =>
          attrs.background
            ? { style: `background-color: ${attrs.background}` }
            : {},
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (el: HTMLElement | string) =>
          typeof el !== "string" &&
          (el.style.fontSize ||
            el.style.fontFamily ||
            el.style.color ||
            el.style.backgroundColor)
            ? null
            : false,
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

// Changes one part of the text style and keeps the other, removing the mark
// altogether once nothing is set.
function setTextStyle(
  editor: Editor,
  patch: {
    size?: string | null;
    family?: string | null;
    color?: string | null;
    background?: string | null;
  },
) {
  const cur = editor.getAttributes("textStyle") as {
    size?: string | null;
    family?: string | null;
    color?: string | null;
    background?: string | null;
  };
  const next = {
    size: cur.size ?? null,
    family: cur.family ?? null,
    color: cur.color ?? null,
    background: cur.background ?? null,
    ...patch,
  };
  const chain = editor.chain().focus();
  if (!next.size && !next.family && !next.color && !next.background) {
    chain.unsetMark("textStyle", { extendEmptyMarkRange: true }).run();
  } else {
    chain.setMark("textStyle", next).run();
  }
}

const FONT_FAMILIES = [
  { label: "Aptos", value: "Aptos, Calibri, Arial, sans-serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Garamond", value: "Garamond, serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Calibri", value: "Calibri, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
  { label: "Tahoma", value: "Tahoma, sans-serif" },
  { label: "Cambria", value: "Cambria, serif" },
  { label: "Book Antiqua", value: "'Book Antiqua', Palatino, serif" },
];

const TEXT_COLORS = [
  "#000000",
  "#434343",
  "#7f7f7f",
  "#b91c1c",
  "#c2410c",
  "#a16207",
  "#15803d",
  "#0e7490",
  "#1d4ed8",
  "#6d28d9",
  "#be185d",
  "#6C5CE7",
];
const HIGHLIGHT_COLORS = [
  "#fef08a",
  "#bbf7d0",
  "#bae6fd",
  "#e9d5ff",
  "#fecdd3",
  "#fed7aa",
  "#e5e7eb",
];
// the house style sets sizes in points (11 pt is the house size)
const HOUSE_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

// Paragraph / heading indent, stored as an inline left margin so it survives
// wherever the HTML is shown or turned into a PDF. List items nest instead.
const INDENT_STEP = 24;
const Indentable = Extension.create({
  name: "indentable",
  addGlobalAttributes() {
    return [
      {
        types: ALIGNABLE,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el: HTMLElement) =>
              parseInt(el.style.marginLeft || "0", 10) || 0,
            renderHTML: (attrs: { indent?: number }) =>
              attrs.indent ? { style: `margin-left: ${attrs.indent}px` } : {},
          },
        },
      },
    ];
  },
});
const changeIndent = (editor: Editor, dir: 1 | -1) => {
  if (editor.isActive("listItem")) {
    const chain = editor.chain().focus();
    (dir === 1
      ? chain.sinkListItem("listItem")
      : chain.liftListItem("listItem")
    ).run();
    return;
  }
  const cur =
    (editor.getAttributes("paragraph").indent as number | undefined) ??
    (editor.getAttributes("heading").indent as number | undefined) ??
    0;
  const indent = Math.max(0, cur + dir * INDENT_STEP);
  editor
    .chain()
    .focus()
    .updateAttributes("paragraph", { indent })
    .updateAttributes("heading", { indent })
    .run();
};

// Tables are written as plain <table> with inline borders, so they look the
// same in the editor, in generated contracts, in PDFs and in e-mail — not
// only where this editor's own stylesheet is loaded.
const TABLE_STYLE = "border-collapse: collapse; width: 100%; margin: 8px 0;";
const CELL_STYLE =
  "border: 1px solid #999; padding: 4px 8px; vertical-align: top;";
const HEADER_STYLE = `${CELL_STYLE} background: #f1f5f9; font-weight: bold; text-align: left; color: #111;`;
const TableExtensions = [
  Table.configure({ resizable: false, HTMLAttributes: { style: TABLE_STYLE } }),
  TableRow,
  TableHeader.configure({ HTMLAttributes: { style: HEADER_STYLE } }),
  TableCell.configure({ HTMLAttributes: { style: CELL_STYLE } }),
];
// The house style's tables: 1 px black borders, 3 pt 5 pt padding, bold
// header row without a fill.
const HOUSE_TABLE_STYLE =
  "border-collapse: collapse; width: 100%; margin: 0 0 6pt;";
const HOUSE_CELL =
  "border: 1px solid #000; padding: 3pt 5pt; vertical-align: top; text-align: left; color: #000;";
const HouseTableExtensions = [
  Table.configure({
    resizable: false,
    HTMLAttributes: { style: HOUSE_TABLE_STYLE },
  }),
  TableRow,
  TableHeader.configure({
    HTMLAttributes: { style: `${HOUSE_CELL} font-weight: bold;` },
  }),
  TableCell.configure({ HTMLAttributes: { style: HOUSE_CELL } }),
];

const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

// A block-level picture with an optional caption. Stored as plain
// <figure><img><figcaption> HTML, so it renders as-is on the public
// site and in email — no editor-specific markup.
const ImageBlock = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: "" },
      caption: { default: "" },
    };
  },
  parseHTML() {
    return [
      {
        tag: "figure",
        priority: 60,
        getAttrs: (el) => {
          const img = (el as HTMLElement).querySelector("img");
          if (!img) return false;
          return {
            src: img.getAttribute("src"),
            alt: img.getAttribute("alt") ?? "",
            caption:
              (el as HTMLElement).querySelector("figcaption")?.textContent ??
              "",
          };
        },
      },
      {
        tag: "img[src]",
        getAttrs: (el) => ({
          src: (el as HTMLElement).getAttribute("src"),
          alt: (el as HTMLElement).getAttribute("alt") ?? "",
        }),
      },
    ];
  },
  renderHTML({ node }) {
    const img = [
      "img",
      mergeAttributes({ src: node.attrs.src, alt: node.attrs.alt || "" }),
    ];
    return node.attrs.caption
      ? ["figure", {}, img, ["figcaption", {}, node.attrs.caption]]
      : ["figure", {}, img];
  },
});

function InsertImageDialog({
  editor,
  open,
  onOpenChange,
}: {
  editor: Editor;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const reset = () => {
    setUrl("");
    setAlt("");
    setCaption("");
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Insert image</DialogTitle>
          <DialogDescription>
            Upload a picture or GIF — it is placed where your cursor is.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <ImageUploadField label="Image" value={url} onChange={setUrl} />
          <div className="space-y-1">
            <label className="text-sm font-medium">
              Alt text (describes the image)
            </label>
            <Input value={alt} onChange={(e) => setAlt(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Caption (optional)</label>
            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!/^https?:\/\//i.test(url.trim())}
            onClick={() => {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: "image",
                  attrs: {
                    src: url.trim(),
                    alt: alt.trim(),
                    caption: caption.trim(),
                  },
                })
                .run();
              onOpenChange(false);
              reset();
            }}
          >
            Insert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Inserted as plain text, not parsed as HTML — a token like
// {{scopeOfWork}} has no special HTML characters, but going through
// insertContent's HTML parser for an arbitrary string is needless
// risk; this guarantees exactly the literal characters land in the
// document for the backend's {{token}} regex to match later.
function insertMergeField(editor: Editor, token: string) {
  editor
    .chain()
    .focus()
    .insertContent({ type: "text", text: `{{${token}}}` })
    .run();
}

function MergeFieldPicker({
  editor,
  mergeFields,
}: {
  editor: Editor;
  mergeFields: MergeFieldDef[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  // Matches the token, label, or description — the list has grown
  // past 20 entries, so a tenant author scanning by eye for e.g.
  // "jurisdiction" shouldn't have to know it's spelled
  // "tenantCompanyJurisdiction" to find it.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergeFields;
    return mergeFields.filter(
      (f) =>
        f.token.toLowerCase().includes(q) ||
        f.label.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [mergeFields, query]);

  if (!mergeFields.length) return null;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery(""); // start fresh the next time it opens
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1">
          <Braces className="h-4 w-4" />
          Insert field
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        // Radix caps the content at the space actually available
        // between the trigger and the viewport edge via this CSS var,
        // but doesn't apply it as a max-height itself — on a short
        // screen (or a dialog with little room below the toolbar) the
        // field list can run past the viewport with nothing to scroll
        // it. Capping height here and making only the list (below)
        // scroll keeps the search box pinned in view.
        className="flex w-80 max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] flex-col overflow-hidden p-0"
        // Radix would otherwise move focus back to the trigger button
        // when the menu closes after inserting a field — fine, but
        // combined with autoFocus below it also fights the search
        // input for focus on open in some browsers. Left to Radix's
        // default (focus first item) on open, autoFocus here takes
        // over explicitly.
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="sticky top-0 z-10 border-b bg-popover p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              // Radix's DropdownMenu listens for printable-character
              // keydowns anywhere inside it to do its own type-ahead
              // (jump to the item starting with that letter), which
              // would otherwise steal every keystroke typed here
              // instead of letting them reach this input.
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Search fields…"
              className="h-8 pl-7 text-xs"
            />
          </div>
        </div>
        <DropdownMenuLabel className="px-2 pt-2 text-xs">
          Click to insert — filled in automatically when a document is created
          from this template
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              No fields match &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((f) => (
              <DropdownMenuItem
                key={f.token}
                onSelect={(e) => {
                  e.preventDefault(); // keep the editor focused/selection intact
                  insertMergeField(editor, f.token);
                }}
                className="flex flex-col items-start gap-0.5 py-2"
              >
                <span className="font-mono text-xs text-primary">
                  {"{{"}
                  {f.token}
                  {"}}"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {f.label} — {f.description}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TableMenu({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  const inTable = editor.isActive("table");
  const item = (
    label: string,
    run: () => boolean,
    can: () => boolean,
    destructive = false,
  ) => (
    <DropdownMenuItem
      disabled={!inTable || !can()}
      className={destructive ? "text-destructive focus:text-destructive" : ""}
      onSelect={() => run()}
    >
      {label}
    </DropdownMenuItem>
  );
  const c = () => editor.chain().focus();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn("gap-0.5 px-2", inTable && "bg-accent")}
            aria-label="Table"
            title="Table"
          >
            <TableIcon className="h-4 w-4" />
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <DropdownMenuItem onSelect={() => setOpen(true)}>
            Insert table…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {inTable ? "Edit this table" : "Click inside a table to edit it"}
          </DropdownMenuLabel>
          {item(
            "Insert row above",
            () => c().addRowBefore().run(),
            () => editor.can().addRowBefore(),
          )}
          {item(
            "Insert row below",
            () => c().addRowAfter().run(),
            () => editor.can().addRowAfter(),
          )}
          {item(
            "Insert column left",
            () => c().addColumnBefore().run(),
            () => editor.can().addColumnBefore(),
          )}
          {item(
            "Insert column right",
            () => c().addColumnAfter().run(),
            () => editor.can().addColumnAfter(),
          )}
          <DropdownMenuSeparator />
          {item(
            "Header row on / off",
            () => c().toggleHeaderRow().run(),
            () => editor.can().toggleHeaderRow(),
          )}
          {item(
            "Merge cells",
            () => c().mergeCells().run(),
            () => editor.can().mergeCells(),
          )}
          {item(
            "Split cell",
            () => c().splitCell().run(),
            () => editor.can().splitCell(),
          )}
          <DropdownMenuSeparator />
          {item(
            "Delete row",
            () => c().deleteRow().run(),
            () => editor.can().deleteRow(),
            true,
          )}
          {item(
            "Delete column",
            () => c().deleteColumn().run(),
            () => editor.can().deleteColumn(),
            true,
          )}
          {item(
            "Delete table",
            () => c().deleteTable().run(),
            () => editor.can().deleteTable(),
            true,
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Insert table</DialogTitle>
            <DialogDescription>
              Placed where your cursor is. Press Tab in the last cell to add a
              row.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Rows</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={rows}
                onChange={(e) => setRows(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label>Columns</Label>
              <Input
                type="number"
                min={1}
                max={12}
                value={cols}
                onChange={(e) => setCols(Number(e.target.value))}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={header}
              onChange={(e) => setHeader(e.target.checked)}
            />
            First row is a header
          </label>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .insertTable({
                    rows: Math.min(Math.max(rows || 1, 1), 50),
                    cols: Math.min(Math.max(cols || 1, 1), 12),
                    withHeaderRow: header,
                  })
                  .run();
                setOpen(false);
              }}
            >
              Insert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// A palette for text colour or highlight, with a custom colour and a way back
// to "automatic".
function ColorMenu({
  title,
  icon,
  colors,
  onPick,
  onClear,
  clearLabel,
}: {
  title: string;
  icon: React.ReactNode;
  colors: string[];
  onPick: (c: string) => void;
  onClear: () => void;
  clearLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const custom = useRef("");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={title}
          title={title}
        >
          {icon}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-2"
        align="start"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="grid grid-cols-6 gap-1.5">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`${title} ${c}`}
              className="h-6 w-6 rounded border"
              style={{ background: c }}
              onClick={() => {
                onPick(c);
                setOpen(false);
              }}
            />
          ))}
        </div>
        <label className="mt-2 flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted">
          <input
            type="color"
            defaultValue="#6C5CE7"
            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
            onChange={(e) => {
              custom.current = e.currentTarget.value;
            }}
            onBlur={() => {
              if (!custom.current) return;
              onPick(custom.current);
              custom.current = "";
              setOpen(false);
            }}
          />
          Custom colour…
        </label>
        <button
          type="button"
          className="w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
          onClick={() => {
            onClear();
            setOpen(false);
          }}
        >
          {clearLabel}
        </button>
      </PopoverContent>
    </Popover>
  );
}

function Toolbar({
  editor,
  mergeFields,
  images,
  stuckAt,
  houseStyle,
}: {
  editor: Editor;
  mergeFields: MergeFieldDef[];
  images?: boolean;
  stuckAt: number;
  houseStyle?: boolean;
}) {
  const [imageOpen, setImageOpen] = useState(false);
  // The editor doesn't re-render React on selection moves, so without this
  // the pressed state of the toolbar buttons (alignment, bold, headings…)
  // stays stuck on whatever it was after the last edit.
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    editor.on("transaction", refresh);
    return () => {
      editor.off("transaction", refresh);
    };
  }, [editor]);
  return (
    <div
      className="sticky z-20 flex flex-wrap items-center gap-1 border-b bg-card/95 px-2 py-1.5 shadow-sm backdrop-blur"
      style={{ top: stuckAt }}
    >
      <Toggle
        size="sm"
        pressed={editor.isActive("bold")}
        onPressedChange={() => editor.chain().focus().toggleBold().run()}
        aria-label="Bold"
      >
        <Bold className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("italic")}
        onPressedChange={() => editor.chain().focus().toggleItalic().run()}
        aria-label="Italic"
      >
        <Italic className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("underline")}
        onPressedChange={() => editor.chain().focus().toggleUnderline().run()}
        aria-label="Underline"
      >
        <UnderlineIcon className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("strike")}
        onPressedChange={() => editor.chain().focus().toggleStrike().run()}
        aria-label="Strikethrough"
      >
        <Strikethrough className="h-4 w-4" />
      </Toggle>
      {houseStyle ? (
        <>
          <ColorMenu
            title="Text colour"
            icon={<Baseline className="h-4 w-4" />}
            colors={TEXT_COLORS}
            onPick={(c) => setTextStyle(editor, { color: c })}
            onClear={() => setTextStyle(editor, { color: null })}
            clearLabel="Automatic"
          />
          <ColorMenu
            title="Highlight"
            icon={<Highlighter className="h-4 w-4" />}
            colors={HIGHLIGHT_COLORS}
            onPick={(c) => setTextStyle(editor, { background: c })}
            onClear={() => setTextStyle(editor, { background: null })}
            clearLabel="No highlight"
          />
        </>
      ) : (
        <Toggle
          size="sm"
          pressed={editor.isActive("code")}
          onPressedChange={() => editor.chain().focus().toggleCode().run()}
          aria-label="Inline code"
        >
          <Code2 className="h-4 w-4" />
        </Toggle>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

      {houseStyle && <HouseTypeMenu editor={editor} />}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn("h-8 gap-1 px-2 text-xs", houseStyle && "hidden")}
            aria-label="Paragraph style"
          >
            {editor.isActive("heading", { level: 1 })
              ? "Heading 1"
              : editor.isActive("heading", { level: 2 })
                ? "Heading 2"
                : editor.isActive("heading", { level: 3 })
                  ? "Heading 3"
                  : "Paragraph"}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onSelect={() => editor.chain().focus().setParagraph().run()}
          >
            Paragraph
          </DropdownMenuItem>
          {([1, 2, 3] as const).map((level) => (
            <DropdownMenuItem
              key={level}
              onSelect={() =>
                editor.chain().focus().setHeading({ level }).run()
              }
            >
              Heading {level}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1 px-2 text-xs"
            aria-label="Font"
          >
            {FONT_FAMILIES.find(
              (f) => f.value === editor.getAttributes("textStyle").family,
            )?.label ?? "Font"}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          <DropdownMenuItem
            onSelect={() => setTextStyle(editor, { family: null })}
          >
            {houseStyle ? `Default (${HOUSE.font}, house style)` : "Default"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {FONT_FAMILIES.map((f) => (
            <DropdownMenuItem
              key={f.value}
              style={{ fontFamily: f.value }}
              onSelect={() => setTextStyle(editor, { family: f.value })}
            >
              {f.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1 px-2 text-xs"
            aria-label="Font size"
          >
            <Type className="h-4 w-4" />
            {(
              editor.getAttributes("textStyle").size as string | undefined
            )?.replace(/px|pt/, "") ?? "Size"}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          <DropdownMenuLabel>Font size</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => setTextStyle(editor, { size: null })}
          >
            {houseStyle ? `Default (${HOUSE.fontSizePt} pt)` : "Default"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {(houseStyle ? HOUSE_FONT_SIZES : FONT_SIZES).map((n) => (
            <DropdownMenuItem
              key={n}
              onSelect={() =>
                setTextStyle(editor, {
                  size: `${n}${houseStyle ? "pt" : "px"}`,
                })
              }
            >
              <span style={{ fontSize: Math.min(n, 24) }}>
                {n}
                {houseStyle ? " pt" : ""}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="mx-1 h-6" />

      {ALIGNMENTS.map(({ value, label, Icon }) => (
        <Toggle
          key={value}
          size="sm"
          pressed={isAlign(editor, value)}
          onPressedChange={() => setAlign(editor, value)}
          aria-label={label}
          title={label}
        >
          <Icon className="h-4 w-4" />
        </Toggle>
      ))}

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Toggle
        size="sm"
        pressed={editor.isActive("bulletList")}
        onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
        aria-label="Bullet list"
      >
        <List className="h-4 w-4" />
      </Toggle>
      {houseStyle ? (
        // the house style's numbered list is (a), (b), (c) paragraphs
        <Toggle
          size="sm"
          pressed={editor.getAttributes("paragraph").lxKind === "a"}
          onPressedChange={(on) =>
            (editor.chain().focus() as any).setLxKind(on ? "a" : null).run()
          }
          aria-label="Lettered paragraphs (a), (b)"
          title="Lettered paragraphs (a), (b), (c)"
        >
          <ListOrdered className="h-4 w-4" />
        </Toggle>
      ) : (
        <Toggle
          size="sm"
          pressed={editor.isActive("orderedList")}
          onPressedChange={() =>
            editor.chain().focus().toggleOrderedList().run()
          }
          aria-label="Numbered list"
        >
          <ListOrdered className="h-4 w-4" />
        </Toggle>
      )}
      <Toggle
        size="sm"
        pressed={editor.isActive("blockquote")}
        onPressedChange={() => editor.chain().focus().toggleBlockquote().run()}
        aria-label="Quote"
      >
        <Quote className="h-4 w-4" />
      </Toggle>
      {houseStyle && !editor.isActive("listItem") ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              (editor.chain().focus() as any).moveLxLevel(-1).run()
            }
            aria-label="Up one numbering level"
            title="Up one numbering level (Shift+Tab)"
          >
            <IndentDecrease className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => (editor.chain().focus() as any).moveLxLevel(1).run()}
            aria-label="Down one numbering level"
            title="Down one numbering level (Tab)"
          >
            <IndentIncrease className="h-4 w-4" />
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => changeIndent(editor, -1)}
            aria-label="Decrease indent"
            title="Decrease indent"
          >
            <Outdent className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => changeIndent(editor, 1)}
            aria-label="Increase indent"
            title="Increase indent"
          >
            <Indent className="h-4 w-4" />
          </Button>
        </>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

      <TableMenu editor={editor} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          const prev = editor.getAttributes("link").href as string | undefined;
          const url = window.prompt("Web address", prev ?? "https://");
          if (url === null) return;
          const chain = editor.chain().focus().extendMarkRange("link");
          if (!url.trim() || url.trim() === "https://") chain.unsetLink().run();
          else chain.setLink({ href: url.trim() }).run();
        }}
        aria-label="Link"
        title="Link"
      >
        <Link2 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        aria-label="Divider"
      >
        <Minus className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() =>
          editor.chain().focus().unsetAllMarks().clearNodes().run()
        }
        aria-label="Clear formatting"
        title="Clear formatting"
      >
        <RemoveFormatting className="h-4 w-4" />
      </Button>

      {houseStyle && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <HouseButtons editor={editor} />
        </>
      )}

      {images && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => setImageOpen(true)}
          >
            <ImagePlus className="h-4 w-4" />
            Image
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="h-4 w-4" />
            Insert quote
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
          >
            <Minus className="h-4 w-4" />
            Section divider
          </Button>
          <InsertImageDialog
            editor={editor}
            open={imageOpen}
            onOpenChange={setImageOpen}
          />
        </>
      )}

      <div className="ml-auto flex items-center gap-1">
        {mergeFields.length > 0 && (
          <>
            <MergeFieldPicker editor={editor} mergeFields={mergeFields} />
            <Separator orientation="vertical" className="mx-1 h-6" />
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          aria-label="Undo"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          aria-label="Redo"
        >
          <Redo2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function RichTextEditor({
  value,
  onChange,
  className,
  mergeFields = [],
  images = false,
  highlightTokens,
  onEditorReady,
  fill = false,
  stickyTop = 0,
  houseStyle = false,
}: RichTextEditorProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const [stuckAt, setStuckAt] = useState(stickyTop);
  // A sticky bar sits inside the scrolling area's padding, so text scrolling
  // under it would show above the bar. Pull the bar up by that padding.
  useEffect(() => {
    let el: HTMLElement | null = wrapRef.current?.parentElement ?? null;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") {
        setStuckAt(
          stickyTop - (parseFloat(getComputedStyle(el).paddingTop) || 0),
        );
        return;
      }
      el = el.parentElement;
    }
    setStuckAt(stickyTop);
  }, [stickyTop]);
  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      TextAlign,
      Indentable,
      ...(houseStyle ? [HouseStyle, ...HouseTableExtensions] : TableExtensions),
      ...(images ? [ImageBlock] : []),
      MergeTokenHighlight,
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class: cn(
          houseStyle
            ? // the contract as a page: white, black text, the house typeface
              "lx-doc prose prose-sm max-w-none bg-white px-12 py-10 text-black focus:outline-none [&_td_p]:m-0 [&_th_p]:m-0 [&_table]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-bold [&_h1]:text-black [&_h2]:text-black [&_h3]:text-black [&_p]:text-black [&_li]:text-black [&_strong]:text-black"
            : cn(
                "prose prose-invert prose-sm sm:prose-base max-w-none px-4 py-4 focus:outline-none",
                "prose-headings:text-foreground prose-p:text-foreground/90 prose-strong:text-foreground",
                "prose-li:text-foreground/90 prose-blockquote:border-primary prose-blockquote:text-muted-foreground",
                "prose-img:rounded-lg prose-img:mx-auto prose-hr:my-8",
                "[&_td_p]:m-0 [&_th_p]:m-0 [&_th_p]:!text-[#111] [&_table]:my-3",
              ),
          fill ? "min-h-full" : "min-h-[420px]",
        ),
      },
      // Pasting several lines (or a table) lays them out in the house style.
      handlePaste: houseStyle
        ? (view, event) => {
            const text = event.clipboardData?.getData("text/plain") ?? "";
            const html = event.clipboardData?.getData("text/html") ?? "";
            const hasTable = /<table/i.test(html);
            const lines = text.split(/\r?\n/).filter((l) => l.trim());
            if (lines.length < 2 && !hasTable) return false;
            const ed = editorRef.current;
            if (!ed) return false;
            event.preventDefault();
            insertBlocks(ed, parseImport(hasTable ? html : text).html);
            toast.success("Pasted in the house style.", {
              description: "Ctrl+Z undoes it.",
            });
            return true;
          }
        : undefined,
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useEffect(() => {
    editorRef.current = editor;
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
    // numbers on a document that arrives without them (or stale ones) are
    // drawn at once; nothing is saved until the person edits
    if (editor && houseStyle) {
      editor.view.dispatch(editor.state.tr.setMeta(lxNumberingKey, true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    onEditorReady?.(editor);
    return () => onEditorReady?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Keep the chips in step with the field list (it arrives after the
  // editor does, and changes with the template's module).
  useEffect(() => {
    if (!editor) return;
    (
      editor.storage as unknown as Record<string, { known?: Set<string> }>
    ).mergeTokenHighlight.known = highlightTokens;
    editor.view.dispatch(editor.state.tr.setMeta("mergeTokenHighlight", true));
  }, [editor, highlightTokens]);

  if (!editor) return null;

  return (
    <div
      ref={wrapRef}
      className={cn(
        "rounded-lg border bg-card",
        // clipping would break the sticky toolbar, so only the fixed-height
        // layout (where the toolbar never scrolls anyway) clips its corners
        fill && "flex h-full min-h-0 flex-col overflow-hidden",
        className,
      )}
    >
      <Toolbar
        editor={editor}
        mergeFields={mergeFields}
        images={images}
        stuckAt={stuckAt}
        houseStyle={houseStyle}
      />
      {fill ? (
        <div
          className="min-h-0 flex-1 cursor-text overflow-y-auto"
          onClick={(e) => {
            // Clicking the empty page below the text still puts the cursor
            // at the end instead of doing nothing.
            if (e.target === e.currentTarget) editor.commands.focus("end");
          }}
        >
          <EditorContent editor={editor} className="min-h-full" />
        </div>
      ) : (
        <EditorContent editor={editor} />
      )}
      {houseStyle && <HouseCheckBar editor={editor} />}
    </div>
  );
}

export function RichTextView({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "prose prose-invert prose-sm sm:prose-base max-w-none",
        "prose-headings:text-foreground prose-p:text-foreground/90 prose-strong:text-foreground",
        "prose-li:text-foreground/90 prose-blockquote:border-primary prose-blockquote:text-muted-foreground",
        "[&_td_p]:m-0 [&_th_p]:m-0 [&_th_p]:!text-[#111] [&_table]:my-3",
        className,
      )}
      dangerouslySetInnerHTML={{
        __html: html || "<p><em>No content yet.</em></p>",
      }}
    />
  );
}
