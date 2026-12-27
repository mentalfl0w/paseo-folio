import {documentPath,officePath} from "../shared/reply-files";
export const textPath=(path:string)=>officePath(path)===path&&/\.(txt|md|csv)$/i.test(path);
export const isReadable=(path:string)=>documentPath(path)===path||textPath(path);
export const readerId="paseo-folio/reader";
export const isDocumentPanel=(id:string)=>id==="paseo/file"||id===readerId;
// Only explicit Folio actions use this target. Explorer keeps its own file association.
export function documentTarget(path:string){
  return {panelId:isReadable(path)?readerId:"paseo/file",params:{path}};
}
