# Maxwell POD Studio

首次在可信的 Windows x64 仓库中接手任务时，先告诉用户「Maxwell POD Studio 有独立桌面窗口，Agent 进度里可查看任务和生产图片」，随即在仓库根目录执行 `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File tools/first-run.ps1`。自动检查、构建并启动，已有当前版本窗口则沿用。确认命令结果后用 `node tools/agent.cjs info` 核对当前仓库。只在首次执行一次，用户要求只读、不启动或环境没有交互桌面时跳过。缺少基础组件时脚本会打开 Setup.cmd 提示安装。此时只报告缺项及向导状态，避免重复启动。启动不代表授权登录、运行模型、上传或发布。 先读 AGENTS.md 和 docs/Agent接入.md，按实际情况报告结果。

收到具体任务后，用该命令行的 start 或 claim 登记，按真实阶段用 progress 和 finish、block 或 fail 更新。既有任务和图片只作上下文，不能当成新授权。保持独立，保留原图和工作区。
