import {achievements,medals,achievementIds,medalIds} from '../award-catalog'
import {categories,day,type Task} from '../data'
import type {Award} from '../progression-model'

export const defaults={buddy:true,completed:true,time:true,stars:true,honors:true,activities:false,nickname:false,quote:''}
export type Options=typeof defaults
export type Period={range:string;from:string;to:string;today:string}
export const quotes=['每一小步，都算数！','今天的我，又进步啦！','慢慢来，我会越来越好！','我喜欢努力的自己！']
type Result=Pick<Task,'resultAt'|'category'|'status'|'locked'|'stars'|'exploration'>
type Honor=Pick<Award,'sourceType'|'assetId'|'at'>
export function summarize(period:Period,results:Result[],segments:{date:string;ms:number}[],awards:Honor[]){
 const {range,from,to,today}=period
 const within=(d:string)=>d>=from&&d<=to&&d<=today
 const dates=new Map<string,number>(),tags=new Set<string>()
 const mark=(date:string,state:number)=>dates.set(date,Math.max(state,dates.get(date)??0))
 let done=0,partial=0,stars=0,ms=0,explore=0
 for(const r of results){
  if(r.resultAt==null||!['done','partial'].includes(r.status))continue
  const date=day(r.resultAt)
  if(!within(date))continue
  if(r.status==='done'){done++;stars+=r.locked??r.stars;mark(date,3)}
  else {partial++;mark(date,2)}
  if(r.exploration)explore++
  if(categories.includes(r.category))tags.add(r.category)
 }
 for(const s of segments)if(s.ms>0&&within(s.date)){ms+=s.ms;mark(s.date,1)}
 const honors=awards.filter(a=>within(day(a.at))).sort((a,b)=>b.at-a.at)
 const goals=honors.filter(a=>a.sourceType==='goal'),plans=honors.filter(a=>a.sourceType==='plan')
 const journeys=honors.length-goals.length-plans.length
 const badges=[goals,plans].flatMap((items,i)=>{
  const ids=i?medalIds:achievementIds,labels=i?medals:achievements
  return [...new Set(items.map(a=>a.assetId).filter(id=>ids.includes(id)))].slice(0,3)
   .map(id=>({id,title:labels[ids.indexOf(id)],at:items.find(a=>a.assetId===id)!.at}))
 })
 if(range!=='全部')badges.sort((a,b)=>b.at-a.at)
 const first=[...dates.keys(),...honors.map(a=>day(a.at))].sort()[0]
 const start=range==='全部'?first||today:from,end=range==='全部'?today:to
 const format=(date:string)=>date.replaceAll('-','.')
 const label=start===end?format(start):format(start)+' — '+format(end)+(end>today?' · 截至 '+format(today).slice(5):'')
 const minutes=Math.floor(ms/60000)
 const duration=minutes===0?'不足1分钟':minutes<60?minutes+'分钟':Math.floor(minutes/60)+'时'+(minutes%60?minutes%60+'分':'')
 const quote=goals.length?'小目标，真的做到了！':plans.length?'勋章里藏着我的努力。':journeys?'和伙伴一起长大啦！':explore?'好奇心带我去探索！':dates.size>1?'每一次出发，都算数。':partial&&!done?'敢试一试，就是进步！':ms?'专心的时候，我也在长大。':'我迈出了成长的一步！'
 return {range,start,end,today,label,dates,days:dates.size,done,partial,stars,ms,minutes,duration,explore,goals:goals.length,plans:plans.length,journeys,badges,tags:[...tags],empty:!first,quote}
}
export type Summary=ReturnType<typeof summarize>
export function calendar(d:Summary){
 const start=Date.parse(d.start+'T00:00:00Z')
 const count=d.range==='周'?7:new Date(Date.UTC(+d.start.slice(0,4),+d.start.slice(5,7),0)).getUTCDate()
 const shift=(new Date(start).getUTCDay()+6)%7
 return Array.from({length:count},(_,i)=>{
  const date=new Date(start+i*86400000).toISOString().slice(0,10)
  return {day:i+1,col:(shift+i)%7,row:Math.floor((shift+i)/7),state:date>d.today?-1:d.dates.get(date)??0}
 })
}
export function metrics(d:Summary,o:Options){
 const values:string[][]=[]
 if(d.range!=='天'&&o.completed&&(d.done||d.partial))values.push(d.done?[String(d.done),'完成任务']:[String(d.partial),'认真尝试'])
 if(o.time&&d.ms)values.push(d.minutes<60?[String(d.minutes||'<1'),'专注分钟']:[d.duration,'累计专注'])
 if(o.stars&&d.stars)values.push([String(d.stars),'获得星星'])
 if(d.explore&&o.completed)values.push([String(d.explore),'探索次数'])
 return values
}
