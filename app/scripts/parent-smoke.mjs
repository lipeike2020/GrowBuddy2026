// Run against a local dev/preview server. Uses a fresh, disposable browser context.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const browser = await chromium.launch(process.env.GROWBUDDY_BROWSER ? { executablePath: process.env.GROWBUDDY_BROWSER } : { channel: 'msedge' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion:'reduce' });
const page = await context.newPage(), errors=[];
page.on('pageerror', e => errors.push(e.message));
const base = process.env.GROWBUDDY_TEST_URL || 'http://127.0.0.1:4173';
if (!['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw Error('UI smoke tests require a local server');
const output='test-results/parent-smoke';await fs.mkdir(output,{recursive:true});
const shot=async name=>{
 const original=page.viewportSize();
 for(const width of original.width===390?[320,360,375,390,430,768]:[original.width]){
  await page.setViewportSize({width,height:original.height});
  await page.screenshot({path:`${output}/${name}-${width}.png`,fullPage:true});
  const issues=await page.evaluate(()=>{
   const problems=document.documentElement.scrollWidth>innerWidth?['page overflow']:[];
   for(const el of document.querySelectorAll('button,.bottom-nav a,.parent-links a')){
    const rect=el.getBoundingClientRect();
    if(rect.width && (rect.left < -1 || rect.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2))
     problems.push(el.textContent.trim());
   }
   return problems;
  });
  expect.soft(issues,`${name} at ${width}`).toEqual([]);
  if(issues.length)errors.push({name,width,issues});
 }
 await page.setViewportSize(original);
};
const unlock=async()=>{await page.getByRole('link',{name:'我的成长',exact:true}).click();await page.getByRole('button',{name:'家长入口',exact:true}).click();await page.getByLabel('6位数字口令',{exact:true}).fill('246810');await page.getByRole('button',{name:'进入家长管理',exact:true}).click();await expect(page.getByRole('heading',{name:'成长概览',exact:true})).toBeVisible();};
try {
 await page.goto(base+'/#/today');
 await page.getByLabel('怎么称呼你？').fill('测试小芽');await page.getByRole('button',{name:'一起出发',exact:true}).click();
 await expect(page.getByRole('heading',{name:'今日行动',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'选择任务',exact:true})).toHaveCount(0);
 await page.goto(base+'/#/explore');await expect(page.getByRole('heading',{name:'家长入口',exact:true})).toBeVisible();
 await page.getByLabel('6位数字口令',{exact:true}).fill('246810');await page.getByLabel('再次输入口令').fill('246810');await page.getByRole('button',{name:'保存家长口令',exact:true}).click();
 await expect(page.getByRole('heading',{name:'输入家长口令',exact:true})).toBeVisible();
 await page.getByLabel('6位数字口令',{exact:true}).fill('111111');await page.getByRole('button',{name:'进入家长管理',exact:true}).click();await expect(page.getByRole('alert')).toContainText('口令不正确');
 await page.getByLabel('6位数字口令',{exact:true}).fill('246810');await page.getByRole('button',{name:'进入家长管理',exact:true}).click();
 await page.getByRole('link',{name:'计划管理',exact:true}).click();await page.getByRole('button',{name:'创建独立任务',exact:true}).click();

 if(process.env.EXPLORE_TEST){
  page.setDefaultTimeout(6000);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.getByLabel('我想做什么',{exact:true}).fill('整理书包');
  await page.getByLabel('做到什么就算完成',{exact:true}).fill('放好课本');
  await page.getByRole('switch').uncheck();
  await expect(page.getByLabel('预计用时（分钟）')).toHaveCount(0);
  await click('保存安排');
  await click('推荐模板');
  await page.getByRole('button',{name:'看看这个安排'}).first().click();
  await page.getByLabel('多久做一次').selectOption('explore');
  await expect(page.getByRole('switch')).not.toBeChecked();
  await click('使用这个安排');
  await expect(page.getByText(/探索 0 次/)).toBeVisible();
  await click('返回孩子界面');
  await expect(page.getByRole('button',{name:'开始专注'})).toHaveCount(0);
  await click('记录完成');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByText('记下这次成长')).toHaveCount(0);
  await page.setViewportSize({width:320,height:568});
  await expect(page.getByRole('button',{name:/下一步/})).toBeDisabled();
  await expect(page.getByRole('button',{name:/我做了一部分/})).toBeInViewport({ratio:1});
  await page.getByRole('button',{name:/我做了一部分/}).click();
  await expect(page.getByRole('button',{name:/我做了一部分/})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:/我完成啦/})).toHaveAttribute('aria-pressed','false');
  await page.screenshot({path:output+'/choice-320.png'});
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();
  await expect(page.getByText(/点点小表情/)).toBeVisible();
  await click('开心');
  await click('我自己做到了');await click('学到了新东西');
  const input=page.getByRole('textbox');
  await expect(page.getByText('我自己做到了，学到了新东西。')).toBeVisible();
  await input.fill('我自己做到了，学到了新东西。很棒');
  await click('学到了新东西');
  await expect(input).toHaveValue('我自己做到了，学到了新东西。很棒');
  await page.getByRole('button',{name:/返回修改/}).click();
  await expect(page.getByRole('button',{name:/我完成啦/})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:/我做了一部分/}).click();await page.getByRole('button',{name:/下一步/}).click();
  await click('今天先到这里');await click('再想一想');
  await page.getByRole('button',{name:/返回修改/}).click();
  await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();
  await expect(input).toHaveValue('我自己做到了，学到了新东西。很棒');
  await expect(page.getByRole('button',{name:'开心'})).toHaveAttribute('aria-pressed','true');
  await click('关闭');await click('记录完成');await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();
  await expect(input).toHaveValue('我自己做到了，学到了新东西。很棒');
  await expect(page.getByRole('button',{name:'开心'})).toHaveAttribute('aria-pressed','true');
  await shot('reflection');
  await click('记下这次成长');
  for(let i=0;i<2;i++){
   await page.getByRole('button',{name:new RegExp('已探索 '+i+' 次')}).click();
   if(i)await expect(page.getByRole('dialog').getByText(/不重复发星/)).toBeVisible();
   await click('记录一次探索');await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();await click('记下这次发现');
   await expect(page.getByText('已探索 '+(i+1)+' 次',{exact:true})).toBeVisible();
  }
  await shot('exploration');
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Exploration flow passed');
  await browser.close();process.exit(0);
 }
 if(process.env.WEEKLY_TEST){
  await page.getByLabel('多久做一次').selectOption({label:'每周几次（自由安排）'});
  await page.getByLabel('每周次数').selectOption({label:'1 次'});
  await page.getByLabel('我想做什么',{exact:true}).fill('画一幅画');
  await page.getByLabel('做到什么就算完成',{exact:true}).fill('画出今天的天空');
  await page.getByRole('button',{name:'保存安排',exact:true}).click();
  await page.getByRole('button',{name:'返回孩子界面',exact:true}).click();
  const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:5000});
  await click('今天做这个');await click('改天再做');await click('今天做这个');
  await click('记录完成');await page.getByRole('button',{name:/我做了一部分/}).click();await page.getByRole('button',{name:/下一步/}).click();
  await click('今天先到这里');await click('确认结束本次');await click('再试一次');
  await click('记录完成');await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();await click('记下这次努力');
  await expect(page.getByText('✓ 本周达成啦')).toBeVisible();
  await shot('weekly');
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Weekly flow passed');
  await browser.close();process.exit(0);
 }
 await page.getByLabel('我想做什么',{exact:true}).fill('整理书包');await page.getByLabel('做到什么就算完成',{exact:true}).fill('按课表放好课本');await page.getByLabel('完整完成获得星星').fill('5');await page.getByRole('button',{name:'保存安排',exact:true}).click();
 await page.getByRole('link',{name:'成长概览',exact:true}).click();await page.getByRole('link',{name:'奖励管理'}).click();await page.getByRole('button',{name:'奖品设置',exact:true}).click();await page.getByRole('button',{name:'添加礼品',exact:true}).click();
 await page.getByLabel('礼品名称').fill('公园野餐');await page.getByLabel('礼品说明').fill('周末一起去公园');await page.getByLabel('需要多少颗星星').fill('3');await page.getByRole('button',{name:'保存礼品',exact:true}).click();
 await page.getByRole('button',{name:'返回孩子界面',exact:true}).click();await page.getByRole('button',{name:'记录完成',exact:true}).click();await page.getByRole('button',{name:/我完成啦/}).click();await page.getByRole('button',{name:/下一步/}).click();await page.getByRole('button',{name:'很放松',exact:true}).click();await page.getByRole('textbox').fill('今天自己整理好了');await page.getByRole('button',{name:'记下这次努力',exact:true}).click();
 await expect(page.getByRole('link',{name:'成长计划',exact:true})).toBeVisible();await page.getByRole('link',{name:'我的成长',exact:true}).click();await shot('07-growth-heading');await page.getByRole('button',{name:'查看奖励',exact:false}).click();await expect(page.getByRole('button',{name:'奖品设置',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'申请兑换',exact:true}).click();await page.getByRole('button',{name:'提交申请',exact:true}).click();await expect(page.getByRole('article').getByText('等家长确认',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'记录兑现',exact:true})).toHaveCount(0);await shot('01-child-request');
 await unlock();await expect(page.getByText('今天自己整理好了')).toBeVisible();await expect(page.getByText('😊 很放松')).toBeVisible();await page.getByRole('button',{name:'自己完成',exact:true}).click();await expect(page.getByRole('button',{name:'自己完成',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.bottom-nav a')).toHaveText(['成长概览','计划管理','奖励管理','设置']);
 await expect(page.getByRole('button',{name:'记录完成'})).toHaveCount(0);
 for(const r of ['周','月','全部','天']){
  await page.getByRole('button',{name:r,exact:true}).click();
  await expect(page.locator('.support-record')).toContainText('今天自己整理好了');
 }
 await page.getByRole('link',{name:'设置',exact:true}).click();
 await expect(page.getByRole('button',{name:'修改家长口令'})).toBeVisible();
 await page.getByRole('link',{name:'成长概览',exact:true}).click();
 await expect(page.locator('.support-record')).toBeVisible();
 await shot('02-parent-mobile');await page.setViewportSize({width:1280,height:900});await shot('03-parent-desktop');await page.setViewportSize({width:390,height:844});
 await page.getByRole('link',{name:'奖励管理'}).click();await expect(page.getByRole('button',{name:'可兑换'})).toHaveCount(0);await page.getByRole('button',{name:'确认申请',exact:true}).click();await page.getByLabel('兑现时间或约定').fill('周六下午一起去公园');await page.getByRole('button',{name:'确认并保存约定',exact:true}).click();await expect(page.getByText('兑现约定：周六下午一起去公园')).toBeVisible();await shot('04-approved');
 await page.getByRole('button',{name:'返回孩子界面',exact:true}).click();await page.getByRole('link',{name:'我的成长',exact:true}).click();await page.getByRole('button',{name:'查看奖励',exact:false}).click();await page.getByRole('button',{name:'兑换记录',exact:true}).click();await expect(page.getByRole('button',{name:'记录兑现',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'取消并退星',exact:true})).toHaveCount(0);
 await unlock();await page.getByRole('link',{name:'奖励管理'}).click();await page.getByRole('button',{name:'兑换记录',exact:true}).click();await page.getByRole('button',{name:'记录兑现',exact:true}).click();await page.getByRole('button',{name:'确认已兑现',exact:true}).click();await expect(page.getByRole('article').getByText('已领取',{exact:true})).toBeVisible();
 await page.getByRole('link',{name:'计划管理',exact:true}).click();await page.getByRole('button',{name:'创建目标',exact:true}).click();await page.getByLabel('我想做到什么').fill('学会自己整理书包');await page.getByLabel('做到什么就算达成').fill('连续一周按课表整理书包');await page.getByRole('button',{name:'保存目标',exact:true}).click();
 await page.getByRole('button',{name:'创建计划',exact:true}).click();await page.getByLabel('计划叫什么').fill('每天整理书包');await page.getByLabel('每次要做的任务').fill('对照课表整理书包');await page.getByLabel('每次做到什么就算完成').fill('按课表放好课本');await page.getByRole('button',{name:'保存计划',exact:true}).click();
 await page.getByRole('button',{name:'返回孩子界面',exact:true}).click();await page.getByRole('link',{name:'成长计划',exact:true}).click();await expect(page.getByRole('heading',{name:'学会自己整理书包'})).toBeVisible();await shot('05-child-plans');await page.setViewportSize({width:1280,height:900});await shot('08-plans-desktop');await page.getByRole('link',{name:'我的成长',exact:true}).click();await shot('09-growth-desktop');await page.setViewportSize({width:390,height:844});await page.getByRole('link',{name:'成长计划',exact:true}).click();await page.getByRole('button',{name:/每天整理书包/}).click();await expect(page.getByRole('heading',{name:'这一周怎么做'})).toBeVisible();await shot('06-plan-detail');await page.getByRole('button',{name:'去今日行动 →'}).click();await expect(page.locator('.task-card.task-target')).toContainText('对照课表整理书包');
 const other=await context.newPage();await other.goto(base+'/#/settings');await expect(other.getByRole('heading',{name:'家长入口',exact:true})).toBeVisible();await other.close();
 await page.reload();await expect(page.getByRole('button',{name:'家长入口',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'奖品设置',exact:true})).toHaveCount(0);
 await unlock();await page.clock.install();await page.clock.fastForward(301_000);await expect(page.getByRole('heading',{name:'家长入口',exact:true})).toBeVisible();
 expect(errors).toEqual([]);console.log('PASS: child/parent routes, PIN, task, support, reward approval/claim, reload and tab isolation, mobile/desktop layout; no page errors.');
} catch(error) { await page.screenshot({path:`${output}/failure.png`,fullPage:true});console.error('Page:',await page.locator('body').innerText());console.error('Runtime errors:',errors);throw error; }
finally { await browser.close(); }
