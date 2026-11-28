# MyFile 网盘（基于 R2-Explorer）

[中文](README.md) | [English](README.en.md)

一个部署在 Cloudflare 上的私人网盘：类 Google Drive 界面 + 独立 WebDAV 服务，基于 [R2-Explorer](https://github.com/G4brym/R2-Explorer) 二次开发。

## 在线服务

| 服务 | 地址 | 说明 |
| --- | --- | --- |
| 网盘主界面 | https://myfile.chinacn.eu.org | 中文界面，文件管理 / 预览 / 分享 |
| WebDAV | https://dav.chinacn.eu.org | 手机 / 电脑 DAV 客户端挂载（`admin` / `bbx123321`） |

## 功能特性

- **文件管理**：拖拽上传、新建文件夹、重命名、复制、删除、大文件分片上传、分享链接（可设密码 / 有效期）
- **在线预览**：
  - 图片：自适应窗口，工具条支持 **1:1 / 放大 / 缩小**，滚轮缩放
  - **docx** 在线渲染、**PDF** 原生预览
  - 文本 / Markdown / CSV / JSON / 日志 / 邮件
  - 不支持的格式（doc、xls、ppt、zip 等）提示下载
- **文件图标**按扩展名匹配（图片 / 视频 / 音频 / PDF / 文档 / 表格 / 压缩包等）
- **手机端适配**：窄屏自动换行、隐藏次要列、文件名可换行
- **WebDAV**：标准协议，支持文件夹浏览、上传下载、移动复制、锁
- **安全**：Basic 认证，自托管在自己的 Cloudflare 账号，数据存自己的 R2

## 部署

推送 `main` 分支即自动部署（GitHub Actions → Cloudflare）：

- 主程序：`.github/workflows/deploy.yml` → `myfile.chinacn.eu.org`
- WebDAV：`.github/workflows/deploy-dav.yml` → `dav.chinacn.eu.org`

详细步骤、Cloudflare / GitHub 配置、常见坑见 **[DEPLOYMENT.md](DEPLOYMENT.md)**。

## AI 部署提示词

把下面提示词直接发给 AI（如 Trae / Claude / Copilot），即可完成对应操作。

**日常修改后部署：**
> 修改 R2-Explorer 代码后，提交并用 HTTP/1.1 循环重试推送到 https://github.com/szboboxing/R2-Explorer.git 的 main 分支，GitHub Actions 会自动部署到 Cloudflare。等 2 分钟后用 curl 检查 myfile.chinacn.eu.org 是否生效，并复验我改动的功能。

**只重新部署（不改代码）：**
> 触发 szboboxing/R2-Explorer 仓库的 Deploy workflow（workflow_dispatch），部署完成后验证 myfile.chinacn.eu.org 在线。

**WebDAV 部署：**
> dav/ 目录是独立 WebDAV Worker，push main 且涉及 dav/** 改动会自动部署到 dav.chinacn.eu.org。用 curl PROPFIND（admin/bbx123321）验证文件夹能列出。

**排查问题：**
> myfile 网盘出现【描述问题】。代码在 R2-Explorer 仓库，前端 packages/dashboard、后端 packages/worker、WebDAV 在 dav/。请先本地改代码，esbuild/构建验证通过后推送 main 触发自动部署，再用浏览器或 curl 实测验证，不要只改代码不验证。

## 版本

当前版本 **v1.1** — 中文化、图片缩放预览、docx/PDF 预览、图标匹配、手机排版、WebDAV 文件夹修复。

发布页：https://github.com/szboboxing/R2-Explorer/releases/tag/v1.1

## 许可

MIT License，详见 [LICENSE](LICENSE)。基于 [R2-Explorer](https://github.com/G4brym/R2-Explorer)（MIT）。
