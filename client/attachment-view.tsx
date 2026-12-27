import React,{useEffect,useState} from "react";
import {View,Text,Image,Pressable,useWindowDimensions} from "react-native";
import {HtmlFrame,Modal,ScrollView,Icon} from "@getpaseo/plugin/client/ui";
import {useRpc,type PluginHostProps} from "@getpaseo/plugin/client";
import {previewLimit,readUpload,type SentFile} from "../shared/attachment";
import {tr} from "./lang";
import {uiSize} from "./visual";
import {officeHtml} from "./office";
import {renderer} from "./renderer";

export function Thumbnail({file}:{file:File}){
 const [src,set]=useState("");
 useEffect(()=>{
   if(typeof URL.createObjectURL!=="function")return;
   const url=URL.createObjectURL(file);
   set(url);
   return ()=>URL.revokeObjectURL(url);
 },[file]);
 return src?<Image source={{uri:src}} resizeMode="cover" style={{width:36,height:36,borderRadius:6}} onError={()=>set("")}/>:null;
}

export type Attachment=File|(SentFile&{workspace:string;agent:string});
export const nameOf=(item:Attachment)=>"fileName" in item?item.fileName:item.name;
export const formatSize=(n:number)=>n>=1048576?(n/1048576).toFixed(1)+" MB":Math.ceil(n/1024)+" KB";
type Content={image:string}|{text:string;partial:boolean}|{html:string}|{error:string};

function render(bytes:Uint8Array,name:string):Content{
 const ext=name.split(".").pop()!.toLowerCase();
 if(/^(txt|md|csv|tsv|json|log|xml|yaml|yml|srt|html|css|js|ts)$/.test(ext)){
   const partial=bytes.length>128*1024;
   return {text:new TextDecoder().decode(bytes.subarray(0,128*1024),{stream:partial}),partial};
 }
 if(/^(pdf|xlsx|pptx)$/.test(ext))return {html:officeHtml(bytes,ext)};
 const image=/^(png|jpe?g|webp|gif|bmp)$/.test(ext);
 if(!image&&ext!=="docx")return {error:tr("暂不支持预览此格式。","Preview unavailable for this format.")};
 let raw="";
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const data=btoa(raw);
 if(image)return {image:"data:image/"+(ext==="jpg"?"jpeg":ext)+";base64,"+data};
 return {html:'<style>body{margin:0;overflow-wrap:anywhere;background:white;color:#24272a;color-scheme:light}section.docx{background:white!important;width:100%!important;min-height:0!important;padding:22px!important}img{max-width:100%}</style><aside></aside><main data-mode="read" data-sources="[]"></main><script id="data" type="application/octet-stream">'+data+'</script><script>'+renderer+'</script>'};
}

type Theme=PluginHostProps["theme"];
function Body({item,theme}:{item:Attachment;theme:Theme}){
 const [content,set]=useState<Content>();
 const read=useRpc(readUpload);
 const height=Math.min(480,Math.floor(useWindowDimensions().height*.5));
 const c=theme.colors,ui=uiSize(theme,14);
 const failure=tr("无法打开附件，文件可能已移动或损坏。","Cannot open attachment. It may have moved or be damaged.");
 useEffect(()=>{
   let live=true;
   async function load(){
     if(item.size>previewLimit)return {error:tr("仅预览不超过 8 MB 的文件。","Preview is available for files up to 8 MB.")};
     if("fileName" in item){
       const {agent,workspace,id}=item;
       const bytes=new Uint8Array(item.size);
       for(let offset=0;offset<bytes.length;){
         const part=await read({agent,workspace,id,offset});
         if(!live||!part.length)throw Error();
         bytes.set(part,offset);offset+=part.length;
       }
       return render(bytes,item.fileName);
     }
     return render(new Uint8Array(await item.arrayBuffer()),item.name);
   }
   void load().then(result=>{if(live)set(result)}).catch(()=>{if(live)set({error:failure})});
   return ()=>{live=false};
 },[item,read,failure]);
 if(!content||"error" in content)return <Text accessibilityLiveRegion="polite" style={{color:c.foregroundMuted,fontSize:ui}}>{content?.error??tr("正在读取…","Loading…")}</Text>;
 if("image" in content)return <Image accessibilityLabel={nameOf(item)} source={{uri:content.image}} resizeMode="contain" style={{height,width:"100%"}} onError={()=>set({error:failure})}/>;
 if("html" in content)return <View style={{height}}><HtmlFrame fill html={content.html} scrollEnabled onError={()=>set({error:failure})}/></View>;
 return <ScrollView style={{maxHeight:height}} contentContainerStyle={{padding:14,backgroundColor:c.surface1,borderRadius:10,gap:10}}>
   <Text selectable style={{fontSize:theme.fontSize?.content??15,lineHeight:Math.ceil((theme.fontSize?.content??15)*1.65),color:c.foreground}}>{content.text}</Text>
   {content.partial&&<Text style={{fontSize:ui,color:c.foregroundMuted}}>{tr("仅显示开头 128 KB","Showing the first 128 KB")}</Text>}
 </ScrollView>;
}

export function AttachmentView({items,index,close,theme}:{items:Attachment[];index:number;close:()=>void;theme:Theme}){
 const [at,move]=useState(index);
 const item=items[at],ui=uiSize(theme,14),c=theme.colors;
 function nav(delta:number,title:string){
   const off=!items[at+delta];
   return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={off} onPress={()=>move(at+delta)}
    style={{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center",opacity:off ? .35 : 1}}>
    <Icon name={delta<0?"ChevronLeft":"ChevronRight"} size={ui+4} color={c.foreground}/>
   </Pressable>;
 }
 if(!item)return null;
 return <Modal open title={nameOf(item)} onOpenChange={open=>{if(!open)close()}}>
  <Modal.Content>
    <View style={{flexDirection:"row",alignItems:"center",gap:5}}>
     <Text style={{fontSize:ui,color:c.foregroundMuted,flex:1}}>{formatSize(item.size)}</Text>
     {items.length>1&&<>{nav(-1,tr("上一个附件","Previous attachment"))}
       <Text accessibilityLiveRegion="polite" style={{fontSize:ui,color:c.foreground}}>{at+1} / {items.length}</Text>
       {nav(1,tr("下一个附件","Next attachment"))}</>}
    </View>
    <Body key={at} item={item} theme={theme}/>
  </Modal.Content>
 </Modal>;
}
