"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import type { Editor } from "@tiptap/react";
import type { Slice } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { EditorialContent } from "@/content/editorial-fr";
import { moveBlock, removeBlock } from "./extensions";
import { Icon } from "./icons";

/** ProseMirror moves the dragged slice on drop, like a native block drag. */
function startDragging(view: Editor["view"], slice: Slice) {
  view.dragging = { slice, move: true };
}

const startOf = (editor: Editor, index: number) => {
  let position = 0;
  for (let child = 0; child < index; child++) position += editor.state.doc.child(child).nodeSize;
  return position;
};

/**
 * Pointer handle beside the hovered block: drag it to reorder, or open its menu. Keyboard users
 * have the same actions in the toolbar and with Alt+Shift+Arrow shortcuts.
 */
export function BlockHandle({ editor, texts }: { editor: Editor; texts: EditorialContent }) {
  const [block, setBlock] = useState<{ index: number; top: number } | null>(null);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = editor.view, dom = view.dom as HTMLElement, wrapper = dom.parentElement!;
    const show = (index: number) => {
      if (!editor.isEditable || index < 0 || index >= editor.state.doc.childCount) return setBlock(null);
      const element = view.nodeDOM(startOf(editor, index)) as HTMLElement | null;
      if (!element?.getBoundingClientRect) return;
      setBlock({ index, top: element.getBoundingClientRect().top - wrapper.getBoundingClientRect().top });
    };
    const move = (event: MouseEvent) => {
      const found = view.posAtCoords({ left: dom.getBoundingClientRect().left + 24, top: event.clientY });
      if (found) show(Math.min(view.state.doc.resolve(found.pos).index(0), view.state.doc.childCount - 1));
    };
    const follow = () => { if (view.hasFocus()) show(editor.state.selection.$from.index(0)); };
    dom.addEventListener("mousemove", move);
    editor.on("selectionUpdate", follow);
    editor.on("update", follow);
    return () => { dom.removeEventListener("mousemove", move); editor.off("selectionUpdate", follow); editor.off("update", follow); };
  }, [editor]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  if (!block) return null;
  const select = () => {
    const { doc } = editor.state, start = startOf(editor, block.index), node = doc.child(block.index);
    editor.view.dispatch(editor.state.tr.setSelection(node.isAtom ? NodeSelection.create(doc, start) : TextSelection.near(doc.resolve(start + 1))));
  };
  const drag = (event: DragEvent<HTMLButtonElement>) => {
    const view = editor.view, start = startOf(editor, block.index);
    const selection = NodeSelection.create(view.state.doc, start);
    view.dispatch(view.state.tr.setSelection(selection));
    const slice = selection.content(), { dom, text } = view.serializeForClipboard(slice);
    event.dataTransfer.clearData();
    event.dataTransfer.setData("text/html", dom.innerHTML);
    event.dataTransfer.setData("text/plain", text);
    event.dataTransfer.effectAllowed = "copyMove";
    const element = view.nodeDOM(start);
    if (element instanceof HTMLElement) event.dataTransfer.setDragImage(element, 0, 0);
    startDragging(view, slice);
  };
  const act = (action: () => unknown) => () => { select(); action(); setOpen(false); };
  return <div className="editor-handle" style={{ top: block.top }} ref={menu}>
    <button type="button" className="editor-handle-grip" draggable tabIndex={-1} onDragStart={drag}
      aria-label={texts.toolbar.blockMenu} title={texts.toolbar.blockMenu} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <Icon name="grip" />
    </button>
    {open && <div className="editor-handle-menu">
      <button type="button" onClick={act(() => moveBlock(editor, -1))} disabled={block.index === 0}><Icon name="up" />{texts.toolbar.moveUp}</button>
      <button type="button" onClick={act(() => moveBlock(editor, 1))} disabled={block.index >= editor.state.doc.childCount - 1}><Icon name="down" />{texts.toolbar.moveDown}</button>
      <button type="button" onClick={act(() => removeBlock(editor))}><Icon name="trash" />{texts.toolbar.removeBlock}</button>
    </div>}
  </div>;
}
