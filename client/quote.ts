// Preserve the draft byte-for-byte. Prefix every line so selected Markdown
// (including blank lines) remains visibly separate from the user's question.
export function quoteDraft(selection:string,draft:string){
  const text=selection.replace(/\r\n?/g,"\n").trim();
  if(!text)return draft;
  return text.split("\n").map(line=>"> "+line).join("\n")+"\n\n"+draft;
}
