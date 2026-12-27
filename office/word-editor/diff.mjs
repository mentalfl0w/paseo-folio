// A shape-preserving text-only projection. Never use Docen's DOCX export
// for precise copy, and never infer unsupported formatting/structure changes.
export function textEdits(base,current){
 const edits=[];let blocked=false;
 function visit(a,b){
  if(!a||!b||a.type!==b.type){blocked=true;return;}
  const strip=({content,text,...rest})=>rest;
  if(JSON.stringify(strip(a))!==JSON.stringify(strip(b))){blocked=true;return;}
  if(a.type==="text"&&a.text!==b.text){
   if(typeof a.text!=="string"||typeof b.text!=="string"||!a.text.trim()||!b.text.trim()||a.text.length>1500||b.text.length>1500)blocked=true;
   else edits.push({before:a.text,after:b.text});
  }else if(a.text!==b.text)blocked=true;
  const x=a.content??[],y=b.content??[];
  if(x.length!==y.length){blocked=true;return;}
  x.forEach((item,i)=>visit(item,y[i]));
 }
 visit(base,current);
 if(edits.length>12)blocked=true;
 return {edits:blocked?[]:edits,blocked};
}
