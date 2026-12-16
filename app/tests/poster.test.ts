import 'fake-indexeddb/auto'
import {expect,it} from 'vitest'
import {summarize,metrics,calendar,defaults} from '../src/poster/model'
const date='2024-02-29',p={range:'天',from:date,to:date,today:date}
const sample={category:'兴趣' as const,status:'done' as const,stars:5,resultAt:Date.parse('2024-02-28T16:00:00Z'),exploration:true,note:'private',name:'private'}
it('按北京时间分别计算跨日专注和结果，探索不重复发星',()=>{
 const s=summarize(p,[sample,{...sample,locked:0},{...sample,resultAt:sample.resultAt-1}],[
  {date:'2024-02-28',ms:300000},{date,ms:60000}
 ],[])
 expect(s).toMatchObject({days:1,stars:5,done:2,explore:2,minutes:1})
 expect(JSON.stringify(s)).not.toContain('private')
})
it('没有完成记录时可凭专注、部分完成或成就生成',()=>{
 expect(summarize(p,[],[],[]).empty).toBe(true)
 const partial=summarize(p,[{...sample,status:'partial'}],[],[])
 expect(partial).toMatchObject({stars:0,days:1,done:0,partial:1,empty:false})
 expect(summarize(p,[],[{date,ms:1000}],[]).duration).toBe('不足1分钟')
 const honors=summarize(p,[],[],['A11','A11','../../private'].map(assetId=>({assetId,sourceType:'goal',at:sample.resultAt})))
 expect(honors.empty).toBe(false)
 expect(honors.badges.map(a=>a.id)).toEqual(['A11'])
})
it('闰月、六行月历和未来日期',()=>{
 expect(calendar(summarize({...p,range:'月',from:'2024-02-01'},[],[],[]))).toHaveLength(29)
 const grid=calendar(summarize({...p,range:'月',from:'2024-09-01',to:'2024-09-30',today:'2024-09-29'},[],[],[]))
 expect(grid.at(-1)).toMatchObject({row:5,col:0,state:-1})
})
it('全部取最早有效日期，隐藏设置不遗留统计值',()=>{
 const s=summarize({...p,range:'全部',from:'0000-01-01',to:'9999-12-31'},[sample],[{date:'2023-12-31',ms:51600000}],[])
 expect(s).toMatchObject({start:'2023-12-31',end:date,days:2,duration:'14时20分'})
 expect(metrics(s,{...defaults,time:false,completed:false,stars:false})).toEqual([])
})
