import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  ChevronDown,
  ClipboardPaste,
  Hash,
  ListTree,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  KIND_LABEL,
  LX_KINDS,
  checkHouseStyle,
  documentSummary,
  formatDocument,
  parseImport,
  type LxKind,
  type StyleIssue,
} from "@/lib/houseStyle";
import {
  houseParagraphs,
  type HouseParagraph,
} from "@/components/richtext/houseStyleExtension";

const cmd = (editor: Editor) => editor.chain().focus() as any;

/** The paragraph type of the block under the cursor. */
export const currentKind = (editor: Editor): LxKind | null => {
  const k = editor.getAttributes("paragraph").lxKind;
  return (LX_KINDS as string[]).includes(k) ? (k as LxKind) : null;
};

/** The paragraph-type menu: contract structure first, then the general styles. */
export function HouseTypeMenu({ editor }: { editor: Editor }) {
  const kind = currentKind(editor);
  const label = kind
    ? KIND_LABEL[kind]
    : editor.isActive("heading", { level: 1 })
      ? "Heading 1"
      : editor.isActive("heading", { level: 2 })
        ? "Heading 2"
        : editor.isActive("heading", { level: 3 })
          ? "Heading 3"
          : "Paragraph";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1 px-2 text-xs"
          aria-label="Paragraph type"
          title="Paragraph type. Clause numbers are added automatically."
        >
          {label}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Contract structure (house style)
        </DropdownMenuLabel>
        {LX_KINDS.map((k) => (
          <DropdownMenuItem
            key={k}
            onSelect={() => cmd(editor).setParagraph().setLxKind(k).run()}
          >
            {KIND_LABEL[k]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          General
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => cmd(editor).setParagraph().setLxKind(null).run()}
        >
          Paragraph
        </DropdownMenuItem>
        {([1, 2, 3] as const).map((level) => (
          <DropdownMenuItem
            key={level}
            onSelect={() =>
              cmd(editor).setLxKind(null).setHeading({ level }).run()
            }
          >
            Heading {level}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const flash = (editor: Editor, pos: number) => {
  const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
  if (!dom?.classList) return;
  dom.scrollIntoView({ block: "center", behavior: "smooth" });
  dom.classList.remove("lx-flash");
  void dom.offsetWidth;
  dom.classList.add("lx-flash");
  setTimeout(() => dom.classList.remove("lx-flash"), 1500);
};

/** Puts imported paragraphs after the one under the cursor (or in its place when it is empty). */
export function insertBlocks(editor: Editor, html: string) {
  const { $from } = editor.state.selection;
  const top = $from.depth >= 1 ? $from.node(1) : null;
  if (!top) {
    cmd(editor).insertContent(html).run();
    return;
  }
  const from = $from.before(1);
  const to = $from.after(1);
  const empty = top.type.name === "paragraph" && !top.textContent.trim();
  cmd(editor)
    .insertContentAt(empty ? { from, to } : to, html)
    .run();
}

/** Contents, cross-reference, import and Format document. */
export function HouseButtons({ editor }: { editor: Editor }) {
  const [subClauses, setSubClauses] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [text, setText] = useState("");
  const paras = houseParagraphs(editor);
  const contents = paras.filter(
    (p) =>
      p.kind === "h" ||
      p.kind === "sch" ||
      (subClauses && p.kind === "c1" && p.text),
  );
  const refTargets = paras.filter((p) => p.kind !== "cont");

  const goTo = (p: HouseParagraph) => {
    editor
      .chain()
      .focus()
      .setTextSelection(p.pos + 1)
      .run();
    flash(editor, p.pos);
  };

  const runFormat = () => {
    const root = document.createElement("div");
    root.innerHTML = editor.getHTML();
    const before = root.innerHTML;
    const st = formatDocument(root, { houseFonts: true });
    if (root.innerHTML === before) {
      toast.info("Already in the house style — nothing to change.");
      return;
    }
    editor
      .chain()
      .focus()
      .setContent(root.innerHTML, { emitUpdate: true })
      .run();
    const bits = [
      st.renumbered &&
        `${st.renumbered} typed number${st.renumbered === 1 ? "" : "s"} now automatic`,
      st.terms &&
        `${st.terms} defined term${st.terms === 1 ? "" : "s"} in bold`,
      st.spacing && `${st.spacing} spacing fix${st.spacing === 1 ? "" : "es"}`,
      st.fonts && `${st.fonts} font or size reset`,
    ].filter(Boolean);
    toast.success(`House style applied: ${bits.join(", ") || "tidied"}.`, {
      description: "Ctrl+Z undoes it.",
    });
  };

  const runImport = (mode: "cursor" | "replace") => {
    if (!text.trim()) return;
    const res = parseImport(text);
    if (mode === "replace")
      editor.chain().focus().setContent(res.html, { emitUpdate: true }).run();
    else insertBlocks(editor, res.html);
    setImportOpen(false);
    setText("");
    const s = res.stats;
    toast.success(
      `Added ${s.clauses} clause${s.clauses === 1 ? "" : "s"}, ${s.schedules} schedule${s.schedules === 1 ? "" : "s"}` +
        (s.references
          ? `, ${s.references} cross-reference${s.references === 1 ? "" : "s"} linked`
          : "") +
        ".",
      { description: "Ctrl+Z undoes it." },
    );
  };

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Contents"
            title="Contents: jump to a clause or schedule"
          >
            <ListTree className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-medium">Contents</span>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Show sub-clauses
              <Switch checked={subClauses} onCheckedChange={setSubClauses} />
            </label>
          </div>
          <div className="max-h-72 overflow-auto py-1">
            {contents.length === 0 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                No clause headings yet. Choose “Clause heading” in the paragraph
                type menu, or use Format document on pasted text.
              </p>
            )}
            {contents.map((p, i) => (
              <button
                key={i}
                type="button"
                className={cn(
                  "flex w-full gap-2 px-3 py-1 text-left text-xs hover:bg-muted",
                  p.kind === "c1" && "pl-7 text-muted-foreground",
                  p.kind !== "c1" && "font-medium",
                )}
                onClick={() => goTo(p)}
              >
                <span className="shrink-0">{p.num}</span>
                <span className="truncate">
                  {p.kind === "c1" ? p.text.slice(0, 60) : p.text.toUpperCase()}
                </span>
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-0.5 px-2"
            aria-label="Cross-reference"
            title="Cross-reference: insert a clause number that updates itself"
          >
            <Hash className="h-4 w-4" />
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-72 w-72 overflow-auto"
        >
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Insert a cross-reference
          </DropdownMenuLabel>
          {refTargets.length === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              Give paragraphs a type first (clause, sub-clause…).
            </div>
          )}
          {refTargets.map((p, i) => (
            <DropdownMenuItem
              key={i}
              onSelect={() => cmd(editor).insertLxRef(p.pos).run()}
            >
              <span className="mr-2 min-w-24 shrink-0 font-medium">
                {p.kind === "sch" ? p.ref : `Clause ${p.ref}`}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {p.text.slice(0, 40)}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setImportOpen(true)}
        aria-label="Import or paste a contract"
        title="Import or paste a contract: the house style is applied"
      >
        <ClipboardPaste className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        size="sm"
        className="ml-1 h-8 gap-1.5 bg-[#6C5CE7] px-2.5 text-xs text-white hover:bg-[#5b4bd6]"
        onClick={runFormat}
        title="Turns typed numbers into automatic numbering, bolds defined terms, fixes spacing and resets fonts to the house style"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Format document
      </Button>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import or paste a contract</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Paste the text of a contract, or open a .txt or .html file. Clause
            numbers typed in the text (1.1, (a), (i)) become automatic
            numbering, schedules start on a new page, defined terms are put in
            bold and “Clause 4.2” becomes a cross-reference that follows the
            clause.
          </p>
          <Textarea
            rows={12}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste the contract text here…"
            className="font-mono text-xs"
          />
          <input
            type="file"
            accept=".txt,.html,.htm,text/plain,text/html"
            className="text-xs"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
            }}
          />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              disabled={!text.trim()}
              onClick={() => runImport("cursor")}
            >
              Insert at the cursor
            </Button>
            <Button
              disabled={!text.trim()}
              onClick={() => runImport("replace")}
            >
              Replace the document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "House style: no issues" / the first few problems, and the document summary. */
export function HouseCheckBar({ editor }: { editor: Editor }) {
  const [issues, setIssues] = useState<StyleIssue[]>([]);
  const [summary, setSummary] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const run = () => {
      const root = editor.view.dom as HTMLElement;
      setIssues(checkHouseStyle(root));
      setSummary(documentSummary(root));
    };
    run();
    const soon = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(run, 350);
    };
    editor.on("update", soon);
    return () => {
      editor.off("update", soon);
      clearTimeout(timer.current);
    };
  }, [editor]);

  const goTo = (el: HTMLElement) => {
    try {
      const pos = editor.view.posAtDOM(el, 0);
      editor.chain().focus().setTextSelection(pos).run();
    } catch {
      /* the paragraph is gone */
    }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("lx-flash");
    void el.offsetWidth;
    el.classList.add("lx-flash");
    setTimeout(() => el.classList.remove("lx-flash"), 1500);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t bg-muted/30 px-3 py-1.5 text-xs">
      {issues.length === 0 ? (
        <>
          <span className="font-medium text-emerald-500">
            House style: no issues
          </span>
          <span className="text-muted-foreground">
            Numbering, indents, spacing and headings are generated
            automatically.
          </span>
        </>
      ) : (
        <>
          <span className="font-medium text-amber-500">
            House style: {issues.length} issue{issues.length === 1 ? "" : "s"}
          </span>
          {issues.slice(0, 4).map((i, k) => (
            <button
              key={k}
              type="button"
              className="text-primary underline-offset-2 hover:underline"
              onClick={() => goTo(i.el)}
            >
              {i.message}
            </button>
          ))}
          {issues.length > 4 && (
            <span className="text-muted-foreground">
              and {issues.length - 4} more
            </span>
          )}
        </>
      )}
      <span className="ml-auto text-muted-foreground">{summary}</span>
    </div>
  );
}
