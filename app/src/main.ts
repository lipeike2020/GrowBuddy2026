import { isProductHash } from './entry';
if (isProductHash(location.hash)) {
  void import('./product').catch(showLoadError);
} else {
  void import('./website').catch(showLoadError);
  window.addEventListener('hashchange', () => {
    if (isProductHash(location.hash)) location.reload();
  });
}

function showLoadError(error: unknown) {
 console.error('GrowBuddy startup failed', error);
 const detail = error instanceof Error ? error.message : String(error);
 const networkFailure = /fetch|loading.*(module|chunk|css)|network|importing/i.test(detail);
 const message = document.getElementById('startup-message');
 if (message) message.textContent = networkFailure
   ? '暂时没有打开成功，请检查网络后重试。'
   : '应用启动失败，请尝试更新浏览器或使用系统浏览器打开。';
 if (message) {
   const diagnostic = document.createElement('small');
   diagnostic.textContent = `错误详情：${detail.slice(0,300)}`;
   diagnostic.style.display = 'block';
   message.appendChild(diagnostic);
 }
 document.getElementById('startup-retry')?.removeAttribute('hidden');
}
document.getElementById('startup-retry')?.addEventListener('click', () => location.reload());
