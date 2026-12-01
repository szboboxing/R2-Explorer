# MyFile Cloud Drive (based on R2-Explorer)

[中文](README.md) | [English](README.en.md)

A private cloud drive on Cloudflare: a Google Drive-like web UI plus a standalone WebDAV service, built on top of [R2-Explorer](https://github.com/G4brym/R2-Explorer).

## Live Services

| Service | URL | Description |
| --- | --- | --- |
| Web UI | https://myfile.chinacn.eu.org | Chinese UI, file management / preview / sharing |
| WebDAV | https://dav.chinacn.eu.org | Mount from mobile / desktop DAV clients (`admin` / `bbx******`) |

## Features

- **File management**: drag-and-drop upload, folder creation, rename, copy, delete, multipart upload for large files, share links (optional password / expiration)
- **In-browser preview**:
  - Images: auto-fit, **1:1 / zoom in / zoom out** toolbar, mouse-wheel zoom
  - **docx** rendering, native **PDF** preview
  - Text / Markdown / CSV / JSON / logs / email
  - Unsupported formats (doc, xls, ppt, zip, …) show a download hint
- **Type-matched icons** by extension (image / video / audio / PDF / document / spreadsheet / archive, …)
- **Mobile layout**: wrapping toolbar, secondary columns hidden on narrow screens, long filenames wrap
- **WebDAV**: standard protocol — folder browsing, upload/download, move/copy, locking
- **Security**: Basic auth, self-hosted on your own Cloudflare account, data in your own R2 bucket

## Deployment

Pushing to `main` deploys automatically (GitHub Actions → Cloudflare):

- Main app: `.github/workflows/deploy.yml` → `myfile.chinacn.eu.org`
- WebDAV: `.github/workflows/deploy-dav.yml` → `dav.chinacn.eu.org`

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for full steps, Cloudflare / GitHub configuration and common pitfalls.

## AI Deployment Prompts

Paste these prompts to an AI assistant (Trae / Claude / Copilot) to perform the action.

**Deploy after making changes:**
> After modifying the R2-Explorer code, commit and push to the main branch of https://github.com/szboboxing/R2-Explorer.git using HTTP/1.1 with a retry loop. GitHub Actions deploys to Cloudflare automatically. Wait 2 minutes, then verify with curl that myfile.chinacn.eu.org is updated and re-test the changed feature.

**Redeploy only (no code change):**
> Trigger the Deploy workflow (workflow_dispatch) of szboboxing/R2-Explorer, then verify myfile.chinacn.eu.org is online.

**WebDAV deployment:**
> The dav/ directory is a standalone WebDAV Worker. Pushing main with changes under dav/** auto-deploys to dav.chinacn.eu.org. Verify folder listing with a curl PROPFIND (admin/bbx******).

**Troubleshooting:**
> The myfile drive has an issue: [describe]. Code lives in the R2-Explorer repo — frontend packages/dashboard, backend packages/worker, WebDAV in dav/. Fix locally, verify with esbuild/build, push main to trigger auto-deploy, then verify with a browser or curl. Never just change code without verifying.

## Version

Current release **v1.1** — Chinese localization, image zoom preview, docx/PDF preview, type-matched icons, mobile layout, WebDAV folder fix.

Releases: https://github.com/szboboxing/R2-Explorer/releases/tag/v1.1

## License

MIT License — see [LICENSE](LICENSE). Based on [R2-Explorer](https://github.com/G4brym/R2-Explorer) (MIT).
