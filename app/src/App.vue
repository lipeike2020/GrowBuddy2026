<script setup lang="ts">
import {setParentPin} from './parent';

import Reflection from './Reflection.vue';
import { defineAsyncComponent, ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { liveQuery } from 'dexie';
import { effectiveSchedule } from './progression-model';
import { resultsBetween, db, categories, companions, companionImage, day, uid, saveTask, completeTask, saveOrder, moveToday, exportBackup, validateBackup, restoreBackup, type Task, type Profile, type Session, type Backup } from './data';
import { focus, startFocus, pauseFocus, resumeFocus, finishFocus, hydrateFocus } from './focus';
const ParentGate = defineAsyncComponent(() => import('./ParentGate.vue'));
const ParentDashboard = defineAsyncComponent(() => import('./ParentDashboard.vue'));
import { parentSession, lockParent, touchParent, requireParent } from './parent-session';
import { supportLabels } from './support';
const Planner = defineAsyncComponent(() => import('./Planner.vue'));
const Rewards = defineAsyncComponent(() => import('./Rewards.vue'));
import OfflineStatus from './OfflineStatus.vue';
import { registerUpdateGuard } from './update-safety';
const GrowthProgress = defineAsyncComponent(() => import('./GrowthProgress.vue'));
const ChildPlans = defineAsyncComponent(() => import('./ChildPlans.vue'));
import { explorationDraft, explorationInfo, weeklyProgress } from './data';
import type { Plan } from './progression-model';
import { chooseWeekly, useTemplate, templates, addDays, maintainProgress, setTaskPaused } from './progression';
const showPin=ref(false),pin=ref(''),confirmPin=ref('');
const route=useRoute(),router=useRouter();
const requestedPage=computed(()=>route.path==='/'?'today':route.path.slice(1));
const adminRoutes=['parent','explore','reward-admin','settings'];
const page=computed(()=>{
 const admin=adminRoutes.includes(requestedPage.value);
 if(parentSession.unlocked)return admin?requestedPage.value:'parent';
 return admin?'parent-gate':requestedPage.value;
});
watch(requestedPage,p=>{if(parentSession.unlocked&&!adminRoutes.includes(p))void router.replace('/parent')});
const navigation=computed(()=>parentSession.unlocked?[['parent','House','成长概览'],['explore','ListChecks','计划管理'],['reward-admin','Star','奖励管理'],['settings','Settings','设置']]:[['today','today.webp','今日行动'],['plans','plans.webp','成长计划'],['growth','growth.webp','我的成长']]);
function navIcon(name:string){return name.endsWith('.webp')?'./assets/icons/nav-watercolor/'+name:'./assets/icons/themed/'+name+'.svg';}
function leaveParent(){lockParent();go('today');}
const profile=ref<Profile>(),tasks=ref<Task[]>([]),sessions=ref<Session[]>([]),segments=ref<{date:string;ms:number}[]>([]),balance=ref(0),loaded=ref(false),error=ref(''),toast=ref(''),busy=ref(false),order=ref({ids:[] as string[],revision:0}),today=ref(day());
const nickname=ref(''),grade=ref<Profile['grade']>('一年级'),companion=ref<Profile['companion']>('tuantuan');
const lastExport=ref('');
try{lastExport.value=localStorage.getItem('forest-last-export')||''}catch{}
const storageFailed=ref(false);
function reloadPage(){location.reload()}
const currentStage=ref(1);
const modal=ref(''),editing=ref<Task>(),selected=ref<Task>(),filter=ref('全部'),sortIds=ref<string[]>([]),sortRevision=ref(0),chooseTab=ref('之前的安排'),backup=ref<Backup>(),backedUp=ref(false),confirmedSaved=ref(false),mode=ref<'countdown'|'up'>('countdown');
const childPeriod=ref({range:'周',offset:0}),parentPeriod=ref({range:'天',offset:0});
const period=computed(()=>parentSession.unlocked?parentPeriod.value:childPeriod.value);
const range=computed({get:()=>period.value.range,set:(value:string)=>{if(value!==period.value.range)Object.assign(period.value,{range:value,offset:0})}});
const offset=computed({get:()=>period.value.offset,set:(value:number)=>period.value.offset=value});
const posterOpen=ref(false),posterFailed=ref(false)
const PosterPage=defineAsyncComponent({loader:()=>import('./poster/PosterPage.vue'),onError:(_,__,fail)=>{posterOpen.value=false;posterFailed.value=true;notify("请联网后重新打开成长海报");fail()}})
const posterTitle=computed(()=>({天:rangeDates.value[0]===today.value?'制作今日成长卡':'制作这一天的成长卡',周:'制作一周成长小报',月:'制作月度成长画卷',全部:'制作成长纪念册'} as Record<string,string>)[range.value])
async function sharing(key:'childPoster'|'posterNickname'|'posterTags',event:Event){
 const input=event.target as HTMLInputElement
 const value=input.checked
 if(!profile.value||busy.value){input.checked=!value;return}
 const current=profile.value,previous=current[key]
 current[key]=value
 await run(async()=>{
  try{requireParent();await db.profiles.update('student',{[key]:value})}
  catch(e){current[key]=previous;input.checked=!value;throw e}
 })
}
const removeUpdateGuard=registerUpdateGuard(()=>busy.value||showPin.value||!!modal.value);onUnmounted(removeUpdateGuard);
watch(()=>parentSession.unlocked,value=>{if(!value)modal.value='';else {range.value='天';offset.value=0;go('parent');}});
watch(()=>profile.value?.parentPin?.hash,(value,old)=>{if(value!==old)lockParent();});
const form=ref({timed:true,name:'',category:'习惯' as Task['category'],date:day(),criteria:'',minutes:15,stars:1});
const iconNames:Record<string,string>={'习惯':'House','兴趣':'Palette','学习':'BookOpen','成长':'Sprout'};
const plans=ref<Plan[]>([]),weekly=ref<false|true|"explore">(false),repeatable=ref(true),times=ref(3),until=ref('');
const expandedExploration=ref(false);
const discoveries=computed(()=>plans.value.map(p=>explorationInfo(p,groupedTasks.value.get(p.id)??[],today.value)).filter(p=>p.available));
const discovery=computed(()=>selected.value?.exploration?discoveries.value.find(d=>d.rule.id===selected.value?.planId):undefined);
function openDiscovery(info:ReturnType<typeof explorationInfo>){
 selected.value=explorationDraft(info,today.value);
 modal.value='discovery';
}
const options=computed(()=>plans.value.map(p=>weeklyProgress(p,groupedTasks.value.get(p.id)??[],today.value)).filter(p=>p.active));
const pending=computed(()=>tasks.value.filter(t=>!t.exploration&&t.date===today.value&&['todo','started'].includes(t.status)).sort((a,b)=>{const ia=order.value.ids.indexOf(a.id),ib=order.value.ids.indexOf(b.id);return (ia<0?9999:ia)-(ib<0?9999:ib)||a.createdAt-b.createdAt;}));
const doneToday=computed(()=>tasks.value.filter(t=>t.status==='done'&&t.resultAt&&day(t.resultAt)===today.value));
const buddy=computed(()=>{
 const recent=tasks.value.filter(t=>t.resultAt&&day(t.resultAt)===today.value).sort((a,b)=>b.resultAt!-a.resultAt!)[0];
 if(focus.session)return ['calm',focus.session.status==='paused'?'休息一下，准备好了再继续。':'我陪你，一次只做一件事。'];
 if(recent?.mood==='sad'||recent?.mood==='tired')return ['calm','辛苦啦，先休息一下，也可以找家人聊聊。'];
 if(recent?.status==='partial')return ['calm','做了一部分，也值得鼓励！'];
 if(recent?.exploration){
  const n=tasks.value.filter(t=>t.planId===recent.planId&&t.exploration&&t.status==='done').length;
  return ['happy',n===1?'第一次探索成功！你发现了什么？':n%5===0?'已经探索了 '+n+' 次，给小探险家鼓掌！':'又有了新发现！说给我听听吧。'];
 }
 if(!pending.value.length&&discoveries.value.length)return ['calm','今天想发现什么新鲜事？也可以休息一下。'];
 if(recent?.flexible&&options.value.some(p=>p.rule.id===recent.planId&&p.count>=p.target))return ['happy','本周目标达成啦！给自己一个大大的拥抱！'];
 if(doneToday.value.length)return ['happy',pending.value.length?'又完成了一件！下一件你来选。':'今天辛苦啦，去玩一会儿吧！'];
 return ['calm',pending.value.length?'今天先做哪件事？':'和家人一起选一件小事吧！'];
});
const earlier=computed(()=>tasks.value.filter(t=>!t.exploration&&!t.flexible&&t.date<today.value&&['todo','started'].includes(t.status)));
const todayMinutes=computed(()=>Math.floor(segments.value.filter(s=>s.date===today.value).reduce((a,s)=>a+s.ms,0)/60000));
const currentTask=computed(()=>tasks.value.find(t=>t.id===focus.session?.taskId));
const rangeDates=computed(()=>{if(range.value==='全部')return ['0000-01-01','9999-12-31'];const d=new Date(today.value+'T00:00:00Z');if(range.value==='天'){d.setUTCDate(d.getUTCDate()+offset.value);return [d.toISOString().slice(0,10),d.toISOString().slice(0,10)];}if(range.value==='周'){d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)+offset.value*7);const end=new Date(d);end.setUTCDate(d.getUTCDate()+6);return[d.toISOString().slice(0,10),end.toISOString().slice(0,10)];}d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+offset.value);const end=new Date(d);end.setUTCMonth(d.getUTCMonth()+1);end.setUTCDate(0);return[d.toISOString().slice(0,10),end.toISOString().slice(0,10)];});
const inRange=(d:string)=>d>=rangeDates.value[0]&&d<=rangeDates.value[1];
const records=computed(()=>tasks.value.filter(t=>t.resultAt&&inRange(day(t.resultAt))).sort((a,b)=>(b.resultAt??0)-(a.resultAt??0)));
const reportSessions=computed(()=>sessions.value.filter(s=>s.endedAt&&inRange(day(s.endedAt))));
const reportMs=computed(()=>segments.value.filter(s=>inRange(s.date)).reduce((n,s)=>n+s.ms,0));
const reportStars=computed(()=>records.value.filter(t=>t.status==='done').reduce((n,t)=>n+(t.locked??t.stars),0));
const trend=computed(()=>{const totals=new Map<string,number>();for(const s of segments.value.filter(s=>inRange(s.date)))totals.set(s.date,(totals.get(s.date)??0)+s.ms);return [...totals].sort().map(([date,ms])=>({date,minutes:Math.floor(ms/60000)}));});
const maxTrend=computed(()=>Math.max(1,...trend.value.map(t=>t.minutes)));
const chosenTasks=computed(()=>tasks.value.filter(t=>!t.exploration&&!t.flexible).filter(t=>chooseTab.value==='已暂停'?t.status==='paused':['todo','started'].includes(t.status)&&(chooseTab.value==='之前的安排'?t.date<today.value:t.date>today.value&&t.date<=day(Date.parse(today.value+'T00:00:00+08:00')+7*86400000))));
const clock=computed(()=>{const s=focus.session;const seconds=Math.max(0,Math.ceil((s?(s.mode==='countdown'?s.targetMs-s.effectiveMs:s.effectiveMs):0)/1000));return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;});
function notify(message:string){toast.value=message;setTimeout(()=>toast.value='',4500);}
async function run(fn:()=>Promise<unknown>){if(busy.value)return;busy.value=true;error.value='';try{await fn();}catch(e){error.value=e instanceof Error?e.message:'还没保存成功，请再试一次。';}finally{busy.value=false;}}
function go(path:string){modal.value='';error.value='';void router.push('/'+path);}
function goTodayTask(id:string){void router.push({path:'/today',query:{task:id}});}
watch([()=>route.query.task,pending],async()=>{if(page.value!=='today'||typeof route.query.task!=='string')return;await nextTick();document.getElementById('task-'+route.query.task)?.scrollIntoView({behavior:'smooth',block:'center'});},{immediate:true});
function newTask(task?:Task){requireParent();weekly.value=false;repeatable.value=true;times.value=3;until.value=addDays(today.value,27);editing.value=task;form.value=task?{timed:task.timed!==false,name:task.name,category:task.category,date:task.date,criteria:task.criteria,minutes:task.minutes,stars:task.stars}:{name:'',category:'习惯',date:today.value,criteria:'',timed:true,minutes:15,stars:1};modal.value='task';}
async function submitTask(){await run(async()=>{if(weekly.value&&!editing.value){
 const f=form.value;
 await useTemplate(templates.find(t=>t.category===f.category)!.id,f.date,until.value,f.stars,{name:f.name,goalCriteria:f.criteria,taskName:f.name,criteria:f.criteria,timed:f.timed,repeatable:repeatable.value,minutes:f.timed?f.minutes:15,frequency:weekly.value==='explore'?'explore':'weeklyCount',timesPerWeek:times.value,weekdays:[]});
 modal.value='';notify(weekly.value==='explore'?'已建立目标和探索计划':'已建立目标和每周计划');return;
}await saveTask({...editing.value,...form.value,minutes:form.value.timed?form.value.minutes:15,id:editing.value?.id??uid(),status:editing.value?.status??'todo',createdAt:editing.value?.createdAt??Date.now()});modal.value='';notify('已经安排到 '+form.value.date);});}
function checkTask(task:Task){selected.value=task;modal.value='complete';}
async function saveProgress(note:string,mood:string){
 await run(async()=>{
  const id=selected.value!.id;
  if(focus.session?.taskId===id)await pauseFocus('稍后继续');
  await db.transaction('rw',db.tasks,async()=>{
   const t=await db.tasks.get(id);
   if(!t||!['todo','started'].includes(t.status))throw Error('安排已变化，请重新查看');
   await db.tasks.update(id,{note,mood,status:'started',locked:t.locked??t.stars});
  });
  reflection.value?.clearDraft();modal.value='';notify('进度已保存，稍后可以继续。');
 });
}
const celebration=ref<{title:string;detail:string}>();
let celebrationTimer:ReturnType<typeof setTimeout>;
onUnmounted(()=>clearTimeout(celebrationTimer));
async function submitResult(result:'done'|'partial',note:string,mood:string){
 await run(async()=>{
  const task=selected.value!;
  if(focus.session?.taskId===task.id)await pauseFocus('准备记录结果');
  const achieved=await completeTask(task.id,result,note,mood,task);
  reflection.value?.clearDraft();if(focus.session?.taskId===task.id)focus.session=null;
  modal.value='';
  if(page.value==='focus')go('today');
  if(achieved===undefined){notify('这次努力已经记录过啦');return;}
  const saved=await db.tasks.get(task.id);
  const stars=result==='done'?saved?.locked:0;
  let title=result==='partial'?'每一步都算数！':note||mood?'谢谢你和我分享！':'又完成了一件事！';
  let detail=result==='partial'?'今天的进步已经记下啦':achieved?'本周目标达成啦！':'这次努力已经记好啦';
  if(task.exploration&&result==='done'){
   const n=await db.tasks.where('planId').equals(task.planId!).filter(t=>!!t.exploration&&t.status==='done').count();
   detail=n===1?'第一次探索成功！':n%5===0?'已经探索 '+n+' 次啦！':'新发现已经收好啦';
  }
  if(mood==='sad'||mood==='tired')title='辛苦啦，休息一下吧。';
  clearTimeout(celebrationTimer);
  celebration.value={title,detail:detail+(stars?' · 获得 '+stars+' 颗星星':'')};
  celebrationTimer=setTimeout(()=>celebration.value=undefined,1900);
 });
}
function download(data:string,name:string,type:string){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
async function saveBackup(){await run(async()=>{if(focus.session)await pauseFocus('导出备份');download(JSON.stringify(await exportBackup(),null,2),'成长森林-'+day()+'.json','application/json');backedUp.value=true;lastExport.value=day();try{localStorage.setItem('forest-last-export',day())}catch{}notify('备份文件已生成，请确认文件已保存。');});}
async function loadBackup(event:Event){await run(async()=>{const file=(event.target as HTMLInputElement).files?.[0];if(!file)return;if(file.size>20*1024*1024)throw Error('备份文件太大，请选择20MB以内的文件');backup.value=validateBackup(JSON.parse(await file.text()));backedUp.value=!profile.value;confirmedSaved.value=!profile.value;modal.value='import';});(event.target as HTMLInputElement).value='';}
async function applyBackup(){await run(async()=>{if(!backedUp.value||!confirmedSaved.value)throw Error('请先保存当前备份并确认');if(focus.session)await pauseFocus('恢复备份');await restoreBackup(backup.value);await maintainProgress();await hydrateFocus();modal.value='';go('today');notify('备份已经恢复');});}
async function createProfile(){await run(async()=>{if(!nickname.value.trim())throw Error('先告诉我怎么称呼你吧');await db.profiles.put({id:'student',nickname:nickname.value.trim(),grade:grade.value,companion:companion.value,reduceMotion:false});go('today');welcome.value=true;});}
function begin(task:Task){selected.value=task;modal.value='start';}
function startSort(){sortIds.value=pending.value.map(t=>t.id);sortRevision.value=order.value.revision;modal.value='sort';}
function shift(index:number,delta:number){const ids=[...sortIds.value];[ids[index],ids[index+delta]]=[ids[index+delta],ids[index]];sortIds.value=ids;}
function exportCsv(){requireParent();const cell=(s:unknown)=>'"'+String(s).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';download('\uFEFF'+[['任务','方向','安排日期','结果','实际完成日期','获得星星','陪伴情况'],...records.value.map(t=>[t.name,t.category,t.date,t.status==='done'?'完成':'部分完成',day(t.resultAt),t.status==='done'?(t.locked??t.stars):0,supportLabels[t.support??'unrecorded']])].map(row=>row.map(cell).join(',')).join('\r\n'),'成长记录-'+day()+'.csv','text/csv;charset=utf-8');}

let returnFocus:HTMLElement|null=null;
watch(modal,async value=>{error.value='';if(value){toast.value='';celebration.value=undefined;returnFocus=document.activeElement as HTMLElement;await nextTick();document.querySelector<HTMLElement>('.modal input:not([type=radio]),.modal button')?.focus();document.body.style.overflow='hidden';}else{document.body.style.overflow='';returnFocus?.focus();}});
function trapFocus(event:KeyboardEvent){if(!modal.value||event.key!=='Tab')return;const nodes=[...document.querySelectorAll<HTMLElement>('.modal button:not(:disabled),.modal input:not(:disabled),.modal select,.modal textarea')].filter(el=>el.offsetParent!==null);const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
watch(()=>profile.value?.reduceMotion,v=>document.documentElement.classList.toggle('reduced-motion',!!v));
const reflection=ref<InstanceType<typeof Reflection>>();
const welcome=ref(false),historyPage=ref(1),recordPage=ref(1);
const buckets=['今天','未来','长期','暂停','历史'];
const bucket=ref('今天');
const groupedTasks=computed(()=>{
 const map=new Map<string,Task[]>();
 for(const t of tasks.value)if(t.planId){
  const list=map.get(t.planId)??[];list.push(t);map.set(t.planId,list);
 }
 return map;
});
const historyTotal=ref(0);
const managed=computed(()=>tasks.value.filter(t=>{
 if(t.exploration||filter.value!=='全部'&&t.category!==filter.value)return false;
 if(['done','ended','partial'].includes(t.status))return bucket.value==='历史';
 if(t.status==='paused')return bucket.value==='暂停';
 return bucket.value===(t.date<today.value?'历史':t.date===today.value?'今天':'未来');
}).sort((a,b)=>bucket.value==='历史'?b.date.localeCompare(a.date):a.date.localeCompare(b.date)));
const carry=computed(()=>tasks.value.filter(t=>t.status==='started'&&(
 t.flexible&&t.date<today.value||t.exploration&&!discoveries.value.some(d=>d.rule.id===t.planId)&&plans.value.some(p=>p.id===t.planId&&p.status==='active'&&p.endDate<today.value)
)));
const todayStars=computed(()=>doneToday.value.reduce((sum,t)=>sum+(t.locked??t.stars),0));
const todayTitle=computed(()=>pending.value.length?'今天先做哪件事？':carry.value.length?'上次的进度还在':options.value.length&&options.value.every(p=>p.count>=p.target)?'本周目标达成啦！':discoveries.value.length?'想发现点什么？':doneToday.value.length?'今天辛苦啦，休息一下吧':options.value.length?'这周哪天做，你来选':'今天想做点什么？');
function activityArt(name:string,category:string){
 const themes:[RegExp,string][]=[
  [/科学|实验|观察/,'science'],[/动物|宠物/,'animals'],[/自然|植物|种植/,'plant'],[/露营|户外|探索/,'tent'],
  [/绘|画|美术/,'painting'],[/拼图|数学/,'puzzle'],[/手工|积木|搭建/,'blocks'],[/阅读|故事|朗读|看书/,'book'],
  [/乐器|音乐|唱|琴|跳舞/,'music'],[/做饭|做菜|烘焙/,'baking'],[/围棋|下棋/,'board'],[/运动|风筝|跑步/,'kite']
 ];
 const theme=themes.find(([re])=>re.test(name));
 return theme?'./assets/rewards/'+theme[1]+'.svg':'./assets/icons/themed/'+iconNames[category]+'.svg';
}
watch([filter,bucket],()=>historyPage.value=1);
watch(rangeDates,()=>recordPage.value=1);
watch(page,()=>{posterOpen.value=posterFailed.value=false;if(page.value==='explore'&&route.query.due==='1'){bucket.value='今天';filter.value='全部'}showPin.value=false;pin.value='';confirmPin.value='';celebration.value=undefined;toast.value='';modal.value='';welcome.value=false});
watch([page,today,rangeDates,bucket,()=>modal.value==='choose',historyPage,filter],([screen,date,span,group,choose,hpage,category],_,cleanup)=>{
 const growth=screen==='growth'||screen==='parent',manager=screen==='explore',daily=screen==='today'||screen==='focus';
 const [from,to]=growth?span:[date,date];
 const sub=liveQuery(async()=>{
  const plans=daily||manager||screen==='parent'?await db.plans.where('status').equals('active').toArray():[];
  const rows:Task[][]=[];
  let total=0;
  if(growth||daily)rows.push(await resultsBetween(from!,to!).toArray());
  if(daily){
   rows.push(await db.tasks.where('status').anyOf(choose?['todo','started','paused']:['todo','started']).filter(t=>choose||t.date<=date).toArray());
   const ids=plans.filter(p=>{
    const r=effectiveSchedule(p,date);
    return r.frequency==='explore'&&r.startDate<=date&&date<=r.endDate;
   }).map(p=>p.id);
   const weekStart=addDays(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
   rows.push(await db.tasks.where('date').between(weekStart,date,true,true).filter(t=>!!t.flexible||!!t.scheduleExcluded).toArray());
   if(ids.length)rows.push(await db.tasks.where('planId').anyOf(ids).toArray());
  }
  if(manager&&choose)rows.push(await db.tasks.where('status').anyOf('todo','started','paused').toArray());
  if(manager&&group!=='长期'){
   const query=group==='暂停'?db.tasks.where('status').equals('paused'):group==='历史'?db.tasks.where('date').belowOrEqual(date):group==='今天'?db.tasks.where('date').equals(date):db.tasks.where('date').above(date);
   if(group==='历史'){
    const history=query.reverse().filter(t=>!t.exploration&&(category==='全部'||category===t.category)&&
     (['done','partial','ended'].includes(t.status)||t.date<date&&t.status!=='paused'));
    total=await history.clone().count();
    rows.push(await history.offset((hpage-1)*20).limit(20).toArray());
   }else rows.push(await query.toArray());
  }
  return {total,profile:await db.profiles.get('student'),plans,tasks:Array.from(new Map(rows.flat().map(t=>[t.id,t])).values()),
   sessions:screen==='growth'?await db.sessions.where('endedAt').between(Date.parse(from+'T00:00:00+08:00'),Date.parse(to+'T23:59:59.999+08:00'),true,true).toArray():[],
   segments:growth||daily?await db.segments.where('date').between(from!,to!,true,true).toArray():[],
   ledger:screen==='growth'?await db.ledger.toArray():[],order:await db.orders.get(date),journeys:await db.journeys.toArray()};
 }).subscribe({next:data=>{historyTotal.value=data.total;profile.value=data.profile;plans.value=data.plans;tasks.value=data.tasks;sessions.value=data.sessions;segments.value=data.segments;balance.value=data.ledger.reduce((n,l)=>n+l.delta,0);order.value=data.order??{ids:[],revision:0};currentStage.value=data.journeys.filter(j=>j.companionId===data.profile?.companion).sort((a,b)=>b.startedAt-a.startedAt)[0]?.stage??1;loaded.value=true;},error:e=>{storageFailed.value=true;error.value='无法打开记录，请检查存储权限和可用空间。请勿清除已有数据。';console.error(e);loaded.value=true;}});
 cleanup(()=>sub.unsubscribe());
},{immediate:true});
let dayTimer:ReturnType<typeof setInterval>,parentTimer:ReturnType<typeof setInterval>;
function parentActivity(){if(parentSession.unlocked&&Date.now()>=parentSession.expiresAt)lockParent();else touchParent();}
function parentVisibility(){if(!document.hidden&&parentSession.unlocked&&Date.now()>=parentSession.expiresAt)lockParent();}
function refreshProgress(){void maintainProgress().catch(e=>error.value='成长安排尚未更新：'+(e instanceof Error?e.message:String(e)));}
function onVisible(){if(!document.hidden){today.value=day();refreshProgress();}}
watch(()=>profile.value?.id,(value,old)=>{if(value&&!old)refreshProgress();});
watch(today,refreshProgress);
onMounted(()=>{document.addEventListener('pointerdown',parentActivity);document.addEventListener('keydown',parentActivity);document.addEventListener('visibilitychange',parentVisibility);parentTimer=setInterval(()=>{if(parentSession.unlocked&&Date.now()>=parentSession.expiresAt)lockParent();},1000);void hydrateFocus();refreshProgress();document.addEventListener('visibilitychange',onVisible);document.addEventListener('keydown',trapFocus);dayTimer=setInterval(()=>today.value=day(),30000);});
onUnmounted(()=>{clearInterval(parentTimer);document.removeEventListener('pointerdown',parentActivity);document.removeEventListener('keydown',parentActivity);document.removeEventListener('visibilitychange',parentVisibility);clearInterval(dayTimer);document.removeEventListener('keydown',trapFocus);document.removeEventListener('visibilitychange',onVisible);});
</script>
<style scoped>
.weekly-choice{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 0;border-top:1px solid #d8e9df;overflow-wrap:anywhere}
.weekly-meter{display:flex;gap:4px;margin:6px 0}
.weekly-meter i{background:#dfebe6;border-radius:6px;width:18px;height:9px}
.weekly-meter .filled{background:#17986e}
.task-actions .direct{grid-column:1/-1}
.discovery-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}
.discovery-grid button{display:grid;justify-items:start;align-content:start;gap:6px;padding:16px;text-align:left;white-space:normal;overflow-wrap:anywhere;background:#def3e4;color:#244c41;border:1px solid #32534015;border-radius:22px;box-shadow:0 4px #275a401a;height:auto}
.discovery-grid button:only-child{grid-column:1/-1;grid-template-columns:auto 1fr;align-items:center;column-gap:14px}
.discovery-grid button:only-child img{grid-row:1/4}
.discovery-grid button:nth-child(4n+2){background:#fff0c9}
.discovery-grid button:nth-child(4n+3){background:#e4edff}
.discovery-grid button:nth-child(4n){background:#fbe6da}
.discovery-grid img{width:52px;height:52px;object-fit:contain}
.discovery-grid button:active{transform:translateY(3px);box-shadow:none}
.discovery-grid span{font-size:14px}
@media(max-width:380px){.discovery-grid{grid-template-columns:1fr}}
@media(prefers-reduced-motion:no-preference){.discovery-grid span{animation:pop-count .45s ease-out}}
@keyframes pop-count{50%{transform:scale(1.1);color:#087554}}
.celebration{position:fixed;z-index:150;top:calc(env(safe-area-inset-top) + 18px);left:50%;transform:translateX(-50%);width:min(92vw,410px);display:flex;align-items:center;background:#fff9e4;color:#264d40;box-shadow:0 10px 38px #26382336;border-radius:24px;padding:14px;gap:12px;white-space:normal;text-align:left;font-size:15px}
.celebration strong{display:block;font-size:19px}
.celebration img{width:60px;height:68px;object-fit:contain}
@media(prefers-reduced-motion:no-preference){.celebration img{animation:pop-count .5s ease-out}}
.app-shell{padding-bottom:calc(142px + env(safe-area-inset-bottom))!important}
.bottom-nav{bottom:calc(8px + env(safe-area-inset-bottom))!important}
.welcome h1{font-size:24px;margin:8px 0}
.app-shell .welcome{padding-top:0;margin-top:0}
.welcome-form{margin-top:8px}
@media(prefers-reduced-motion:no-preference){:global(html:not(.reduced-motion)) .hello.greet{animation:wave .65s ease-in-out 2}}
@keyframes wave{40%{transform:translateY(-6px) rotate(6deg)}75%{transform:rotate(-4deg)}}
</style>

<template>
 <div class="app-shell" :class="[parentSession.unlocked || page==='parent-gate' ? 'adult' : 'junior', { 'focus-shell':page==='focus' }]">
  <header class="topbar"><a :href="parentSession.unlocked?'#/parent':'#/today'" class="brand"><img src="./assets/app-icon.webp" alt="">成长森林{{parentSession.unlocked?' · 家长端':''}}</a><div v-if="profile&&(parentSession.unlocked||page==='growth')" class="actions"><button v-if="!parentSession.unlocked" class="quiet" @click="go('parent')">家长入口</button><button v-if="parentSession.unlocked" class="secondary" @click="leaveParent">返回孩子界面</button></div></header>
  <OfflineStatus :details="page==='settings'" />
  <p v-if="error&&!modal" class="error" role="alert">{{error}}</p>
  <p v-if="focus.error" class="error" role="alert">{{focus.error}}</p>
  <main v-if="!loaded" class="empty">正在打开你的成长记录…</main>
  <main v-else-if="storageFailed" class="empty"><button class="secondary" @click="reloadPage">重新打开</button></main>
  <main v-else-if="!profile" class="welcome">
   <h1>认识你的成长伙伴</h1>
   <form class="panel welcome-form" @submit.prevent="createProfile"><div class="two-col"><label>怎么称呼你？<input v-model="nickname" required maxlength="20" placeholder="输入我的昵称" autocomplete="nickname"></label><label>我在读<select v-model="grade"><option>一年级</option><option>二年级</option><option>三年级</option></select></label></div>
    <fieldset><legend>选一位陪伴我的伙伴</legend><div class="companion-grid"><label v-for="c in companions" :key="c[0]" class="companion-option" :class="{selected:companion===c[0]}"><input v-model="companion" type="radio" :value="c[0]" name="companion"><img :src="companionImage(c[0]!)" :alt="c[2]"><strong>{{c[1]}}</strong></label></div></fieldset>
    <button class="primary wide" :disabled="busy">一起出发</button><p class="small muted">记录只保存在当前浏览器。微信与手机浏览器不互通，换设备前请先备份。</p><label class="file-button">我有备份，导入记录<input type="file" accept="application/json,.json" @change="loadBackup"></label>
   </form>
  </main>
  <ParentGate v-else-if="page==='parent-gate'" :profile="profile" @unlocked="go('parent')" />
  <ParentDashboard v-else-if="page==='parent'" :today="today" :last-export="lastExport" @backup="saveBackup" @notice="notify"
   :records="records" :from="rangeDates[0]!" :to="rangeDates[1]!" :expiring="plans.filter(p=>p.endDate>=today&&p.endDate<=addDays(today,6)).length">
   <div class="report-controls"><div class="segmented"><button v-for="r in ['天','周','月','全部']" :key="r" :class="{active:range===r}" @click="range=r">{{r}}</button></div><div v-if="range!=='全部'" class="date-controls"><button aria-label="上一区间" @click="offset--">‹</button><span>{{rangeDates[0]}}<template v-if="range!=='天'"> — {{rangeDates[1]}}</template></span><button aria-label="下一区间" :disabled="offset>=0" @click="offset++">›</button></div><span v-else>全部成长记录</span></div>
   <div class="stats"><div class="panel"><img src="./assets/icons/themed/CircleCheck.svg" alt=""><strong>{{records.filter(t=>t.status==='done').length}}<small>件</small></strong><span>实际完成任务</span></div><div class="panel"><img src="./assets/icons/themed/Clock.svg" alt=""><strong>{{Math.floor(reportMs/60000)}}<small>分钟</small></strong><span>累计专注</span></div><div class="panel"><img src="./assets/icons/gold-star.svg" alt=""><strong>{{reportStars}}<small>颗</small></strong><span>任务获得星星</span></div><div class="panel"><img src="./assets/icons/themed/Timer.svg" alt=""><strong>{{records.filter(t=>t.exploration).length}}<small>次</small></strong><span>探索记录</span></div></div>
   <div class="actions"><button class="secondary" @click="posterFailed=false;posterOpen=true">生成成长海报</button><button class="quiet" :disabled="!records.length" @click="exportCsv">导出 CSV</button></div>
   <template #reports>
   <details class="panel chart-panel"><summary>查看专注趋势</summary><div class="section-heading"><h2>专注趋势</h2><span class="muted">按实际专注日期</span></div><div v-if="trend.length" class="chart"><div v-for="t in trend" :key="t.date" class="bar-column"><span>{{t.minutes}} 分</span><div class="bar" :style="{height:Math.max(4,t.minutes/maxTrend*140)+'px'}"></div><small>{{t.date.slice(5)}}</small></div></div><p v-else class="muted">暂无专注时长</p></details>

   </template>
  </ParentDashboard>
  <main v-else-if="page==='today'">
   <section class="page-heading storybook-heading"><div><div class="eyebrow">每天进步一点点</div><h1>今日行动</h1><p class="muted">{{new Date(today+'T12:00:00+08:00').toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}}</p></div><div class="hello" :class="{greet:welcome}"><img :key="buddy.join()" class="buddy-motion" :src="companionImage(profile.companion,currentStage)" :alt="companions.find(c=>c[0]===profile?.companion)?.[1]"></div></section>
   <div class="daily-summary"><div><span class="round-icon"><img src="./assets/icons/themed/Sprout.svg" alt=""></span><div><strong>已完成 {{doneToday.length}} 件</strong><span>每一步努力，都有意义</span></div></div><div><span class="round-icon"><img src="./assets/icons/themed/Clock.svg" alt=""></span><div><strong>{{todayMinutes?'专注 '+todayMinutes+' 分钟':'获得 '+todayStars+' 颗星星'}}</strong><span>{{todayMinutes?'一次专心做一件事':'今日收获'}}</span></div></div></div>
   <button v-if="focus.session" class="session-banner" @click="go('focus')">{{focus.session.status==='running'?'正在专注':'专注已暂停'}} · {{currentTask?.name}}<span>回到专注 →</span></button>
   <p v-if="!celebration&&(welcome||focus.session||!doneToday.length||pending.length)" class="buddy-note" role="status"><img :key="buddy.join()" class="buddy-motion" :src="'./assets/mood-'+buddy[0]+'.webp'" alt="">{{profile.nickname}}，{{welcome?'你好呀！我们一起出发吧！':buddy[1]}}</p>
   <div class="section-heading today-toolbar"><h2>{{todayTitle}}</h2></div>
   <article class="panel" v-for="t in carry" :key="t.id"><h3>{{t.name}}</h3><p>上次的专注已保留，可以记录结果。</p><button class="primary" @click="checkTask(t)">记录上次结果</button></article>
   <section v-if="!pending.length&&!options.length&&!discoveries.length&&!carry.length" class="panel empty"><img src="./assets/empty-records.webp" alt="" class="empty-art"><p class="muted">{{doneToday.length?'今天辛苦啦，可以休息一下。':'和家长商量一下，今天想做哪件小事吧。'}}</p><button v-if="parentSession.unlocked" class="primary" @click="go('explore')">安排一件小事</button><small v-else>在「我的成长」里请家长一起安排。</small></section>
   <article v-for="(task,index) in pending" :key="task.id" class="panel task-card" :id="'task-'+task.id" :class="{featured:index===0, 'task-target':route.query.task===task.id}"><div class="task-content"><div class="category-tile" :class="'cat-'+task.category"><img :src="'./assets/icons/themed/'+iconNames[task.category]+'.svg'" alt=""></div><div class="task-description"><span v-if="index===0" class="eyebrow">{{task.status==='started'?'继续这件小事':'下一件小事'}}</span><h2>{{task.name}}</h2><div class="meta">{{task.category}}<span v-if="task.timed!==false"><img class="meta-icon" src="./assets/icons/themed/Clock.svg" alt=""> {{task.minutes}} 分钟</span><span class="stars"><template v-if="(task.locked??task.stars)===0">无星星奖励</template><template v-else><img class="gold-star" src="./assets/icons/gold-star.svg" alt=""> {{task.locked??task.stars}} 颗星星</template></span></div><p>{{task.criteria}}</p></div></div><div class="task-actions"><button v-if="task.timed!==false" class="primary" :disabled="busy||!!focus.session" @click="begin(task)"><img src="./assets/icons/themed/Play.svg" alt="">开始专注</button><button :class="task.timed===false?'primary wide direct':'secondary'" @click="checkTask(task)"><img src="./assets/icons/themed/CircleCheck.svg" alt="">记录完成</button></div></article>
   <section v-if="options.length" class="panel">
    <h2>本周自由安排</h2><p class="small muted">哪天做，你来选。今天也可以休息。</p>
    <article v-for="p in options" :key="p.rule.id" class="weekly-choice">
     <div><strong>{{p.rule.taskName}}</strong><p class="small">{{p.rule.timed===false?'直接记录':p.rule.minutes+' 分钟'}} · 每次 {{p.rule.stars}} 颗星星</p>
      <div class="weekly-meter"><i v-for="n in p.target" :key="n" :class="{filled:n<=p.count}"></i></div>
      <small>本周 {{p.count}} / {{p.target}} 次</small>
     </div>
     <strong v-if="p.count>=p.target">✓ 本周达成啦</strong>
     <span v-else-if="carry.some(t=>t.planId===p.rule.id)">先记录上次结果</span><span v-else-if="p.credited">今天完成啦</span><button v-else-if="!p.current||p.current.status==='partial'" class="primary" :disabled="busy" @click="run(async()=>{const id=await chooseWeekly(p.rule.id);if(id)goTodayTask(id);notify('已加入今天的安排')})">{{p.current?'再试一次':'今天做这个'}}</button>
     <button v-else-if="p.current.flexible&&p.current.status==='todo'" class="quiet" :disabled="busy" @click="run(async()=>{await chooseWeekly(p.rule.id,true);notify('好，改天再做')})">改天再做</button>
     <span v-else>{{p.current.status==='done'?'今天完成啦':p.current.status==='paused'?'已暂停':'今天已选'}}</span>
    </article>
   </section>
   <section v-if="discoveries.length" class="panel">
    <h2>自由探索</h2><p class="muted">有兴趣的时候，来试一试吧！</p>
    <div class="discovery-grid">
     <button v-for="d in discoveries.slice(0,expandedExploration?undefined:4)" :key="d.rule.id" @click="openDiscovery(d)">
      <img :src="activityArt(d.rule.taskName,d.rule.category)" alt="">
      <strong>{{d.rule.taskName}}</strong>
      <span :key="d.count">已探索 {{d.count}} 次</span>
      <small>{{d.open?'继续探索':d.paid?'再探索一次 · 今天不重复发星':d.rule.stars?'⭐ '+d.rule.stars+' 颗星星':'自由体验'}}</small>
     </button>
    </div>
    <button v-if="discoveries.length>4" class="quiet wide" :aria-expanded="expandedExploration" @click="expandedExploration=!expandedExploration">{{expandedExploration?'收起':'查看全部探索'}}</button>
   </section>
   <details class="panel fold"><summary>已完成 {{doneToday.length}} 件</summary><div v-for="t in doneToday" :key="t.id" class="record-row"><span>✓ {{t.name}}</span><span class="stars"><img class="gold-star" src="./assets/icons/gold-star.svg" alt="星星"> {{t.locked??t.stars}}</span></div><p v-if="!doneToday.length" class="muted">完成后，这里会留下你的足迹。</p></details>
   <details class="panel fold"><summary>之前的安排 {{earlier.length}} 件</summary><div v-for="t in earlier" :key="t.id" class="record-row"><div>{{t.name}}<small>{{t.date}}</small></div><button class="secondary" @click="checkTask(t)">记录结果</button></div></details>
  </main>
  <ChildPlans v-else-if="page==='plans'||page.startsWith('plans/')" :today="today" :plan-id="page.startsWith('plans/')?page.slice(6):undefined" @open-plan="id=>go('plans/'+encodeURIComponent(id))" @back="go('plans')" @open-task="goTodayTask" />
  <main v-else-if="page==='explore'">
   <section class="page-heading"><h1>计划管理</h1><button class="primary" @click="newTask()"><img src="./assets/icons/themed/Plus.svg" alt="">创建独立任务</button></section>
   <div class="category-tabs"><button v-for="c in ['全部',...categories]" :key="c" :class="{active:filter===c}" @click="filter=c"><img v-if="iconNames[c]" :src="'./assets/icons/themed/'+iconNames[c]+'.svg'" alt="">{{c}}</button></div>
   <Planner :due-until="route.query.due==='1'?addDays(today,6):''" :long-only="bucket==='长期'" :today="today" :category="filter" @notice="notify" />
   <div v-if="bucket==='今天'" class="actions"><button class="secondary" @click="modal='choose'"><img src="./assets/icons/themed/ListChecks.svg" alt="">选择任务</button><button class="quiet" :disabled="pending.length<2" @click="startSort"><img src="./assets/icons/themed/ArrowUpDown.svg" alt="">调整顺序</button></div><label>任务分类<select v-model="bucket"><option v-for="b in buckets" :key="b">{{b}}</option></select></label><template v-if="bucket!=='长期'"><div class="section-heading"><h2>{{bucket}}的安排</h2><span class="muted">{{bucket==='历史'?historyTotal:managed.length}} 项</span></div>
   <section v-if="!managed.length" class="panel empty"><img class="empty-art" src="./assets/empty-records.webp" alt=""><h2>这里还没有安排</h2><button class="primary" @click="newTask()">新建安排</button></section>
   <div class="arrangements"><article v-for="t in bucket==='历史'?managed:managed.slice((historyPage-1)*20,historyPage*20)" :key="t.id" class="panel arrangement"><div class="meta"><span class="tag">{{t.category}}</span><span>{{t.date}}</span><span v-if="t.planId">来自计划</span></div><h2>{{t.name}}</h2><p>{{t.criteria}}</p><div class="meta"><span>{{t.timed===false?'直接记录':t.minutes+' 分钟'}}</span><span class="stars"><img class="gold-star" src="./assets/icons/gold-star.svg" alt="星星"> {{t.locked??t.stars}}</span></div><template v-if="['todo','started','paused'].includes(t.status)"><button class="secondary wide" @click="newTask(t)">查看与编辑</button><button class="quiet" :disabled="busy" @click="run(async()=>{await setTaskPaused(t.id,t.status!=='paused');notify(t.status==='paused'?'安排已恢复':'安排已暂停')})">{{t.status==='paused'?'恢复这项安排':'暂停这项安排'}}</button></template><span class="result-tag">{{({todo:'待完成',started:'已开始',paused:'已暂停',done:'✓ 已完成',partial:'已记录部分完成',ended:'已结束，不再安排'})[t.status]}}</span></article></div>
   <div class="actions" v-if="(bucket==='历史'?historyTotal:managed.length)>20||historyPage>1"><button :disabled="historyPage===1" @click="historyPage--">上一页</button>{{historyPage}}<button :disabled="historyPage*20>=(bucket==='历史'?historyTotal:managed.length)" @click="historyPage++">下一页</button></div></template>
  </main>
  <main v-else-if="page==='growth'">
   <section class="page-heading growth-heading"><div><div class="eyebrow">每一份努力，都留下了足迹</div><h1>我的成长</h1></div><div class="balance"><span>当前可用星星</span><strong><img class="gold-star" src="./assets/icons/gold-star.svg" alt="星星"> {{balance}}</strong></div></section>
   <section class="panel record-row rewards-link"><img src="./assets/gift-default.webp" alt=""><div><h2>我的奖励</h2><p>用积累的星星，兑换一份小期待。</p></div><button class="primary" @click="go('growth/rewards')">查看奖励 →</button></section>
   <div class="report-controls"><div class="segmented"><button v-for="r in ['天','周','月','全部']" :key="r" :class="{active:range===r}" @click="range=r">{{r}}</button></div><div v-if="range!=='全部'" class="date-controls"><button aria-label="上一区间" @click="offset--">‹</button><span>{{rangeDates[0]}}<template v-if="range!=='天'"> — {{rangeDates[1]}}</template></span><button aria-label="下一区间" :disabled="offset>=0" @click="offset++">›</button></div><span v-else>全部成长记录</span></div>
   <div class="stats"><div class="panel"><img src="./assets/icons/themed/CircleCheck.svg" alt=""><strong>{{records.filter(t=>t.status==='done').length}}<small>件</small></strong><span>实际完成任务</span></div><div class="panel"><img src="./assets/icons/themed/Clock.svg" alt=""><strong>{{Math.floor(reportMs/60000)}}<small>分钟</small></strong><span>累计专注</span></div><div class="panel"><img src="./assets/icons/gold-star.svg" alt=""><strong>{{reportStars}}<small>颗</small></strong><span>任务获得星星</span></div><div class="panel"><img src="./assets/icons/themed/Timer.svg" alt=""><strong>{{reportSessions.length}}<small>段</small></strong><span>已结束专注</span></div></div>
   <button v-if="profile.childPoster!==false" class="poster-entry" @click="posterFailed=false;posterOpen=true">
    <img :src="companionImage(profile.companion,currentStage)" alt=""><span><small>把这段成长足迹收藏起来</small><strong>{{posterTitle}} →</strong></span>
   </button>
   <section class="panel chart-panel"><div class="section-heading"><h2>我的专注足迹</h2><span class="muted">按实际专注日期</span></div><div v-if="trend.length" class="chart"><div v-for="t in trend" :key="t.date" class="bar-column"><span>{{t.minutes}} 分</span><div class="bar" :style="{height:Math.max(4,t.minutes/maxTrend*140)+'px'}"></div><small>{{t.date.slice(5)}}</small></div></div><div v-else class="empty compact"><img src="./assets/empty-records.webp" alt="" class="empty-art"><p>从一次行动开始，留下你的成长足迹。</p></div></section>
   <section class="panel"><div class="section-heading"><h2>任务记录</h2></div><div v-for="t in records.slice((recordPage-1)*20,recordPage*20)" :key="t.id" class="record-row"><div><strong>{{t.name}}</strong><small>{{day(t.resultAt)}} · {{t.category}} · {{t.status==='done'?'完成了':'做了一部分'}}</small><small v-if="t.mood">{{({happy:'😄 开心',calm:'😊 很放松',tired:'😮‍💨 有点累',sad:'😢 难过'} as Record<string,string>)[t.mood]}}</small><p v-if="t.note" class="small">{{t.note}}</p><small v-if="t.support && !['unrecorded','excluded'].includes(t.support)">{{supportLabels[t.support]}} · 每一步努力都值得记住</small></div><span v-if="t.status==='done'" class="stars"><img class="gold-star" src="./assets/icons/gold-star.svg" alt="星星"> {{t.locked??t.stars}}</span></div><p v-if="!records.length" class="muted">这个时间里还没有记录。</p></section>
   <div class="actions" v-if="records.length>20||recordPage>1"><button :disabled="recordPage===1" @click="recordPage--">上一页</button>{{recordPage}}<button :disabled="recordPage*20>=records.length" @click="recordPage++">下一页</button></div>
   <GrowthProgress :profile="profile" :from="rangeDates[0]!" :to="rangeDates[1]!" />
  </main>
  <Rewards :key="String(parentSession.unlocked)" v-else-if="page==='growth/rewards'||page==='reward-admin'" :parent="parentSession.unlocked" :from="parentSession.unlocked?'0000-01-01':rangeDates[0]!" :to="parentSession.unlocked?'9999-12-31':rangeDates[1]!" @back="go('growth')" @notice="notify" /><main v-else-if="page==='focus'" class="focus-page"><button class="quiet" @click="go('today')">‹ 返回今日行动</button><template v-if="focus.session"><span class="eyebrow">{{focus.session.status==='running'?'现在，只做这一件事':'休息一下，准备好了再继续'}}</span><h1>{{currentTask?.name}}</h1><p class="muted">{{currentTask?.criteria}}</p><div class="timer-circle"><span>{{focus.session.status==='paused'?'已暂停':focus.session.mode==='countdown'?'剩余时间':'累计时间'}}</span><strong class="timer">{{clock}}</strong><span>已记录 {{Math.floor(focus.session.effectiveMs/60000)}} 分钟</span></div><p>{{focus.session.reason}}</p><div class="focus-actions"><button v-if="focus.session.status==='running'" class="primary" :disabled="busy" @click="run(()=>pauseFocus())">暂停一下</button><button v-else class="primary" :disabled="busy" @click="run(resumeFocus)">继续专注</button><button class="secondary" :disabled="busy" @click="run(async()=>{await finishFocus();notify('本段专注已保存，任务结果可以另外记录');go('today')})">结束本段</button></div><img class="focus-companion" src="./assets/04-zhizhi.webp" alt="安静陪伴的智智"><p class="small muted">离开浏览器或锁屏会自动暂停，回来后手动继续。</p></template><section v-else class="empty"><h1>这一段专注已结束</h1><p>专注时间已经记录，任务不会自动完成。</p><button class="primary" @click="go('today')">回到今日行动</button></section></main>
  <main v-else-if="page==='settings'"><h1>设置</h1><section class="panel"><h2>孩子资料</h2><p>{{profile.nickname}} · {{profile.grade}}</p><label class="checkbox-row"><input type="checkbox" :checked="profile.reduceMotion" @change="run(()=>db.profiles.update('student',{reduceMotion:($event.target as HTMLInputElement).checked}))">减少动效</label><p class="muted small">日期按北京时间记录 · 成长森林 v0.7.0</p></section>
  <section class="panel"><h2>成长分享设置</h2>
   <label class="checkbox-row"><input type="checkbox" :disabled="busy" :checked="profile.childPoster!==false" @change="sharing('childPoster',$event)">允许孩子制作成长海报</label>
   <label class="checkbox-row"><input type="checkbox" :disabled="busy" :checked="!!profile.posterNickname" @change="sharing('posterNickname',$event)">允许海报显示昵称</label>
   <label class="checkbox-row"><input type="checkbox" :disabled="busy" :checked="!!profile.posterTags" @change="sharing('posterTags',$event)">允许展示活动方向</label>
   <p class="small muted">昵称和活动方向每次都需手动勾选。海报仅在本机生成，不包含任务原文和个人感受。</p></section>
  <section class="panel"><button class="quiet" @click="showPin=!showPin">修改家长口令</button><form v-if="showPin" @submit.prevent="run(async()=>{await setParentPin(pin,confirmPin);notify('口令已修改，请重新进入家长管理')})"><label>新的6位数字口令<input v-model="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label><label>再次输入<input v-model="confirmPin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label><button class="primary" :disabled="busy">保存并退出家长管理</button></form></section>
<section class="panel"><h2>给成长记录留一份备份</h2><p>最近生成备份：{{lastExport||'暂无记录'}}。请确认文件已保存。换设备时在新浏览器欢迎页选择“我有备份，导入记录”。</p><p>记录保存在这个浏览器里。更换设备或清理浏览器前，请先导出备份。</p><div class="actions"><button class="primary" :disabled="busy" @click="saveBackup"><img src="./assets/icons/themed/Download.svg" alt="">导出完整备份</button><label class="file-button secondary">导入备份<input type="file" accept="application/json,.json" @change="loadBackup"></label></div><p class="small muted">导入会整体替换当前记录。先预览，再确认。</p></section></main>
  <main v-else class="empty"><h1>这条小路还没找到</h1><button class="primary" @click="go('today')">回到今日行动</button></main>
  <PosterPage v-if="posterOpen&&profile&&(page==='parent'||page==='growth'&&profile.childPoster!==false)" :key="String(profile.posterNickname)+String(profile.posterTags)+profile.nickname+rangeDates.join()" :period="{range,from:rangeDates[0]!,to:rangeDates[1]!,today}" :portrait="companionImage(profile.companion,currentStage)" :nickname="profile.posterNickname?profile.nickname:undefined" :allow-tags="!!profile.posterTags" @close="posterOpen=false" />
  <p v-if="posterFailed" class="error" role="alert">请联网后重新打开成长海报。</p>
  <nav v-if="profile&&page!=='focus'" class="bottom-nav" :class="{'child-nav':!parentSession.unlocked}" aria-label="主导航"><a v-for="n in navigation" :key="n[0]" :href="'#/'+n[0]" :class="{active:(page===n[0]||(n[0]==='plans'&&page.startsWith('plans/'))||(n[0]==='growth'&&page==='growth/rewards')||(n[0]==='parent'&&page==='parent-gate'))}" :aria-current="(page===n[0]||(n[0]==='plans'&&page.startsWith('plans/'))||(n[0]==='growth'&&page==='growth/rewards')||(n[0]==='parent'&&page==='parent-gate'))?'page':undefined"><img :src="navIcon(n[1]!)" alt=""><span>{{n[2]}}</span></a></nav>
  <button v-if="celebration&&profile&&!modal" class="celebration" @click="celebration=undefined">
   <img :src="companionImage(profile.companion,currentStage)" alt=""><span role="status"><strong>{{celebration.title}}</strong>{{celebration.detail}}</span>
  </button>
  <div v-if="toast&&!celebration" class="toast" role="status">✓ {{toast}}</div>
  <div v-if="modal" class="modal-backdrop" @click.self="!busy&&(modal='')"><section class="modal panel" role="dialog" aria-modal="true" aria-labelledby="modal-title" @keydown.esc="!busy&&(modal='')"><div class="modal-head"><h2 id="modal-title">{{({task:editing?'编辑任务':'创建独立任务',discovery:'自由探索',complete:selected?.exploration?'记录探索':'记录成长',sort:'调整任务顺序',choose:'选择已有任务',start:'准备开始专注',import:'导入备份预览',companion:'选择陪伴我的伙伴'} as Record<string,string>)[modal]}}</h2><button class="icon-button" aria-label="关闭" :disabled="busy" @click="modal=''">×</button></div><p v-if="error" class="error" role="alert">{{error}}</p>
   <form v-if="modal==='task'&&parentSession.unlocked" @submit.prevent="submitTask"><label>我想做什么<input v-model="form.name" required maxlength="40" placeholder="比如：阅读一段故事"></label><div class="two-col"><label>属于哪个方向<select v-model="form.category"><option v-for="c in categories" :key="c">{{c}}</option></select></label><label v-if="!editing">多久做一次<select v-model="weekly" @change="form.timed=weekly!=='explore'"><option value="explore">自由探索</option><option :value="false">只做一次</option><option :value="true">每周几次（自由安排）</option></select></label><label>{{weekly?'开始日期':'安排在哪一天'}}<input :disabled="editing?.flexible" v-model="form.date" required type="date"></label></div><div v-if="weekly"><label>结束日期<input type="date" required v-model="until" :min="form.date"></label><template v-if="weekly==='explore'"><div class="criteria"><label>可以完成几次<select v-model="repeatable"><option :value="true">可以重复完成</option><option :value="false">只完成一次</option></select></label><p class="small">有效期内自由选择日期，无最低次数。每天首次完整完成发星并计入伙伴成长。</p></div></template><template v-else><label>每周次数<select v-model.number="times"><option v-for="n in 7" :key="n" :value="n">{{n}} 次</option></select></label><p class="small muted">周一到周日自由选，每天最多一次。首尾周按可用天数自动调低目标。</p></template><small>保存时同步建立目标和计划。</small></div><label>做到什么就算完成<textarea v-model="form.criteria" required maxlength="200" placeholder="比如：读完一段，说说最喜欢的情节。"></textarea></label><label class="checkbox-row"><input type="checkbox" role="switch" v-model="form.timed" :disabled="editing?.locked!==undefined">需要专注计时</label><small v-if="!form.timed" class="muted">完成后直接记录，无需计时。</small><div class="two-col"><label v-if="form.timed">预计用时（分钟）<input v-model.number="form.minutes" required type="number" min="1" max="60" step="1"></label><label>完整完成获得星星<input v-model.number="form.stars" :disabled="editing?.locked!==undefined" required type="number" min="0" max="99" step="1"></label></div><p class="small muted">{{editing?.locked!==undefined?'任务已经开始，奖励已锁定为 '+editing.locked+' 颗星星。':'可以设置 0—99 颗星星；部分完成不发星星。'}}</p><button class="primary wide" :disabled="busy">{{busy?'正在保存…':'保存安排'}}</button></form>
   <section v-else-if="modal==='discovery'&&selected">
    <template v-if="discovery">
     <h3>{{selected.name}}</h3><p>{{selected.criteria}}</p>
     <p>已探索 {{discovery.count}} 次 · {{discovery.rule.repeatable===false?'只完成一次':'可重复完成'}}</p>
     <p class="criteria">{{discovery.paid?'今天已经记录过啦，再次探索不重复发星或增加伙伴成长。':selected.stars?'每天第一次完整探索可获得 '+selected.stars+' 颗星星':'记录发现，不发星星'}}</p>
     <button v-if="selected.timed!==false" class="primary wide" :disabled="!!focus.session" @click="begin(selected)">开始专注 · {{selected.minutes}} 分钟</button>
     <button class="primary wide" @click="checkTask(selected)">记录一次探索</button>
    </template><p v-else>这项探索已结束或暂停。</p>
    <button class="quiet wide" @click="modal=''">晚点再来</button>
   </section>
   <Reflection ref="reflection" v-else-if="modal==='complete'&&selected&&profile" :task="selected" :busy="busy" :name="profile.nickname" :portrait="companionImage(profile.companion,currentStage)" @close="modal=''" @progress="saveProgress" @finish="submitResult" />
   <div v-else-if="modal==='start'"><h3>{{selected?.name}}</h3><p>{{selected?.criteria}}</p><div class="segmented"><button :class="{active:mode==='countdown'}" @click="mode='countdown'">倒计时 {{selected?.minutes}} 分钟</button><button :class="{active:mode==='up'}" @click="mode='up'">正计时</button></div><p class="muted">准备好了吗？专注时不用着急。</p><button class="primary wide" :disabled="busy" @click="run(async()=>{await startFocus(selected!.id,mode,selected);go('focus')})">开始专注</button></div>
   <div v-else-if="modal==='sort'&&parentSession.unlocked"><div v-for="(id,i) in sortIds" :key="id" class="record-row"><span>{{tasks.find(t=>t.id===id)?.name}}</span><div class="actions"><button :disabled="i===0" :aria-label="'上移第'+(i+1)+'项'" @click="shift(i,-1)">↑</button><button :disabled="i===sortIds.length-1" :aria-label="'下移第'+(i+1)+'项'" @click="shift(i,1)">↓</button></div></div><button class="primary wide" :disabled="busy" @click="run(async()=>{await saveOrder([...sortIds],sortRevision);modal='';notify('任务顺序已保存')})">保存顺序</button></div>
   <div v-else-if="modal==='choose'&&parentSession.unlocked"><div class="segmented"><button v-for="tab in ['之前的安排','接下来7天','已暂停']" :key="tab" :class="{active:chooseTab===tab}" @click="chooseTab=tab">{{tab}}</button></div><div v-for="t in chosenTasks" :key="t.id" class="record-row"><div>{{t.name}}<small>{{t.date}} · {{t.category}}</small></div><button class="secondary" :disabled="busy" @click="run(async()=>{await moveToday(t.id);notify('已安排到今天')})">安排到今天</button></div><p v-if="!chosenTasks.length" class="empty muted">这里暂时没有可选择的安排。</p></div>
   <div v-else-if="modal==='import'&&backup"><p>将恢复 <strong>{{backup.profiles[0]?.nickname??'空档案'}}</strong> 的成长记录</p><dl><dt>备份时间</dt><dd>{{new Date(backup.exportedAt).toLocaleString('zh-CN')}}</dd><dt>任务</dt><dd>{{backup.tasks.length}} 项</dd><dt>目标 / 计划</dt><dd>{{backup.goals.length}} / {{backup.plans.length}} 项</dd><dt>收藏 / 旅程</dt><dd>{{backup.awards.length}} / {{backup.journeys.length}} 项</dd><dt>专注记录</dt><dd>{{backup.sessions.length}} 段</dd><dt>礼品 / 兑换记录</dt><dd>{{backup.prizes.length}} / {{backup.redemptions.length}} 项</dd><dt>图片</dt><dd>{{backup.rewardImages.length}} 张</dd><dt>版本</dt><dd>{{backup.appVersion}}</dd></dl><p class="criteria">确认后，当前浏览器中的记录会被这份备份整体替换。</p><button v-if="profile" class="secondary wide" :disabled="busy" @click="saveBackup">先导出当前档案</button><label v-if="profile" class="checkbox-row"><input v-model="confirmedSaved" :disabled="!backedUp" type="checkbox">我已确认当前备份文件保存好了</label><button class="primary wide" :disabled="busy||!backedUp||!confirmedSaved" @click="applyBackup">确认替换并恢复</button></div>
   <div v-else-if="modal==='companion'"><div class="companion-grid"><label v-for="c in companions" :key="c[0]" class="companion-option" :class="{selected:companion===c[0]}"><input v-model="companion" type="radio" :value="c[0]" name="change-companion"><img :src="companionImage(c[0]!)" :alt="c[2]"><strong>{{c[1]}}</strong></label></div><button class="primary wide" :disabled="busy" @click="run(async()=>{await db.profiles.update('student',{companion});modal='';notify('伙伴已经来到你身边')})">就选这位伙伴</button></div>
  </section></div>
 </div>
</template>
<style>
.adult .checkbox-row{scroll-margin-bottom:120px}
.poster-entry{display:flex;align-items:center;text-align:left;justify-content:center;gap:12px;border-radius:22px;width:100%;margin:18px 0;padding:16px 10px;background:#eff5d9 linear-gradient(112deg,#e2f3d9,#fff1c9);color:#184731;border:1px solid #dbe5c9}.poster-entry img{width:clamp(50px,15vw,86px)}.poster-entry small{display:block;font-size:14px;color:#436244}.poster-entry strong{display:block;margin-top:6px;font-size:clamp(16px,4vw,20px)}
.adult{background:#f2f6f5;color:#173d35;min-height:100vh}
.adult .panel{background:white;border:1px solid #dce7e3;border-radius:16px;box-shadow:0 2px 6px #19453c06}
.adult .primary,.adult .segmented .active{background:#155647;color:white;box-shadow:none}
.adult .topbar,.adult .bottom-nav{background:#fff}
.adult .bottom-nav a.active{color:#114f41;background:#e4f3ed}
.adult .parent-dashboard .stats .panel{background:#fff;padding:10px;min-width:0;min-height:0;gap:3px;border:1px solid #d7e6e0;display:flex;flex-direction:column;align-items:center}
.adult .parent-dashboard .stats .panel img{display:none}
.adult .parent-dashboard .stats .panel strong{font-size:24px;color:#155647}
.adult .parent-dashboard .stats .panel span{font-size:14px}
.adult .parent-dashboard .stats{margin:12px 0}
.adult .parent-dashboard .queue{padding:12px}
.adult .parent-dashboard .queue h2{font-size:18px;margin:0}
.adult .parent-dashboard .queue a{border-radius:10px}
.adult .parent-dashboard .report-controls{margin:10px 0}
.adult .parent-dashboard h1{font-size:26px;margin:8px 0}
.adult.app-shell .topbar{flex-wrap:nowrap;min-height:58px;margin-bottom:12px}
.adult.app-shell .topbar>.actions{flex:0 1 auto;display:flex;justify-content:flex-end}
.adult .record-row strong{overflow-wrap:anywhere}
.adult .parent-dashboard summary,.adult .arrangement summary{cursor:pointer;padding:10px 0;color:#185749}
.adult .parent-dashboard .chart-panel{margin:12px 0}
.adult .parent-dashboard .support-counts>div{background:#eaf4ef}
@media(max-width:600px){
.adult .stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.adult .topbar .brand{font-size:14px;gap:4px}
.adult .topbar .brand img{width:26px;height:26px}
.adult .topbar .secondary{font-size:13px;padding:6px 9px}
.adult .bottom-nav a{font-size:13px;padding-inline:1px}
.adult .date-controls{flex-wrap:wrap;gap:4px;font-size:13px}
.adult .rewards-page .segmented button{padding-inline:3px;font-size:14px}
}
</style>
