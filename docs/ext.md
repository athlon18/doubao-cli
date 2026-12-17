# doubao-ext

本仓库 fork 自 [Fullstop000/doubao-cli](https://github.com/Fullstop000/doubao-cli)，在官方 Headless/桌面 CLI 基础上修复了 **Work / Office 办公模式任务通道**，并新增第一方命令 `doubao-ext`（也可以写成 `doubao ext`）。

## 它和原版 Headless 的区别

- `doubao-ext` 固定走 **Agent-GeneralTask / `flow.agent.general`**（和手机 App 办公模式同一任务通道），而不是原版 Headless 默认的 `flow.agent.shell`。
- 使用真实浏览器的 aid/device_id/web_id/fp/msToken/UA 指纹与登录 Cookie，避免旧 Headless 身份触发的 `710022004 LIMIT_TO_SEND_MESSAGE`。
- 默认 `--mode work --runtime local`：云端生成任务，工具调用（Bash / Read / Write / Edit / Glob / Grep 等）在本机 `--workspace` 执行。
- 默认 `--permission FullAccess` 且非交互自动确认（与手机 App 办公模式「全部允许」一致）；想逐次询问可加 `--ask`。
- 默认等待任务完成；`--background` / `--async` 可改为后台提交。
- 未显式指定 `--model` 时默认使用已验证可调用本地工具的 `豆包 2.1 Lite`（续聊/`--resume` 也可以单轮指定模型）。
- 接受桌面 CLI 兼容参数：`-C/--cwd <dir>`、`--output-format json`、`--permission-mode always_allow`、`--resume <conversationId>`。

## 用法

```bash
doubao-ext "看一下当前目录并跑测试" --workspace /path/to/project --json
doubao-ext "继续改刚才那个文件" --json
doubao-ext --new --workspace /path/to/project "开个新会话" --json
doubao-ext --resume 38460954987225858 "在原会话里继续" --json
doubao-ext --help
```

等价写法：

```bash
doubao ext "看一下当前目录并跑测试" --workspace /path/to/project --json
doubao headless ext "看一下当前目录并跑测试" --workspace /path/to/project --json
```

`doubao-ext` 默认继续当前保存的会话；没有保存会话时新建。CLI1 / CLI2 使用不同的 `HOME`（或 `--profile <name>`）即可各自独立保存登录会话与当前对话：

```bash
# CLI1：root 默认
doubao-ext --new "只回复 OK" --json

# CLI2：独立 HOME / 独立配置目录
HOME=/data/doubao_acct2 doubao-ext --new "只回复 OK" --json
```

首次使用前需要完成 Headless 登录；登录会话文件需要包含来自真实登录浏览器的指纹（`session.json` 中的 `fingerprint` 字段，含 aid / device_id / web_id / fp / msToken 等），否则任务模式会被拒绝或退回旧 shell 通道：

```bash
doubao headless login
```

## 验证方式

```bash
# 1) 普通任务回复成功，会话 ext.bot_state 应为 Agent-GeneralTask / flow.agent.general
doubao-ext --new --workspace /tmp/ext-smoke --json "只回复四个字：EXT通"

# 2) 本地工具执行（FullAccess 自动确认）
doubao-ext --new --workspace /tmp/ext-smoke --json "请直接调用 Bash 工具执行：printf 'OK\n' > /tmp/ext-smoke/check.txt && cat /tmp/ext-smoke/check.txt。然后只回复命令输出。"
cat /tmp/ext-smoke/check.txt
```

> 注意：同一个账号/设备上的本地 runtime SSE 会广播同一 device 下不同会话的帧；请让 `doubao-ext` 串行执行，不要并发开多个进程。若某次运行超时，云端可能稍后才生成工具调用；下次连接会收到旧会话的残留帧，当前进程会按 sandbox/conversation 标识忽略它们。给足 `--timeout`（官方默认时长）即可。

其他命令、参数和说明与上游一致，见 [README](../README.md) 和 [Headless 文档](headless.md)。

## 队列/等待行为

对已有会话使用 `--resume`（或默认当前会话）发消息时，`doubao-ext` 会先检查该会话上一轮是否仍在运行。若仍在运行，就按“队列”语义等待上一轮结束再发送，不会用新消息去引导/打断正在跑的长任务；等待时间受 `--timeout` 约束（默认 120 秒，loop 调用传 86400 秒）。
