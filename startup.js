(function () {
  'use strict';

  const versions = window.aquariumVersions;
  window.aquariumAssetURL = path => versions[path] && location.protocol !== 'file:'
    ? path + '?v=' + versions[path] : path;

  const loading = document.querySelector('#tank-loading');
  const label = loading.querySelector('p');
  const scripts = [...document.querySelectorAll('script[defer][src]')];
  // Count completed tasks, not estimated time. Includes textures, scene and first frame.
  const total = scripts.length + 3;
  let done = 0;
  let failed = false;
  window.aquariumProgress = (text = '载入资源') => {
    if (failed) return;
    done++;
    label.textContent = text + ' · ' + done + '/' + total;
    loading.style.setProperty('--progress', done / total);
  };
  for (const script of scripts) {
    script.addEventListener('load', () => window.aquariumProgress(), { once: true });
    script.addEventListener('error', () => {
      failed = true;
      label.textContent = '资源加载失败，请刷新重试';
    }, { once: true });
  }

  if (!/^https?:$/.test(location.protocol)) return;
  for (const path of ['assets/fish/cardinal-color.webp', 'assets/fish/cardinal-surface.webp']) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.crossOrigin = 'anonymous';
    link.href = aquariumAssetURL(path);
    document.head.append(link);
  }

  // Only a published build has guaranteed up-to-date versions. Keep localhost editable.
  if (location.hostname.endsWith('.github.io') && 'serviceWorker' in navigator) {
    const worker = navigator.serviceWorker;
    const firstVisit = !worker.controller;
    worker.register('./sw.js').then(async () => {
      if (!firstVisit) return;
      const registration = await worker.ready;
      if (document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
      }
      const warm = performance.getEntriesByType('resource').map(item => item.name).filter(url => url.includes('?v='));
      registration.active?.postMessage({ warm });
    }).catch(error => console.warn('使用浏览器默认缓存', error));
  }
})();
