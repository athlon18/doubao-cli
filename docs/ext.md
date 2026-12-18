# 豆包统一执行入口（doubao-ext）

现行统一入口是 `/usr/local/bin/doubao-ext`，实现仓库在 `/data/doubao-ext`。CLI1 与 CLI2 共用同一套实现，CLI2 通过 `/usr/local/bin/doubao2-ext` 切换到 db2 的独立 HOME/XDG 后执行。

项目已合并原 DCD（`doubao-cloud-dispatch`）：同一入口通过 `--runtime local|cloud` 选择本机 ACP 或豆包工作云会话派单，不再维护两个独立项目。

## 入口与账号

| 入口 | 账号环境 | 说明 |
|---|---|---|
| `/usr/local/bin/doubao-ext` | CLI1（root） | 标准入口 |
| `/usr/local/bin/doubao2-ext` | CLI2（db2，独立 HOME/XDG） | CLI2 包装器，只做账号环境隔离 |

## 工作方式

### local（默认）

- 在当前 `HOME` 下启动本机 `doubao acp serve`，通过 stdio JSON-RPC 通信。
- 新会话使用 `session/new`；续聊使用 `session/load`，并通过本机会话映射兼容数值 `conversationId`。
- 发送消息使用 `session/prompt`，回复文本从 `session/update` 的 `agent_message_chunk` 汇总。
- 工具调用由当前账号的本机执行环境完成；`FullAccess` 映射到 `bypass_permissions`，`AskOnRisk` 映射到 `auto`，`AlwaysAsk` 映射到 `default`。
- 成功后把数值 `conversationId` 写回 `$HOME/.local/share/doubao_cli/ext-state.json`，供下次自动续聊。

### cloud（原 DCD，已并入）

- 模拟豆包工作桌面端调用 `POST https://www.doubao.com/chat/completion`，默认创建豆包工作「新工作任务」（工作模式 `conversation_mode=2`），在请求里选择目标设备（默认贾维斯 `.11`）。
- 云端把 `localTool` 任务下发给目标设备上的豆包工作客户端执行，CLI 聚合 SSE 返回；不依赖浏览器/CDP。
- 会话状态存 `$HOME/.config/doubao-cloud-dispatch/sessions.json`（`DCD_STATE_FILE` 可覆盖），每次成功后自动更新 `sectionId / lastMessageIndex`；续聊默认用最近会话，无需手传 section/index。
- 详细协议、环境变量与限制见 [cloud-dispatch.md](cloud-dispatch.md)。

## 用法

```bash
# local：新会话 / 续指定会话 / 自动续上一次
doubao-ext --new -C /data/homelab --json "执行任务"
doubao-ext --resume <conversationId> -C /data/homelab --json "继续任务"
doubao-ext -C /data/homelab --json "继续"

# cloud：新建 / 自动续聊最近 / 续指定会话
doubao-ext --runtime cloud --new --json "在贾维斯上执行 hostname"
doubao-ext --runtime cloud --json "再执行一次 date"
doubao-ext --runtime cloud --resume <conversationId> --json "继续任务"

# cloud 管理命令
doubao-ext --runtime cloud --list-devices
doubao-ext --runtime cloud --list-sessions

# CLI2 独立账号执行
doubao2-ext --runtime cloud --new --json "执行任务"
```

旧 `dcd` 命令（`dcd ask / devices / sessions`）保留为兼容别名，实际调用同一份 `doubao-ext --runtime cloud` 实现。

## 参数与回执

常用参数：`--runtime local|cloud`、`--new`、`--resume/-r <conversationId>`、`-C/--workspace/--cwd <dir>`、`--json/--output-format json`、`--permission-mode`、`--timeout <秒>`、`--model`、`--effort`；cloud 额外支持 `--device <id>`、`--app <id>`、`--chat`、`--list-devices`、`--list-sessions`。

- local JSON 回执：`platform=native-acp`、`conversationId`、`workspace`、`status=completed|failed`、`reply.text`。
- cloud JSON 回执：`platform=cloud-dispatch`、`runtime=cloud`、`conversationId`、`sectionId`、`lastMessageIndex`、`status=completed|failed`、`reply.text`、`toolCalls`、`finishReason`、`durationMs`。
- 失败时附带 `error` 和 `message`，退出码 1。

## 配置

- `DOUBAO_EXT_CLI`：底层 ACP CLI 可执行文件，默认 `doubao`。
- `HOME` / `XDG_DATA_HOME` / `XDG_CONFIG_HOME`：账号登录态隔离；CLI1、CLI2 必须各自独立。
- `JW_WORKSPACE`：工作区根目录；`JW_LOCK_WORKSPACE=1` 启用工作区硬锁。
- local 会话状态：`$HOME/.local/share/doubao_cli/ext-state.json`。
- cloud 会话状态：`$HOME/.config/doubao-cloud-dispatch/sessions.json`（`DCD_STATE_FILE` 可覆盖）。
- cloud cookie：`$HOME/.config/doubao-cloud-dispatch/cookies.json`（`DCD_COOKIE_FILE` / `DCD_COOKIE` 可覆盖）。

## 维护与验证

```bash
cd /data/doubao-ext && npm test
/usr/local/bin/doubao-ext --help
/usr/local/bin/doubao-ext --runtime cloud --list-devices
/usr/local/bin/doubao-ext --runtime cloud --list-sessions
/usr/local/bin/doubao2-ext --help
```

旧版本代码与文档已归档到 `/data/backup/doubao-legacy-20261218/`，不作为现行入口使用。