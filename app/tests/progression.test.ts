import 'fake-indexeddb/auto';
import { unlockParentSession } from '../src/parent-session';
import { beforeEach,afterEach,describe,it,expect,vi } from 'vitest';
import { weeklyProgress,db,ForestDB,saveTask,completeTask,moveToday,exportBackup,restoreBackup,validateBackup,day,uid,type Task } from '../src/data';
import { chooseWeekly,saveGoal,savePlan,generateTasks,setPlanPaused,setGoalPaused,setTaskPaused,completePlan,completeGoal,selectCompanion,settleDays,useTemplate,addDays,templates } from '../src/progression';
import { type Goal,type Plan } from '../src/progression-model';
import { startWeek } from '../src/progression';
import Dexie from 'dexie';

import {explorationDraft,explorationInfo,growthCount} from '../src/data';
import {startFocus,finishFocus} from '../src/focus';

async function explore(repeatable=true,timed=false){
 const p:Plan={...plan(),frequency:'explore',repeatable,timed};
 await db.goals.add(goal());await savePlan(p,0,day());
 expect(await db.tasks.count()).toBe(0);
 const info=async()=>explorationInfo((await db.plans.get('p'))!,await db.tasks.toArray(),day());
 const draft=async()=>explorationDraft(await info(),day());
 return {info,draft};
}
const record=(t:Task,result:'done'|'partial'='done')=>completeTask(t.id,result,'发现','happy',t);
it('自由探索允许多次，跨日重置奖励，恢复后同日不重复发星',async()=>{
 const now=Date.now(),clock=vi.spyOn(Date,'now').mockReturnValue(now);
 const {info,draft}=await explore();
 const a=await draft(),b=await draft();
 await expect(startFocus(a.id,'up',a)).rejects.toThrow('无需专注');
 expect(await db.tasks.count()).toBe(0);
 await Promise.all([record(a),record(b),record(a)]);
 expect(await info()).toMatchObject({count:2,days:1,total:3,paid:true});
 expect(growthCount(await db.tasks.toArray(),day())).toBe(1);
 await restoreBackup(validateBackup(await exportBackup()));
 await record(await draft());
 expect((await info()).total).toBe(3);
 clock.mockReturnValue(now+86400000);
 await record(await draft());
 expect(await info()).toMatchObject({count:4,days:2,total:6});
});
it('仅一次探索允许部分记录，完整完成后停止展示',async()=>{
 const {draft,info}=await explore(false);
 await record(await draft(),'partial');
 expect(await info()).toMatchObject({count:0,available:true,total:0});
 const a=await draft(),b=await draft();
 await record(a);await expect(record(b)).rejects.toThrow();
 expect(await info()).toMatchObject({available:false,count:1});
});
it('计时探索可继续，暂停、到期后禁止记录，延长后保留历史',async()=>{
 const now=Date.now(),clock=vi.spyOn(Date,'now').mockReturnValue(now);
 const {draft,info}=await explore(true,true);
 const a=await draft();await startFocus(a.id,'up',a);await finishFocus();
 expect((await draft()).id).toBe(a.id);await record(a);
 await setGoalPaused('g',true);expect((await info()).available).toBe(false);
 await setGoalPaused('g',false);
 clock.mockReturnValue(now+11*86400000);
 expect((await info()).available).toBe(false);await expect(record(await draft())).rejects.toThrow();
 const p=(await db.plans.get('p'))!;
 unlockParentSession();await savePlan({...p,endDate:addDays(day(),1)},p.version,day());
 expect(await info()).toMatchObject({available:true,count:1});
});
it('无需专注的固定任务直接完成，老计划默认可计时',async()=>{
 await db.goals.add(goal());await savePlan({...plan(),timed:false},0,day());
 const t=(await db.tasks.toArray())[0]!;
 expect(t.timed).toBe(false);await expect(startFocus(t.id,'up')).rejects.toThrow('无需专注');
 await completeTask(t.id,'done');expect(await db.sessions.count()).toBe(0);
 expect((await db.ledger.toArray())[0]!.delta).toBe(3);
});

it('部分尝试与完成记录并存，重试当天只发一次星，恢复后仍受限',async()=>{
 await db.goals.add(goal());await savePlan({...plan(),frequency:'weeklyCount'},0,day());
 const id=await chooseWeekly('p');await completeTask(id!,'partial','先记住这一段');
 const next=await chooseWeekly('p');expect(next).not.toBe(id);
 await Promise.all([completeTask(next!,'done'),completeTask(next!,'done')]);
 await restoreBackup(validateBackup(await exportBackup()));
 expect((await db.tasks.get(id!))?.note).toBe('先记住这一段');
 expect(await db.ledger.count()).toBe(1);await expect(chooseWeekly('p')).rejects.toThrow();
});
it('到期前启动的探索可跨日完成，不能再开一段专注',async()=>{
 const now=Date.now(),clock=vi.spyOn(Date,'now').mockReturnValue(now);
 const {draft}=await explore(true,true);
 const a=await draft();await startFocus(a.id,'up',a);await finishFocus();
 clock.mockReturnValue(now+11*86400000);
 await expect(startFocus(a.id,'up',a)).rejects.toThrow();
 await record(a);expect((await db.tasks.get(a.id))?.status).toBe('done');
 expect(await db.sessions.count()).toBe(1);
});
it('跨周收尾保留原周次数，当天不能再领一次',async()=>{
 const clock=vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-13T20:00:00+08:00'));
 unlockParentSession();await db.goals.add(goal());const p:Plan={...plan(),frequency:'weeklyCount'};
 await savePlan(p,0,day());const id=(await chooseWeekly('p'))!;
 await startFocus(id,'up');await finishFocus();
 clock.mockReturnValue(Date.parse('2026-12-14T10:00:00+08:00'));
 await expect(chooseWeekly('p')).rejects.toThrow('上次');
 await completeTask(id,'done');await expect(chooseWeekly('p')).rejects.toThrow('今天');
 expect(weeklyProgress(p,await db.tasks.toArray(),day()).count).toBe(0);
 expect(weeklyProgress(p,await db.tasks.toArray(),p.startDate).count).toBe(1);
});
it('新增图案授予和备份恢复，旧图案保持原编号',async()=>{
 const {achievementIds,medalIds,achievements,medals}=await import('../src/award-catalog');
 for(const theme of '乒乓球 羽毛球 篮球 跳绳 跳舞 围棋 引体向上 趣味数学 朗读 整理收纳 书法 少儿编程 科学实验'.split(' ')){
  expect(achievements.filter(n=>n===theme)).toHaveLength(1);
  expect(medals.filter(n=>n===theme)).toHaveLength(1);
 }
 expect(medalIds[medals.indexOf('跳绳')]).toBe('M05');
 expect(achievementIds[achievements.indexOf('整理收纳')]).toBe('A03');
 for(let i=20;i<30;i++){
  const id='goal'+i,pid='plan'+i;
  await saveGoal({...goal(id),assetId:achievementIds[i]!});
  await savePlan({...plan(pid,id),assetId:medalIds[i]??'M05',frequency:'once'},0,day());
  await completePlan(pid,1,true);
  await completeGoal(id,1);
 }
 await restoreBackup(validateBackup(await exportBackup()));
 expect((await db.awards.toArray()).map(a=>a.assetId)).toEqual(expect.arrayContaining([...achievementIds.slice(20),...medalIds.slice(20)]));
});
const goal=(id='g'):Goal=>({id,name:'读懂故事',category:'学习',criteria:'分享故事情节',description:'',assetId:'A11',status:'active',version:1,createdAt:Date.now()});
const plan=(id='p',goalId='g'):Plan=>({id,goalId,name:'每日阅读',taskName:'阅读一段',category:'学习',criteria:'说说喜欢的情节',frequency:'daily',weekdays:[],startDate:day(),endDate:addDays(day(),10),minutes:15,stars:3,assetId:'M11',status:'active',version:1,createdAt:Date.now()});
const task=(id:string):Task=>({id,name:'小事',category:'习惯',criteria:'完成小事',date:day(),stars:0,minutes:5,status:'todo',createdAt:Date.now()});
beforeEach(async()=>{unlockParentSession();for(const t of db.tables)await t.clear();});
afterEach(()=>vi.restoreAllMocks());
it('每周自由选，首尾周缩短、重复提交只发一次星，跨周重新计算',async()=>{
 const clock=vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-13T12:00:00+08:00'));
 const p:Plan={...plan(),frequency:'weeklyCount',timesPerWeek:3,endDate:'2026-12-15'};
 await db.goals.add(goal());await savePlan(p,0,day());
 expect(await db.tasks.count()).toBe(0);
 expect(weeklyProgress(p,[],day()).target).toBe(1);
 await chooseWeekly('p');await chooseWeekly('p',true);
 expect(await db.tasks.count()).toBe(0);
 const [id,duplicate]=await Promise.all([chooseWeekly('p'),chooseWeekly('p')]);
 expect(id).toBe(duplicate);
 await Promise.all([completeTask(id!,'done'),completeTask(id!,'done')]);
 expect((await db.ledger.toArray()).map(l=>l.delta)).toEqual([3]);
 await expect(chooseWeekly('p')).rejects.toThrow();
 clock.mockReturnValue(Date.parse('2026-12-13T16:00:00Z'));
 expect(weeklyProgress(p,await db.tasks.toArray(),day())).toMatchObject({count:0,target:2});
 await completeTask((await chooseWeekly('p'))!,'partial');
 expect(weeklyProgress(p,await db.tasks.toArray(),day()).count).toBe(0);
 expect(await db.ledger.count()).toBe(1);
 const backup=validateBackup(await exportBackup());
 expect(backup.tasks.filter(t=>t.flexible)).toHaveLength(2);
 await restoreBackup(backup);
 expect((await db.plans.get('p'))?.scheduleHistory?.[0]?.timesPerWeek).toBe(3);
});
it('首次组合方案原子生成并拒绝重复安排',async()=>{
 await startWeek(['bag-v1','reading-v1']);
 await expect(startWeek(['bag-v1'])).rejects.toThrow('已有安排');
 expect(await db.tasks.count()).toBe(14);
});
it('恢复每日计划时恢复排除项且不重复',async()=>{
 await seed();
 const tomorrow=addDays(day(),1);
 await savePlan({...plan(),frequency:'once'},1,tomorrow);
 await savePlan(plan(),2,tomorrow);
 await generateTasks();
 expect(await db.tasks.where('status').equals('todo').count()).toBe(7);
});
async function seed(){await saveGoal(goal());await savePlan(plan());}
describe('计划生成与更新',()=>{
 it('使用新建表单的初始版本0保存，数据库统一写入版本1',async()=>{await saveGoal({...goal(),version:0},0);await savePlan({...plan(),version:0},0);expect((await db.goals.get('g'))?.version).toBe(1);expect((await db.plans.get('p'))?.version).toBe(1);expect(await db.tasks.count()).toBe(7);});
 it('未来生效的频率修改不能提前生成今天任务，后续补齐仍遵守原规则',async()=>{await saveGoal(goal());const weekday=new Date(day()+'T00:00:00Z').getUTCDay();await savePlan({...plan(),frequency:'weekly',weekdays:[(weekday+1)%7]});expect(await db.tasks.where('date').equals(day()).count()).toBe(0);await savePlan({...plan(),frequency:'daily'},1,addDays(day(),1));await generateTasks();expect(await db.tasks.where('date').equals(day()).count()).toBe(0);expect(await db.tasks.count()).toBe(6);});
 it('模板保存前可修改标准和频率，不覆盖内置模板',async()=>{const original=templates[0].name;await useTemplate('reading-v1',day(),addDays(day(),6),0,{name:'我选的书',goalCriteria:'讲出故事',taskName:'读两页',criteria:'能说出主角',minutes:10,frequency:'once',weekdays:[]});expect((await db.goals.toArray())[0].name).toBe('我选的书');expect((await db.tasks.toArray())[0].criteria).toBe('能说出主角');expect(await db.tasks.count()).toBe(1);expect(templates[0].name).toBe(original);});
 it('模板一次事务创建目标计划和7天任务，重复补齐不增发',async()=>{expect(await useTemplate('reading-v1',day(),addDays(day(),10),3)).toBe(7);expect(await generateTasks()).toBe(0);expect(await db.goals.count()).toBe(1);expect(await db.plans.count()).toBe(1);expect(await db.tasks.count()).toBe(7);});
 it('按每日/每周/单次生成，未来窗口之外不会预先发任务',async()=>{await saveGoal(goal());await savePlan({...plan(),frequency:'once'});expect(await db.tasks.count()).toBe(1);await savePlan({...plan('weekly'),frequency:'weekly',weekdays:[1,3]});expect(await db.tasks.where('planId').equals('weekly').count()).toBe(2);await savePlan({...plan('future'),startDate:addDays(day(),20),endDate:addDays(day(),30)});expect(await db.tasks.where('planId').equals('future').count()).toBe(0);});
 it('未来任务改期沿用ID和发生日，不重新生成；滚动不补过去',async()=>{await seed();const next=(await db.tasks.where('date').equals(addDays(day(),1)).first())!;await moveToday(next.id);await generateTasks();expect(await db.tasks.count()).toBe(7);expect((await db.tasks.get(next.id))?.occurrenceDate).toBe(next.occurrenceDate);await generateTasks(addDays(day(),20));expect(await db.tasks.count()).toBe(7);});
 it('计划改星只更新生效后的未开始任务，单项覆盖与锁定不变',async()=>{await seed();const tasks=await db.tasks.orderBy('date').toArray();await saveTask({...tasks[1],stars:5});await db.tasks.update(tasks[2].id,{status:'started',locked:3});await savePlan({...plan(),stars:8},1,addDays(day(),1));expect((await db.tasks.get(tasks[0].id))?.stars).toBe(3);expect((await db.tasks.get(tasks[1].id))?.stars).toBe(5);expect((await db.tasks.get(tasks[2].id))?.stars).toBe(3);expect((await db.tasks.get(tasks[3].id))?.stars).toBe(8);});
 it('暂停恢复不会恢复学生自行暂停的任务和独立暂停计划',async()=>{await seed();const t=(await db.tasks.toArray())[0];await setTaskPaused(t.id,true);await setPlanPaused('p',true);expect(await generateTasks()).toBe(0);await setPlanPaused('p',false);expect((await db.tasks.get(t.id))?.status).toBe('paused');await setPlanPaused('p',true);await setGoalPaused('g',true);await setGoalPaused('g',false);expect((await db.plans.get('p'))?.status).toBe('paused');});
 it('每周无星期校验失败，不产生半份计划',async()=>{await saveGoal(goal());await expect(savePlan({...plan(),frequency:'weekly',weekdays:[]})).rejects.toThrow();expect(await db.plans.count()).toBe(0);expect(await db.tasks.count()).toBe(0);});
});
describe('回顾与收藏',()=>{
 it('开始过的任务必须处理，确认结束未开始任务后才授勋',async()=>{await seed();const t=(await db.tasks.toArray())[0];await db.tasks.update(t.id,{status:'started',locked:3});await expect(completePlan('p',1,true)).rejects.toThrow('开始过');await completeTask(t.id,'partial');await expect(completePlan('p',1,false)).rejects.toThrow('确认结束');await completePlan('p',1,true);await completePlan('p',1,true);expect(await db.awards.count()).toBe(1);expect(await db.ledger.count()).toBe(0);expect(await generateTasks()).toBe(0);});
 it('目标与计划各自回顾，来源幂等，备份恢复不重发收藏',async()=>{await seed();await expect(completeGoal('g',1)).rejects.toThrow('关联计划');await completePlan('p',1,true);await completeGoal('g',1);await completeGoal('g',1);expect(await db.awards.count()).toBe(2);const b=await exportBackup();await restoreBackup(b);expect(await db.awards.count()).toBe(2);expect(validateBackup(await exportBackup()).goals[0].status).toBe('done');});
});
describe('伙伴成长',()=>{
 it('首次完成锁定当日伙伴，更换不影响日结，零星也计开心日',async()=>{await db.profiles.add({id:'student',nickname:'小禾',grade:'一年级',companion:'tuantuan',reduceMotion:false});for(let n=0;n<4;n++){await saveTask(task('t'+n));await completeTask('t'+n,'done');if(n===0)await selectCompanion('taotao');}await settleDays(addDays(day(),1));await settleDays(addDays(day(),1));expect((await db.journeys.where('companionId').equals('tuantuan').first())?.total).toBe(1);expect((await db.journeys.where('companionId').equals('taotao').first())?.total).toBe(0);expect(await db.settlements.count()).toBe(1);});
 it('三阶段分别10/20/30，60日完成仅一颗成长之星，新旅程保留历史',async()=>{await db.profiles.add({id:'student',nickname:'小禾',grade:'一年级',companion:'tuantuan',reduceMotion:false});let at=Date.parse('2026-01-01T10:00:00+08:00');vi.spyOn(Date,'now').mockImplementation(()=>at);for(let n=0;n<60;n++){at=Date.parse(addDays('2026-01-01',n)+'T10:00:00+08:00');for(let k=0;k<4;k++){await saveTask(task(`${n}-${k}`));await completeTask(`${n}-${k}`,'done');}await settleDays(addDays(day(),1));const j=(await db.journeys.toArray())[0];if(n===9)expect([j.stage,j.points]).toEqual([2,0]);if(n===29)expect([j.stage,j.points]).toEqual([3,0]);}expect((await db.journeys.toArray())[0].total).toBe(60);expect(await db.awards.count()).toBe(1);await settleDays(addDays(day(),1));expect(await db.awards.count()).toBe(1);await selectCompanion('tuantuan');expect(await db.journeys.count()).toBe(1);await selectCompanion('tuantuan',true);expect(await db.journeys.count()).toBe(2);expect(validateBackup(await exportBackup()).journeys.length).toBe(2);});
});
describe('版本兼容',()=>{
 it('0.1备份转入0.2，保留原任务与奖励',async()=>{await saveTask(task('old'));await completeTask('old','done');const b=await exportBackup();const old={schemaVersion:1,appVersion:'0.1.0',exportedAt:b.exportedAt,profiles:b.profiles,tasks:b.tasks,sessions:b.sessions,segments:b.segments,ledger:b.ledger,orders:b.orders};await restoreBackup(old);expect(await db.tasks.count()).toBe(1);expect(await db.ledger.count()).toBe(1);expect(await db.goals.count()).toBe(0);});
 it('旧IndexedDB升级保留数据并增加新表',async()=>{const name='migration-'+uid();const old=new Dexie(name);old.version(1).stores({profiles:'id',tasks:'id,date,status',sessions:'id,status,taskId',segments:'id,sessionId,date',ledger:'key,taskId',orders:'date'});await old.table('tasks').add(task('persist'));old.close();const upgraded=new ForestDB(name);try{expect((await upgraded.tasks.get('persist'))?.name).toBe('小事');expect(await upgraded.goals.count()).toBe(0);}finally{await upgraded.delete();}});
 it('不接受缺少新增表的v2备份与坏引用',async()=>{await seed();const b=await exportBackup();expect(()=>validateBackup({...b,goals:undefined})).toThrow();expect(()=>validateBackup({...b,goals:[]})).toThrow('关联');});
 it('不接受丢失或改错的收藏',async()=>{await seed();await completePlan('p',1,true);const b=await exportBackup();expect(()=>validateBackup({...b,awards:[]})).toThrow('缺少勋章');expect(()=>validateBackup({...b,awards:b.awards.map(a=>({...a,assetId:'M01'}))})).toThrow('来源');});
});
