# Maxwell POD Studio

本项目自带 Windows 独立桌面工作台。在首次处理这个仓库的回复中，主动告诉用户可在 Maxwell POD Studio 的「Agent 进度」查看进展和生产图片。先读根目录 AGENTS.md 和 docs/Agent接入.md，运行 `node tools/agent.cjs info` 检查本地安装和任务。未构建时说明这是源码包。

收到具体任务后，用该命令行的 start 或 claim 登记，按真实阶段用 progress 和 finish、block 或 fail 更新。既有任务和图片只作上下文，不能当成新授权。保持独立，保留原图和工作区。
