import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ListTree } from "lucide-react";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { jumpTo, kindOf, lxBlocks, type LxKind } from "@/lib/houseStyle";

interface Item {
  el: HTMLElement;
  kind: LxKind | "heading";
  num: string;
  text: string;
}

/** The nearest ancestor that scrolls (the page itself when none does). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement;
  while (p) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight)
      return p;
    p = p.parentElement;
  }
  return null;
}

const textOf = (el: Element) =>
  (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** The headings of whatever document `root` holds — read straight off the page. */
function readItems(root: HTMLElement | null): Item[] {
  if (!root) return [];
  // a read-only copy of the same text (marked data-contents-skip) is not a
  // second set of headings
  const own = (el: HTMLElement) => !el.closest("[data-contents-skip]");
  const blocks = lxBlocks(root).filter(own);
  if (blocks.length) {
    return blocks
      .filter((el) => kindOf(el) !== "cont")
      .map((el) => ({
        el,
        kind: kindOf(el) as LxKind,
        num: el.getAttribute("data-n") ?? "",
        text: textOf(el),
      }));
  }
  // a contract that is not in the house style: its Heading 1–3 lines
  return Array.from(root.querySelectorAll<HTMLElement>("h1,h2,h3"))
    .filter((el) => own(el) && textOf(el))
    .map((el) => ({
      el,
      kind: "heading" as const,
      num: "",
      text: textOf(el),
    }));
}

/**
 * The contents of a document, in the side panel beside it. It reads the
 * document where it is drawn (the editor while writing, the page while
 * reading), so it follows the text as it changes; clicking a line scrolls to
 * that clause and flashes it, and the line for the clause being read is
 * highlighted as the document scrolls.
 *
 * `rootRef` is the element holding the document; `watch` is anything that
 * means the document was swapped for another (e.g. edit mode on or off).
 */
export function ContentsPanel({
  rootRef,
  watch,
  fallback,
  title = "Contents",
  className,
}: {
  rootRef: RefObject<HTMLElement | null>;
  watch?: unknown;
  /** Shown, not clickable, when the document has nothing to jump to. */
  fallback?: { label: string; sub: boolean }[];
  title?: string;
  className?: string;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [subClauses, setSubClauses] = useState(false);
  const [activeEl, setActiveEl] = useState<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  // after a click the chosen line stays highlighted while the page scrolls
  // there (a clause near the end of the text cannot reach the top)
  const lockedUntil = useRef(0);

  // follow the document: when it is replaced or edited, read it again
  useEffect(() => {
    let observer: MutationObserver | null = null;
    const read = () => setItems(readItems(rootRef.current));
    const schedule = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(read, 200);
    };
    // the host may draw the document a moment after this panel mounts
    const first = setTimeout(() => {
      read();
      const root = rootRef.current;
      if (!root) return;
      observer = new MutationObserver(schedule);
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["data-n", "data-lx"],
      });
    }, 50);
    return () => {
      clearTimeout(first);
      clearTimeout(timer.current);
      observer?.disconnect();
    };
  }, [rootRef, watch]);

  const list = useMemo(
    () =>
      items.filter(
        (i) =>
          i.kind === "heading" ||
          i.kind === "h" ||
          i.kind === "sch" ||
          (subClauses && i.kind === "c1" && !!i.text),
      ),
    [items, subClauses],
  );

  // the line for the clause being read: the last one that has scrolled past
  // the top of the page area
  useEffect(() => {
    if (!list.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (Date.now() < lockedUntil.current) return;
      const first = list.find((i) => i.el.isConnected)?.el;
      const top =
        (first && scrollParent(first)?.getBoundingClientRect().top) || 0;
      let current: HTMLElement | null = null;
      for (const i of list) {
        if (!i.el.isConnected) continue;
        if (i.el.getBoundingClientRect().top <= top + 160) current = i.el;
        else break;
      }
      setActiveEl(current ?? list[0]?.el ?? null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    document.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [list]);

  const isHouse = items.some((i) => i.kind !== "heading");

  return (
    <div className={cn("rounded-lg border bg-card", className)}>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <ListTree className="h-3.5 w-3.5" />
          {title}
        </span>
        {isHouse && (
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            Sub-clauses
            <Switch
              className="scale-75"
              checked={subClauses}
              onCheckedChange={setSubClauses}
            />
          </label>
        )}
      </div>
      <div className="space-y-0.5 p-1.5">
        {list.length > 0 ? (
          list.map((i, k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                lockedUntil.current = Date.now() + 1200;
                setActiveEl(i.el);
                jumpTo(i.el);
              }}
              title={`${i.num} ${i.text}`.trim()}
              className={cn(
                "flex w-full gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-muted",
                i.kind === "c1" && "pl-5 text-muted-foreground",
                (i.kind === "h" || i.kind === "sch" || i.kind === "heading") &&
                  "font-medium",
                i.el === activeEl && "bg-primary/10 text-primary",
              )}
            >
              {i.num && <span className="shrink-0">{i.num}</span>}
              <span className="truncate">
                {i.kind === "c1" ? i.text.slice(0, 60) : i.text.toUpperCase()}
              </span>
            </button>
          ))
        ) : fallback && fallback.length ? (
          fallback.map((o, k) => (
            <p
              key={k}
              className={cn(
                "truncate rounded px-2 py-1 text-xs",
                o.sub ? "pl-5 text-muted-foreground" : "font-medium",
              )}
            >
              {o.label}
            </p>
          ))
        ) : (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
            Clause headings appear here as the document is drafted. Choose
            “Clause heading” in the paragraph menu to add one.
          </p>
        )}
      </div>
    </div>
  );
}
