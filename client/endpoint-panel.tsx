import React,{useState} from "react";
import {Text,View,Pressable} from "react-native";
import {ScrollView,TextInput,Icon} from "@getpaseo/plugin/client/ui";
import {usePaseo,useWorkspace,type PluginHostProps} from "@getpaseo/plugin/client";
import {endpoint,endpointKey,endpoints,type Endpoint} from "./endpoints";
import {tr} from "./lang";
import {uiSize,palette} from "./visual";
export function EndpointPanel({theme,folder,selected,apply}:{theme:PluginHostProps["theme"];folder:string;selected:Endpoint[];apply:(items:Endpoint[])=>void}){
 const api=usePaseo(),w=useWorkspace(folder),items=endpoints(w?.metadata??{});
 const [chosen,set]=useState(selected),[name,type]=useState(""),[url,address]=useState(""),[error,say]=useState("");
 const [adding,add]=useState(!items.length),[busy,wait]=useState(false),[remove,ask]=useState("");
 const c=theme.colors,v=palette(c),ui=uiSize(theme,14),body={fontSize:ui,lineHeight:Math.ceil(ui*1.5),color:v.ink},muted={...body,color:v.muted,fontSize:uiSize(theme,13)};
 const input={...body,borderWidth:1,borderColor:v.line,padding:10,borderRadius:9,minHeight:46};
 const includes=(r:Endpoint)=>chosen.some(t=>t.name===r.name&&t.url===r.url);
 const btn=(label:string,fn:()=>void,primary=false)=><Pressable accessibilityRole="button" disabled={busy} onPress={fn} style={{minHeight:44,padding:10,justifyContent:"center",backgroundColor:primary?v.accent:c.surface1,borderRadius:9}}>
  <Text style={{...body,color:primary?v.onAccent:v.emphasis}}>{label}</Text></Pressable>;
 async function save(old?:Endpoint){
  if(!w||busy)return;
  const parsed=endpoint.safeParse(old??{name,url});
  if(!parsed.success)return say(tr("请检查名称和 HTTPS 地址，不支持账号、查询参数或片段。","Check the name and HTTPS URL. No credentials, queries or fragments."));
  const value=parsed.data,key=endpointKey(value.name);
  wait(true);say("");
  try{
   const handle=api.workspaces.ref(w.ref),fresh=await handle.refresh();
   if(!fresh||w.directory!==fresh.workspaceDirectory)throw Error();
   const prior=endpoints(fresh.metadata??{}).find(r=>endpointKey(r.name)===key);
   if(old?prior?.url!==old.url:fresh.metadata?.[key]!=null)return say(tr("同名连接已存在或已变化，请重新检查。","Name in use or connection changed."));
   await handle.setMetadata({[key]:old?null:value});
   set(old?chosen.filter(r=>r.name!==old.name):[...chosen,value]);
   if(old&&selected.some(t=>t.name===old.name)){apply(selected.filter(t=>t.name!==old.name));return}
   add(false);ask("");type("");address("");
  }catch{say(tr("无法保存，请重试。","Could not save. Try again."))}finally{wait(false)}
 }
 return <View style={{gap:12}}>
  <ScrollView style={{maxHeight:330}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12,padding:3}}>
   <Text style={muted}>{tr("勾选后仅用于这次新对话。服务可能收到工具参数。请只连接可信服务，实际可用性由助手决定。","Choose for this new chat only. Services may receive tool arguments. Use trusted servers only. Availability depends on the agent.")}</Text>
   {items.map(r=><View key={r.name} style={{flexDirection:"row",gap:8,alignItems:"center"}}>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:includes(r)}} accessibilityLabel={r.name} style={{flex:1,flexDirection:"row",gap:9,alignItems:"center",minHeight:48}} onPress={()=>set(includes(r)?chosen.filter(t=>t.name!==r.name):[...chosen,r])}>
     <Icon name={includes(r)?"SquareCheck":"Square"} size={ui+4} color={v.emphasis}/>
     <View style={{flex:1}}><Text style={body}>{r.name}</Text><Text style={muted}>{r.url}</Text></View>
    </Pressable>
    {btn(remove===r.name?tr("确认删除","Confirm delete"):tr("删除","Delete"),()=>remove===r.name?void save(r):ask(r.name))}
   </View>)}
   {adding?<>
    <Text style={body}>{tr("名称 · 英文字母开头","Name · start with a letter")}</Text>
    <TextInput accessibilityLabel={tr("连接名称","Connection name")} value={name} onChangeText={type} maxLength={40} style={input} autoCapitalize="none"/>
    <Text style={body}>Streamable HTTP</Text>
    <TextInput accessibilityLabel={tr("服务地址","Server URL")} value={url} onChangeText={address} placeholder="https://example.org/mcp" placeholderTextColor={v.muted} style={input} autoCapitalize="none"/>
    <Text style={muted}>{tr("地址保存在工作区，勿填密钥。仅支持 HTTPS 或主机本地 HTTP。","The workspace stores this address. No secrets. HTTPS or host loopback HTTP only.")}</Text>
    {btn(tr("保存到工作区","Save to workspace"),()=>void save())}
   </>:btn(tr("添加连接","Add connection"),()=>add(true))}
  </ScrollView>
  {!!error&&<Text accessibilityRole="alert" style={body}>{error}</Text>}
  {!adding&&btn(tr("应用到本次对话","Apply to this chat"),()=>apply(items.filter(includes)),true)}
 </View>;
}
