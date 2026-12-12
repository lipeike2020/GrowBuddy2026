import { isProductHash } from './entry';
if (isProductHash(location.hash)) {
  void import('./product').catch(showLoadError);
} else {
  void import('./website').catch(showLoadError);
  window.addEventListener('hashchange', () => {
    if (isProductHash(location.hash)) location.reload();
  });
}

function showLoadError() {
 const message = document.getElementById('startup-message');
 if (message) message.textContent = '暂时没有打开成功，请检查网络后重试。';
 document.getElementById('startup-retry')?.removeAttribute('hidden');
}
document.getElementById('startup-retry')?.addEventListener('click', () => location.reload());
