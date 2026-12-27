import {parse,renderSlideToSvg} from '@web-ppt/core';
import {run,pages,main,add} from './view.mjs';
run(async bytes=>{
 const doc=await parse(bytes,{keepPackage:true});
 await pages(doc.slides.length,async i=>{
  // HtmlFrame disallows fetch. Resolve only assets provided by this package.
  let svg=renderSlideToSvg(doc,doc.slides[i],{textMode:'svg'});
  for(const [url,asset] of Object.entries(doc.package?.assets||{})){
   if(!url.startsWith('blob:')||!svg.includes(url)||!/^image\/(png|jpeg|gif|webp|bmp|svg\+xml)$/i.test(asset.mime))continue;
   let raw='';
   for(let j=0;j<asset.bytes.length;j+=8192)raw+=String.fromCharCode(...asset.bytes.subarray(j,j+8192));
   svg=svg.replaceAll(url,'data:'+asset.mime+';base64,'+btoa(raw));
  }
  const img=add(main,'img');img.alt='第 '+(i+1)+' 页';
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await img.decode();
  // Some legacy decks lose master colors. Offer a text view for these,
  // leaving the generated SVG untouched.
  const labels=Array.from(new DOMParser().parseFromString(svg,'image/svg+xml').querySelectorAll('text'),node=>node.textContent).filter(Boolean);
  if(!labels.length){if(!doc.slides[i].elements.length)add(main,"small","本页没有可显示的内容");return;}
  const canvas=document.createElement('canvas');
  const g=canvas.getContext('2d');
  g.drawImage(img,0,0,300,150);
  const pixels=g.getImageData(0,0,300,150).data;
  const blank=pixels.every((x,j)=>Math.abs(x-pixels[j%4])<3);
  const block=add(main,'details');block.open=blank;img.hidden=blank;
  add(block,'summary',blank?'本页已切换为文字预览':'查看本页文字');
  for(const line of labels)add(block,'p',line);
 });
});
