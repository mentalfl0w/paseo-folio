// ANSI cleanup adapted from Better Paseo client/copy/content.ts (MIT, notices/chat-extensions).
const ANSI_PATTERN =
  /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]|\u009b[0-?]*[ -/]*[@-~]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}


// Copy original text, excluding complete UI-only fences. Never intercept the
// renderer's selection, tool output or partial blocks from a different message.
export function readableAnswer(text:string){
 return stripAnsi(text).replace(/^([ 	]{0,3})(`{3,}|~{3,})ui[ 	]*\r?\n[\s\S]*?^\1\2[ 	]*\r?$/gm,"").trim();
}
