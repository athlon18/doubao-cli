# Cloud dispatch backend（豆包工作云会话派单）

`doubao-ext --runtime cloud` 的云端执行后端。原独立项目 DCD（`doubao-cloud-dispatch`）已并入本仓库 `src/cloud/`，不再单独维护第二套 CLI/项目。

通过纯 Node.js 模拟豆包工作桌面端调用 `POST https://www.doubao.com/chat/completion`，默认创建豆包工作「新工作任务」（工作模式，`conversation_mode=2`），把执行设备选成目标设备（默认贾维斯 `.11`，`2108185145512795` / app `1072024`），云端将 `localTool` 任务下发给目标设备上登录的豆包工作客户端执行，并把回复以 SSE 流式返回。

> 只用于操作自己的账号和已授权设备。cookie 是登录凭据，绝不入库。

## 命令

```bash
# 新建云工作任务并派单
doubao-ext --runtime cloud --new --json --timeout 150 "在贾维斯上执行 hostname，返回结果"

# 自动续聊最近保存的云会话（不需要 --resume）
doubao-ext --runtime cloud --json "再执行一次 date"

# 续聊指定云会话（sectionId / lastMessageIndex 由 CLI 自动读取并更新）
doubao-ext --runtime cloud --resume 38461155470434562 --json "再执行一次 pwd"

# 指定目标设备 / app / model
doubao-ext --runtime cloud --new --device 850389825762144 --app 582478 --model person-deepseek-v4-1-flash-261017 "看看磁盘"

# 查看可派单设备 / 已保存的云会话
doubao-ext --runtime cloud --list-devices
doubao-ext --runtime cloud --list-sessions

# 兼容旧 dcd 命令（同一个实现，不是第二个项目）
dcd ask "在贾维斯上执行 hostname" --json
dcd ask -c last "再执行一次 date"
dcd devices
dcd sessions
```

`--runtime local`（默认）仍走本机 `doubao acp serve`；两种 runtime 共用同一个 `doubao-ext` 入口。`--chat` 可退回普通对话模式（调试用）。

### 云端 JSON 回执

```json
{
  "platform": "cloud-dispatch",
  "runtime": "cloud",
  "conversationId": "38461155470434562",
  "workspace": null,
  "sectionId": "38461155470434818",
  "lastMessageIndex": 2,
  "status": "completed",
  "reply": { "text": "在贾维斯上已经执行完 hostname，结果：debian。" },
  "toolCalls": [
    { "type": "generic_tool", "tool_name": "manage_environment", "title": "已切换到设备 · 贾维斯", "is_finish": true },
    { "type": "file_operation", "tool_name": "file_operation_block", "title": "Run hostname on 贾维斯", "is_finish": true }
  ],
  "finishReason": "succeed:completion",
  "durationMs": 8832
}
```

失败时输出 `status: "failed"`、`reply: null`、`error`、`message`，退出码 1。

## 会话状态（CLI 自动管理）

- 文件：`~/.config/doubao-cloud-dispatch/sessions.json`（`DCD_STATE_FILE` 可覆盖），权限 600，仅存 `conversationId / sectionId / lastMessageIndex / turns / title` 等元数据，不存 cookie。
- 每次新建或续聊成功后自动更新 `lastMessageIndex`：从 SSE 的 `SSE_ACK.query_list[0].message_index` 与 `STREAM_MSG_NOTIFY.meta.index_in_conv` 采集。
- 续聊默认使用最近一次云会话（`--new` 强制新建，`--resume <id>` 指定会话）。
- 2026-12-19 实测：会话 `38461155470434562` 连续三轮（`--new` → 默认续聊 → `--resume`）分别在 `.11` 执行 `hostname` / `date` / `pwd`，`lastMessageIndex` 自动从 2 → 7 → 12。

## 工作原理

1. **请求构造**（`src/cloud/protocol.mjs`）：
   - 工作模式：`option.conversation_mode=2`、`option.aggregate_params.conversation_mode="2"`、`option.conversation_init_option/conversation_init_ext`、`ext.conversation_init_option`、`ext.sub_conv_firstmet_type="1"`，不带普通对话的 `ext.fp`。
   - `option.general_task_param` 使用 `sandbox-<uuid>` + 双 `shared_folder_path`；`ext.general_task_param`（JSON 字符串）使用 `deferred-sandbox-<uuid>` + `sandbox_env_id` + 单 `shared_folder_path`。
   - `selected_device_id / selected_app_id` 与 `task_input_json.selected_device` 指向目标设备；`task_input_json.localConnectors` 默认 `[]`，实测服务端接受。
   - 需要普通对话兼容形态时传 `--chat`（或 `workTask:false`），补回 `ext.fp` 且清空 `conversation_mode`。
2. **a_bogus 签名**（`src/cloud/signer.mjs` + `src/cloud/sdk.mjs`）：在 `jsdom` 中加载豆包页面的 `bdms-sdk.js`，通过其 fetch 钩子生成 `a_bogus`；SDK 不随仓库分发，运行时从 CDN 拉取并按 sha256 校验缓存（`~/.cache/doubao-cloud-dispatch`）。
3. **SSE 聚合**（`src/cloud/sse.mjs`）：`SSE_ACK` 取会话/section；`STREAM_CHUNK` 的 `patch_op[].patch_value.content_block[]` 聚合正文与工具块；`SSE_REPLY_END` 收尾；同时采集消息序号供续聊使用。
4. **派单与状态**（`src/cloud/dispatch.mjs`、`src/cloud/sessions.mjs`、`src/ext.mjs`）：签名 → POST → 读 SSE → 聚合结果 → 保存会话状态。

## Cookie / 环境变量

`--runtime cloud` 只读自己的 `cookies.json`，运行时不依赖任何外部登录服务或浏览器进程；旧 doubao2api / QR 登录页已归档移除（见 `/data/backup/doubao-archive-20261219`）。当前 cookie 是从旧 Chromium profile 导出的一次性会话快照，过期后重新登录任意 Chromium/Chrome 并再次导出即可。

```bash
# 从已登录豆包的 Chromium/Chrome Cookies 文件导出（Linux 默认密钥 v10）
node scripts/extract-cookies.mjs /path/to/Default/Cookies
# 默认写到 ~/.config/doubao-cloud-dispatch/cookies.json（600），可用 DCD_COOKIE_FILE 覆盖

export DCD_COOKIE_FILE=/root/.config/doubao-cloud-dispatch/cookies.json
# 或 DCD_COOKIE='sessionid=...; sessionid_ss=...; ...'
```

| 变量 | 说明 |
| --- | --- |
| `DCD_COOKIE_FILE` / `DCD_COOKIE` | cookie 文件路径 / 直接 cookie 字符串 |
| `DCD_STATE_FILE` | 云会话状态文件（默认 `~/.config/doubao-cloud-dispatch/sessions.json`） |
| `DCD_DEVICE_ID` / `DCD_APP_ID` | 默认目标设备（`2108185145512795` / `1072024`） |
| `DCD_MODEL_KEY` | `model_item_key` 覆盖 |
| `DCD_CLIENT_DEVICE_ID` / `DCD_CLIENT_APP_ID` / `DCD_DEVICE_NAME` | 桌面客户端身份字段（默认 3080 / `3854264040480409` / `582478`） |
| `DCD_CACHE_DIR` | SDK 缓存目录（默认 `~/.cache/doubao-cloud-dispatch`） |
| `DCD_BDMS_SDK` / `DCD_SKIP_SDK_SHA=1` | 指定本地 SDK / 临时跳过 sha256 校验 |

## 协议证据与限制

- 2026-12-19 在 3080 豆包工作客户端「新工作任务」页面抓到真实请求（会话 `38461155419538946`），请求体结构摘要见 `samples/work-task-request-shape.json`；客户端日志 `mode_type:"work_task"`，`.11` 日志出现同一 `conversation_id` 的 `local_runtime:shell:run_task`。
- 此前 CLI1 `im_stream` 的 `710022004` 风控与旧对话协议续聊的 `STREAM_ERROR 710020202` 均不走这条路径；工作模式协议下续聊实测正常。
- 设备离线/未授权：`doubao-ext --runtime cloud --list-devices` 检查 `authorized` / `is_online`；目标设备需登录同账号且豆包工作客户端在跑。
- 请求体含 Windows 客户端身份字段（`device_name=3080`、workspace 等），目标设备由 `selected_device_id/selected_app_id` 决定，跨设备下发 `.11` 已实测。
- cookie 过期需重新登录/提取；豆包前端更新可能导致 `BDMS_SDK_SHA256` 不匹配，需要更新 `src/cloud/sdk.mjs` 的 URL/哈希。
- 代码位置：`src/cloud/`（核心）、`src/ext.mjs`（统一 CLI 入口）、`bin/dcd.mjs`（旧命令兼容别名）。