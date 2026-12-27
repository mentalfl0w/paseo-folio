import {tr} from "./lang";
// Adapted for Folio from djchen/paseo-slash-commands, shared/template.ts.
// Apache-2.0, see notices/chat-extensions. Removed dependencies and hints, localized errors,
// bounded expansion. No shell evaluation or provider side effects.
/** OpenCode's shell interpolation pattern: `!` + backtick, non-empty content, backtick. */
const SHELL_BLOCK = /!`([^`]+)`/;
const ARGUMENT_TOKEN = /(?:\[Image\s+\d+\]|"[^"]*"|'[^']*'|[^\s"']+)/gi;
const QUOTE_TRIM = /^["']|["']$/g;
const ARGUMENT = /\$(?:ARGUMENTS|([1-9]\d*))/g;
const PLACEHOLDER = /\$([1-9]\d*)/g;

export function usesShellBlocks(template: string): boolean {
  return SHELL_BLOCK.test(template);
}

/** The template as saved and sent: trimmed, with LF line endings. */
export function normalizeTemplate(template: string): string {
  return template.trim().replace(/\r\n/g, "\n");
}

/**
 * An upper bound, in UTF-16 units, on what `expand()` returns for these arguments, without
 * building it. Each placeholder becomes at most `args`, and a template without any appends it.
 */
export function expansionBound(template: string, args: string): number {
  const placeholders = template.match(ARGUMENT)?.length ?? 0;
  return template.length + Math.max(placeholders, 1) * args.length + 2;
}

/** Splits arguments into words and quoted phrases (quotes removed), as OpenCode does. */
export function parseArguments(input: string): string[] {
  return (input.match(ARGUMENT_TOKEN) ?? []).map((argument) => argument.replace(QUOTE_TRIM, ""));
}

/** The highest `$N` in a template, or 0. */
function highestPlaceholder(template: string): number {
  // A loop, not Math.max(...spread): a 256 KB template can hold 131,072 `$1` placeholders, which
  // overflows the call stack.
  let last = 0;
  for (const match of template.matchAll(PLACEHOLDER)) last = Math.max(last, Number(match[1]));
  return last;
}

export function expand(name:string, template:string, args:string):string {
  if (usesShellBlocks(template)) throw Error(tr("模板不能执行命令。","Templates cannot run commands."));
  if(expansionBound(template,args)>12000)throw Error(tr("内容过长，请缩短参数。","Shorten the arguments."));
  const last = highestPlaceholder(template);
  let text: string;
  if (last || template.includes("$ARGUMENTS")) {
    const tokens = last ? parseArguments(args) : [];
    // The highest placeholder takes its token and everything after it.
    const rest = last && last <= tokens.length ? tokens.slice(last - 1).join(" ") : "";
    // One pass with a callback: argument text is never re-scanned, and `$&`, `$$`, etc. stay literal.
    text = template.replaceAll(ARGUMENT, (_match, index: string | undefined) => {
      if (index === undefined) return args; // $ARGUMENTS
      const position = Number(index);
      if (position === last) return rest;
      return tokens[position - 1] ?? "";
    });
  } else if (args.trim()) {
    text = `${template}\n\n${args}`;
  } else {
    text = template;
  }
  text = text.trim();
  if(!text)throw Error(tr("请补充模板内容。","Enter template content."));
  return text;
}
