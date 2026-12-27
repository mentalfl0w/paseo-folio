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
