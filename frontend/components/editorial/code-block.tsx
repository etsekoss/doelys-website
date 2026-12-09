import type { ReactNode } from "react";
import type { ElementContent, RootContent } from "hast";
import { codeLanguageName, highlightCode } from "@/lib/code-highlight";

/** Only highlight.js token classes are kept from the syntax tree; nothing else is rendered. */
function tokens(nodes: (RootContent | ElementContent)[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === "text") return node.value;
    if (node.type !== "element") return null;
    const classes = (Array.isArray(node.properties.className) ? node.properties.className : [])
      .filter((name): name is string => typeof name === "string" && /^hljs-[a-z_-]+$/.test(name));
    return <span key={index} className={classes.join(" ") || undefined}>{tokens(node.children)}</span>;
  });
}

/** Server-rendered code block: the highlighting adds no client JavaScript. */
export function CodeBlock({ code, language, label }: { code: string; language: string; label: string }) {
  const tree = highlightCode(code, language);
  return <figure className="article-code">
    {language && <figcaption>{codeLanguageName(language)}</figcaption>}
    <pre tabIndex={0} aria-label={language ? `${label} ${codeLanguageName(language)}` : label}>
      <code className="hljs">{tree ? tokens(tree.children) : code}</code>
    </pre>
  </figure>;
}
