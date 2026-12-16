<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef,watch,reactive} from 'vue'
import {db,resultsBetween} from '../data'
import {defaults,quotes,summarize,type Period,type Summary} from './model'
import {resources,render,shareable,asDataURL} from './export'
import {registerUpdateGuard} from '../update-safety'

const props=defineProps<{period:Period;portrait:string;nickname?:string;allowTags:boolean}>()
const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>(),summary=shallowRef<Summary>(),options=reactive({...defaults})
const error=ref(''),hint=ref(''),busy=ref(true),large=ref(false),editing=ref(false),url=ref(''),file=shallowRef<File>()
const wechat=/MicroMessenger/i.test(navigator.userAgent)
const name=computed(()=>'成长森林-'+props.period.range+'-'+summary.value?.start+'.png')
const controls=computed(()=>({
 buddy:'成长伙伴',completed:summary.value?.done||summary.value?.partial?'任务与探索次数':'',
 time:summary.value?.ms?'专注时长':'',stars:summary.value?.stars?'获得星星':'',
 honors:summary.value?.badges.length||summary.value?.journeys?'成就与勋章':'',
 activities:props.allowTags&&summary.value?.tags.length?'活动方向':'',nickname:props.nickname?'显示昵称':''
}))
let generation=0,closed=false,timer:ReturnType<typeof setTimeout>,images:Awaited<ReturnType<typeof resources>>={}
let blob:Blob|undefined
function release(){
 if(url.value.startsWith('blob:'))URL.revokeObjectURL(url.value)
 url.value='';file.value=undefined;blob=undefined
}
async function start(){
 busy.value=true;error.value=''
 try{
  const {from,to}=props.period
  const data=await db.transaction('r',db.tasks,db.segments,db.awards,async()=>summarize(props.period,
    await resultsBetween(from,to).toArray(),await db.segments.where('date').between(from,to,true,true).toArray(),await db.awards.toArray()))
  if(closed)return
  summary.value=data
  if(data.empty){busy.value=false;return}
  images=await resources(data,props.portrait)
  if(!closed)await paint(++generation)
 }catch{error.value='暂时无法制作海报，请重试。';busy.value=false}
}
async function paint(id:number){
 try{
  const result=await render(images,summary.value!,{...options},options.nickname?props.nickname||'':'')
  if(id!==generation)return
  const data=wechat||/iPhone|iPad|iPod/i.test(navigator.userAgent)||!URL.createObjectURL?await asDataURL(result):''
  if(id!==generation)return
  release()
  blob=result
  url.value=data||URL.createObjectURL(result)
  file.value=shareable(result,name.value)
 }catch{if(id===generation)error.value='图片生成失败，请重试。'}
 finally{if(id===generation)busy.value=false}
}
watch(options,()=>{
 const id=++generation
 release();busy.value=true;error.value=hint.value=''
 clearTimeout(timer)
 timer=setTimeout(()=>paint(id),160)
},{flush:'sync'})
function back(){
 if(large.value)large.value=false
 else if(editing.value)editing.value=false
 else emit('close')
}
async function save(){
 if(!url.value||busy.value)return
 const link=document.createElement('a')
 if(wechat||!('download' in link)||/iPad|iPhone|iPod/i.test(navigator.userAgent)){large.value=true;return}
 link.href=url.value;link.download=name.value
 document.body.append(link);link.click();link.remove()
 hint.value='如果没有开始下载，请点开大图长按保存。'
}
async function fallback(){
 if(!blob||url.value.startsWith('data:')){error.value='图片预览失败，请重试。';return}
 const id=generation
 try{const data=await asDataURL(blob);if(id===generation){URL.revokeObjectURL(url.value);url.value=data}}
 catch{error.value='图片预览失败，请重试。'}
}
async function share(){
 if(!file.value||busy.value)return
 try{await navigator.share({files:[file.value]})}
 catch(e){if((e as Error).name!=='AbortError'){hint.value='请先保存图片，再分享给家人。';large.value=true}}
}
const removeGuard=registerUpdateGuard(()=>true)
const previous=document.body.style.overflow
onMounted(()=>{
 document.body.style.overflow='hidden'
 if(dialog.value?.showModal)dialog.value.showModal()
 else dialog.value?.setAttribute('open','')
 void start()
})
onUnmounted(()=>{
 closed=true;generation++;clearTimeout(timer);release();images={};removeGuard()
 document.body.style.overflow=previous
})
</script>
<template>
 <dialog ref="dialog" class="poster" aria-label="成长海报" @cancel.prevent="back">
  <header><button class="quiet" @click="back">‹ 返回</button><strong>成长海报</strong><button v-if="url&&!large" class="quiet" @click="editing=!editing">{{editing?'完成':'调整内容'}}</button><span v-else/></header>
  <div class="paper">
   <p v-if="error" role="alert">{{error}} <button class="secondary" @click="release();start()">重试</button></p>
   <section v-else-if="summary?.empty"><img :src="portrait" width="126" alt=""><h2>这段时间还没有成长足迹</h2><p>下一次认真尝试后，就能制作自己的成长海报啦！</p><button class="primary" @click="back">知道了</button></section>
   <p v-else-if="busy" role="status">正在收集成长足迹…</p>
   <template v-else-if="url">
    <p v-if="large">长按图片保存到手机，也可以截图留念。</p>
    <img class="print" :src="url" :class="{large}" alt="成长海报预览" @click="large=!large" @error="fallback">
    <small v-if="!large">{{summary?.label}} · 点图放大</small>
   </template>
  </div>
  <footer v-if="url&&!large&&!editing">
   <small>{{options.nickname?'海报包含昵称':'已隐藏昵称'}} · 不包含日记和家长评价</small>
   <small v-if="hint" role="status">{{hint}}</small>
   <div><button class="primary" @click="save">{{wechat?'长按保存图片':'保存图片'}}</button><button v-if="file" class="secondary" @click="share">分享</button><button v-else class="secondary" @click="large=true">查看大图</button></div>
  </footer>
  <div v-if="editing" class="shade" @click.self="editing=false">
   <section class="sheet">
    <header><button class="quiet" @click="Object.assign(options,defaults)">恢复默认</button><strong>调整内容</strong><button class="primary" @click="editing=false">完成</button></header>
    <template v-for="(label,key) in controls" :key="key"><label v-if="label">{{label}}<input type="checkbox" v-model="options[key]"></label></template>
    <label>送给自己的一句话<select v-model="options.quote"><option value="">自动推荐</option><option v-for="q in quotes" :key="q">{{q}}</option></select></label>
   </section>
  </div>
 </dialog>
</template>
<style scoped>
.poster{position:fixed;inset:0;z-index:2000;max-height:none;max-width:none;width:100%;height:100%;height:100dvh;margin:0;border:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);background:#eef4eb;color:#234933;box-sizing:border-box}
.poster[open]{display:flex;flex-direction:column}
.poster header,.poster footer{background:white;padding:8px 12px}
.poster header{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:4px}
.poster button{font-size:15px;padding:8px;min-height:44px}
.poster header button:first-child{justify-self:start}
.poster header button:last-child{justify-self:end}
.paper{min-height:0;flex:1;overflow:auto;text-align:center;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px}
.paper>*:first-child{margin-top:auto}.paper>*:last-child{margin-bottom:auto}
.poster .print{max-height:calc(100% - 46px);width:auto;max-width:100%;height:auto;object-fit:contain;box-shadow:0 8px 26px #1e462f20;flex:none;cursor:zoom-in;pointer-events:auto;-webkit-touch-callout:default;user-select:auto;-webkit-user-select:auto}
.poster .large{max-height:none;width:min(100%,810px);cursor:zoom-out}
.poster small{display:block;text-align:center;font-size:13px;color:#486551}
.poster footer div{display:flex;gap:10px;max-width:520px;margin:7px auto}
.poster footer button{flex:1}
.shade{position:absolute;inset:0;background:#10281f55;display:flex;align-items:end;justify-content:center}
.sheet{width:min(100%,540px);padding:0 18px calc(20px + env(safe-area-inset-bottom));background:white;border-radius:22px 22px 0 0;overflow:auto;max-height:85%}
.sheet header{position:sticky;top:0;padding-inline:0}
.sheet label{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;min-height:48px;margin:0;border-top:1px solid #e3ebdf}
.sheet input{width:22px;height:22px;accent-color:#286442}
:global(.reduced-motion) .poster .print{animation:none!important}
@media(prefers-reduced-motion:no-preference){.print:not(.large){animation:appear .25s ease-out}@keyframes appear{from{opacity:.3;transform:translateY(5px)}}}
</style>
