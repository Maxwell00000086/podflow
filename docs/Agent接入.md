# Maxwell POD Studio · Agent 接入

**Maxwell　/　0.7.0　/　本地任务协议 v1**

## 克隆后的自动启动

首次在可信的 Windows x64 仓库中接手任务时，先告诉用户「Maxwell POD Studio 有独立桌面窗口，Agent 进度里可查看任务和生产图片」，随即在仓库根目录执行 `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File tools/first-run.ps1`。自动检查、构建并启动，已有当前版本窗口则沿用。确认命令结果后用 `node tools/agent.cjs info` 核对当前仓库。只在首次执行一次，用户要求只读、不启动或环境没有交互桌面时跳过。缺少基础组件时脚本会打开 Setup.cmd 提示安装。此时只报告缺项及向导状态，避免重复启动。启动不代表授权登录、运行模型、上传或发布。

Git 只负责取回文件。上述流程由能读取仓库指令并运行本机命令的 Agent 执行。首次构建运行本地测试，下载并校验指定 WebView2 SDK。没有自动安装系统软件、登录或调用模型的步骤。检查构建时可追加 `-NoLaunch`。已构建的便携版使用根目录程序。应用通过 [商品参考与属性说明](参考与属性.md) 中的入口读取链接和发起任务。

## 我想看进展

双击 Windows 桌面上的 Maxwell POD Studio，打开「Agent 进度」。在上方选择商品或素材。左边是执行者、已完成步骤、最近一次更新和时间线。右边只显示本流程关联图片。点击一项任务会切到「本任务」，点「本流程」返回。点图可核对原始像素、路径和审核状态。

桌面端打开且可见时约每 2 秒检查一次本地文件。重新显示窗口会再次检查。同步时间是最近一次读取这份记录的时间，任务时间来自执行者。15 分钟未回报只提示等待更新，不自行推断失败。窗口关闭后记录保留，后台没有常驻代理。

## 工作台直接执行

- 在「Agent 进度 → 新建任务」选择文字方案、底图或商品图，查看附件后直接点 Codex。已保存的文字任务可以点「选择 Agent 执行」。只存文字不保存附件，执行前再选择文件。
- 从「版型底图 → 用 Codex 做底图」自动带入原图和处理要求。已经存在同类白模时，先考虑复用。重复制作须在窗口中明确选择。完成后点击核对并采用，确认才会将新底图带到主题设计。
- 从「主题设计 → 用 Codex 制作整衣满版」自动带入当前已核对底图、当前订单的实际变量、配色与可选图案。只提交当前这一份。填写的个性化文字和选中附件会发送到对应服务，请确认允许使用。保持其他订单本地保存。
- 文字方案显示最终回复。可点「修改方案」或「用方案制作商品图」。进入下一步会预填要求，提交前可删减，只留一个希望执行的方案。超长回复建议自行核对预填部分。图片版只处理一张，回传后在「本任务」中点击查看。核对并转入商品会绑定对应 SPU，尚未指定商品时创建草稿，继续填写色码、尺寸、价格并选用主图。不会自动上传、上架或写入工厂。
- 一次只运行一个本地步骤，执行过程中可停止。停止不会保证撤销已经提交的调用。超时或失败不自动重试。重新执行会新建任务，已有结果仍保留。每次调用使用独立上下文，上一步通过所见表单内容和所选附件交接，不依赖当前聊天记录。

## 执行者与回报

- Codex 使用 ChatGPT 登录状态和 [CLI 非交互模式](https://developers.openai.com/codex/noninteractive/)，只读运行，按真实事件显示步骤，文字任务关闭生图功能。图片功能检测依据本机开关和 PowerShell 7，不能保证当前账户额度或模型服务可用。图像服务的最终执行效果须用一次实际出图单独验收。
- Claude Code 为可选的无附件文字执行者，按 [官方 CLI](https://code.claude.com/docs/en/cli-reference) 的登录与输出参数探测。其他 Agent 继续使用下方文件协议。桌面程序不能凭一个名字调用任意模型。
- 文本和图片任务分别限时 5 分钟、15 分钟。UI 只显示阶段和最终回复，任务及实际要求留在 .maxwell/jobs。工作台不复制聊天历史和账号凭据。关闭窗口不会保证终止独立执行器，请先使用停止按钮。
- 出图以当前会话的 generated_images 子目录中新出现的唯一 PNG 或 JPEG 为依据。若 CLI 改变输出目录、出现多张或没有文件，会提示检查，不猜测归属。若候选已保存但 CSV 登记失败，先修正记录，再点「重新登记已有图」，无需再请求图片。工作台记录发给 Codex 的实际指令，不推测模型内部改写。
- 审核采纳只影响已保存工作区。自动生成的图片索引保留初始候选状态。任务编号记录产生过程，已保存设计沿用原商品编号，未审核图片不会直接成为商品主图。

## 商品任务范围

桌面窗口以工作区和 SPU 或素材编号为入口，仅读取 .maxwell/flows 下对应目录指向的任务，以及已关联到底图、设计或媒体的任务。未绑定的仓库维护任务不会混入商品。历史任务文件保留，未建立索引且没有明确关联时用 show 和已知编号查看。

CLI 的 info 默认只报告安装情况。按商品查询可用 `node tools/agent.cjs info --space main --spu MX-015-D701`。新建任务时也可在 start 后附同样的范围参数。按版型查询把 --spu 与编号改为 --ref MX-015。新工作区的 space 使用备份中对应的工作区 ID。不要把其他商品作为本次任务的上下文。

## 其他 Agent 的命令行示例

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
node tools/agent.cjs start review-09 --space main --ref MX-009 --agent Codex --title "09 款设计评审" --total 3 --note "本次只整理方案"
node tools/agent.cjs progress review-09 --agent Codex --done 1 --note "已核对白模和袖带位置"
node tools/agent.cjs progress review-09 --agent Codex --done 2 --note "已整理不同构图"
node tools/agent.cjs finish review-09 --agent Codex --note "已完成评审，无新图"
~~~

受阻时使用 block 加 --note 说明具体原因。恢复时用 resume。无法完成时用 fail 加 --note。它们都需要任务 ID 和 --agent。完成和失败属于终止状态。任务文件按 ID 独立写入，同一时刻同一任务只接受一个写入者。执行者名称用于区分工作，不能当作身份认证。

## 商品图怎样出现

1. 在用户明确要求出图的情况下，将实际图片另存到本仓库 04_成图，按现有任务表将实际输入、版本、路径、审核状态等写入 03_出图任务 的 CSV。不要把本次复用的旧图计入新产出。
2. 用 PowerShell 7 运行下方刷新命令。完成后核对未关联数量和图片编号。再把图片编号绑定到当前流程的任务，随后可在桌面查看。
3. 在还未结束的任务上用 progress 或 finish 传入 --image，支持重复使用此参数。图片编号必须已登记，文件内容与清单一致。下面的编号为格式示例，不是实际成图。

~~~powershell
pwsh -NoProfile -File 工具/刷新图片清单.ps1
node tools/agent.cjs info --space main --spu MX-009-D099
node tools/agent.cjs progress job-09 --agent Codex --done 2 --note "候选图已登记，等待核对" --image MX-009-D099-A001
~~~

工作台只显示已核对清单里的成图。图片审核和商品操作继续在原流程完成。任务写回不会修改商品库、批准底图或把商品加入 Shopify。清单无新记录时检查运行脚本的位置、任务 CSV、实际图片和编号。图片被替换后先复核版本，再刷新清单。

## 文件范围

- 源码版的桌面程序在 dist/Maxwell-0.7，Agent 使用其上两层的项目根。便携版直接使用 exe 旁带有 tools/agent.cjs 的目录。两个副本各有自己的任务目录。以进度页底部显示的目录为准。
- .maxwell/jobs 下每个 JSON 文件是一条本机任务。保留最近 40 次更新和原始需求。完整需求用 show 查看。任务数据、03_出图任务、04_成图、06_CSV 和 .local 都不进入源码包。
- 06_CSV/图片清单.csv 保留完整业务记录。06_CSV/Maxwell-gallery.json 只含图片索引和校验字段。桌面窗口仅按清单哈希读取 04_成图 下的文件，应用内的媒体地址由桌面程序本地响应。未映射整个磁盘。
- 商品工作区仍使用原有 WebView2 数据目录。工作区备份 JSON 和本地 Agent 任务文件分开保存。换电脑时按需另行备份本机任务与图表文件夹。
- 纯源码可运行 npm test。Windows 环境运行 pwsh -NoProfile -File desktop/build.ps1 -CheckBuild 可在隔离目录验证真实桌面交接。随附私人参考样本的开发环境可加 -PrivateImages 验证历史三图和第 09 张白模。
