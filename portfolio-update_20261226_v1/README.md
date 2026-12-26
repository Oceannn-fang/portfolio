# 作品集更新：接入《水妖》（2026-12-26，已与远程合并）

## 一、结论

本轮真正新增 **1 件**：《水妖》（id `water-sprite`，date 2026-12-26），注册表 41 → 42 条。

> 合并说明：动手前本地 HEAD 停在 `45b184a`，`git fetch` 后发现远程 master 已多 2 个提交
> （`1250399` 接入 Self Control / 嫉妒，`11035e3` 补上线验收），其中：
> - `Self Control`：id `self-control`，date 2026-12-02，原图来自 OneDrive 存档
> - `嫉妒`：**id 用中文 `嫉妒`**（用户拍板，与 `一夜情` 同惯例），衍生图是 `web/嫉妒.webp`、`thumbs/嫉妒.webp`
>
> 本地 11-14 / 12-26 两轮曾以 `jealousy` id 接入嫉妒、并以自导出的 PNG 接入 Self Control，
> 与远程重复且命名不一致。推送前已把远程版本恢复为基线，只保留《水妖》这一处增量；
> 被覆盖的本地版本备份在 `local-before-sync/`（不入库）。

## 二、来源

| 来源 | 结果 |
|---|---|
| `E:\存档\存档` | 39 张 PNG，其中 `水妖.png`（PS 导出，1080×1920 RGB，2026-12-26 12:59:52）未注册 |
| 小红书（靛藍.） | 主页最新 10 条最上面是『水妖』2026-12-26、『Self Control』2026-12-04，其余均已注册 |
| 抖音（靛藍.） | 最新一条是『Self Control』，其下『嫉妒』『carmen』…，本轮未见水妖 |
| 旧 PSD 提醒 | `I did it, I did that.psd`、`Self Control.psd` 仍无同名 PNG（Self Control 远程已有原图） |

## 三、改动清单（相对 origin/master）

| 文件 | 动作 |
|---|---|
| `lib/portfolio-images.ts` | `portfolioWorks` 顶部插入 1 条 `water-sprite` |
| `assets-src/images/portfolio/水妖.png` | 新增原图（1080×1920，1.31 MB） |
| `public/images/portfolio/web/water-sprite.webp` | 1080×1920 q82，118 KB |
| `public/images/portfolio-thumbs/water-sprite.webp` | 240×428 q80，6.5 KB |

```ts
{ id: 'water-sprite', title: '水妖', image: '/images/portfolio/水妖.png', imageWeb: '/images/portfolio/web/water-sprite.webp', thumb: '/images/portfolio-thumbs/water-sprite.webp', date: '2026-12-26' },
```

生成参数与 `scripts/update-portfolio.mjs`（#88）一致；纯 CJK 文件名若走脚本会落占位 id
`work-20261226`，改名会留孤儿 webp（本机规则禁止删除），因此按同参数直接生成正确命名并手写注册表。
`--dry-run` 复验：「注册表 42 条 / 无新作品，0 改动」。

同批推送的还有之前留在本地未提交的杂项（12-08 起）：`AGENTS.md` 开工三条、`package.json` 去掉
pnpm 不再读取的 `pnpm.onlyBuiltDependencies`、`app/page.tsx` 去 BOM、`app/globals.css` 去末尾换行、
`tsconfig.tsbuildinfo` 重建产物。

## 四、与远程合并后的验证（最终状态）

| 检查 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `tsc --noEmit` | exit 0 |
| 生产构建 | `next build` | exit 0（`/` 57.5 kB / First Load 164 kB） |
| 三处展示 | `verify-update.cjs`（CDP 9333，桌面 1440×900 + 窄屏 900×1000） | **18/18 PASS** |

断言摘录（`verify-update.json`）：works 行前三 `水妖 → Self Control → 嫉妒`；漂移墙 126 tile
（42×3）、无破图；水妖与 Self Control 缩略图 240×428 加载成功；单图 viewer 1080×1920；TiltedCard
浮层加载成功；窄屏正常；控制台无 error。

截图：`verify-desktop-overview.png`、`verify-desktop-single-water-sprite.png`、
`verify-desktop-overlay-water-sprite.png`、`verify-desktop-single-self-control.png`、
`verify-desktop-overlay-self-control.png`、`verify-narrow-overview.png`、
`verify-narrow-single-water-sprite.png`。

## 五、本目录文件

| 文件 | 说明 |
|---|---|
| `水妖.png` | 源图副本 |
| `Self Control.png` / `previews/` | 本轮早些时候的 PSD 导出与预览（最终以远程版本为准，仅留档） |
| `verify-update.cjs` / `verify-update.json` | 验证脚本与结果 |
| `next-build*.log` / `next-start*.log` | 构建、启动日志（被 .gitignore 忽略） |
| `local-before-sync/` | 合并前本地 registry / webp / PNG 备份与 patch（不入库） |
