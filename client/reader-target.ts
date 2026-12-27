import {documentPath,officePath} from "../shared/reply-files";
export const textPath=(path:string)=>officePath(path)===path&&/\.(txt|md|csv)$/i.test(path);
export const isReadable=(path:string)=>documentPath(path)===path||textPath(path);
export const readerId="paseo-folio/reader";
export const isDocumentPanel=(id:string)=>id==="paseo/file"||id===readerId;
// Only explicit Folio actions use this target. Explorer keeps its own file association.
export function documentTarget(path:string){
  return {panelId:isReadable(path)?readerId:"paseo/file",params:{path}};
}

// Preserve the distinguishing suffix when Paseo truncates long tab titles.
// This is only a filename presentation rule, never an approval indicator.
export function readerTitle(path:string){
  const name=path.split("/").pop()!;
  const parts=/^(.+)-(修订稿|审定稿|tracked|reviewed)(\.docx)$/i.exec(name);
  return parts?parts[2]+" · "+parts[1]+parts[3]:name;
}
