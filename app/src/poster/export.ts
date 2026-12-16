import {draw} from './draw'
import type {Summary,Options} from './model'

function load(src:string):Promise<HTMLImageElement|undefined>{
 return new Promise(resolve=>{
  const image=new Image()
  const timer=setTimeout(()=>finish(),3000)
  function finish(value?:HTMLImageElement){
   clearTimeout(timer)
   image.onload=image.onerror=null
   resolve(value)
  }
  image.onload=()=>finish(image)
  image.onerror=()=>finish()
  image.src=src
 })
}
export async function resources(d:Summary,portrait:string){
 const images:Record<string,HTMLImageElement>={}
 const keys=['app-icon','buddy',...d.badges.map(a=>a.id)]
 if(d.range==='天')keys.push('forest-day','headers/growth-watercolor')
 if(d.range==='月')keys.push('headers/growth-watercolor')
 if(d.range==='周')keys.push('headers/plans-watercolor')
 await Promise.all(keys.map(async k=>{
  const image=await load(k==='buddy'?portrait:'./assets/'+k+'.webp')
  if(image)images[k]=image
 }))
 return images
}
export async function render(images:Awaited<ReturnType<typeof resources>>,d:Summary,o:Options,nickname:string){
 for(const w of [1080,810,720]){
  const canvas=document.createElement('canvas')
  try{
   canvas.width=w;canvas.height=w*4/3
   const ctx=canvas.getContext('2d')
   if(!ctx)continue
   ctx.scale(w/1080,w/1080)
   draw(ctx,images,d,o,nickname)
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
   if(blob?.size)return blob
  }catch{ /* Try a smaller backing store. */ }
  finally{canvas.width=canvas.height=0}
 }
 throw Error('图片生成失败，请关闭其他页面后重试。')
}
export function shareable(blob:Blob,name:string){
 try{
  if(!navigator.share||!navigator.canShare)return
  const file=new File([blob],name,{type:blob.type})
  if(navigator.canShare({files:[file]}))return file
 }catch{ /* File sharing is optional. */ }
}
export function asDataURL(blob:Blob):Promise<string>{
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(blob)
 })
}
