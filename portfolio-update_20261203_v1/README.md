# 作品集更新 2026-12-03（新作 2 件）

## 目标

把存档里未上线的 2 件新作品接入作品集全链路：原图归档 → WebP 衍生图 → 缩略图 → 注册表置顶。

## 来源

| 作品 | 源文件 | 源文件 mtime | 上线 id |
|---|---|---|---|
| Self Control | `C:\Users\86185\OneDrive\图片\存档\Self Control.png` | 2026-12-02 08:33 | `self-control` |
| 嫉妒 | `C:\Users\86185\OneDrive\图片\存档\嫉妒.png` | 2026-11-13 16:26 | `嫉妒` |

嫉妒 为纯 CJK 文件名，脚本按规则回退占位 id `work-20261113`；用户拍板**直接用中文 id `嫉妒`**（与既有 `一夜情` 同惯例），衍生图随之改名。

## 执行

```powershell
# ffmpeg 不在 PATH 上时先挂上 WinGet 安装的 bin（脚本只认 PATH / WinGet Links）
$env:PATH = "C:\Users\86185\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0.2-full_build\bin;$env:PATH"
node scripts/update-portfolio.mjs --dry-run   # 预览：新增 2 / skipped 38 / psd 待导出 1
node scripts/update-portfolio.mjs             # 实际写入
```

人工收尾：

1. `public/images/portfolio/web/work-20261113.webp` → `嫉妒.webp`
2. `public/images/portfolio-thumbs/work-20261113.webp` → `嫉妒.webp`
3. 注册表两条按 date 倒序排列（Self Control 12-02 在嫉妒 11-13 之上）

## 改动文件

- `lib/portfolio-images.ts`：置顶插入 2 条（39 → 41 条）
- `assets-src/images/portfolio/Self Control.png`（3.24 MB，原图归档，不进部署包）
- `assets-src/images/portfolio/嫉妒.png`（1.33 MB，同上）
- `public/images/portfolio/web/self-control.webp`（225 KB，1080 宽 q82）
- `public/images/portfolio/web/嫉妒.webp`（139 KB）
- `public/images/portfolio-thumbs/self-control.webp`（8.1 KB，240×428 q80）
- `public/images/portfolio-thumbs/嫉妒.webp`（9.2 KB）

未改任何组件/样式：DriftWall、单图 viewer、TiltedCard 三处都从注册表派生。

## 验证

```powershell
pnpm exec tsc --noEmit     # 0 错误
pnpm build                 # 13/13 静态页生成通过
pnpm start --port 3000     # 生产服务，供下面脚本取图
node portfolio-update_20261203_v1/verify-new-works.cjs
```

验证脚本（CDP 无头 Chrome，一次只开一个实例）覆盖：

| 检查项 | 结果 |
|---|---|
| works 行前 10 条含 Self Control / 嫉妒 | ✅ |
| DriftWall tile 数 / 破图数 | 123 / 0 |
| tile 里出现 self-control.webp、嫉妒.webp | ✅ |
| hover → 单图 naturalWidth | 1080（self-control.webp） |
| 点击 → TiltedCard 浮层 | 加载成功（嫉妒.webp），ESC 可关 |
| 窄屏 900×1000 面板收进手机边框 | ✅ frameRatio 0.4543（1304:2866） |
| 4xx 响应 / 控制台错误 | 0 / 0 |

截图：`verify_20261203_overview_desktop.png`、`verify_20261203_single_selfcontrol_desktop.png`、`verify_20261203_overlay_jealousy_desktop.png`、`verify_20261203_overview_narrow.png`、`verify_20261203_single_narrow.png`；结构化结果 `verify_20261203_report.json`（pass=true）。

DriftWall 整体偏暗与历史基线（`scripts/shrink36_overview_desktop.png`）一致，非本次改动引入。

## 待办

- commit + push（Vercel 自动部署）——需用户确认后执行。
