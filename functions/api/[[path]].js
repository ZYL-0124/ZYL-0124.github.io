/* 可选：同源代理。
   仅当通过 Wrangler CLI 或 Git 连接部署 Cloudflare Pages 时生效；
   Dashboard 里直接拖拽文件夹上传不会编译 Functions，那种情况请在网页「连接设置」里填电脑服务地址。

   需要在 Cloudflare Pages → 设置 → 环境变量 里加：
     UPSTREAM   = https://你的隧道域名        （来自 公网地址.txt，隧道重连后需更新）
     ACCESS_KEY = 你的 6 位访问口令           （可选，前端就不用带口令了）
*/
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Access-Key',
};

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  const up = String(env.UPSTREAM || '').trim().replace(/\/+$/, '');
  if (!up) {
    return new Response(JSON.stringify({ ok: false, msg: '未配置 UPSTREAM 环境变量' }),
      { status: 502, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
  }

  const url = new URL(request.url);
  const parts = Array.isArray(params.path) ? params.path : (params.path ? [params.path] : []);
  const target = new URL('/api/' + parts.join('/'), up);
  target.search = url.search;
  if (env.ACCESS_KEY && !target.searchParams.has('key')) {
    target.searchParams.set('key', String(env.ACCESS_KEY));
  }

  try {
    const r = await fetch(target.toString(), {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      cf: { cacheTtl: 0 },
    });
    const body = await r.arrayBuffer();
    const h = new Headers(CORS);
    const ct = r.headers.get('Content-Type');
    h.set('Content-Type', ct || 'application/json; charset=utf-8');
    h.set('Cache-Control', 'no-store');
    return new Response(body, { status: r.status, headers: h });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, msg: '连不上电脑服务：' + String(e) }),
      { status: 502, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
  }
}
