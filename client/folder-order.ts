type Item = {pinnedAt:string|null;lastPromptAt:string|null;title:string|null;name:string;id:string};
export function folderOrder(a:Item,b:Item){
  return (b.pinnedAt??"").localeCompare(a.pinnedAt??"")
    || (b.lastPromptAt??"").localeCompare(a.lastPromptAt??"")
    || (a.title||a.name).localeCompare(b.title||b.name,"zh")
    || a.id.localeCompare(b.id);
}
export function folderTitle(value:string){
  const title=value.trim();
  return title.length<=80 && !/[\u0000-\u001f]/.test(title) ? title : "";
}

/** Use the project for a primary checkout named after its Git branch.
 * Worktrees retain a branch suffix so siblings remain distinguishable. */
export function workspaceLabel(w?:{title:string|null;name:string;branch?:string|null;projectDisplayName?:string|null;kind?:string}|null){
 if(!w)return "";
 if(w.title)return w.title;
 if(w.projectDisplayName&&w.name===w.branch&&w.name!==w.projectDisplayName)
   return w.kind==="worktree"?w.projectDisplayName+" · "+w.name:w.projectDisplayName;
 return w.name||w.projectDisplayName||"";
}
