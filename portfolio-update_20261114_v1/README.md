# 作品集更新：接入新作《嫉妒》（2026-11-14）

> 历史记录：2026-12-03 远程提交 `1250399` 已正式接入《嫉妒》与《Self Control》，
> 其中《嫉妒》按用户拍板使用中文 id `嫉妒`、衍生图 `web/嫉妒.webp` / `thumbs/嫉妒.webp`，
> 原图取自 OneDrive 存档。本目录里 `jealousy` id 的版本已作废，以远程为准。

## 一、结论

2026-11-13 的新作 **《嫉妒》** 已接入作品集全链路，本地生产构建 + 三处展示验证全部通过。
来源为抖音原尺寸图（1080×1920 JPEG），不是 PS 导出的 PNG——详见「五、遗留」。

## 二、来源核对过程

### 1) 存档目录（管线默认来源）

`E:\存档\存档` 共 38 张 PNG，与注册表逐张比对 SHA1：**0 张内容不同**，
只有 1 个 PSD 缺同名 PNG（`I did it, I did that.psd`，与已注册的 `I Did This, I Did That` 同图）。
→ 存档里没有新作品，管线 `--dry-run` 报「无新作品，0 改动」。

### 2) 小红书（靛藍. / 小红书号 969945089）

`https://www.xiaohongshu.com/user/profile/5c52e66b000000001a027f4b`

| 限制 | 实测结果 |
|---|---|
| 主页笔记列表 | 需登录，弹出「登录即可查看 Ta 的笔记」；移除弹层 DOM 后可读到 10 条笔记标题与封面尺寸 |
| 封面图 | 匿名只给 **640×1138** WebP（`!nc_n_webp_mw_1`）；其余 style 变体（`!nd_dft_wlteh_webp_3` 等）与去后缀原图全部 **403** |
| `user_posted` API | 页面内带 cookie 调用返回 500 `create invoker failed` |

笔记时间线（前 10 条，倒序）：

```
2026-11-13  『嫉妒』            ← 注册表没有
2026-10-31  『carmen』          ← 已注册（date 2026-11-01）
2026-10-11  『應該』            ← 已注册
2026-10-08  『我連快樂都不敢了』  ← 已注册
2026-09-22  『Life & space』    ← 已注册
2026-09-16  『There’s Something Here for Us Both』 ← 已注册
2026-09-09  『Wish It Was Easy』 ← 已注册
2026-08-25  『I did this, I did that』 ← 已注册
2026-07-31  『一夜情』          ← 已注册
2026-07-24  『晚餐見』          ← 已注册
```

### 3) 抖音（靛藍.）

`https://www.douyin.com/user/MS4wLjABAAAAUeHkfhQz7QRgXeU3oCHNMqhrPVWMTPri__XVtnV6Uts`

- 主页网格 + `aweme/v1/web/aweme/post/` 接口响应体（CDP `Network.getResponseBody`）可读，
  返回 18 条作品，标题用 `img[alt]`（含 hashtag）可提取。
- 最新一条即《嫉妒》（置顶位首图），封面原图 `~noop.jpeg` 直接给 **1080×1920**（201.5 KB）。
- 其余 18 条与注册表逐一对应，无第二个新增作品。

**结论：本轮唯一新增作品 = 《嫉妒》，日期取小红书 2026-11-13。**

## 三、改动清单

| 文件 | 动作 |
|---|---|
| `lib/portfolio-images.ts` | `portfolioWorks` 数组置顶插入 1 条（id `jealousy` / title `嫉妒` / date `2026-11-13`） |
| `assets-src/images/portfolio/嫉妒.png` | 新增原图归档（1080×1920，1141 KB，由抖音 JPEG 转 PNG） |
| `public/images/portfolio/web/jealousy.webp` | 新增展示图（1080×1920，156 KB） |
| `public/images/portfolio-thumbs/jealousy.webp` | 新增缩略图（240×428，9 KB） |

生成参数与 `scripts/update-portfolio.mjs`（#88）完全一致：

```powershell
ffmpeg -i 嫉妒.png -vf "scale=1080:-2"        -frames:v 1 -c:v libwebp -q:v 82 -y web/jealousy.webp
ffmpeg -i 嫉妒.png -vf "scale=240:428:force_original_aspect_ratio=increase,crop=240:428" `
       -frames:v 1 -c:v libwebp -q:v 80 -y portfolio-thumbs/jealousy.webp
```

> 为什么没用管线脚本跑这一张：文件名是纯 CJK，管线会先落 `work-20261113` 占位 id
> 再要人工改名（#62 惯例），而本机规则禁止删除文件，改名会留下孤儿 webp。
> 因此按管线同样的参数直接产出正确命名的衍生图，id 用语义英译 `jealousy`（与
> `晚餐見→dinner-view`、`過期→expired` 同惯例）。跑完后再执行管线 `--dry-run`，
> 报「注册表 40 条 / 无新作品，0 改动」，确认差集自洽。

## 四、验证结果

环境：本机无 node/git/ffmpeg（迁移后），使用 DSH 运行时 node v24.21.0 +
`D:\oopz\ffmpeg.exe`（含 libwebp）；`pnpm install` 需绕过失效代理
（`~/.npmrc` 里 `proxy=127.0.0.1:7890` 并无监听）并加 node 到 PATH。

| 检查 | 命令 | 结果 |
|---|---|---|
| 依赖安装 | `pnpm install` | 52 包，18.9s，exit 0 |
| 类型检查 | `tsc --noEmit` | exit 0，零错误 |
| 生产构建 | `next build` | exit 0；`/` 57.5 kB / First Load 164 kB |
| 静态资源 | `HEAD /images/portfolio-thumbs/jealousy.webp`、`/web/jealousy.webp` | 均 200（9306 B / 159950 B） |
| 三处展示 | `verify-jealousy.cjs`（CDP，复用临时 Chrome 9333） | **10/10 PASS** |

`verify-jealousy.cjs` 断言（`verify-jealousy.json`）：

```
PASS 作品行首条是「嫉妒」
PASS viewer 打开（总览）                          tiles=120
PASS tile = 作品数×3（120）                       120
PASS 缩略图无 404（broken=0）                     loaded=38 broken=0
PASS 嫉妒缩略图在漂移墙中加载成功                  240×428
PASS 单图模式加载 嫉妒.webp                        loaded
PASS 单图尺寸 1080x1920                          1080x1920
PASS 窄屏总览 tile = 120                          120
PASS 窄屏嫉妒缩略图加载                            240×428
PASS 控制台无 error
```

几何基线（1440×900 桌面，`measure-overview.json`）：`#viewer.portfolio` = 485×594
（34% × 66vh，`position: fixed; top: 450px`），`#portfolioViewer` inset 0 / 圆角 12px，
与 README「Viewer 尺寸规格」一致。

截图：`verify-desktop-overview.png`、`verify-desktop-single.png`、
`verify-narrow-overview.png`、`overview-settle-1/2/3.png`。

> DriftWall tile 数是 120 而不是 40：`DriftWall.tsx` 为无缝循环按列复制 3 份
> （`copies = max(3, …)`），首轮断言写成 40 导致误报 FAIL，已按实现修正。

## 五、遗留与注意

1. **源图质量**：当前原图是抖音下发的 1080×1920 JPEG（201.5 KB）转 PNG，不是 PS 原始导出。
   若有 `嫉妒.png` 原图，覆盖 `assets-src/images/portfolio/嫉妒.png` 后重跑上面两条 ffmpeg
   即可提升画质，注册表无需改动（路径不变）。
2. **右侧作品行只显示最新 10 条**：`Gk3Clone.tsx` 用 `portfolioWorks.slice(0, 10)`，
   新增 1 条后《一百種生活》从行列表移出（总览漂移墙仍是全部 40 件）。
3. **未提交、未部署**：本机没有 git（`C:\Users\86185` 已迁移，PATH 里无 git.exe），
   `origin = https://github.com/Oceannn-fang/portfolio.git`，commit/push 需你在有 git 的环境执行。
4. 小红书匿名抓取只到 640 宽，抖音原图 1080 宽——后续更新优先走抖音取图，或直接放 PS 导出。

## 六、本目录脚本

| 文件 | 作用 |
|---|---|
| `read-xhs-grid.cjs` | 小红书主页：移除登录弹层后读笔记网格 |
| `dump-xhs-notes2.cjs` | 深遍历 `__INITIAL_STATE__` 取笔记标题/时间/封面 URL（含滚动加载） |
| `download-covers.cjs` | 下载小红书封面（实测只有 640 宽） |
| `douyin-capture.cjs` / `capture-dy-posts.cjs` | 抖音：CDP 拦截 `/aweme/v1/web/aweme/post/` 响应体 |
| `dump-dy-imgs.cjs` | 抖音主页取首图原图 URL（1080×1920） |
| `verify-jealousy.cjs` | 三处展示验证 + 截图（复用 9333 临时 Chrome） |
| `measure-overview2.cjs` | viewer 几何测量 |
| `xhs-notes.json` / `dy-imgs.json` / `xhs-feed.html` | 抓取原始数据 |
| `pnpm-install*.log` / `next-build.log` / `next-start.log` | 安装、构建、启动日志 |
