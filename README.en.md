# PODFLOW

**By [Maxwell](https://github.com/Maxwell00000086) · Windows x64 · v0.8.0 · [MIT](LICENSE)**

[简体中文](README.md) · [Download source](https://github.com/Maxwell00000086/podflow/archive/refs/heads/main.zip)

PODFLOW is a Windows desktop workbench for print-on-demand apparel. Start with a garment photo, approve a reusable blank, and use Codex to create design variants. Review the images, group them into products, and export WebP and PNG images alongside a Shopify product CSV. The current interface is in Simplified Chinese.

## Install

Run these commands in PowerShell on Windows 10 or 11 x64.

~~~powershell
git clone https://github.com/Maxwell00000086/podflow.git
Set-Location podflow
.\Setup.cmd
~~~

You can also extract the source ZIP and double-click **Setup.cmd**. The installer checks Node.js 22+, PowerShell 7.2+, .NET Framework 4.8 and WebView2. Review any prompts for missing components. The first desktop build downloads the WebView2 SDK from NuGet. Use a writable folder.

For direct image generation, sign in to the Codex CLI with a ChatGPT account that has image generation access and available usage. In a trusted checkout, an agent with local command access that follows [AGENTS.md](AGENTS.md) can start the desktop app through `tools/first-run.ps1`. Cloning the repository alone does not start the app.

To try the interface without a desktop build, open `index.html` in Edge or Chrome. You can prepare tasks, create local previews and export files. Direct agent execution requires the desktop app. Browser and desktop data are stored separately.

## Your first product

1. **A · 素材库** — Import a garment photo. Add references from images, a product CSV, or a public product page.
2. **B · 版型底图** — Mark the old artwork for removal. Keep the fabric color or use a neutral white blank. Check seams, sleeves, folds, texture and light before approval.
3. **C · 主题设计** — Choose a theme, add personal text or design notes, and select 1, 2, 4, 8 or a custom count of 1–100 images per design. Review each result for visual similarity and garment distortion.
4. **D · 商品与规格** — Group designs as color variants of one product or use **Agent 进度 → 本批分款** to turn selected images into separate product drafts. Each product has an SPU, and each sellable combination has its own SKU.
5. **E · 批量导出** — Download both WebP and PNG. Upload one set to Shopify Files, match the public HTTPS image URLs, and check the product details. Start with a small import using `shopify-draft.csv`.

One design in two colors and three sizes makes six SKUs. The two image formats are alternate exports of the same artwork. Check print dimensions and panel placement with your supplier before production.

## Execution and data

- Desktop jobs run sequentially and reuse the approved blank. Each image gets its own prompt and record. A failed, stopped or byte-for-byte duplicate result halts the batch. After the first image, remaining time is estimated from the current batch.
- Optional acceleration depends on the models and speeds available to your account. The app asks before applying it to the current batch. It can use more Codex allowance without shortening the image rendering step.
- Online tasks send the selected attachments and instructions to the chosen provider. Product references and the optional read-only Shopify Files lookup also require network access. PODFLOW does not publish listings or place fulfillment orders.
- The public source starts with an empty library. Personal images, credentials, project backups and production records stay out of the repository. Back up your workspace before moving it or restoring another backup.

## Development

The UI uses plain JavaScript and IndexedDB. The Windows shell uses WinForms and WebView2. No root-level npm install is required.

~~~powershell
npm test
npm run build
node tools/providers.cjs
pwsh -NoProfile -File desktop/build.ps1 -CheckBuild
~~~

[Setup](docs/新电脑安装.md) · [Batch generation](docs/数量与去重.md) · [Agent integration](docs/Agent接入.md) · [Shopify exports](docs/导出与验收.md) · [MIT License](LICENSE)
