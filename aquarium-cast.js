function setupAquariumCast(enterView) {
  const toggle = document.querySelector('#cast-toggle');
  const panel = document.querySelector('#cast-panel');
  const start = document.querySelector('#cast-start');
  const help = document.querySelector('#cast-help');
  const status = document.querySelector('#cast-status');
  const address = document.querySelector('#cast-url');
  const copy = document.querySelector('#cast-copy');
  const share = document.querySelector('#cast-share');

  if (!panel.showModal) {
    panel.hidden = true;
    toggle.hidden = true;
    return;
  }
  toggle.addEventListener('click', () => panel.showModal());
  document.querySelector('#cast-view').addEventListener('click', () => {
    panel.close();
    enterView();
  });

  // Keep the Pages project directory, without forwarding debug or preview parameters.
  const url = new URL('./?tv=1', location.href);
  if (!/^https?:$/.test(url.protocol) || /^(localhost|127\..*|\[::1\])$/.test(url.hostname)) {
    help.textContent = '当前地址仅本机可用。请从 GitHub Pages 或电视可访问的局域网地址打开，再投屏。';
    return;
  }

  address.value = url.href;
  address.hidden = false;
  address.addEventListener('click', () => address.select());
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = '已复制，请在电视浏览器中打开。';
    } catch {
      address.focus();
      address.select();
      status.textContent = '请手动复制上方网址。';
    }
  });

  const data = { title: '生态鱼缸 · 电视版', url: url.href };
  share.hidden = !navigator.share || navigator.canShare?.(data) === false;
  share.addEventListener('click', async () => {
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = '无法分享，请复制网址。';
    }
  });

  const fallback = '用电视浏览器打开下方网址，或分享给支持发送网页的电视助手。电视浏览器需支持 WebGL 2。';
  if (!window.isSecureContext || !window.PresentationRequest) {
    help.textContent = '此浏览器不能直接选择屏幕。' + fallback;
    return;
  }
  start.hidden = false;
  help.textContent = '请连接同一 Wi-Fi，选择支持网页展示的屏幕。找不到电视时，可' + fallback;
  let session = null;

  function reset(message) {
    session = null;
    toggle.removeAttribute('data-active');
    start.textContent = '选择屏幕';
    status.textContent = message;
  }

  start.addEventListener('click', async () => {
    if (session) {
      session.terminate();
      reset('已结束网页投屏。');
      return;
    }
    start.disabled = true;
    status.textContent = '等待选择屏幕…';
    try {
      const connection = await new PresentationRequest(url.href).start();
      session = connection;
      function sync() {
        if (session !== connection) return;
        if (connection.state === 'connected') {
          toggle.setAttribute('data-active', '');
          start.textContent = '结束投屏';
          status.textContent = '已连接，请在屏幕上确认鱼缸已加载。';
        } else if (connection.state === 'connecting') {
          start.textContent = '取消连接';
          status.textContent = '正在连接屏幕…';
        } else {
          reset('投屏连接已断开。');
        }
      }
      for (const event of ['connect', 'close', 'terminate']) connection.addEventListener(event, sync);
      sync();
    } catch (error) {
      reset(error.name === 'NotAllowedError' || error.name === 'AbortError'
        ? '已取消或未获投屏权限。'
        : '无法连接兼容屏幕，请改用电视浏览器打开网址。');
    } finally {
      start.disabled = false;
    }
  });
}
