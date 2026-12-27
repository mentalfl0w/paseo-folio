// Keep persisted host panel IDs stable across upgrades. One owner per suffix.
export const panels = {
 word: ["docx"],
 office: ["xlsx","pptx","pdf"],
 compatible: ["wps","et","ofd","doc","xls","dps","ppt"]
};
export function adapter(extension:string, b:Uint8Array){
 const ext=extension.toLowerCase();
 if(!panels.compatible.includes(ext)||b.length>8*1024*1024)throw Error("无法读取");
 const zip=[80,75,3,4].every((x,i)=>b[i]===x);
 const ole=[208,207,17,224,161,177,26,225].every((x,i)=>b[i]===x);
 if(ext==="ofd" && zip)return "ofd";
 if(!zip&&!ole)throw Error("无法识别文件内容");
 if(ext==="ofd")throw Error("需要 OFD 文件");
 if(["et","xls"].includes(ext))return "sheet";
 if(["dps","ppt"].includes(ext))return "slides";
 return zip?"docx":"doc";
}
