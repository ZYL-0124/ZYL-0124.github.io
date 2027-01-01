/* 远处点歌 · Cloudflare Pages 版（原生 JS，无依赖）
   页面部署在 Cloudflare，数据来自你自己电脑上的点歌服务。
   - 直连模式：在「连接设置」里填电脑服务的公网地址 + 口令
   - 代理模式：用 Wrangler/Git 部署时 functions/ 生效，留空地址即走同源 /api
*/
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const DEFAULTS = ['晴天', '七里香', '稻香', '那些年', '起风了', '孤勇者'];
  const QKEY = 'yuanchu.quick.v1';
  const KKEY = 'yuanchu.key';
  const UKEY = 'yuanchu.upstream';
  const MKEY = 'yuanchu.upstream.manual';   // 手动填过地址后不再被自动同步覆盖
  let busy = false, toastTimer = null;

  const qp = new URLSearchParams(location.search);
  // 支持 ?key= 口令、?up=电脑服务地址、?src=公网地址.txt 里的完整网址
  if (qp.get('key')) localStorage.setItem(KKEY, qp.get('key').trim());
  if (qp.get('up')) { saveUp(qp.get('up')); localStorage.setItem(MKEY, '1'); }
  if (qp.get('src')) {
    try {
      const u = new URL(qp.get('src'));
      saveUp(u.origin);
      localStorage.setItem(MKEY, '1');
      if (u.searchParams.get('key')) localStorage.setItem(KKEY, u.searchParams.get('key').trim());
    } catch (e) { /* 忽略非法地址 */ }
  }
  if (qp.get('key') || qp.get('up') || qp.get('src')) history.replaceState(null, '', location.pathname);

  function getUp() {
    return (localStorage.getItem(UKEY) || '').trim().replace(/\/+$/, '');
  }
  function saveUp(v) {
    v = (v || '').trim();
    if (!v) { localStorage.removeItem(UKEY); return; }
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try { localStorage.setItem(UKEY, new URL(v).origin); } catch (e) { /* ignore */ }
  }
  const DEFAULT_KEY = 'dnl6uk';   // 免输入默认口令：本地没记住时自动带上
  const getKey = () => localStorage.getItem(KKEY) || DEFAULT_KEY;
  const base = () => getUp();

  function api(p, retried) {
    const sep = p.indexOf('?') >= 0 ? '&' : '?';
    return fetch(base() + p + sep + 'key=' + encodeURIComponent(getKey()), {
      cache: 'no-store',
      // ngrok 免费静态域名会给浏览器请求插一个「Visit Site」拦截页，带此头直接放行
      headers: { 'ngrok-skip-browser-warning': '1' }
    })
      .then(async r => {
        const j = await r.json().catch(() => ({}));
        if ((r.status === 401 || j.need_key) && !retried) {
          // 已有口令却仍 401：多半是本地记住了失效的手动地址，回到自动同步后重试一次
          if (getKey()) {
            localStorage.removeItem(MKEY);
            localStorage.removeItem(UKEY);
            return discover().then(() => api(p, true));
          }
          const v = prompt('请输入访问口令（公网地址.txt 里可查看）：', getKey());
          if (v && v.trim()) { localStorage.setItem(KKEY, v.trim()); showConn(); return api(p, true); }
          throw new Error('需要访问口令');
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return j;
      });
  }

  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }
  function say(text, cls) {
    const f = $('feedback');
    f.textContent = text;
    f.className = 'feedback' + (cls ? ' ' + cls : '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function quick() {
    try {
      const v = JSON.parse(localStorage.getItem(QKEY));
      if (Array.isArray(v)) return v.slice(0, 12);
    } catch (e) { /* ignore */ }
    return DEFAULTS.slice();
  }
  function saveQuick(list) {
    localStorage.setItem(QKEY, JSON.stringify(list));
    renderQuick();
  }
  function showConn() {
    const up = getUp();
    $('upVal').textContent = up ? up.replace(/^https?:\/\//, '') : '同源代理 / 未设置';
    $('keyVal').textContent = getKey() ? '••••••' : '未设置';
  }

  // 自动发现：读固定网址上的 upstream.json（电脑端每次换隧道域名会自动更新它）
  async function discover() {
    if (localStorage.getItem(MKEY) === '1') return false;
    try {
      const r = await fetch('/upstream.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return false;
      const j = await r.json();
      if (!j.upstream) return false;
      const before = getUp();
      saveUp(j.upstream);
      showConn();
      return getUp() !== before;
    } catch (e) { return false; }
  }

  function renderQuick() {
    const list = quick();
    $('chips').innerHTML = list.length
      ? list.map(n => '<button class="chip-song" data-n="' + esc(n) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 5v14l11-7z"/></svg>' + esc(n) + '</button>').join('')
      : '<div class="empty">还没有快捷歌曲，点「编辑」加几首</div>';
    $('chips').querySelectorAll('.chip-song').forEach(b =>
      b.addEventListener('click', () => { $('song').value = b.dataset.n; send(b.dataset.n); }));
  }

  function renderHistory(list) {
    $('history').innerHTML = list.length
      ? list.slice(0, 10).map((x, i) =>
          '<div class="hist-item" data-n="' + esc(x.name) + '">' +
          '<span class="hist-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="hist-name">' + esc(x.name) + '</span>' +
          (x.priority ? '<span class="prio-tag">优先</span>' : '') +
          '<span class="hist-time">' + esc(x.time) + '</span>' +
          '<svg class="hist-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></div>').join('')
      : '<div class="empty">还没有点过歌，试着点上面第一首</div>';
    $('history').querySelectorAll('.hist-item').forEach(b =>
      b.addEventListener('click', () => { $('song').value = b.dataset.n; send(b.dataset.n); }));
  }

  async function loadStatus() {
    try {
      const s = await api('/api/status');
      const chip = $('statusChip'), txt = $('statusText');
      chip.className = 'chip ' + (s.qqmusic ? 'on' : 'off');
      txt.textContent = s.qqmusic ? 'QQ音乐在线' : '未找到 QQ音乐';
      const title = (s.window || '').trim();
      $('nowTitle').textContent = title || '暂未播放';
      $('nowSub').textContent = s.qqmusic ? 'QQ音乐 · 电脑端' : '请先在电脑上打开 QQ音乐';
      $('nowCard').classList.toggle('playing', !!title);
      $('modeSwitch').classList.toggle('on', s.mode !== 'search');
      if ($('modeLabel')) $('modeLabel').textContent = s.mode === 'play' ? '自动播放第一首'
        : (s.mode === 'search' ? '仅搜索，不点歌' : '普通排队 + 优先插队');
      $('uiaVal').textContent = s.uia ? '无障碍接口' : '坐标模拟';
      $('chanVal').textContent = 'Cloudflare · ' + location.host;
      $('setupTip').classList.remove('show');
      showConn();
      return s;
    } catch (e) {
      const chip = $('statusChip');
      chip.className = 'chip off';
      $('statusText').textContent = '服务未连接';
      $('nowTitle').textContent = '服务未连接';
      $('setupTip').classList.add('show');
      showConn();
      // 电脑端换了隧道域名时，自动跟随一次（地址没变就不会重复请求）
      discover().then(ok => { if (ok) { loadStatus(); loadHistory(); } });
      return null;
    }
  }

  async function loadHistory() {
    try { renderHistory(await api('/api/history')); }
    catch (e) { $('history').innerHTML = '<div class="empty">历史读取失败</div>'; }
  }

  // ── 候选点歌：先在 QQ音乐里搜出列表，手机上选版本，再精确点选 ──
  function lockUI(on, label) {
    const btn = $('sendBtn'), pbtn = $('priorityBtn');
    btn.disabled = on;
    if (pbtn) pbtn.disabled = on;
    btn.querySelector('span').textContent = on ? (label || '正在点歌…') : '发送点歌（排队）';
  }

  function closeCands() {
    $('candPanel').classList.remove('show');
    $('candList').innerHTML = '';
    busy = false;
    lockUI(false);
  }

  function renderCands(name, cands) {
    const list = $('candList');
    $('candTitle').textContent = '《' + name + '》· 选一个版本';
    list.innerHTML = cands.map(c =>
      '<div class="cand-item">' +
      '<span class="cand-idx">' + String(c.i).padStart(2, '0') + '</span>' +
      '<span class="cand-name">' + esc(c.name) + '</span>' +
      '<span class="cand-singer">' + esc(c.singer) + '</span>' +
      '<span class="cand-btns">' +
      '<button class="cand-queue" data-i="' + c.i + '">排队</button>' +
      '<button class="cand-prio" data-i="' + c.i + '">优先</button>' +
      '</span></div>').join('');
    list.querySelectorAll('.cand-queue').forEach(b =>
      b.addEventListener('click', () => choose(+b.dataset.i, false)));
    list.querySelectorAll('.cand-prio').forEach(b =>
      b.addEventListener('click', () => choose(+b.dataset.i, true)));
    $('candPanel').classList.add('show');
    list.scrollTop = 0;
  }

  async function choose(i, priority) {
    closeCands();          // 会把 busy 复位，下面重新锁定
    busy = true;
    lockUI(true, '正在点歌…');
    say(priority ? '正在优先插队…' : '正在按你选的版本点歌…', 'load');
    try {
      const r = await api('/api/choose?i=' + i + (priority ? '&priority=1' : ''));
      say(r.msg || (r.ok ? '已点歌' : '点选失败'), r.ok ? 'ok' : 'err');
      if (r.ok) { $('song').value = ''; toast(r.msg || '已点歌'); }
      else toast(r.msg || '点选失败');
    } catch (e) {
      say('连不上电脑服务，检查黑窗口是否开着、地址口令是否正确', 'err');
      toast('连不上服务');
    } finally {
      busy = false;
      lockUI(false);
      loadStatus(); loadHistory();
    }
  }

  // 直接点歌（只有 1 条候选 / 候选功能不可用时的原逻辑）
  async function doDirect(name, priority) {
    say((priority ? '正在优先插队《' : '正在让 QQ音乐点《') + name + '》…', 'load');
    try {
      const r = await api('/api/song?name=' + encodeURIComponent(name) + (priority ? '&priority=1' : ''));
      say(r.msg || (r.ok ? '已发送' : '点歌失败'), r.ok ? 'ok' : 'err');
      if (r.ok) { $('song').value = ''; toast(r.msg || ((priority ? '已优先插队《' : '已排队《') + name + '》')); }
      else toast(r.msg || '点歌失败');
    } catch (e) {
      say('连不上电脑服务，检查黑窗口是否开着、地址口令是否正确', 'err');
      toast('连不上服务');
    }
  }

  async function send(name, priority) {
    name = (name == null ? $('song').value : name).trim();
    if (!name) { say('先输入歌名', 'err'); $('song').focus(); return; }
    if (busy) return;
    busy = true;
    lockUI(true, '正在搜索候选…');
    say('正在让 QQ音乐搜索《' + name + '》…', 'load');
    try {
      const r = await api('/api/candidates?name=' + encodeURIComponent(name));
      if (r.ok && r.cands && r.cands.length >= 2) {
        renderCands(name, r.cands);
        say('选一个版本，再选排队还是优先', 'ok');
        return;                 // 面板开着保持锁定，选完或关闭时解锁
      }
      await doDirect(name, priority);   // 0/1 条候选 → 直接点
    } catch (e) {
      await doDirect(name, priority);   // 候选接口挂了 → 回退老逻辑
    } finally {
      if (!$('candPanel') || !$('candPanel').classList.contains('show')) {
        busy = false;
        lockUI(false);
      }
      loadStatus(); loadHistory();
    }
  }

  function connSetup() {
    const up = prompt('电脑服务地址（公网地址.txt 里的 https 网址，或只填域名）：\n留空 = 使用同源代理模式', getUp());
    if (up === null) return;
    saveUp(up);
    if (up.trim()) localStorage.setItem(MKEY, '1');   // 手动指定优先
    else localStorage.removeItem(MKEY);               // 留空 = 回到自动同步
    const k = prompt('访问口令（网址 ?key= 后面那 6 位）：', getKey());
    if (k !== null) {
      if (k.trim()) localStorage.setItem(KKEY, k.trim());
      else localStorage.removeItem(KKEY);
    }
    if (/^http:\/\//i.test(getUp())) toast('注意：https 页面访问 http 地址可能被浏览器拦截');
    showConn(); toast('已保存，正在重新连接…');
    loadStatus(); loadHistory();
  }

  $('sendBtn').addEventListener('click', () => send());
  if ($('candClose')) $('candClose').addEventListener('click', closeCands);
  if ($('priorityBtn')) $('priorityBtn').addEventListener('click', () => send(null, true));
  $('song').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  $('clearInput').addEventListener('click', () => { $('song').value = ''; $('song').focus(); });

  $('editQuick').addEventListener('click', () => {
    const cur = quick().join('、');
    const v = prompt('常用歌曲，用「、」或逗号分隔（最多 12 首）：', cur);
    if (v === null) return;
    const list = v.split(/[、,，\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 12);
    saveQuick(list);
    toast('常点清单已更新');
  });

  $('clearHist').addEventListener('click', async () => {
    if (!confirm('清空最近点歌记录？')) return;
    try { await api('/api/clear'); renderHistory([]); toast('已清空'); }
    catch (e) { toast('清空失败'); }
  });

  $('modeSwitch').addEventListener('click', async () => {
    try {
      const r = await api('/api/mode');
      $('modeSwitch').classList.toggle('on', r.mode !== 'search');
      toast(r.msg || '模式已切换');
    } catch (e) { toast('切换失败'); }
  });

  $('connBtn').addEventListener('click', connSetup);
  $('upstreamRow').addEventListener('click', connSetup);
  $('keyRow').addEventListener('click', connSetup);
  $('testBtn').addEventListener('click', async () => {
    try { const r = await api('/api/test'); toast(r.msg || '测试完成'); }
    catch (e) { toast('服务未连接'); }
  });
  $('consoleBtn').addEventListener('click', () => {
    const b = base();
    if (b) window.open(b + '/console', '_blank');
    else toast('代理模式下请用电脑本机打开 http://127.0.0.1:8765/console');
  });

  const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  if (ios && !window.navigator.standalone) $('iosTip').classList.add('show');

  $('feedback').textContent = '云端页面 · 普通点歌排队，优先点歌插到下一首';
  showConn();
  renderQuick();
  discover().then(() => { loadStatus(); loadHistory(); });
  setInterval(loadStatus, 8000);
  setInterval(loadHistory, 15000);
  setInterval(() => discover().then(ok => { if (ok) { loadStatus(); loadHistory(); } }), 30000);
})();
