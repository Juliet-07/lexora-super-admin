import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ChevronDown, Hash, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  KIND_LABEL,
  LX_KINDS,
  checkHouseStyle,
  documentSummary,
  formatDocument,
  type LxKind,
  type StyleIssue,
} from "@/lib/houseStyle";
import { houseParagraphs } from "@/components/richtext/houseStyleExtension";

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

/** Cross-reference and Format document. (The contents are in the side panel.) */
export function HouseButtons({ editor }: { editor: Editor }) {
  const paras = houseParagraphs(editor);
  const refTargets = paras.filter((p) => p.kind !== "cont");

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

  return (
    <>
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
          // the caret goes back into the text, just after the number, so
          // typing carries on from there
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            editor.commands.focus();
          }}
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
        size="sm"
        className="ml-1 h-8 gap-1.5 bg-[#6C5CE7] px-2.5 text-xs text-white hover:bg-[#5b4bd6]"
        onClick={runFormat}
        title="Turns typed numbers into automatic numbering, bolds defined terms, fixes spacing and resets fonts to the house style"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Format document
      </Button>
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
