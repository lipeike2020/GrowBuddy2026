import { chromium, expect } from '@playwright/test';
const browser=await chromium.launch({channel:'msedge'});
try {
 const context=await browser.newContext(), page=await context.newPage(), requests=[];
 page.on('request',r=>requests.push(r.url()));
 await page.goto('http://127.0.0.1:4173/#/today');
 await expect(page.getByRole('button',{name:'一起出发'})).toBeVisible();
 if(requests.some(u=>/\/(Rewards|Planner|ParentDashboard)-.*\.js/.test(u)))throw Error('Noncritical component downloaded before onboarding');
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.reload();await expect(page.getByRole('button',{name:'一起出发'})).toBeVisible();
 await context.setOffline(true);await page.reload();await expect(page.getByRole('button',{name:'一起出发'})).toBeVisible();
 await context.close();
 const failure=await browser.newContext(), broken=await failure.newPage();
 await broken.route('**/assets/product-*.js',route=>route.abort());
 await broken.goto('http://127.0.0.1:4173/#/today');
 await expect(broken.getByText('暂时没有打开成功，请检查网络后重试。')).toBeVisible();
 await broken.unroute('**/assets/product-*.js');await broken.getByRole('button',{name:'重新加载'}).click();
 await expect(broken.getByRole('button',{name:'一起出发'})).toBeVisible();
 console.log('PASS: lazy first load, offline onboarding reload, failed import and retry');
} finally {await browser.close();}
