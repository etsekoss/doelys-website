"use client";

import { useId } from "react";
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import type { EditorialContent } from "@/content/editorial-fr";
import { privateImageSrc } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";

export type NodeViewOptions = {
  locale: Locale; texts: EditorialContent; mediaIds: () => Set<string>;
  /** Address of a library image; the editorial route by default. */
  imageSrc?: (id: string) => string;
};

/** Image block with its alternative text and caption edited in place. */
export function ImageNodeView({ node, updateAttributes, selected, extension, editor }: NodeViewProps) {
  const { locale, texts, mediaIds, imageSrc } = extension.options as NodeViewOptions;
  const id = useId(), mediaId = String(node.attrs.mediaId), alt = String(node.attrs.alt ?? "");
  const known = mediaIds().has(mediaId);
  return <NodeViewWrapper as="figure" className={`editor-figure${selected ? " is-selected" : ""}`}>
    {/* eslint-disable-next-line @next/next/no-img-element -- private image served by an authenticated route */}
    {known ? <img src={imageSrc?.(mediaId) ?? privateImageSrc(locale, mediaId)} alt={alt} draggable={false} />
      : <p className="editor-figure-missing" role="alert">{texts.imageNode.missing}</p>}
    <div className="editor-figure-fields" contentEditable={false}>
      <label htmlFor={`${id}-alt`}>{texts.imageNode.alt}</label>
      <input id={`${id}-alt`} value={alt} maxLength={300} readOnly={!editor.isEditable} aria-invalid={!alt.trim()}
        onChange={event => updateAttributes({ alt: event.target.value })} />
      <label htmlFor={`${id}-caption`}>{texts.imageNode.caption}</label>
      <input id={`${id}-caption`} value={String(node.attrs.caption ?? "")} maxLength={600} readOnly={!editor.isEditable}
        onChange={event => updateAttributes({ caption: event.target.value })} />
    </div>
  </NodeViewWrapper>;
}

/** Quote with an optional attribution below the quoted text. */
export function QuoteNodeView({ node, updateAttributes, extension, editor }: NodeViewProps) {
  const { texts } = extension.options as NodeViewOptions;
  return <NodeViewWrapper as="figure" className="editor-quote">
    <NodeViewContent as="div" className="editor-quote-text" />
    <input className="editor-quote-attribution" contentEditable={false} aria-label={texts.imageNode.attribution}
      placeholder={texts.imageNode.attribution} value={String(node.attrs.attribution ?? "")} maxLength={200}
      readOnly={!editor.isEditable} onChange={event => updateAttributes({ attribution: event.target.value })} />
  </NodeViewWrapper>;
}
