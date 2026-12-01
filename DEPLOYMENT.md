# MyFile 网盘部署指南（v1.1）

本仓库基于 [R2-Explorer](https://github.com/G4brym/R2-Explorer) 二次开发，包含两个独立的 Cloudflare Worker：

| 服务 | 域名 | 说明 |
| --- | --- | --- |
| MyFile 网盘 | `https://myfile.chinacn.eu.org` | 网盘主界面（中文），支持图片/docx/PDF 预览、文件管理、分享 |
| WebDAV | `https://dav.chinacn.eu.org` | 独立 WebDAV 服务（账号 `admin` / 密码 `bbx******`），供手机/电脑 DAV 客户端挂载 |

## 一、架构

```
GitHub 仓库 main 分支 push
        │
        ├─ .github/workflows/deploy.yml        → 构建 dashboard 源码 + Worker → 部署 myfile.chinacn.eu.org
        └─ .github/workflows/deploy-dav.yml    → 部署 dav/ 目录 Worker        → dav.chinacn.eu.org
```

- **主程序**：`packages/dashboard`（Vue3 + Quasar 源码构建，产物覆盖到 `packages/github-action/node_modules/r2-explorer/dashboard`），`packages/worker` 为后端 API。
- **WebDAV**：`dav/src/index.ts`（独立 Worker，绑定同一个 R2 bucket `myfile`）。
- **存储**：Cloudflare R2 bucket `myfile`。

## 二、前置准备（已配置好，仅供换账号/迁移时参考）

### 1. Cloudflare 侧
- 创建 R2 bucket：`myfile`
- 创建 API Token（权限：Workers 编辑、R2 编辑、Zone 自定义域名）
- 记录 Account ID

### 2. GitHub 仓库配置
**Secrets**（Settings → Secrets and variables → Actions → Secrets）：
- `CF_API_TOKEN`：Cloudflare API Token
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare Account ID

**Variables**（同页 Variables）：
- `R2EXPLORER_WORKER_NAME`：Worker 名称（如 `myfile`）
- `R2EXPLORER_CONFIG`：R2-Explorer 配置 JSON（含 basicAuth 等）
- `R2EXPLORER_BUCKETS`：bucket 配置（名称 + 绑定 + 公开域名）
- `R2EXPLORER_DOMAIN`：自定义域名 `myfile.chinacn.eu.org`

### 3. WebDAV 账号密码
直接写在 `dav/wrangler.toml` 的 `[vars]` 段（`USERNAME` / `PASSWORD`），改动后 push 即生效。

## 三、日常部署步骤（最常用）

### 方式 A：本地修改后推送（推荐）

```powershell
cd R2-Explorer
git add -A
git commit -m "你的改动说明"

# GitHub 直连经常被墙，用 HTTP/1.1 + 循环重试推送（一般 1~4 次内成功）
$env:GIT_TERMINAL_PROMPT='0'
for ($i=1; $i -le 8; $i++) {
  git -c http.version=HTTP/1.1 push https://github.com/szboboxing/R2-Explorer.git main 2>&1
  if ($LASTEXITCODE -eq 0) { break } else { Start-Sleep -Seconds 15 }
}
```

推送成功后 GitHub Actions 自动部署，约 2~3 分钟生效。

### 方式 B：手动触发（不改代码，重新部署）
GitHub 仓库 → Actions → 选 `Deploy` 或 `Deploy WebDAV` → Run workflow。

### 验证部署
```powershell
# 查看最近的部署状态
curl.exe -s "https://api.github.com/repos/szboboxing/R2-Explorer/actions/runs?per_page=4" | Select-String '"name"|"conclusion"'

# 网盘：首页 bundle 指纹变化即已更新
curl.exe -s https://myfile.chinacn.eu.org/ | Select-String 'assets/index\.[a-z0-9]+\.js'

# WebDAV：列根目录应能看到 doc/ 等文件夹
curl.exe -s -X PROPFIND -u admin:bbx****** -H "Depth: 1" https://dav.chinacn.eu.org/
```

## 四、部署提示词模板（复制给 AI 即可用）

**日常修改后部署：**
> 修改 R2-Explorer 代码后，提交并用 HTTP/1.1 循环重试推送到 https://github.com/szboboxing/R2-Explorer.git 的 main 分支，GitHub Actions 会自动部署到 Cloudflare。等 2 分钟后用 curl 检查 myfile.chinacn.eu.org 是否生效，并复验我改动的功能。

**只重新部署：**
> 触发 szboboxing/R2-Explorer 仓库的 Deploy workflow（workflow_dispatch），部署完成后验证 myfile.chinacn.eu.org 在线。

**WebDAV 部署：**
> dav/ 目录是独立 WebDAV Worker，push main 且涉及 dav/** 改动会自动部署到 dav.chinacn.eu.org。用 curl PROPFIND（admin/bbx******）验证文件夹能列出。

**排查问题：**
> myfile 网盘出现【描述问题】。代码在 R2-Explorer 仓库，前端 packages/dashboard、后端 packages/worker、WebDAV 在 dav/。请先本地改代码，esbuild/构建验证通过后推送 main 触发自动部署，再用浏览器或 curl 实测验证，不要只改代码不验证。

## 五、常见坑（本次踩过）

1. **推送失败 `Failed to connect to github.com`**：GFW 阻断，必须 `-c http.version=HTTP/1.1` + 重试。
2. **PDF 预览显示应用自身**：key 的 base64 含 `/` 拆断 API 路径，已用 `encodePath()`（`encodeURIComponent(base64)`）修复，新增 API 路径必须用它。
3. **上传只有 2 字节**：axios 把 File 当对象 JSON 化，上传前必须 `file.slice()` 转 Blob；中文化 patch 不能全局替换字符串。
4. **WebDAV 手机端看不到文件夹**：R2 `list` 带 `delimiter` 时文件夹在 `delimitedPrefixes` 不在 `objects`，且文件夹键带尾斜杠（`doc/`），查找要兼容 `doc` 与 `doc/`。
5. **改前端 UI 必须从源码构建 dashboard**，不能靠 patch 压缩后的 bundle。

## 六、版本

- **v1.1**（2026-11-28）：中文化、图片自适应缩放预览、docx/PDF 在线预览、文件类型图标、手机端排版、WebDAV 文件夹显示修复、二进制格式预览提示。
