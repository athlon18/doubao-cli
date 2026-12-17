# doubao-ext

`doubao-ext` 是桌面 App 原生 CDP 通道入口：它不走 Headless 网页，也不 spawn 官方原生二进制 `doubao -p`；而是直接连接已登录桌面 App 的调试端口（CDP），通过 App 页面自己的 `/chat/completion` 通道发送消息，并复用 App 的会话、模型和工作环境选择。

## 远端设备路由

当桌面 App 连接了另一个 App 设备（例如另一台 Linux 机器上的原生服务）时，请求需要在 `agent_task_param` / `task_input_json` 里带上：

- `selected_device_id` / `task_input_json.selected_device.device_id`
- `selected_app_id` / `task_input_json.selected_device.app_id=数字`
- `local_device_id` 保持为发送端桌面 App 的设备 id（来自页面 runtime 参数）
- `general_task_param.server_do_compare: true`，并且不发送 `agent_task_param_change` / `need_modify_conversation`，否则服务端会按发送端本地环境处理，工具落回本机

这些字段由 `src/protocol.mjs` 的 `conversationExt` 在 `taskContext.deviceId` 存在时生成。

## 配置

- `DOUBAO_CDP_ENDPOINT`（或 `DOUBAO_EXT_CDP_ENDPOINT`）：桌面 App CDP 地址，默认 `http://127.0.0.1:9225`
- `DOUBAO_DATA_DIR`：可选，桌面 App user-data 目录，用于读取 profile 元数据
- `DOUBAO_EXT_DEVICE_ID`：新会话要路由到的目标设备 id；不设则使用当前桌面 App 本地环境
- `DOUBAO_EXT_APP_ID`：目标设备上的 App id（纯数字）
- `DOUBAO_EXT_DEVICE_NAME`：目标设备显示名
- `DOUBAO_EXT_HOME_DIR`：`task_input_json.home_dir`

续聊已存在会话时，如果没显式传环境变量，会沿用会话里已有的 `selected_device_id` / `selected_app_id`。

## 用法

```bash
# 新会话（本地桌面 App 环境）
doubao-ext --new -C /path/to/project --json "只回复 OK"

# 新会话，路由到另一个已连接的 App 设备
DOUBAO_EXT_DEVICE_ID=<device-id> DOUBAO_EXT_APP_ID=<app-id> \
  doubao-ext --new -C /path/to/project --json "用本地终端执行 hostname 和 pwd"

# 续会话
doubao-ext --resume <conversationId> -C /path/to/project --json "继续刚才的任务"
```

兼容参数：

- `-C/--cwd/--workspace <dir>`
- `--resume <conversationId>` / `--new`
- `--json` / `--output-format json`
- `--permission FullAccess` / `--permission-mode always_allow` / `AskOnRisk` / `AlwaysAsk`
- `--model`、`--effort`、`--timeout <秒>`
- `--runtime local`

输出 JSON：`platform=app-cdp`、`conversationId`、`status=completed|failed`、`reply.text`，失败时带 `error` / `message`。

## 本地部署提示

本地部署脚本可以把本机 CDP 地址、账号 profile 目录和目标设备 id 通过环境变量传给 `doubao-ext`，不要把这些值写进仓库源码。不同账号应使用各自的 App profile / 登录态，避免把消息发到其他账号的会话。