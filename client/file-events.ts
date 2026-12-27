// Only act on actual files dropped onto the home composer. Preserve normal
// text, HTML and URLs and leave other tabs and plugin surfaces alone.
export function bindFiles(root:HTMLElement,add:(files:File[])=>void,highlight:(on:boolean)=>void){
 const win=root.ownerDocument.defaultView;
 if(!win)return;
 const inside=(e:Event)=>e.composedPath().includes(root);
 function drag(e:DragEvent){
   if(!inside(e)||!e.dataTransfer?.types.includes("Files"))return;
   e.preventDefault();e.stopPropagation();
   if(e.type==="drop"){
     highlight(false);
     add(Array.from(e.dataTransfer.files));
   }else{
     e.dataTransfer.dropEffect="copy";
     highlight(true);
   }
 }
 function leave(e:DragEvent){
   if(inside(e)&&(!(e.relatedTarget instanceof Node)||!root.contains(e.relatedTarget)))highlight(false);
 }
 function paste(e:ClipboardEvent){
   if(!inside(e)||e.defaultPrevented)return;
   const images=Array.from(e.clipboardData?.files??[]).filter(file=>file.type.startsWith("image/"));
   if(!images.length)return;
   e.preventDefault();e.stopPropagation();add(images);
 }
 const clear=()=>highlight(false);
 const listen=(on:boolean)=>{
   const method=on?"addEventListener":"removeEventListener";
   for(const event of ["dragenter","dragover","drop"])win![method](event,drag as EventListener,true);
   win![method]("dragleave",leave as EventListener,true);
   win![method]("dragend",clear,true);
   win![method]("blur",clear);
   win![method]("paste",paste as EventListener,true);
 };
 listen(true);
 return ()=>listen(false);
}
