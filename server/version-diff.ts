import type {DocumentPage} from "../shared/work-read";
import type {Change} from "../shared/version-diff";
import {readDocument} from "./work-read";

type Item=DocumentPage["items"][number];
type FileVersion={path:string;version:string};
function display(block:Item, sheet:boolean):Item {
  if(!sheet||block.location==="工作表")return block;
  try {
    const cell=JSON.parse(block.text);
    return {...block,text:(cell.formula?"="+cell.formula+"   ·   ":"")+String(cell.value??"")};
  } catch {return block}
}

// Align nearby unchanged paragraphs after insertions. Bound the search window
// for long documents. Spreadsheet identity is the sheet + cell address.
function retained(a:Item,b:Item){
  const shorter=Math.min(a.text.length,b.text.length);
  return shorter>=8&&2*shorter>=Math.max(a.text.length,b.text.length)&&
    (a.text.includes(b.text)||b.text.includes(a.text));
}
export function align(left:Item[],right:Item[],sheet=false){
  const changes:Change[]=[];
  const matches=(a:Item,b:Item)=>sheet?a.location===b.location:a.text===b.text;
  let i=0,j=0;
  while(i<left.length||j<right.length){
    let a:Item|undefined=left[i],b:Item|undefined=right[j];
    if(a&&b&&matches(a,b)&&a.text===b.text){i++;j++;continue}
    if(changes.length===60)return {changes,partial:true};
    if(a&&b&&!matches(a,b)){
      // A newly inserted paragraph may precede an edited (not identical)
      // paragraph. Prefer a strong adjacent match to a positional replacement.
      if(!sheet&&!retained(a,b)&&right[j+1]&&retained(a,right[j+1]))a=undefined;
      else if(!sheet&&!retained(a,b)&&left[i+1]&&retained(left[i+1],b))b=undefined;
      else for(let d=1;d<=32;d++){
        if(right[j+d]&&matches(a,right[j+d])){a=undefined;break}
        if(left[i+d]&&matches(left[i+d],b)){b=undefined;break}
      }
    }
    changes.push({...(a?{}:{insertAt:i}),before:a?display(a,sheet):null,after:b?display(b,sheet):null});
    if(a)i++;
    if(b)j++;
  }
  return {changes,partial:false};
}

export async function compareVersions(dir:string,before:FileVersion,after:FileVersion){
  const ext=(path:string)=>path.split(".").pop()?.toLowerCase();
  if(before.path===after.path||ext(before.path)!==ext(after.path))throw Error("请选择同类文件");
  // Each read verifies its recorded content hash before invoking the bounded extractor.
  const load=(entry:FileVersion)=>readDocument(dir,{...entry,offset:0,limit:40},undefined,"compare");
  const a=await load(before), b=await load(after);
  const diff=align(a.items,b.items,ext(after.path)==="xlsx");
  return {...diff,identical:a.version===b.version,
    partial:diff.partial||a.partial||b.partial||a.nextOffset!==null||b.nextOffset!==null};
}
