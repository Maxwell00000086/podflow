# Maxwell POD Studio · Agent 接入

**Maxwell　/　0.4.0　/　本地任务协议 v1**

## 我想看进展

双击 Windows 桌面上的 Maxwell POD Studio，打开「Agent 进度」。左边是执行者、已完成步骤、最近一次更新和时间线。右边默认展示清单中的全部生产图片，包括旧样片。点击一项任务会切到「本任务」，点「全部」返回。点图可核对原始像素、路径和审核状态。

桌面端打开且可见时约每 2 秒检查一次本地文件。重新显示窗口会再次检查。同步时间是最近一次读取这份记录的时间，任务时间来自执行者。15 分钟未回报只提示等待更新，不自行推断失败。窗口关闭后记录保留，后台没有常驻代理。

## 我想交给 Codex 或另一个 Agent

- **从对话开始**　让 Agent 打开包含 AGENTS.md 和 tools/agent.cjs 的项目目录，说明具体工作。首次读到项目说明时，它应提示有独立桌面版。后续进度按真实完成步骤更新。
- **从桌面开始**　点击「写需求」，填写任务名和限制，加入待认领列表，再点「复制交接语」粘贴到已载入同一仓库的对话。Agent 读取原需求、认领同一编号并继续回报。
- **其他工具**　提供 AGENTS.md、CLAUDE.md、GEMINI.md、.github/copilot-instructions.md 和普通命令行。只要工具能访问同一目录并执行 Node.js 20+，就可调用协议。若工具不读取入口文件，请在对话明确要求它先读 AGENTS.md。未实际接入的客户端没有自动回报，云端独立克隆也看不到本机的私有任务。
- **范围**　这套连接不启动或登录模型，不抓取聊天和思考过程，不自动生成图片、不扣费、不发布。桌面写需求只在本机排队。Agent 需要用户明确的任务范围，遇到未授权的外发、付费和发布要停下确认。

## 操作示例

在本项目目录打开 PowerShell。只执行与实际工作对应的命令。每次新工作使用独立 ID，以下测试编号仅为示例。

~~~powershell
node tools/agent.cjs info
pwsh -NoProfile -File tools/open-studio.ps1 -Check
pwsh -NoProfile -File tools/open-studio.ps1 -Agents
~~~

接收桌面任务时，把编号换成从工作台复制的值。先查看，再认领。不同执行者请使用不同的名称。

~~~powershell
node tools/agent.cjs show brief-0123456789ab
node tools/agent.cjs claim brief-0123456789ab --agent Codex --total 3
~~~

从对话新建任务时，下面展示一次三步的文字评审。只有完成相应步骤才写回。

~~~powershell
node tools/agent.cjs start review-09 --agent Codex --title "09 款设计评审" --total 3 --note "本次只整理方案"
node tools/agent.cjs progress review-09 --agent Codex --done 1 --note "已核对白模和袖带位置"
node tools/agent.cjs progress review-09 --agent Codex --done 2 --note "已整理不同构图"
node tools/agent.cjs finish review-09 --agent Codex --note "已完成评审，无新图"
~~~

受阻时使用 block 加 --note 说明具体原因。恢复时用 resume。无法完成时用 fail 加 --note。它们都需要任务 ID 和 --agent。完成和失败属于终止状态。任务文件按 ID 独立写入，同一时刻同一任务只接受一个写入者。执行者名称用于区分工作，不能当作身份认证。

## 商品图怎样出现

1. 在用户明确要求出图的情况下，将实际图片另存到本仓库 04_成图，按现有任务表将实际输入、版本、路径、审核状态等写入 03_出图任务 的 CSV。不要把本次复用的旧图计入新产出。
2. 用 PowerShell 7 运行下方刷新命令。完成后核对未关联数量和图片编号。桌面「全部」在下一次刷新时可见。
3. 在还未结束的任务上用 progress 或 finish 传入 --image，支持重复使用此参数。图片编号必须已登记，文件内容与清单一致。下面的编号为格式示例，不是实际成图。

~~~powershell
pwsh -NoProfile -File 工具/刷新图片清单.ps1
node tools/agent.cjs images
node tools/agent.cjs progress job-09 --agent Codex --done 2 --note "候选图已登记，等待核对" --image MX-009-D099-A001
~~~

工作台只显示已核对清单里的成图。图片审核和商品操作继续在原流程完成。任务写回不会修改商品库、批准底图或把商品加入 Shopify。清单无新记录时检查运行脚本的位置、任务 CSV、实际图片和编号。图片被替换后先复核版本，再刷新清单。

## 文件范围

- 源码版的桌面程序在 dist/Maxwell，Agent 使用其上两层的项目根。便携版直接使用 exe 旁带有 tools/agent.cjs 的目录。两个副本各有自己的任务目录。以进度页底部显示的目录为准。
- .maxwell/jobs 下每个 JSON 文件是一条本机任务。保留最近 40 次更新和原始需求。完整需求用 show 查看。任务数据、03_出图任务、04_成图、06_CSV 和 .local 都不进入源码包。
- 06_CSV/图片清单.csv 保留完整业务记录。06_CSV/Maxwell-gallery.json 只含图片索引和校验字段。桌面窗口仅按清单哈希读取 04_成图 下的文件，应用内的媒体地址由桌面程序本地响应。未映射整个磁盘。
- 商品工作区仍使用原有 WebView2 数据目录。工作区备份 JSON 和本地 Agent 任务文件分开保存。换电脑时按需另行备份本机任务与图表文件夹。
- 纯源码可运行 npm test。Windows 环境运行 pwsh -NoProfile -File desktop/build.ps1 -CheckBuild 可在隔离目录验证真实桌面交接。随附私人参考样本的开发环境可加 -PrivateImages 验证历史三图和第 09 张白模。
