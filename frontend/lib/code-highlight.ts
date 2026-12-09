import { createLowlight } from "lowlight";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import scala from "highlight.js/lib/languages/scala";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

/**
 * One highlighter for the editor and the server-rendered article: the same grammars produce the
 * same CSS classes in both places. Unknown languages are shown as plain text.
 */
export const lowlight = createLowlight({ bash, css, dockerfile, go, ini, java, javascript, json, plaintext, python, scala, sql, typescript, xml, yaml });
lowlight.registerAlias({ bash: ["sh", "shell"], javascript: ["js"], typescript: ["ts"], xml: ["html"], ini: ["toml"], yaml: ["yml"] });

/** Languages offered in the editor, with their usual names (identical in French and English). */
export const codeLanguages = [
  ["bash", "Bash"], ["css", "CSS"], ["dockerfile", "Dockerfile"], ["go", "Go"], ["xml", "HTML / XML"], ["java", "Java"],
  ["javascript", "JavaScript"], ["json", "JSON"], ["python", "Python"], ["scala", "Scala"], ["sql", "SQL"],
  ["ini", "TOML / INI"], ["typescript", "TypeScript"], ["yaml", "YAML"],
] as const;

export const codeLanguageName = (language: string) => codeLanguages.find(([id]) => id === language.toLowerCase())?.[1] ?? language;

/** Syntax tree for a registered language, or null to render the code as plain text. */
export function highlightCode(code: string, language: string) {
  const name = language.toLowerCase();
  if (!name || name === "plaintext" || !lowlight.registered(name)) return null;
  try { return lowlight.highlight(name, code); } catch { return null; }
}
