"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import type { EditorialContent } from "@/content/editorial-fr";
import { codeLanguages } from "@/lib/code-highlight";
import { limits } from "@/lib/editorial-document";
import { moveBlock, removeBlock } from "./extensions";
import { Icon, type IconName } from "./icons";

type Action = { key: string; label: string; icon?: IconName; text?: string; pressed?: boolean; disabled?: boolean; run: () => void };

function tableShape(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "table") return {
      columns: node.child(0).childCount, rows: node.childCount, caption: String(node.attrs.caption ?? ""),
      header: node.child(0).childCount > 0 && [...Array(node.child(0).childCount).keys()].every(index => node.child(0).child(index).type.name === "tableHeader"),
    };
  }
  return null;
}

/** Arrow keys move between toolbar buttons; Tab enters and leaves the toolbar in one step. */
function rove(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: buttons.length - 1 }[event.key];
  if (next === undefined || index < 0) return;
  event.preventDefault();
  const target = buttons[(next + buttons.length) % buttons.length];
  buttons.forEach(button => button.tabIndex = button === target ? 0 : -1);
  target.focus();
}

function ButtonGroup({ actions, first }: { actions: Action[]; first: boolean }) {
  return <span className="editor-toolbar-group">{actions.map((action, index) =>
    <button key={action.key} type="button" className="editor-tool" aria-label={action.label} title={action.label}
      aria-pressed={action.pressed} disabled={action.disabled} tabIndex={first && index === 0 ? 0 : -1}
      onMouseDown={event => event.preventDefault()} onClick={action.run}>
      {action.icon ? <Icon name={action.icon} /> : <span aria-hidden="true">{action.text}</span>}
    </button>)}</span>;
}

export function EditorToolbar({ editor, texts, controls, onLink, onImage }: {
  editor: Editor; texts: EditorialContent; controls: string; onLink: () => void; onImage?: () => void;
}) {
  const t = texts.toolbar, toolbar = useRef<HTMLDivElement>(null);
  const state = useEditorState({ editor, selector: ({ editor: current }) => ({
    editable: current.isEditable, bold: current.isActive("bold"), italic: current.isActive("italic"), code: current.isActive("code"),
    link: current.isActive("link"), paragraph: current.isActive("paragraph"), h2: current.isActive("heading", { level: 2 }),
    h3: current.isActive("heading", { level: 3 }), bullet: current.isActive("bulletList"), ordered: current.isActive("orderedList"),
    quote: current.isActive("blockquote"), codeBlock: current.isActive("codeBlock"), table: tableShape(current),
    language: String(current.getAttributes("codeBlock").language ?? ""), undo: current.can().undo(), redo: current.can().redo(),
    index: current.state.selection.$from.index(0), count: current.state.doc.childCount,
  }) });
  const chain = () => editor.chain().focus();
  const off = !state.editable;
  const groups: Action[][] = [
    [
      { key: "paragraph", label: t.paragraph, icon: "paragraph", pressed: state.paragraph && !state.bullet && !state.ordered && !state.quote && !state.table, disabled: off, run: () => chain().setParagraph().run() },
      { key: "h2", label: `${t.heading2} H2`, text: "H2", pressed: state.h2, disabled: off, run: () => chain().toggleHeading({ level: 2 }).run() },
      { key: "h3", label: `${t.heading3} H3`, text: "H3", pressed: state.h3, disabled: off, run: () => chain().toggleHeading({ level: 3 }).run() },
    ],
    [
      { key: "bold", label: `${t.bold} (Ctrl+B)`, icon: "bold", pressed: state.bold, disabled: off || state.codeBlock, run: () => chain().toggleBold().run() },
      { key: "italic", label: `${t.italic} (Ctrl+I)`, icon: "italic", pressed: state.italic, disabled: off || state.codeBlock, run: () => chain().toggleItalic().run() },
      { key: "code", label: t.inlineCode, icon: "code", pressed: state.code, disabled: off || state.codeBlock, run: () => chain().toggleCode().run() },
      { key: "link", label: `${t.link} (Ctrl+K)`, icon: "link", pressed: state.link, disabled: off || state.codeBlock, run: onLink },
    ],
    [
      { key: "bullet", label: t.bulletList, icon: "bulletList", pressed: state.bullet, disabled: off || !!state.table, run: () => chain().toggleBulletList().run() },
      { key: "ordered", label: t.orderedList, icon: "orderedList", pressed: state.ordered, disabled: off || !!state.table, run: () => chain().toggleOrderedList().run() },
      { key: "quote", label: t.quote, icon: "quote", pressed: state.quote, disabled: off || !!state.table, run: () => chain().toggleBlockquote().run() },
      { key: "codeBlock", label: t.codeBlock, icon: "codeBlock", pressed: state.codeBlock, disabled: off || !!state.table, run: () => chain().toggleCodeBlock().run() },
      ...(onImage ? [{ key: "image", label: t.image, icon: "image" as const, disabled: off, run: onImage }] : []),
      { key: "table", label: t.table, icon: "table", disabled: off || !!state.table, run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    ],
    [
      { key: "up", label: `${t.moveUp} (Alt+Shift+↑)`, icon: "up", disabled: off || state.index === 0, run: () => moveBlock(editor, -1) },
      { key: "down", label: `${t.moveDown} (Alt+Shift+↓)`, icon: "down", disabled: off || state.index >= state.count - 1, run: () => moveBlock(editor, 1) },
      { key: "remove", label: t.removeBlock, icon: "trash", disabled: off, run: () => removeBlock(editor) },
    ],
    [
      { key: "undo", label: t.undo, icon: "undo", disabled: off || !state.undo, run: () => chain().undo().run() },
      { key: "redo", label: t.redo, icon: "redo", disabled: off || !state.redo, run: () => chain().redo().run() },
    ],
  ];
  let context: ReactNode = null;
  if (state.table && state.editable) {
    const table = state.table;
    context = <div className="editor-context" role="group" aria-label={t.tableLabel}>
      <ButtonGroup first={false} actions={[
        { key: "row", label: t.addRow, icon: "rowAdd", disabled: table.rows >= limits.rows, run: () => chain().addRowAfter().run() },
        { key: "column", label: t.addColumn, icon: "columnAdd", disabled: table.columns >= limits.columns, run: () => chain().addColumnAfter().run() },
        { key: "deleteRow", label: t.deleteRow, icon: "rowRemove", disabled: table.rows <= 1, run: () => chain().deleteRow().run() },
        { key: "deleteColumn", label: t.deleteColumn, icon: "columnRemove", disabled: table.columns <= 1, run: () => chain().deleteColumn().run() },
        { key: "header", label: t.headerRow, icon: "header", pressed: table.header, run: () => chain().toggleHeaderRow().run() },
        { key: "deleteTable", label: t.deleteTable, icon: "trash", run: () => chain().deleteTable().run() },
      ]} />
      <label className="editor-context-field">{t.tableCaption}
        <input value={table.caption} maxLength={300} onChange={event => editor.chain().updateAttributes("table", { caption: event.target.value }).run()} />
      </label>
    </div>;
  } else if (state.codeBlock && state.editable) {
    context = <div className="editor-context" role="group" aria-label={t.codeLabel}>
      <label className="editor-context-field">{t.codeLanguage}
        <select value={state.language} onChange={event => chain().updateAttributes("codeBlock", { language: event.target.value || null }).run()}>
          <option value="">{t.plainCode}</option>
          {codeLanguages.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          {state.language && !codeLanguages.some(([id]) => id === state.language) && <option value={state.language}>{state.language}</option>}
        </select>
      </label>
    </div>;
  }
  return <div className="editor-toolbar-wrap">
    <div ref={toolbar} className="editor-toolbar" role="toolbar" aria-label={t.label} aria-controls={controls} onKeyDown={rove}>
      {groups.map((actions, index) => <ButtonGroup key={index} actions={actions} first={index === 0} />)}
    </div>
    {context}
  </div>;
}
