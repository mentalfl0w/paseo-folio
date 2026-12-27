const assert=require("node:assert/strict");
const mod={exports:{}};
new Function("module",require("esbuild").buildSync({
 stdin:{contents:"export {readSlideLayouts} from './office/slides.mjs';export {buildZip,utf8Bytes,listZipEntries,zipEntryMap} from './office/src/ooxml-package.ts'",resolveDir:process.cwd()},
 bundle:true,platform:"node",format:"cjs",write:false,
}).outputFiles[0].text)(mod);
const {readSlideLayouts,buildZip,utf8Bytes,listZipEntries,zipEntryMap}=mod.exports;
const rel=(id,target,type,mode="")=>`<Relationship Id="${id}" Target="${target}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" ${mode}/>`;
const rels=(...rs)=>`<Relationships>${rs.join("")}</Relationships>`;
const transform=(x,y,w,h)=>`<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;
const shape=(geometry,ph="",text="")=>`<p:sp><p:nvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${geometry}<a:solidFill><a:srgbClr val="126456"/></a:solidFill><a:prstGeom prst="rect"/></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="2400" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
const slide=(tag,objects)=>`<p:${tag}><p:cSld><p:spTree>${objects}</p:spTree></p:cSld></p:${tag}>`;
(async()=>{
 const files={
  "ppt/presentation.xml":'<p:presentation><p:sldIdLst><p:sldId r:id="r2"/><p:sldId r:id="r1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
  "ppt/_rels/presentation.xml.rels":rels(rel("r1","slides/slide1.xml","slide"),rel("r2","slides/slide2.xml","slide")),
  "ppt/slides/slide1.xml":slide("sld",shape(transform(95250,190500,952500,1905000),"","位置信息 <a:ignored/> &amp;文字")),
  "ppt/slides/slide2.xml":slide("sld",shape("",'<p:ph idx="1"/>',"继承布局")+'<p:graphicFrame/><p:pic><p:blipFill><a:blip r:embed="external"/></p:blipFill><p:spPr>'+transform(1,1,952500,952500)+'</p:spPr></p:pic>'),
  "ppt/slides/_rels/slide2.xml.rels":rels(rel("layout","../slideLayouts/slideLayout1.xml","slideLayout"),rel("external","https://example.invalid/image.png","image",'TargetMode="External"')),
  "ppt/slideLayouts/slideLayout1.xml":slide("sldLayout",shape(transform(190500,285750,1905000,952500),'<p:ph idx="1"/>',"占位符")),
 };
 const bytes=await buildZip(Object.entries(files).map(([name,v])=>({name,data:utf8Bytes(v)})));
 const entries=zipEntryMap(listZipEntries(bytes));
 const deck=await readSlideLayouts(bytes,entries);
 assert.equal(deck.width,960);assert.equal(deck.height,720);assert.equal(deck.total,2);
 assert.equal(deck.slides[0].shapes[0].paragraphs[0].runs[0].text,"继承布局");
 assert.equal(deck.slides[0].shapes[0].x,20);assert.equal(deck.slides[0].shapes[0].w,200);
 assert.equal(deck.slides[0].shapes.length,1);assert(deck.slides[0].warnings.some(x=>x.includes("复杂对象")));assert(deck.slides[0].warnings.some(x=>x.includes("图片")));
 const s=deck.slides[1].shapes[0];
 assert.equal(s.x,10);assert.equal(s.y,20);assert.equal(s.w,100);assert.equal(s.h,200);
 assert.equal(s.fill,"#126456");assert.equal(s.paragraphs[0].runs[0].size,32);assert.equal(s.paragraphs[0].runs[0].bold,true);
 const small=await readSlideLayouts(bytes,entries,1);assert.equal(small.slides.length,1);assert.equal(small.total,2);
 console.log("PPT layout: real dimensions, manifest order, explicit/inherited shapes, run style, external media refusal, unsupported object and cap passed");
})().catch(e=>{console.error(e);process.exitCode=1});
