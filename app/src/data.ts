import { requireParent, lockParent } from './parent-session';
import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import { addDays, effectiveSchedule, dateSchema, goalSchema, planSchema, awardSchema, journeySchema, bindingSchema, settlementSchema, type Goal, type Plan, type Award, type Journey, type Binding, type Settlement } from './progression-model';
import { prizeSchema,redemptionSchema,rewardImageSchema,validateImage,type Prize,type Redemption,type RewardImage } from './reward-model';
import { installWriteGuard,DATA_VERSION,type RuntimeControl } from './runtime-control';
export const categories=['习惯','兴趣','学习','成长'] as const;
export const companions=[['tuantuan','团团','红熊猫'],['taotao','桃桃','粉色小狐狸'],['guoguo','果果','花栗鼠'],['zhizhi','智智','猫头鹰'],['zhuangzhuang','壮壮','棕熊'],['tiaotiao','跳跳','垂耳兔']];
export const companionImage=(id:string,stage=1)=>stage>1?`./assets/${id}-s${stage}.webp`:`./assets/0${companions.findIndex(c=>c[0]===id)+1}-${id}.webp`;
export const day=(at=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
export const taskSchema=z.object({id:z.string(),name:z.string().trim().min(1).max(40),category:z.enum(categories),date:dateSchema,criteria:z.string().trim().min(1).max(200),minutes:z.number().int().min(1).max(60),stars:z.number().int().min(0).max(99),locked:z.number().int().min(0).max(99).optional(),status:z.enum(['todo','started','done','partial','paused','ended']),createdAt:z.number(),resultAt:z.number().optional(),note:z.string().max(500).optional(),mood:z.string().optional(),timed:z.boolean().optional(),exploration:z.boolean().optional(),flexible:z.boolean().optional(),planId:z.string().optional(),occurrenceDate:dateSchema.optional(),planVersion:z.number().int().optional(),rewardOverride:z.boolean().optional(),pauseSource:z.enum(['plan','user']).optional(),scheduleExcluded:z.boolean().optional(),support:z.enum(['unrecorded','independent','reminded','together','excluded']).optional(),supportUpdatedAt:z.number().int().nonnegative().optional()});
export type Task=z.infer<typeof taskSchema>;
const profileSchema=z.object({id:z.literal('student'),nickname:z.string().trim().min(1).max(20),grade:z.enum(['一年级','二年级','三年级']),companion:z.enum(['tuantuan','taotao','guoguo','zhizhi','zhuangzhuang','tiaotiao']),reduceMotion:z.boolean(),childPoster:z.boolean().optional(),posterNickname:z.boolean().optional(),posterTags:z.boolean().optional(),parentPin:z.object({salt:z.string().regex(/^[a-f0-9]{32}$/),hash:z.string().regex(/^[a-f0-9]{64}$/)}).optional(),parentFailures:z.number().int().min(0).max(4).optional(),parentRetryAt:z.number().int().nonnegative().optional()});
export type Profile=z.infer<typeof profileSchema>;
const sessionSchema=z.object({id:z.string(),taskId:z.string(),status:z.enum(['running','paused','ended']),mode:z.enum(['countdown','up']),targetMs:z.number().nonnegative(),effectiveMs:z.number().nonnegative(),owner:z.string(),generation:z.number().int(),updatedAt:z.number(),endedAt:z.number().optional(),reason:z.string()});
export type Session=z.infer<typeof sessionSchema>;
const segmentSchema=z.object({id:z.string(),sessionId:z.string(),date:z.string(),ms:z.number().nonnegative()});
type Segment=z.infer<typeof segmentSchema>;
const legacyLedgerSchema=z.object({key:z.string(),taskId:z.string(),delta:z.number().int().min(0).max(99),at:z.number()});
const ledgerSchema=z.object({key:z.string(),taskId:z.string().optional(),redemptionId:z.string().optional(),delta:z.number().int().min(-9999).max(9999),at:z.number().int().nonnegative()});
export type Ledger=z.infer<typeof ledgerSchema>;
const orderSchema=z.object({date:z.string(),ids:z.array(z.string()),revision:z.number().int()});
type Order=z.infer<typeof orderSchema>;
export class ForestDB extends Dexie {
 profiles!:Table<Profile,string>;tasks!:Table<Task,string>;sessions!:Table<Session,string>;segments!:Table<Segment,string>;ledger!:Table<Ledger,string>;orders!:Table<Order,string>;
 goals!:Table<Goal,string>;plans!:Table<Plan,string>;awards!:Table<Award,string>;journeys!:Table<Journey,string>;bindings!:Table<Binding,string>;settlements!:Table<Settlement,string>;
 prizes!:Table<Prize,string>;redemptions!:Table<Redemption,string>;rewardImages!:Table<RewardImage,string>;runtimeControl!:Table<RuntimeControl,string>;
 readonly runtimeState={epoch:0};
 private authorized=new WeakSet<IDBTransaction>();
 allowMaintenanceTransaction(){if(!Dexie.currentTransaction)throw Error('缺少维护事务');this.authorized.add(Dexie.currentTransaction.idbtrans);}
 constructor(name='growbuddy'){
  super(name);this.version(1).stores({profiles:'id',tasks:'id,date,status',sessions:'id,status,taskId',segments:'id,sessionId,date',ledger:'key,taskId',orders:'date'});
  this.version(2).stores({tasks:'id,date,status,planId,&[planId+occurrenceDate]',goals:'id,status',plans:'id,goalId,status',awards:'id,&[sourceType+sourceId]',journeys:'id,companionId',bindings:'date',settlements:'date'});
  this.version(3).stores({prizes:'id',redemptions:'id,&requestId,prizeId,status,redeemedAt',rewardImages:'id',runtimeControl:'id',ledger:'key,taskId,redemptionId'});
  this.version(4).stores({}).upgrade(async tx=>{await tx.table('runtimeControl').update('main',{schemaVersion:4});});
  this.version(5).stores({tasks:'id,date,status,planId,resultAt,&[planId+occurrenceDate]',sessions:'id,status,taskId,endedAt'});
  installWriteGuard(this,this.runtimeState,this.authorized);
  this.on('ready',async()=>{await this.transaction('rw',this.runtimeControl,async()=>{let control=await this.runtimeControl.get('main');if(!control){control={id:'main',schemaVersion:DATA_VERSION,epoch:this.runtimeState.epoch};await this.runtimeControl.put(control);}this.runtimeState.epoch=control.epoch;});});
 }
}
export const db=new ForestDB();
import { uid } from './id';
export { uid } from './id';
export async function saveTask(input:Task){requireParent();const task=taskSchema.parse(input);await db.transaction('rw',db.tasks,async()=>{const old=await db.tasks.get(task.id);if(old&&['done','partial','ended'].includes(old.status))throw Error('这项任务已经记录结果。');if(old?.exploration)throw Error("请在计划中编辑探索");if(old?.locked!==undefined)task.timed=old.timed;if(old?.flexible&&task.date!==old.date)throw Error('弹性安排由孩子当天选择');if(old){task.flexible=old.flexible;task.status=old.status;task.planId=old.planId;task.occurrenceDate=old.occurrenceDate;task.pauseSource=old.pauseSource;}if(old?.locked!==undefined)task.locked=old.locked;if(old?.planId&&old.stars!==task.stars)task.rewardOverride=true;await db.tasks.put(task);});}
export function resultsBetween(from:string,to:string){
 const start=Date.parse(from+'T00:00:00+08:00');
 const end=Date.parse(to+'T23:59:59.999+08:00');
 return db.tasks.where('resultAt').between(start,end,true,true).reverse();
}
export function growthCount(tasks:Task[],date:string){
 const completed=tasks.filter(t=>t.status==='done'&&t.resultAt!==undefined&&day(t.resultAt)===date);
 return new Set(completed.map(t=>t.exploration?'plan:'+t.planId:'task:'+t.id)).size;
}

export function explorationInfo(plan:Plan,tasks:Task[],today:string){
 const rule=effectiveSchedule(plan,today);
 const entries=tasks.filter(t=>t.exploration&&t.planId===plan.id);
 const history=entries.filter(t=>t.resultAt!==undefined).sort((a,b)=>b.resultAt!-a.resultAt!);
 const done=history.filter(t=>t.status==='done');
 const dates=new Set(done.map(t=>day(t.resultAt)));
 const open=entries.find(t=>t.status==='started');
 const expired=today>rule.endDate;
 const fulfilled=rule.repeatable===false&&done.length>0;
 const available=rule.frequency==='explore'&&plan.status==='active'&&today>=rule.startDate&&!expired&&!fulfilled;
 return {rule,history,open,expired,fulfilled,available,count:done.length,days:dates.size,paid:dates.has(today),
  total:done.reduce((n,t)=>n+(t.locked??t.stars),0),latest:done[0]?.resultAt};
}

// Exploration records have their own IDs. Omit occurrenceDate to keep the unique
// scheduled-task index intact while allowing several discoveries on one day.
export function explorationDraft(info:ReturnType<typeof explorationInfo>,today:string):Task{
 const {rule,open}=info;
 return open??{id:uid(),name:rule.taskName,criteria:rule.criteria,category:rule.category,planId:rule.id,
  planVersion:rule.version,date:today,exploration:true,status:'todo',createdAt:Date.now(),
  minutes:rule.minutes,timed:rule.timed,stars:rule.stars};
}

export async function resolveTask(id:string,draft?:Task){
 const saved=await db.tasks.get(id);
 if(saved)return saved;
 if(!draft?.exploration||draft.id!==id||!draft.planId)throw Error('找不到这项任务');
 const plan=await db.plans.get(draft.planId);
 if(!plan)throw Error('找不到探索计划');
 const today=day(),info=explorationInfo(plan,await db.tasks.where('planId').equals(plan.id).toArray(),today);
 if(!info.available||info.open||draft.planVersion!==info.rule.version||draft.date!==today)throw Error('探索安排已变化，请重新打开');
 const task={...explorationDraft(info,today),id};
 await db.tasks.add(task);
 return task;
}
export function weeklyProgress(plan:Plan,tasks:Task[],today:string){
 const rule=effectiveSchedule(plan,today);
 const monday=addDays(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
 const dates=Array.from({length:7},(_,i)=>addDays(monday,i)).filter(d=>d>=rule.startDate&&d<=rule.endDate);
 const target=Math.min(rule.timesPerWeek??3,dates.length);
 const entries=tasks.filter(t=>t.planId===plan.id);
 const completed=new Set(entries.filter(t=>t.flexible&&t.status==='done'&&t.resultAt!==undefined).map(t=>t.occurrenceDate??t.date).filter(d=>dates.includes(d)));
 const current=entries.find(t=>t.occurrenceDate===today&&!t.scheduleExcluded);
 const credited=entries.some(t=>t.flexible&&t.status==='done'&&day(t.resultAt)===today);
 return {rule,target,count:completed.size,credited,current,active:rule.frequency==='weeklyCount'&&dates.includes(today)&&plan.status==='active'};
}
export async function completeTask(id:string,result:'done'|'partial',note='',mood='',draft?:Task){
 return db.transaction('rw',[db.plans,db.tasks,db.ledger,db.sessions,db.profiles,db.journeys,db.bindings],async()=>{const task=await resolveTask(id,draft);if(['done','partial'].includes(task.status))return;if(!['todo','started'].includes(task.status))throw Error('请先恢复这项安排，再记录结果');
 const active=await db.sessions.where('taskId').equals(id).filter(s=>s.status!=='ended').toArray();if(active.some(s=>s.status==='running'))throw Error('请先暂停专注，再保存结果。');
 const at=Date.now();
 let stars=task.locked??task.stars;
 if(task.exploration){
  const plan=await db.plans.get(task.planId!);
  if(!plan)throw Error('找不到探索计划');
  const info=explorationInfo(plan,await db.tasks.where('planId').equals(plan.id).toArray(),day(at));
  const finishing=task.status==='started'&&info.expired&&plan.status==='active'&&!info.fulfilled;
  if(!info.available&&!finishing)throw Error('探索已结束或暂停，请查看最新安排');
  if(info.paid)stars=0;
 }
 let achieved=false;
 if(task.flexible&&result==='done'){
  const plan=await db.plans.get(task.planId!);
  if(!plan||(task.date!==day(at)&&task.status!=='started'))throw Error('日期已变化，请重新选择今天的安排');
  const related=await db.tasks.where('planId').equals(plan.id).toArray();
  const progress=weeklyProgress(plan,related,task.date);
  if(related.some(t=>t.flexible&&t.status==='done'&&day(t.resultAt)===day(at)))throw Error('今天已完成过这项计划，请明天继续');
  if(!progress.active||progress.count>=progress.target)throw Error('本周安排已变化，请查看最新计划。');
  achieved=progress.count+1===progress.target;
 }
 await db.tasks.update(id,{status:result,locked:stars,resultAt:at,note,mood});
 for(const s of active)await db.sessions.update(s.id,{status:'ended',endedAt:at});
 if(result==='done'){
  await db.ledger.add({key:'task-complete:'+id,taskId:id,delta:stars,at});
  const profile=await db.profiles.get('student');
  if(profile&&!await db.bindings.get(day(at))){
   const history=await db.journeys.where('companionId').equals(profile.companion).toArray();
   let journey=history.find(j=>!j.endedAt)??history.sort((a,b)=>b.startedAt-a.startedAt)[0];
   if(!journey){journey={id:uid(),companionId:profile.companion,stage:1,points:0,total:0,startedAt:at};await db.journeys.add(journey);}
   await db.bindings.add({date:day(at),journeyId:journey.id});
  }
 }
 return achieved;
 });
}
export async function saveOrder(ids:string[],revision:number){requireParent();await db.transaction('rw',db.orders,db.tasks,async()=>{const old=await db.orders.get(day());if((old?.revision??0)!==revision)throw Error('顺序已在另一页修改，请重新调整。');const actual=await db.tasks.where('date').equals(day()).filter(t=>!t.exploration&&['todo','started'].includes(t.status)).primaryKeys();if(ids.length!==actual.length||new Set(ids).size!==ids.length||actual.some(id=>!ids.includes(id)))throw Error('任务清单已变化，请重新调整。');await db.orders.put({date:day(),ids,revision:revision+1});});}
export async function moveToday(id:string){requireParent();await db.transaction('rw',db.tasks,db.sessions,db.plans,db.goals,async()=>{const t=await db.tasks.get(id);if(!t||!['todo','started','paused'].includes(t.status))throw Error('任务已结束');if(t.exploration||t.flexible)throw Error('请在本周自由安排中选择');if(t.planId&&t.status==='paused'){const p=await db.plans.get(t.planId),g=p?await db.goals.get(p.goalId):undefined;if(p?.status!=='active'||g?.status!=='active')throw Error('请先恢复所属目标与计划');}if(await db.sessions.where('taskId').equals(id).filter(s=>s.status==='running').count())throw Error('请先暂停该任务的专注');await db.tasks.update(id,{date:day(),status:t.locked===undefined?'todo':'started',pauseSource:undefined});});}
const progressionBackup={goals:z.array(goalSchema),plans:z.array(planSchema),awards:z.array(awardSchema),journeys:z.array(journeySchema),bindings:z.array(bindingSchema),settlements:z.array(settlementSchema)};
const legacyBackupSchema=z.object({schemaVersion:z.literal(1),appVersion:z.string(),exportedAt:z.number(),profiles:z.array(profileSchema).max(1),tasks:z.array(taskSchema),sessions:z.array(sessionSchema),segments:z.array(segmentSchema),ledger:z.array(legacyLedgerSchema),orders:z.array(orderSchema)});
const version2Backup=legacyBackupSchema.extend({schemaVersion:z.literal(2),...progressionBackup});
const rewardBackup={prizes:z.array(prizeSchema),redemptions:z.array(redemptionSchema),rewardImages:z.array(rewardImageSchema)};
const version3Backup=version2Backup.extend({schemaVersion:z.literal(3),ledger:z.array(ledgerSchema),...rewardBackup});
export const backupSchema=z.union([
 version3Backup.extend({schemaVersion:z.literal(4)}),
 version3Backup.transform(b=>({...b,schemaVersion:4 as const})),
 version2Backup.transform(b=>({...b,schemaVersion:4 as const,prizes:[],redemptions:[],rewardImages:[]})),
 legacyBackupSchema.transform(b=>({...b,schemaVersion:4 as const,goals:[],plans:[],awards:[],journeys:[],bindings:[],settlements:[],prizes:[],redemptions:[],rewardImages:[]}))
]).transform(b=>({...b,ledger:b.ledger.map(l=>ledgerSchema.parse(l))}));
export type Backup=z.infer<typeof backupSchema>;
export function validateBackup(raw:unknown){
 const b=backupSchema.parse(raw);
 for(const [rows,key] of [[b.profiles,'id'],[b.tasks,'id'],[b.sessions,'id'],[b.segments,'id'],[b.ledger,'key'],[b.orders,'date'],[b.goals,'id'],[b.plans,'id'],[b.awards,'id'],[b.journeys,'id'],[b.bindings,'date'],[b.settlements,'date'],[b.prizes,'id'],[b.redemptions,'id'],[b.rewardImages,'id']] as const){const keys=rows.map(r=>(r as unknown as Record<string,unknown>)[key]);if(new Set(keys).size!==keys.length)throw Error('备份中存在重复记录');}
 const ids=new Set(b.tasks.map(t=>t.id)),sessions=new Set(b.sessions.map(s=>s.id)),goals=new Set(b.goals.map(g=>g.id)),plans=new Set(b.plans.map(p=>p.id)),journeys=new Set(b.journeys.map(j=>j.id));
 if(b.sessions.some(s=>!ids.has(s.taskId))||b.ledger.some(l=>l.taskId&&!ids.has(l.taskId))||b.segments.some(s=>!sessions.has(s.sessionId))||b.orders.some(o=>o.ids.some(id=>!ids.has(id)))||b.plans.some(p=>!goals.has(p.goalId))||b.tasks.some(t=>t.planId&&(!plans.has(t.planId)||(!t.exploration&&!t.occurrenceDate&&!(t.flexible&&t.status==='partial'))))||b.bindings.some(x=>!journeys.has(x.journeyId))||b.settlements.some(x=>!journeys.has(x.journeyId)||!b.bindings.some(y=>y.date===x.date&&y.journeyId===x.journeyId)))throw Error('备份中的关联记录不完整');
 const rewarded=new Set<string>();
 for(const t of b.tasks.filter(t=>t.exploration)){
  if(!t.planId||t.occurrenceDate||t.flexible)throw Error('探索记录关联错误');
  if(t.status==='done'&&t.resultAt!==undefined&&(t.locked??t.stars)>0){
   const key=t.planId+':'+day(t.resultAt);
   if(rewarded.has(key))throw Error('同一探索计划当天重复奖励');
   rewarded.add(key);
  }
 }
 const occurrences=b.tasks.filter(t=>t.planId&&t.occurrenceDate&&!t.exploration).map(t=>t.planId+':'+t.occurrenceDate);if(new Set(occurrences).size!==occurrences.length)throw Error('备份中存在重复计划任务');
 if(b.sessions.filter(s=>s.status!=='ended').length>1)throw Error('备份有多个活动计时');
 for(const t of b.tasks){const l=b.ledger.filter(l=>l.taskId===t.id);if(t.status==='done'?(t.resultAt===undefined||l.length!==1||l[0].at!==t.resultAt||l[0].delta!==(t.locked??t.stars)||l[0].key!=='task-complete:'+t.id):l.length>0)throw Error('任务与星星流水不一致');}
 for(const a of b.awards){const source=a.sourceType==='goal'?b.goals.find(g=>g.id===a.sourceId):a.sourceType==='plan'?b.plans.find(p=>p.id===a.sourceId):b.journeys.find(j=>j.id===a.sourceId);if(!source||a.id!==a.sourceType+':'+a.sourceId||('status' in source?(source.status!=='done'||source.completedAt!==a.at||source.assetId!==a.assetId):(!source.endedAt||source.endedAt!==a.at||a.assetId!=='star-'+source.companionId)))throw Error('收藏与来源记录不一致');}
 for(const g of b.goals)if(g.status==='done'&&!b.awards.some(a=>a.id==='goal:'+g.id))throw Error('已达成目标缺少成就');
 for(const p of b.plans)if(p.status==='done'&&!b.awards.some(a=>a.id==='plan:'+p.id))throw Error('已完成计划缺少勋章');
 for(const j of b.journeys)if(j.endedAt&&!b.awards.some(a=>a.id==='journey:'+j.id))throw Error('已结束旅程缺少成长之星');
 for(const j of b.journeys){let accumulated=0;for(const s of b.settlements.filter(s=>s.journeyId===j.id).sort((a,b)=>a.date.localeCompare(b.date))){const count=growthCount(b.tasks,s.date);const expected=count>=4&&accumulated<60?1:0;if(s.count!==count||s.delta!==expected)throw Error('开心日与任务记录不一致');accumulated+=expected;}}
 for(const j of b.journeys){if(b.journeys.filter(other=>other.companionId===j.companionId&&!other.endedAt).length>1)throw Error('同一伙伴有多个未结束旅程');const total=b.settlements.filter(s=>s.journeyId===j.id).reduce((n,s)=>n+s.delta,0);if(total!==j.total||j.stage!==(total<10?1:total<30?2:3)||j.points!==(total<10?total:total<30?total-10:total-30)||Boolean(j.endedAt)!==(total===60))throw Error('旅程与开心日结算不一致');}
 const prizeIds=new Set(b.prizes.map(p=>p.id)),imageIds=new Set(b.rewardImages.map(i=>i.id)),orderIds=new Set(b.redemptions.map(o=>o.id));
 for(const image of b.rewardImages)validateImage(image);
 if(new Set(b.redemptions.map(o=>o.requestId)).size!==b.redemptions.length)throw Error('备份包含重复兑换请求');
 if(b.prizes.some(p=>p.imageId&&!imageIds.has(p.imageId))||b.redemptions.some(o=>!prizeIds.has(o.prizeId)||(o.imageIdSnapshot&&!imageIds.has(o.imageIdSnapshot))))throw Error('礼品或订单图片引用缺失');
 for(const l of b.ledger){if(l.taskId){if(l.redemptionId||l.key!=='task-complete:'+l.taskId)throw Error('奖励流水来源无效');}else if(!l.redemptionId||!orderIds.has(l.redemptionId)||!['redeem:'+l.redemptionId,'refund:'+l.redemptionId].includes(l.key))throw Error('奖励流水来源无效');}
 for(const o of b.redemptions){
  if(o.status==='requested'&&(o.approvedAt!==undefined||o.fulfillmentNote!==undefined))throw Error('未确认申请不能包含兑现约定');
  if(o.approvedAt!==undefined&&(o.approvedAt<o.redeemedAt||!o.fulfillmentNote?.trim()||o.status==='claimed'&&o.claimedAt!<o.approvedAt||o.status==='cancelled'&&o.cancelledAt!<o.approvedAt))throw Error('家长确认记录不一致');
  if(o.fulfillmentNote!==undefined&&o.approvedAt===undefined)throw Error('兑现约定缺少确认时间');
  const debit=b.ledger.filter(l=>l.key==='redeem:'+o.id),refund=b.ledger.filter(l=>l.key==='refund:'+o.id);
  if(debit.length!==1||debit[0].delta!==-o.costSnapshot||debit[0].at!==o.redeemedAt)throw Error('兑换扣星流水不一致');
  if(o.status==='cancelled'?(refund.length!==1||refund[0].delta!==o.costSnapshot||refund[0].at!==o.cancelledAt||o.cancelledAt===undefined||o.cancelledAt<o.redeemedAt||o.claimedAt!==undefined):refund.length>0||o.cancelledAt!==undefined)throw Error('兑换退款状态不一致');
  if(o.status==='claimed'?(o.claimedAt===undefined||o.claimedAt<o.redeemedAt):o.claimedAt!==undefined)throw Error('兑换领取状态不一致');
 }
 if(b.ledger.reduce((n,l)=>n+l.delta,0)<0)throw Error('备份的星星余额不能为负');
 return b;
}
export async function exportBackup(){if(await db.profiles.count())requireParent();return db.transaction('r',db.tables,async()=>({schemaVersion:4 as const,appVersion:'0.7.0',exportedAt:Date.now(),profiles:await db.profiles.toArray(),tasks:await db.tasks.toArray(),sessions:await db.sessions.toArray(),segments:await db.segments.toArray(),ledger:await db.ledger.toArray(),orders:await db.orders.toArray(),goals:await db.goals.toArray(),plans:await db.plans.toArray(),awards:await db.awards.toArray(),journeys:await db.journeys.toArray(),bindings:await db.bindings.toArray(),settlements:await db.settlements.toArray(),prizes:await db.prizes.toArray(),redemptions:await db.redemptions.toArray(),rewardImages:await db.rewardImages.toArray()}));}

export async function beginMaintenance(reason:string){const token=uid();await db.transaction('rw',db.runtimeControl,db.sessions,async()=>{const control=await db.runtimeControl.get('main')??{id:'main' as const,schemaVersion:DATA_VERSION,epoch:db.runtimeState.epoch};if(control.epoch!==db.runtimeState.epoch)throw Error('档案已更新，请先刷新');if(control.maintenance&&control.maintenance.until>Date.now())throw Error('另一个页面正在维护记录，请稍后');if(await db.sessions.where('status').equals('running').count())throw Error('请先在所有页面暂停专注');await db.runtimeControl.put({...control,maintenance:{token,reason,until:Date.now()+30000}});});return token;}
export async function endMaintenance(token:string){await db.transaction('rw',db.runtimeControl,async()=>{const current=await db.runtimeControl.get('main');if(current?.maintenance?.token===token)await db.runtimeControl.put({...current,maintenance:undefined});});}
export async function restoreBackup(raw:unknown){
 if(await db.profiles.count())requireParent();
 const b=validateBackup(raw);
 if(typeof createImageBitmap==='function'){for(const image of b.rewardImages){const bytes=Uint8Array.from(atob(image.base64),c=>c.charCodeAt(0));let decoded:ImageBitmap;try{decoded=await createImageBitmap(new Blob([bytes],{type:image.mimeType}));}catch{throw Error('备份中的礼品图片无法解码');}const tooLarge=Math.max(decoded.width,decoded.height)>800;decoded.close();if(tooLarge)throw Error('备份中的礼品图片尺寸超过800像素');}}
 const token=await beginMaintenance('恢复备份');
 try{const epoch=await db.transaction('rw',db.tables,async()=>{
  if(await db.profiles.count())requireParent();
  const control=await db.runtimeControl.get('main');if(control?.maintenance?.token!==token||control.maintenance.until<Date.now())throw Error('维护状态已变化，请重试');db.allowMaintenanceTransaction();
  for(const table of db.tables)if(table.name!=='runtimeControl')await table.clear();
  await db.profiles.bulkAdd(b.profiles);await db.tasks.bulkAdd(b.tasks);await db.sessions.bulkAdd(b.sessions.map(s=>({...s,status:s.status==='running'?'paused':s.status,owner:'',generation:s.generation+1,reason:'从备份恢复，请手动继续'})));await db.segments.bulkAdd(b.segments);await db.ledger.bulkAdd(b.ledger);await db.orders.bulkAdd(b.orders);await db.goals.bulkAdd(b.goals);await db.plans.bulkAdd(b.plans);await db.awards.bulkAdd(b.awards);await db.journeys.bulkAdd(b.journeys);await db.bindings.bulkAdd(b.bindings);await db.settlements.bulkAdd(b.settlements);await db.prizes.bulkAdd(b.prizes);await db.redemptions.bulkAdd(b.redemptions);await db.rewardImages.bulkAdd(b.rewardImages);
  await db.runtimeControl.put({...control,epoch:control.epoch+1,maintenance:undefined});return control.epoch+1;
 });db.runtimeState.epoch=epoch;lockParent();}finally{await endMaintenance(token);}
}
