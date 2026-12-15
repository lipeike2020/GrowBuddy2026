<script setup lang="ts">
import {computed,nextTick,onUnmounted,ref} from 'vue';
import type {Task} from './data';

const props=defineProps<{task:Task;portrait:string;busy:boolean;name:string}>();
const emit=defineEmits<{
 finish:[result:'done'|'partial',note:string,mood:string];
 progress:[note:string,mood:string];
 close:[];
}>();
const result=ref<'done'|'partial'>();
const note=ref(props.task.note??''),mood=ref(props.task.mood??'');
const confirming=ref(false),hint=ref(false),heading=ref<HTMLElement>();
const engaged=computed(()=>!!(note.value.trim()||mood.value));
const canResume=computed(()=>props.task.timed!==false&&!props.task.exploration);
const moods=[
 {id:'happy',label:'开心',reply:'你的开心也传给我啦！'},
 {id:'calm',label:'平静',reply:'安安静静做一件事，感觉也很好呀。'},
 {id:'tired',label:'有点累',reply:'辛苦啦，喝点水，休息一下吧。'},
 {id:'sad',label:'难过',reply:'我在这里陪你。有什么想告诉我的吗？'}
];
const response=computed(()=>moods.find(m=>m.id===mood.value)?.reply||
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

// Only remove phrases inserted by a tap. Never interpret free text as a chip.
const inserted=ref<string[]>([]);
function toggle(word:string){
 touch();
 if(inserted.value.includes(word)){
  const i=note.value.lastIndexOf(word);
  if(i>=0){
   const before=note.value.slice(0,i),after=note.value.slice(i+word.length);
   note.value=before.endsWith('，')?before.slice(0,-1)+after:before.replace(/\n$/,'')+after.replace(/^[，。]/,'').replace(/^\n/,'');
  }
  inserted.value=inserted.value.filter(w=>w!==word);
 }else{
  const current=note.value;
  note.value=!current?word+'。':inserted.value.length&&current.endsWith('。')?current.slice(0,-1)+'，'+word+'。':current+'\n'+word+'。';
  inserted.value.push(word);
 }
}
function typing(){
 touch();
 inserted.value=inserted.value.filter(w=>note.value.includes(w));
}
function finish(){
 if(result.value&&!props.busy)emit('finish',result.value,note.value.trim(),mood.value);
}
</script>

<template>
 <section class="reflection">
  <div class="steps">
   <button v-if="result" type="button" :disabled="busy" @click="changeStep()">‹ 返回修改</button>
   <span>{{result?'2 / 2 · 分享感受':'1 / 2 · 回顾行动'}}</span>
  </div>
  <h3 ref="heading" tabindex="-1">{{task.name}}<small v-if="result"> · {{result==='done'?'完成啦':'做了一部分'}}</small></h3>
  <p v-if="!result" class="criteria">{{task.criteria}}</p>
  <div class="friend">
   <img class="buddy-motion" :key="mood+String(result)" :src="portrait" alt="">
   <p aria-live="polite">{{result?response:name+'，对照约定看看，你做到哪一步啦？'}}</p>
  </div>
  <template v-if="!result">
   <button class="choice" @click="changeStep('done')">🎉 我完成啦！<span>›</span></button>
   <button class="choice sprout" @click="changeStep('partial')">🌱 我做了一部分<span>›</span></button>
   <button class="quiet wide" @click="emit('close')">我再去做一会儿</button>
  </template>
  <template v-else>
   <div class="moods" role="group" aria-label="现在的心情">
    <button v-for="m in moods" :key="m.id" :aria-pressed="mood===m.id" @click="touch();mood=mood===m.id?'':m.id">
     <img :src="'./assets/mood-'+m.id+'.webp'" alt="">{{m.label}}
    </button>
   </div>
   <label for="reflection-note">{{prompt.title}}</label>
   <div class="phrases">
    <button v-for="w in prompt.words" :key="w" :disabled="!inserted.includes(w)&&note.length+w.length+2>500" :aria-pressed="inserted.includes(w)" @click="toggle(w)">{{w}}</button>
   </div>
   <textarea id="reflection-note" rows="2" maxlength="500" v-model="note" @focus="touch" @input="typing" placeholder="我想说……"></textarea>
   <p class="muted small">你和家长都能在成长记录里看到这些内容。</p>
   <template v-if="result==='partial'">
    <button v-if="canResume" class="primary wide" :disabled="busy" @click="emit('progress',note,mood)">保存进度，稍后继续</button>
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
.reflection .choice{background:#fff0cc;color:#684518;justify-content:space-between;padding:18px;border-radius:18px;font-size:19px}
.reflection .sprout,.reflection .gentle{background:#e3f2e7;color:#235642}
.reflection .moods{gap:6px}
.reflection .moods button{padding:7px 0;font-size:14px;position:relative;min-width:0;white-space:nowrap;border-radius:16px;color:#38483f}
.reflection .moods img{width:clamp(32px,11vw,52px);height:auto}
.reflection .moods button:nth-child(2){background:#e6f5ec}
.reflection .moods button:nth-child(3){background:#e5f2ff}
.reflection .moods button:nth-child(4){background:#f2eafa}
.reflection button[aria-pressed=true]{box-shadow:inset 0 0 0 2px #217455}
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
</style>
