# 已废弃：本机 PowerShell 执行策略禁止运行 .ps1

线上验收改用同目录的 `verify-deploy-20261203.cjs`（node 起 curl.exe 走 `-x` 代理，无 npm 依赖）：

```powershell
node portfolio-update_20261203_v1/verify-deploy-20261203.cjs
# 结果写入 deploy-verify-20261203.txt / .json，pass=false 时退出码 1
```
