# doubao-ext

`doubao-ext` 是本机官方豆包 CLI 原生 ACP 通道入口：它在当前账号的 `HOME` 下拉起 `doubao acp serve`，通过本机 stdio JSON-RPC 直接复用官方 CLI 的原生云端会话、模型和本地工具执行环境。不再使用桌面 App CDP、不再依赖远端 Windows 机器，也不走 Headless 网页 `/chat/completion` 或 `doubao -p`。

## 工作方式

- 启动官方 CLI 自带的本机 ACP 服务：`doubao acp serve`（子进程，stdio JSON-RPC）。
- 新会话通过 ACP `session/new` 创建；续聊通过 `session/load` 载入已有会话（会先查询本机 ACP 会话映射，兼容旧数值 conversationId）。
- 发送消息走 ACP `session/prompt`，回复文本来自 `session/update` 的 `agent_message_chunk`。
- 工具调用由官方 CLI 原生引擎在 `workspace` 对应的本机环境执行；`FullAccess` 会切到 ACP `bypass_permissions` 模式，无需人工确认。
- 会话结束后从官方 CLI 的本机存储解析回数值 `conversationId`，写回 `ext-state.json`，供 `--resume` 下次续聊。

## 配置

- `DOUBAO_EXT_CLI`：可选，指定执行 `acp serve` 的 CLI 可执行文件；默认 `doubao`（从 `PATH` 查找）
- `HOME`：决定使用哪个账号的 CLI 登录态与本机状态（独立账号用各自的 `runuser`/`HOME` 包装脚本）

## 用法

```bash
# 新会话
doubao-ext --new -C /path/to/project --json "只回复 OK"

# 续指定会话
doubao-ext --resume <conversationId> -C /path/to/project --json "继续刚才的任务"

# 不带 --new/--resume 时，自动续 ext-state.json 里记录的上一个会话
doubao-ext -C /path/to/project --json "继续"
```

兼容参数：

- `-C/--cwd/--workspace <dir>`
- `--resume <conversationId>` / `--new`
- `--json` / `--output-format json`
- `--permission FullAccess` / `--permission-mode always_allow` / `AskOnRisk` / `AlwaysAsk`
- `--model`、`--effort`、`--timeout <秒>`
- `--runtime local`

输出 JSON：`platform=native-acp`、`conversationId`、`status=completed|failed`、`reply.text`，失败时带 `error` / `message`。

## 本地部署提示

本机部署脚本为每个账号设置独立的 `HOME` / `XDG_*` / `PATH`（例如通过 `runuser -u db2` 运行 db2 账号的 ext），不要把这些本机路径写进仓库源码。不同账号必须使用各自的 CLI 登录态，避免把消息发到其他账号的会话。