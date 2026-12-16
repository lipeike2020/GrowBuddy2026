<script setup lang="ts">
import {computed,nextTick,onUnmounted,onMounted,watch,ref} from 'vue';
import {db,type Task} from './data';

const props=defineProps<{task:Task;portrait:string;busy:boolean;name:string}>();
const emit=defineEmits<{
 finish:[result:'done'|'partial',note:string,mood:string];
 progress:[note:string,mood:string];
 close:[];
}>();
const choice=ref<'done'|'partial'>();
const choices=[
 {id:'done',title:'我完成啦！',description:'做到了约定的事情',icon:'🏆'},
 {id:'partial',title:'我做了一部分',description:'已经有了新的进步',icon:'🌱'}
] as const;
const result=ref<'done'|'partial'>();
const note=ref(props.task.note??''),mood=ref(props.task.mood??'');
const confirming=ref(false),hint=ref(false),heading=ref<HTMLElement>();
const editor=ref<HTMLTextAreaElement>(),expanded=ref(false),restored=ref(false);
const inserted=ref<string[]>([]);
const draftKey= 'forest-reflection:'+db.runtimeState.epoch+':'+(props.task.exploration?'plan:'+props.task.planId:props.task.id);
let submitted=false;
try{
 const saved=JSON.parse(sessionStorage.getItem(draftKey)||'null');
 if(saved&&typeof saved.note==='string'&&Array.isArray(saved.words)){
  note.value=saved.note;mood.value=saved.mood;inserted.value=saved.words;restored.value=true;
 }
}catch{}
watch([note,mood,inserted],()=>{
 if(submitted)return;
 try{sessionStorage.setItem(draftKey,JSON.stringify({note:note.value,mood:mood.value,words:inserted.value}))}catch{}
},{deep:true,flush:'sync'});
function clearDraft(){submitted=true;try{sessionStorage.removeItem(draftKey)}catch{}}
defineExpose({clearDraft});
const message=computed(()=>[inserted.value.length?inserted.value.join('，')+'。':'',note.value.trim()].filter(Boolean).join('\n'));
const limit=computed(()=>500-(inserted.value.length?inserted.value.join('，').length+2:0));
const engaged=computed(()=>!!(message.value||mood.value));
const canResume=computed(()=>props.task.timed!==false&&!props.task.exploration);
const moods=[
 {id:'happy',label:'开心',reply:'你的开心也传给我啦！'},
 {id:'calm',label:'很放松',reply:'安安静静做一件事，感觉也很好呀。'},
 {id:'tired',label:'有点累',reply:'辛苦啦，喝点水，休息一下吧。'},
 {id:'sad',label:'难过',reply:'我在这里陪你。有什么想告诉我的吗？'}
];
const replies:Record<string,string>={happy:'这份开心值得记住！',calm:'放松一下，慢慢来。',tired:'今天已经很努力啦。',sad:'难过也没关系，我陪你。'};
const variant=ref(false);
function chooseMood(id:string){touch();variant.value=!variant.value;mood.value=mood.value===id?'':id}
const response=computed(()=>(variant.value?replies[mood.value]:moods.find(m=>m.id===mood.value)?.reply)||
 (hint.value?'点点小表情，让我知道你的心情吧。':result.value==='partial'?'做了一部分也有进步。现在心情怎么样？':'做到啦！现在是什么心情呀？'));
const prompts={
 partial:{title:'今天做到哪里啦？',words:['已经完成一半','时间不够了','需要一点帮助','下次想继续']},
 explore:{title:'今天有什么新发现？',words:['第一次尝试','发现了新东西','有了新的问题','还想再探索']},
 focus:{title:'刚才专心做这件事时，感觉怎么样？',words:['我很专心','有点分心','坚持到最后了','中间休息了一下']},
 normal:{title:'这次有什么想记住的？',words:['我自己做到了','有人帮助我','学到了新东西','遇到了一点困难']}
};
const prompt=computed(()=>prompts[result.value==='partial'?'partial':props.task.exploration?'explore':props.task.timed===false?'normal':'focus']);
const saveLabel=computed(()=>props.task.exploration?'记下这次发现':props.task.timed===false?'记下这次成长':'记下这次努力');
let reminder:ReturnType<typeof setTimeout>|undefined;
let interacted=engaged.value;
function touch(){
 interacted=true;
 clearTimeout(reminder);
 hint.value=false;
}
onUnmounted(()=>clearTimeout(reminder));
async function changeStep(value?:'done'|'partial'){
 clearTimeout(reminder);
 confirming.value=false;
 result.value=value;
 if(value&&!interacted)reminder=setTimeout(()=>{hint.value=true;interacted=true},3000);
 await nextTick();
 heading.value?.focus({preventScroll:true});
 heading.value?.closest('.modal')?.scrollTo(0,0);
}

function toggle(word:string){
 touch();
 inserted.value=inserted.value.includes(word)?inserted.value.filter(w=>w!==word):[...inserted.value,word];
}
function fit(){
 const box=editor.value;if(!box)return;
 box.style.height='auto';box.style.height=Math.min(180,box.scrollHeight+5)+'px';
 if(document.activeElement===box)box.scrollIntoView({block:'nearest'});
}
function keyboard(){
 const vv=window.visualViewport,dialog=heading.value?.closest<HTMLElement>('.modal');
 if(!dialog||!vv)return;
 dialog.style.maxHeight=Math.max(140,vv.height-24)+'px';
 dialog.style.top=(vv.offsetTop+(vv.height-window.innerHeight)/2)+'px';
 dialog.style.position='relative';fit();
}
onMounted(()=>{keyboard();window.visualViewport?.addEventListener('resize',keyboard)});
onUnmounted(()=>window.visualViewport?.removeEventListener('resize',keyboard));
watch(result,()=>nextTick(fit));
function finish(){
 if(result.value&&!props.busy)emit('finish',result.value,message.value,mood.value);
}
</script>

<template>
 <section class="reflection" :class="{review:!result}">
  <div class="steps">
   <button v-if="result" type="button" :disabled="busy" @click="changeStep()">‹ 返回修改</button>
   <span>{{result?'2 / 2 · 分享感受':'1 / 2 · 回顾行动'}}</span>
  </div>
  <h3 ref="heading" tabindex="-1">{{task.name}}<small v-if="result" class="picked" :class="result">{{result==='done'?'完成啦':'做了一部分'}}</small></h3>
  <p v-if="!result" class="criteria">{{expanded?task.criteria:task.criteria.slice(0,42)}}<button v-if="task.criteria.length>42" class="more" :aria-expanded="expanded" @click="expanded=!expanded">{{expanded?'收起':'…展开'}}</button></p>
  <div class="friend">
   <img class="buddy-motion" :key="mood+String(result)" :src="result&&mood?'./assets/mood-'+mood+'.webp':portrait" alt="">
   <p aria-live="polite">{{result?response:choice==='done'?'做到啦！一起记下这份努力吧。':choice==='partial'?'每一小步都算数，我陪你慢慢来。':restored?'上次写到这里啦，选好进度就能继续。':name+'，对照约定看看，你做到哪一步啦？'}}</p>
  </div>
  <template v-if="!result">
   <button v-for="item in choices" :key="item.id" type="button" class="choice" :class="item.id" :aria-pressed="choice===item.id" @click="choice=item.id">
    <span aria-hidden="true">{{item.icon}}</span><span>{{item.title}}<small>{{item.description}}</small></span>
    <i aria-hidden="true">{{choice===item.id?'✓':''}}</i>
   </button>
   <button class="primary wide" :disabled="!choice" @click="changeStep(choice)">下一步 →</button>
   <button class="quiet wide" @click="emit('close')">我再去做一会儿</button>
  </template>
  <template v-else>
   <div class="moods" role="group" aria-label="现在的心情">
    <button v-for="m in moods" :key="m.id" :aria-pressed="mood===m.id" @click="chooseMood(m.id)">
     <img :src="'./assets/mood-'+m.id+'.webp'" alt="">{{m.label}}
    </button>
   </div>
   <label for="reflection-note">{{prompt.title}}</label>
   <div class="phrases">
    <button v-for="w in prompt.words" :key="w" :disabled="!inserted.includes(w)&&note.length+w.length+2>limit" :aria-pressed="inserted.includes(w)" @click="toggle(w)">{{w}}</button>
   </div>
   <div v-if="inserted.some(w=>!prompt.words.includes(w))" class="phrases">
    <button v-for="w in inserted.filter(w=>!prompt.words.includes(w))" :key="w" aria-pressed="true" @click="toggle(w)">{{w}} ×</button>
   </div>
   <p v-if="inserted.length" class="small">{{inserted.join('，')}}。</p>
   <textarea ref="editor" id="reflection-note" rows="2" :maxlength="limit" v-model="note" @focus="touch();fit()" @input="touch();fit()" placeholder="我想说……"></textarea>
   <p class="muted small">你和家长都能看到这条记录。</p>
   <template v-if="result==='partial'">
    <button v-if="canResume" class="primary wide" :disabled="busy" @click="emit('progress',message,mood)">保存进度，稍后继续</button>
    <p class="small">结束本次会保留记录，不发星星，也不能改成完成。</p>
    <button v-if="!confirming" class="secondary wide" :disabled="busy" @click="confirming=true">今天先到这里</button>
    <div v-else class="criteria" role="group" aria-label="确认结束">
     <p>确定要结束这次任务吗？</p>
     <button class="secondary wide" @click="confirming=false">再想一想</button>
     <button class="quiet wide" :disabled="busy" @click="finish">确认结束本次</button>
    </div>
   </template>
   <button v-else class="wide save" :class="engaged?'primary':'gentle'" :disabled="busy" @click="finish"><span aria-hidden="true">{{mood && note.trim()?'✨':'🌱'}}</span>{{busy?'正在保存…':saveLabel}}</button>
  </template>
 </section>
</template>
<style scoped>
.reflection{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);overflow-wrap:anywhere}
.reflection :is(h3,p,label,textarea){margin:0}
.reflection h3{outline:none}
.steps,.friend,.choice{display:flex;align-items:center;gap:10px}
.steps{justify-content:space-between;font-size:14px;color:#486759}
.steps button{padding:6px;background:none;color:inherit;min-height:44px}
.friend img{width:64px;height:68px;object-fit:contain}
.friend p{background:#f1f6e9;border-radius:18px 18px 18px 4px;padding:12px;font-weight:600;line-height:1.5;flex:1}
.reflection .sprout,.reflection .gentle{background:#e3f2e7;color:#235642}
.reflection .moods{gap:6px}
.reflection .moods button{padding:7px 0;font-size:14px;position:relative;min-width:0;white-space:nowrap;border-radius:16px;color:#38483f}
.reflection .moods img{width:clamp(32px,11vw,52px);height:auto}
.reflection .moods button:nth-child(2){background:#e6f5ec}
.reflection .moods button:nth-child(3){background:#e5f2ff}
.reflection .moods button:nth-child(4){background:#f2eafa}
.reflection button:not(.choice)[aria-pressed=true]{box-shadow:inset 0 0 0 2px #217455}
.reflection .moods [aria-pressed=true]:after{content:'✓';position:absolute;top:-5px;right:1px;color:white;background:#217455;width:19px;border-radius:50%}
.phrases{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.phrases button{background:#f6f3e9;color:#475746;min-height:44px;padding:7px 4px;font-size:15px;white-space:normal}
.phrases [aria-pressed=true]{background:#e3f2e7}
.reflection textarea{min-height:76px;font-size:16px;scroll-margin:90px}
.reflection .save{min-height:52px}
@media(prefers-reduced-motion:no-preference){
.reflection .moods [aria-pressed=true] img{transform:scale(1.1)}
.reflection .moods img{transition:transform .25s}
.save.primary{animation:lift .3s ease-out}
@keyframes lift{50%{transform:translateY(-3px)}}
}
.reflection .more{padding:4px;background:none;color:#146149}
.phrases{grid-auto-rows:1fr}
.phrases button{overflow-wrap:anywhere}
@media(max-height:660px){
 .review{gap:6px}
 .review .choice{padding:10px;min-height:46px;font-size:17px}
 .review .friend img{height:42px;width:42px}
 .review .friend p,.review .criteria{font-size:14px;padding:6px}
 .review h3{font-size:17px}
}

.reflection .done{--ink:#166443;--wash:#e0f5e6}
.reflection .partial{--ink:#a74b09;--wash:#ffebcf}
.review button.choice{display:grid;grid-template-columns:32px 1fr 24px;text-align:left;background:#fffaf0;color:#433b2e;border:2px solid #ded7c8;padding:10px;gap:6px;line-height:1.3}
.choice span:first-child{font-size:26px}
.choice small{display:block;font-size:13px;font-weight:500}
.choice i{border:2px solid #b4aa96;border-radius:50%;width:24px;height:24px;text-align:center;font: bold 17px/20px sans-serif}
.review .choice[aria-pressed=true],.reflection h3 .picked{border-color:var(--ink);background:var(--wash);color:var(--ink)}
.picked{display:inline-block;border-radius:20px;padding:3px 9px;margin-left:6px;font-size:14px}
.choice[aria-pressed=true] i{background:var(--ink);color:white;border-color:var(--ink);animation:stamp .26s ease-out}
@keyframes stamp{from{transform:scale(.6)}65%{transform:scale(1.2);box-shadow:0 0 0 5px white}}
@media(prefers-reduced-motion:reduce){.choice i{animation:none!important}}
@media(max-height:640px){.review button.choice{padding:5px 8px;font-size:16px}.review .wide{min-height:40px;padding:5px}.review .friend p{margin:0}.review .friend{min-height:42px}}
</style>
