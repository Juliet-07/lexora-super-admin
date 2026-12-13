import { describe, expect, it } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  HouseStyle,
  houseParagraphs,
  lxNumberingKey,
} from "./houseStyleExtension";

const make = (content: string) =>
  new Editor({ extensions: [StarterKit, HouseStyle], content });
const nums = (e: Editor) =>
  Array.from(
    new DOMParser()
      .parseFromString(e.getHTML(), "text/html")
      .querySelectorAll("p"),
  ).map(
    (p) =>
      `${p.getAttribute("data-lx") ?? "-"}:${p.getAttribute("data-n") ?? ""}`,
  );

describe("house style extension", () => {
  it("numbers paragraphs after a change and keeps them in the saved HTML", () => {
    const e = make(
      '<p data-lx="h">Definitions</p><p data-lx="c1">One</p><p data-lx="a">First</p><p data-lx="c1">Two</p>',
    );
    e.view.dispatch(e.state.tr.setMeta(lxNumberingKey, true));
    expect(nums(e)).toEqual(["h:1.", "c1:1.1", "a:(a)", "c1:1.2"]);
    const html = e.getHTML();
    expect(html).toContain('data-n="1.1"');
    expect(html).toContain("--w: 48px");
    // round trip: the saved HTML loads back the same
    const again = make(html);
    expect(again.getHTML()).toBe(html);
  });

  it("renumbers when a clause is added", () => {
    const e = make('<p data-lx="h">A</p><p data-lx="c1">One</p>');
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    e.commands.insertContentAt(
      e.state.doc.content.size,
      '<p data-lx="c1">Two</p>',
    );
    expect(nums(e)).toEqual(["h:1.", "c1:1.1", "c1:1.2"]);
  });

  it("sets and moves paragraph types", () => {
    const e = make("<p>Plain text</p>");
    e.commands.setTextSelection(2);
    (e.commands as any).setLxKind("h");
    expect(nums(e)).toEqual(["h:1."]);
    (e.commands as any).moveLxLevel(1);
    expect(nums(e)).toEqual(["c1:1."]);
    (e.commands as any).moveLxLevel(1);
    expect(nums(e)).toEqual(["a:(a)"]);
    (e.commands as any).setLxKind(null);
    expect(e.getHTML()).toBe("<p>Plain text</p>");
  });

  it("cross-references follow their clause", () => {
    const e = make(
      '<p data-lx="h">A</p><p data-lx="c1">One</p><p data-lx="c1">Two</p><p>See </p>',
    );
    const two = houseParagraphs(e).find((p) => p.text === "Two")!;
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    (e.commands as any).insertLxRef(two.pos);
    const label = () =>
      new DOMParser()
        .parseFromString(e.getHTML(), "text/html")
        .querySelector("[data-lx-ref]")?.textContent;
    expect(label()).toBe("1.2");
    // a new heading in front shifts every number, and the reference with it
    e.commands.insertContentAt(0, '<p data-lx="h">New</p>');
    expect(label()).toBe("2.2");
    // and deleting the clause it points at leaves a visible marker
    const target = houseParagraphs(e).find((p) => p.text === "Two")!;
    e.commands.deleteRange({
      from: target.pos,
      to: target.pos + e.state.doc.nodeAt(target.pos)!.nodeSize,
    });
    expect(label()).toBe("[deleted reference]");
  });

  it("leaves paragraphs in tables and lists unnumbered and untouched", () => {
    const e = make("<ul><li><p>item</p></li></ul>");
    e.commands.setTextSelection(3); // inside the list item
    (e.commands as any).setLxKind("c1");
    expect(e.getHTML()).toContain("<ul><li><p>item</p></li></ul>");
    expect(e.getHTML()).not.toContain("data-lx");
  });
});
