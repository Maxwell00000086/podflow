# PODFLOW

**By [Maxwell](https://github.com/Maxwell00000086) · Windows x64 · v0.15.0 · [MIT](LICENSE)**

[Automatic panel mapping](docs/自动分片映射.md) · [简体中文](README.md) · [Download the stable source ZIP](https://github.com/Maxwell00000086/podflow/archive/refs/heads/main.zip)

PODFLOW is a Windows desktop workbench for print-on-demand apparel. Start with a garment photo, approve a reusable blank, and use Codex, ChatGPT web, or both to create design variants. Review the images, group them into products, and export WebP and PNG images alongside a Shopify product CSV. The current interface is in Simplified Chinese.

Open **Agent 进度 → 批量生产** to select samples from several runs on the same approved blank within the current product or reference. Choose **按样扩款** for new variations per sample, or **已有图建款** to turn selected images into separate product drafts with shared sizes and prices at no additional generation cost. Review the first group or choose a continuous run. Upload one image format and match real image URLs before exporting the Shopify product CSV.

Open **检查更新** in the desktop toolbar to choose stable or beta. Updating needs Git for Windows and the local build tools. The app backs up all desktop workspaces and production records, builds in a separate folder and switches only after the new window verifies the original workspace. The existing Git branch stays in place. See [desktop updates](docs/桌面更新.md) for migration from older versions.

Choose a light, unprinted garment with two visible sleeves. Panel mapping accepts isolated tops, model photos, hoodies and zip jackets. A read-only Codex vision step locates the garment panels, foreground and hardware. Check hair, fingers, pocket edges, drawstrings and zipper openings at full size. A local renderer applies the flat print to the blank. Reusing the same blank in the same workspace reuses its geometry. To skip image generation, supply an existing print. Complex model photos can still use whole-garment editing.

## Image delivery

Codex returns generated files directly. Selecting web or mixed mode checks for the local Chrome connector and displays setup steps on first use. If your service agreement permits automated output retrieval, you can enable automatic downloads for the batch. Otherwise click Download on each web result. The workbench validates files, closes its own task tabs when safe, records the results and runs the selected reviews before opening the next wave. See [browser setup and recovery](docs/网页生图.md).

## Install

For a fresh install on Windows 10 or 11 x64, run the commands below in PowerShell. If your desktop app already has **检查更新**, choose **正式版** (stable), check that the target is `main` and click **备份并更新**.

~~~powershell
git clone --branch main https://github.com/Maxwell00000086/podflow.git
Set-Location podflow
.\Setup.cmd
~~~

You can also extract the source ZIP and double-click **Setup.cmd**. The installer checks Node.js 22+, PowerShell 7.2+, .NET Framework 4.8 and WebView2. Review any prompts for missing components. The first desktop build downloads the WebView2 SDK from NuGet. Use a writable folder.

For Codex generation, sign in to the Codex CLI with a ChatGPT account that has image generation access and available usage. In a trusted checkout, an agent with local command access that follows [AGENTS.md](AGENTS.md) can start the desktop app through `tools/first-run.ps1`. Cloning the repository alone does not start the app.

To try the interface without a desktop build, open `index.html` in Edge or Chrome. You can prepare tasks, create local previews and export files. Direct agent execution requires the desktop app. Browser and desktop data are stored separately.

## Your first product

1. **A · 素材库** — Import a garment photo. Add references from images, a product CSV, or a public product page.
2. **B · 版型底图** — Mark the old artwork for removal. Keep the fabric color or use a neutral white blank. Check seams, sleeves, folds, texture and light before approval.
3. **C · 主题设计** — Choose a theme, add personal text or design notes, and select 1, 2, 4, 8 or a custom count of 1–300 images per design. Review each result for visual similarity and garment distortion.
4. **D · 商品与规格** — Group designs as color variants of one product or use **Agent 进度 → 本批分款** to turn selected images into separate product drafts. Each product has an SPU, and each sellable combination has its own SKU.
5. **E · 批量导出** — Download both WebP and PNG. Upload one set to Shopify Files, match the public HTTPS image URLs, and check the product details. Start with a small import using `shopify-draft.csv`.

One design in two colors and three sizes makes six SKUs. The two image formats are alternate exports of the same artwork. Check print dimensions and panel placement with your supplier before production.

## Execution and data

- In step C, open the Codex design dialog and choose **100 张 · 25 × 4** for 25 named Codex sessions with 4 image jobs each. The preview shows how many groups and images can run at once. The local estimate changes with available resources. Account and service limits still apply.
- Independent visual review uses a fresh read-only Codex session to compare the blank with up to four registered candidates. It is selected by default for product images and consumes model allowance. You can turn it off before confirming. Uncertain results pause new assignments. Use **与底图对照** for synchronized zoom and inspect the evidence before accepting an image.
- Preview each coordinator's instructions and each image prompt before submitting. The 100-image preset sends four proofs first and holds the other 96 until you approve the next round. Choose **先出 1 张** to test an unfamiliar blank. Suspected duplicates and aspect ratio changes pause new assignments. Check sleeve seams, folds and artwork against the blank by eye.
- Sequential mode is the default. Direct parallel mode starts a separate temporary Codex job for each image. Grouped mode adds a persistent coordinator conversation per group using experimental [Codex App Server](https://learn.chatgpt.com/docs/app-server) tools. Each coordinator consumes additional model allowance. Its only production action is dispatching its assigned group once. Use **Agent 进度 → 主会话记录** to open the corresponding conversation in a compatible desktop app.
- All modes reuse the approved blank. Each image gets a separate prompt and record. On failure or a duplicate, new work stops and active requests can finish. Pause drains current jobs. Stop attempts cancellation. Confirming a resume sends only items that were never dispatched. Review failed and blocked jobs separately.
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
