import type { RefObject } from "react";
import { Extension, Node, type Editor } from "@tiptap/core";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Blockquote from "@tiptap/extension-blockquote";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { ListItem, ListKeymap } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { lowlight } from "@/lib/code-highlight";
import { editorialId, safeHref } from "@/lib/editorial-document";
import { ImageNodeView, QuoteNodeView, type NodeViewOptions } from "./node-views";

/** Tab keeps moving the focus out of the editor instead of indenting lists or table cells. */
function withoutTab<T extends Record<string, unknown>>(shortcuts: T | undefined) {
  return Object.fromEntries(Object.entries(shortcuts ?? {}).filter(([key]) => key !== "Tab" && key !== "Shift-Tab")) as T;
}

/** Index of the top-level block that holds the selection. */
const topIndex = (editor: Editor) => editor.state.selection.$from.index(0);
const blockStart = (editor: Editor, index: number) => {
  let position = 0;
  for (let child = 0; child < index; child++) position += editor.state.doc.child(child).nodeSize;
  return position;
};

/** Move the current top-level block one step, keeping the cursor inside it. */
export function moveBlock(editor: Editor, direction: -1 | 1) {
  const { state, view } = editor, { doc, selection } = state;
  const index = topIndex(editor), target = index + direction;
  if (!editor.isEditable || target < 0 || target >= doc.childCount) return false;
  const node = doc.child(index), start = blockStart(editor, index);
  const insert = direction < 0 ? start - doc.child(target).nodeSize : start + doc.child(target).nodeSize;
  const tr = state.tr.delete(start, start + node.nodeSize).insert(insert, node);
  const selected = selection instanceof NodeSelection && selection.from === start;
  const inside = Math.min(insert + Math.max(selection.from - start, 1), insert + node.nodeSize - 1);
  tr.setSelection(selected ? NodeSelection.create(tr.doc, insert) : TextSelection.near(tr.doc.resolve(inside)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

export function removeBlock(editor: Editor) {
  if (!editor.isEditable) return false;
  const index = topIndex(editor), start = blockStart(editor, index);
  editor.chain().focus().deleteRange({ from: start, to: start + editor.state.doc.child(index).nodeSize }).run();
  return true;
}

export const EditorialImage = Node.create<NodeViewOptions>({
  name: "editorialImage", group: "block", atom: true, draggable: true, selectable: true,
  addOptions: () => ({ locale: "fr", texts: undefined as never, mediaIds: () => new Set<string>() }),
  addAttributes: () => ({
    mediaId: { default: null, parseHTML: element => element.getAttribute("data-media-id") },
    alt: { default: "", parseHTML: element => element.getAttribute("alt") ?? "" },
    caption: { default: "", parseHTML: element => element.getAttribute("data-caption") ?? "" },
  }),
  // Only images from the DOELYS library are accepted: pasted remote or data: images are dropped.
  parseHTML: () => [{ tag: "img[data-media-id]", getAttrs: element => editorialId(element.getAttribute("data-media-id")) ? null : false }],
  renderHTML: ({ node }) => ["img", { "data-media-id": node.attrs.mediaId, alt: node.attrs.alt, "data-caption": node.attrs.caption }],
  addNodeView() { return ReactNodeViewRenderer(ImageNodeView); },
});

const Quote = Blockquote.extend<NodeViewOptions & { HTMLAttributes: Record<string, unknown> }>({
  content: "paragraph+",
  addOptions() { return { ...this.parent!(), locale: "fr", texts: undefined as never, mediaIds: () => new Set<string>() }; },
  addAttributes: () => ({
    attribution: { default: "", parseHTML: element => element.getAttribute("data-attribution") ?? "",
      renderHTML: attributes => attributes.attribution ? { "data-attribution": attributes.attribution } : {} },
  }),
  addNodeView() { return ReactNodeViewRenderer(QuoteNodeView, { contentDOMElementTag: "blockquote" }); },
});

const EditorialTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), caption: { default: "", parseHTML: element => element.getAttribute("data-caption") ?? "",
      renderHTML: attributes => attributes.caption ? { "data-caption": attributes.caption } : {} } };
  },
  addKeyboardShortcuts() { return withoutTab(this.parent?.()); },
});

/**
 * The media list and the file handler change after the editor is created: they are passed as
 * refs and read only when a node view renders or a file arrives.
 */
type Options = Omit<NodeViewOptions, "mediaIds"> & {
  placeholder: string; mediaIds: RefObject<Set<string>>; onFiles: RefObject<(files: File[], position: number | null) => unknown>; allowImages?: boolean;
};

export function editorExtensions({ placeholder, mediaIds: mediaRef, onFiles: filesRef, allowImages = true, ...options }: Options) {
  const views: NodeViewOptions = { ...options, mediaIds: () => mediaRef.current };
  const onFiles = (files: File[], position: number | null) => void filesRef.current(files, position);
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] }, strike: false, underline: false, horizontalRule: false,
      codeBlock: false, blockquote: false, listItem: false, listKeymap: false,
      link: {
        openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https",
        isAllowedUri: url => !!safeHref(url), HTMLAttributes: { rel: "noopener noreferrer", target: null, class: null },
      },
    }),
    ListItem.extend({ addKeyboardShortcuts() { return withoutTab(this.parent?.()); } }),
    ListKeymap.extend({ addKeyboardShortcuts() { return withoutTab(this.parent?.()); } }),
    Quote.configure(views),
    CodeBlockLowlight.configure({ lowlight, defaultLanguage: null, enableTabIndentation: false }),
    EditorialTable.configure({ resizable: false, allowTableNodeSelection: false }),
    TableRow,
    TableHeader.extend({ content: "paragraph+" }),
    TableCell.extend({ content: "paragraph+" }),
    ...(allowImages ? [EditorialImage.configure(views)] : []),
    Placeholder.configure({ placeholder, includeChildren: false }),
    Extension.create({
      name: "editorialBlocks",
      addKeyboardShortcuts() {
        return { "Alt-Shift-ArrowUp": () => moveBlock(this.editor, -1), "Alt-Shift-ArrowDown": () => moveBlock(this.editor, 1) };
      },
      addProseMirrorPlugins() {
        const images = (list?: FileList | null) => allowImages ? [...(list ?? [])].filter(file => /^image\/(jpeg|png|webp)$/.test(file.type)) : [];
        return [new Plugin({ props: {
          // Pasted or dropped image files go through the media upload pipeline, never inline data.
          handlePaste: (_view, event) => {
            if (!allowImages && event.clipboardData?.files.length) { event.preventDefault(); return true; }
            const files = images(event.clipboardData?.files);
            if (!files.length) return false;
            onFiles(files, null);
            return true;
          },
          handleDrop: (view, event, _slice, moved) => {
            if (!allowImages && event.dataTransfer?.files.length) { event.preventDefault(); return true; }
            const files = moved ? [] : images(event.dataTransfer?.files);
            if (!files.length) return false;
            event.preventDefault();
            onFiles(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null);
            return true;
          },
        } })];
      },
    }),
  ];
}
