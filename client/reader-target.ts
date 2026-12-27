import {documentPath} from "../shared/reply-files";
export const readerId="paseo-folio/reader";
export const isDocumentPanel=(id:string)=>id==="paseo/file"||id===readerId;
// Only explicit Folio actions use this target. Explorer keeps its own file association.
export function documentTarget(path:string){
  return {panelId:documentPath(path)===path?readerId:"paseo/file",params:{path}};
}
