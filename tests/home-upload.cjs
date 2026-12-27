const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {buildSync}=require("esbuild");
const m={exports:{}};
const src=buildSync({stdin:{contents:'export * from "./server/upload";export * from "./shared/upload";export * from "./client/local-files"',resolveDir:process.cwd()},write:false,bundle:true,platform:"node",format:"cjs"}).outputFiles[0].text;
new Function("module","require",src)(m,require);
const {previewChunk,chunkSize,frame,uploader,remember,addLocal,localFiles,uploadLocal}=m.exports;
(async()=>{
 const home=await fs.mkdtemp(join(tmpdir(),"folio-upload-"));
 try{
   const send=uploader(home);
   const bytes=Buffer.alloc(chunkSize+17,42);
   const file=new File([bytes],"会议.txt",{type:"text/plain"});
   const picked=addLocal([], [file,new File(["abc"],"abc.png",{type:"image/png"})]);
   remember("a",picked);
   assert.deepEqual(localFiles("b"),[]);
   assert.throws(()=>addLocal(picked,[new File([],"empty.txt")]));
   assert.deepEqual(await fs.readdir(home),[]);
   await assert.rejects(async()=>send(await frame(new File(["x"],"../test"),0)));
   await assert.rejects(async()=>send(await frame(file,0,"../../test")));
   await assert.rejects(async()=>send(await frame(file,chunkSize)));
   const results=await uploadLocal(localFiles("a"),send,()=>{});
   assert.equal(results[0].type,"uploaded_file");
   assert.deepEqual(await fs.readFile(results[0].path),bytes);
   const [first]=results;
   const parts=await Promise.all([0,chunkSize].map(offset=>previewChunk(home,results,first.id,offset)));
   assert.deepEqual(Buffer.concat(parts),bytes);
   await assert.rejects(previewChunk(home,[],first.id,0));
   await assert.rejects(previewChunk(home,[{...first,fileName:"../other"}],first.id,0));
   await assert.rejects(previewChunk(home,[{...first,size:1}],first.id,0));
   await assert.rejects(previewChunk(home,results,first.id,first.size));
   assert.equal(results[1].role,"image");
   assert.deepEqual(await uploadLocal(picked,()=>assert.fail("duplicate upload"),()=>{}),results);
   remember("a",[]);assert.deepEqual(localFiles("a"),[]);
 }finally{await fs.rm(home,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
