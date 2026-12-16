<script setup lang="ts">
import { watch,computed, ref, onUnmounted } from 'vue';
import { liveQuery } from 'dexie';
import { db, day, resultsBetween, type Task } from './data';
import {recordSupport,supportLabels,supportReport,type Support} from './support';
import { registerUpdateGuard } from './update-safety';
import { templates, startWeek } from './progression';
const selected=ref<string[]>(['bag-v1']),fresh=ref(false);
const props = defineProps<{ today: string; lastExport:string;records:Task[];from:string;to:string;expiring:number }>();
const emit = defineEmits<{ backup:[];notice: [message: string] }>();
const requests=ref(0),busy=ref(false),error=ref(''),todayRecords=ref<Task[]>([]),unfinished=ref<Task[]>([]),limit=ref(20);
onUnmounted(registerUpdateGuard(()=>busy.value));
const recordCount=ref(0),pendingOnly=ref(false),supportBox=ref<HTMLElement>();
const overdue=computed(()=>!props.lastExport||Date.parse(props.today)-Date.parse(props.lastExport)>=604800000);
watch(()=>[props.from,props.to],()=>{pendingOnly.value=false;limit.value=20});
watch(()=>props.today,(today,_,cleanup)=>{

 const sub=liveQuery(async()=>({
  fresh:!(await db.goals.count())&&!(await db.tasks.count()),
  total:await db.tasks.where('resultAt').aboveOrEqual(0).count(),
  tasks:await resultsBetween(today,today).toArray(),
  unfinished:await db.tasks.where('date').equals(today).filter(t=>['todo','started'].includes(t.status)).toArray(),
  requests:await db.redemptions.where('status').anyOf('requested','pending').count()
 })).subscribe({next:d=>{
  recordCount.value=d.total;fresh.value=d.fresh;todayRecords.value=d.tasks;unfinished.value=d.unfinished;requests.value=d.requests;
 },error:e=>error.value=String(e)});
 cleanup(()=>sub.unsubscribe());
},{immediate:true});
function jump(){
 limit.value=20;pendingOnly.value=true;
 supportBox.value?.scrollIntoView({block:'start'});
}
const report=computed(()=>supportReport(props.records,props.from,props.to));
const missing=computed(()=>todayRecords.value.filter(t=>!t.support||t.support==='unrecorded'));
const visible=computed(()=>pendingOnly.value?missing.value:props.records);
async function act(fn: () => Promise<unknown>) {
  if (busy.value) return; busy.value = true; error.value = '';
  try { await fn(); } catch (e) { error.value = e instanceof Error ? e.message : '保存失败'; }
  finally { busy.value = false; }
}
async function record(task: Task, value: Support) {
  await act(async () => { await recordSupport(task.id, value); emit('notice', value === 'together' ? '一起努力的过程也记下了' : '陪伴记录已保存，不影响星星'); });
}
</script>
<template>
 <main class="parent-dashboard">
  <h1>成长概览</h1>
  <slot/>
  <section v-if="requests||missing.length||expiring" class="panel queue"><h2>待处理</h2>
   <a v-if="requests" class="secondary" href="#/reward-admin">{{requests}} 项兑换待确认或兑现 ›</a>
   <a v-if="expiring" class="secondary" href="#/explore?due=1">{{expiring}} 项计划将在 7 天内到期 ›</a>
   <button v-if="missing.length" class="secondary" @click="jump">{{missing.length}} 项今日陪伴待补充 ›</button>
  </section>
  <section v-if="fresh" class="panel starter">
    <h2>和孩子选好第一周的小事</h2>
    <p>从今天起连续 7 天，每件完成得 1 颗星。自动建立目标和计划，可在计划管理中调整。</p>
    <label v-for="item in templates" :key="item.id" class="checkbox-row">
      <input type="checkbox" v-model="selected" :value="item.id" :disabled="busy">
      {{ item.taskName }} · {{ item.minutes }} 分钟
    </label>
    <button class="primary" :disabled="busy || !selected.length" @click="act(async()=>{await startWeek(selected);emit('notice','第一周已安排好，点击返回孩子界面开始吧')})">安排第一周</button>
  </section>
  <slot name="reports"/>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <details class="panel"><summary v-if="recordCount&&overdue">建议备份 · 本机 {{recordCount}} 条记录</summary><summary v-else>本机记录与备份 · {{recordCount}} 条</summary>
   <p>记录仅在当前浏览器保存。最近生成备份：{{lastExport||'尚未备份'}}。</p>
   <p v-if="overdue&&recordCount">{{lastExport?'已有一周未备份':'建议保存第一份备份'}}，请确认文件已保存。</p>
   <button class="secondary" @click="emit('backup')">立即备份</button>
  </details>
  <section class="panel" v-if="unfinished.length&&from<=today&&to>=today"><h2>今日未完成 · {{unfinished.length}}</h2>
    <div class="record-row" v-for="t in unfinished" :key="t.id"><strong>{{t.name}}</strong><span>{{t.status==='started'?'已开始':'待完成'}}</span></div>
  </section>
  <section class="panel support-summary">
   <h2>区间陪伴记录</h2>
   <p>完整完成 {{ report.total }} 次；已记录陪伴情况 {{ report.recorded }} 次，未记录 {{ report.counts.unrecorded }} 次，不适用 {{ report.counts.excluded }} 次。</p>
   <div class="support-counts"><div v-for="key in (['independent','reminded','together'] as const)" :key="key"><strong>{{ report.counts[key] }}</strong><span>{{ supportLabels[key] }}</span></div></div>
   <p class="small muted">按实际完成日期统计，只统计完整完成的任务。不比较分数，也不根据缺失记录推测进步。</p>
  </section>
  <section class="panel">
   <h2 ref="supportBox">{{pendingOnly?'今日待补充':'行动与陪伴详情'}}</h2><button v-if="pendingOnly" class="quiet" @click="pendingOnly=false">返回所选区间</button>
   <details><summary>可跳过或修改，不影响奖励 · 查看说明</summary>
   <p class="small muted">自己完成：无需提醒，自己开始并完成。提醒后完成：提醒开始后，主要由孩子完成。一起完成：过程中有较多陪伴或帮助。亲子活动可选“不适用”。</p></details>
   <article v-for="task in visible.slice(0,limit)" :key="task.id" class="support-record">
    <h3>{{ task.name }}</h3><p class="small muted">{{ day(task.resultAt) }} · {{ task.status === 'done' ? '完整完成' : '做了一部分（不计入上方统计）' }}</p>
    <small v-if="task.mood">{{({happy:'😄 开心',calm:'😊 很放松',tired:'😮‍💨 有点累',sad:'😢 难过'} as Record<string,string>)[task.mood]}}</small><p v-if="task.note" class="criteria" style="overflow-wrap:anywhere;white-space:pre-wrap">{{task.note}}</p>
    <div class="support-options" :aria-label="task.name+'的陪伴情况'"><button v-for="(label, value) in supportLabels" :key="value" :class="(task.support ?? 'unrecorded') === value ? 'primary' : 'secondary'" :aria-pressed="(task.support ?? 'unrecorded') === value" :disabled="busy || task.status === 'partial' && ['independent','reminded'].includes(value)" @click="record(task,value)">{{ label }}</button></div>
   </article>
   <button class="secondary" v-if="visible.length>limit" @click="limit+=20">加载更多</button>
   <p v-if="!visible.length" class="muted">{{pendingOnly?'今天的陪伴记录都已补充。':'所选区间暂无完成记录。'}}</p>
  </section>
 </main>
</template>
<style>
.parent-links,.support-options{display:flex;flex-wrap:wrap;gap:10px}.parent-links{margin-bottom:24px}.parent-links a{text-decoration:none;display:inline-block;padding:12px 18px;border-radius:14px}.support-summary{margin-top:24px}.support-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.support-counts>div{display:grid;gap:6px;text-align:center;padding:14px;background:#f1f5ec;border-radius:14px}.support-counts strong{font-size:30px}.support-record{padding:18px 0;border-top:1px solid #dde5d8}.support-record h3{margin:0;overflow-wrap:anywhere}.support-options button{min-height:44px}.parent-dashboard .section-heading{flex-wrap:wrap;gap:12px}@media(max-width:650px){.support-counts{gap:6px}.support-counts>div{padding:12px 4px}.support-counts span{font-size:13px}.parent-dashboard .date-controls{flex-wrap:wrap}.parent-links a{flex:1 1 150px;text-align:center}}
.queue{display:grid;gap:8px;margin:14px 0}.queue a{padding:12px;text-decoration:none;text-align:center}
.parent-links{margin-top:14px}
@media(max-width:600px){.parent-dashboard .support-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.support-options button{padding:6px;font-size:14px;white-space:normal}.support-record{padding:10px 0}.support-record p{margin:5px 0}}
</style>
