import { Fragment, type ReactNode } from "react";
import { safeHref, type RichText as Runs } from "@/lib/editorial-types";

/** Formatted runs rendered as React elements: every value is escaped and no HTML is interpreted. */
export function RichText({ runs }: { runs: Runs }) {
  return runs.map((run, index) => {
    let node: ReactNode = run.text;
    if (run.code) node = <code>{node}</code>;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong>{node}</strong>;
    const href = safeHref(run.href);
    if (href) node = <a href={href} {...(href.startsWith("/") ? {} : { rel: "noopener noreferrer" })}>{node}</a>;
    return <Fragment key={index}>{node}</Fragment>;
  });
}
