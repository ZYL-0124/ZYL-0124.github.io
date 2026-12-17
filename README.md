# 远处点歌 · Cloudflare Pages 版

在手机上点歌，让**自己电脑上**的 QQ音乐播放。这个仓库是纯静态前端 + 一个可选的 Cloudflare Pages Function，用来部署到 Cloudflare Pages。

> 手机和电脑不在同一个 Wi-Fi 也能用：电脑上的 `start_public.bat` 会开一条公网隧道，网页通过它连回电脑。

## 目录

| 文件 | 作用 |
| --- | --- |
| `index.html` / `style.css` / `app.js` | 移动端点歌页面，无框架、无 CDN |
| `manifest.webmanifest` + `icon-*` | PWA，可「添加到主屏幕」 |
| `_headers` | Pages 响应头（缓存与安全） |
| `functions/api/[[path]].js` | 可选的同源反向代理，把 `/api/*` 转发到本机服务 |
| `部署说明.md` | 中文完整部署与排障步骤 |

## 部署到 Cloudflare Pages

**方式 A：Git 连接（推荐，Functions 会生效）**

1. 把这个仓库连到 Cloudflare Pages：Workers & Pages → Create → Pages → **Connect to Git**，选本仓库。
2. 构建设置留空（Framework preset: None，Build command 空，Build output directory 留空/`/`）。
3. 在 Pages → 设置 → 环境变量 添加：

   | 变量 | 值 |
   | --- | --- |
   | `UPSTREAM` | 电脑端公网隧道地址，例如 `https://xxxx.app.lhr.life`（来自电脑上的 `公网地址.txt`） |
   | `ACCESS_KEY` | 电脑端 `config.json` 里的 6 位访问口令 |

4. 部署完成后打开 `https://项目名.pages.dev` 即可，前端无需再填地址。隧道域名变化时更新 `UPSTREAM` 并重新部署。

**方式 B：直接上传 / 直连模式**

把本目录（或 zip）拖到 Pages 的 **Upload assets**。此时 Functions 不编译，打开页面后点「连接设置」填电脑服务地址和口令；也可以直接用：

```
https://项目名.pages.dev/?up=https://隧道域名&key=6位口令
```

`?src=` 支持直接粘贴 `公网地址.txt` 里的完整网址（需 URL 编码）。

## 地址自动同步（推荐，手机网址永久固定）

电脑端 `public.py` 每次换隧道域名时会通过 GitHub API 更新本仓库的 `upstream.json`（只含域名与更新时间，不含口令）；网页会定期读取它并自动切换上游。因此手机只需要记住**一个固定网址**，隧道怎么重连都不用手动改地址。

启用条件：电脑端 `config.json` 填 `github_token`（`repo` 权限）和 `github_repo`；仓库里要有 `upstream.json`。网页「连接设置」里手动填过地址则手动优先；地址留空即回到自动同步。GitHub Pages 的 CDN 有 1~2 分钟缓存延迟。

## 电脑端

电脑上运行的是另一套程序（`server.py` + `public.py`），不在本仓库内。它负责：局域网/公网 HTTP 接口、访问口令校验、Windows 无障碍接口控制 QQ音乐搜索框、双击第一首结果播放。

- 网页是 https，接口是另一个域名，所以电脑端 `server.py` 必须带 CORS 响应头；若接口读不到数据，重启一次电脑端服务。
- QQ音乐客户端和电脑端服务必须一直开着，Cloudflare 只托管网页和转发请求。

## 安全

- 公网隧道网址等于把点歌能力暴露到外网，别随手转发；访问口令不要写进仓库。
- `?key=` 只保存在浏览器 localStorage，不会提交到 GitHub。
