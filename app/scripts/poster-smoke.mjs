import {chromium,expect} from '@playwright/test'
import sharp from 'sharp'
import fs from 'node:fs/promises'
const base=process.env.GROWBUDDY_TEST_URL||'http://127.0.0.1:4173'
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Local preview only')
const browser=await chromium.launch(process.env.GROWBUDDY_BROWSER?{executablePath:process.env.GROWBUDDY_BROWSER}:{channel:'msedge'})
const context=await browser.newContext({viewport:{width:320,height:568}})
const page=await context.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
const output='test-results/poster'
await fs.mkdir(output,{recursive:true})
page.setDefaultTimeout(8000)
const click=name=>page.getByRole('button',{name,exact:true}).click()
const link=name=>page.getByRole('link',{name,exact:true}).click()
const image=page.locator('.print')
const pin=async()=>{await page.getByLabel('6位数字口令',{exact:true}).fill('246810');await click('进入家长管理')}
try{
 await page.addInitScript(()=>{
  window.words=[]
  const original=CanvasRenderingContext2D.prototype.fillText
  CanvasRenderingContext2D.prototype.fillText=function(...args){window.words.push(String(args[0]));return original.apply(this,args)}
 })
 await page.goto(base+'/#/today')
 await page.getByLabel('怎么称呼你？').fill('小芽隐私')
 await click('一起出发')
 await link('我的成长')
 await page.locator('.poster-entry').click()
 await expect(page.getByText('这段时间还没有成长足迹')).toBeVisible()
 await click('知道了')
 await page.evaluate(async()=>{
  const db=await new Promise(resolve=>{const req=indexedDB.open('growbuddy');req.onsuccess=()=>resolve(req.result)})
  const tx=db.transaction(['tasks','awards','segments'],'readwrite')
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  tx.objectStore('tasks').put({id:'test',status:'done',name:'秘密任务',note:'秘密心情',stars:5,locked:5,date,category:'学习',createdAt:Date.now(),resultAt:Date.now(),minutes:10,criteria:'秘密要求'})
  tx.objectStore('segments').put({id:'a',date,ms:860*60000,sessionId:'s'})
  for(const id of ['A11','M05','M09'])tx.objectStore('awards').put({id,assetId:id,sourceId:id,sourceType:id[0]==='A'?'goal':'plan',at:Date.now(),name:'秘密奖章'})
  await new Promise(resolve=>tx.oncomplete=resolve);db.close()
 })
 await page.reload()
 await expect(page.getByText('秘密任务',{exact:true})).toBeVisible()
 for(const [i,r] of ['天','周','月','全部'].entries()){
  if(i===3)await context.setOffline(true)
  await click(r);await page.locator('.poster-entry').click()
  await expect(image).toBeVisible()
  await expect(page.locator('.poster')).toHaveJSProperty('open',true)
  await page.waitForTimeout(300)
  await page.screenshot({path:output+'/'+i+'-screen.png'})
  const dl=page.waitForEvent('download');await click('保存图片')
  const path=output+'/'+i+'.png';await (await dl).saveAs(path)
  const meta=await sharp(path).metadata()
  expect([meta.width,meta.height,meta.format]).toEqual([1080,1440,'png'])
  await sharp(path).resize(340).png().toFile(output+'/'+i+'-small.png')
  await click('调整内容')
  await expect(page.getByText('显示昵称')).toHaveCount(0)
  await page.getByLabel('专注时长',{exact:true}).uncheck()
  await click('完成');await expect(image).toBeVisible()
  await click('‹ 返回')
 }
 await context.setOffline(false)
 expect(await page.evaluate(()=>window.words.join(' '))).not.toMatch(/秘密|小芽隐私/)
 await page.evaluate(()=>{
  const original=HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob=function(fn,type){if(this.width>720){fn(null);return}original.call(this,fn,type)}
  Object.defineProperty(navigator,'userAgent',{value:'MicroMessenger/8.0',configurable:true})
 })
 await page.locator('.poster-entry').click();await expect(image).toBeVisible()
 await expect(image).toHaveJSProperty('naturalWidth',720)
 await click('长按保存图片');await expect(image).toHaveAttribute('src',/^data:image/)
 await click('‹ 返回');await click('‹ 返回')
 await page.evaluate(()=>{delete navigator.userAgent})
 await click('家长入口')
 await page.getByLabel('6位数字口令',{exact:true}).fill('246810')
 await page.getByLabel('再次输入口令').fill('246810')
 await click('保存家长口令')
 await expect(page.getByRole('heading',{name:'输入家长口令'})).toBeVisible()
 await pin();await link('设置')
 await page.getByLabel('允许孩子制作成长海报').uncheck()
 await page.getByLabel('允许海报显示昵称').check()
 await link('成长概览');await click('生成成长海报')
 await expect(image).toBeVisible();await click('调整内容')
 await page.getByLabel('显示昵称',{exact:true}).check()
 await click('完成');await expect(image).toBeVisible()
 expect(await page.evaluate(()=>window.words.join(' '))).toContain('小芽隐私')
 await click('‹ 返回');await click('返回孩子界面');await link('我的成长')
 await expect(page.locator('.poster-entry')).toHaveCount(0)
 await click('家长入口');await pin();await click('生成成长海报');await expect(image).toBeVisible()
 await page.clock.install();await page.clock.fastForward(301000)
 await expect(page.getByRole('heading',{name:'家长入口'})).toBeVisible()
 await expect(image).toHaveCount(0)
 expect(errors).toEqual([])
 console.log('PASS posters: 4 PNGs, empty state, privacy, adjustments, permissions, lock')
} catch(e){console.error(errors,await page.locator('body').innerText());throw e}finally{await browser.close()}
