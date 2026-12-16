# doubao-ext

本仓库 fork 自 [Fullstop000/doubao-cli](https://github.com/Fullstop000/doubao-cli)。原代码和命令不变，只新增一个命令：`doubao-ext`（也可以写成 `doubao ext`）。

`doubao-ext <message>` 等价于：

```bash
doubao headless sessions create <message> --mode work --runtime local
```

固定使用 Work/办公模式提交；默认在本机执行（`--runtime local`），加 `--runtime cloud` 切到云端。其余参数沿用 `doubao headless sessions create`。

## 用法

```bash
doubao-ext "看一下当前目录并跑测试" --workspace /path/to/project --wait --json
doubao-ext "整理这份文档" --runtime cloud --wait
doubao-ext --help
```

等价写法：

```bash
doubao ext "看一下当前目录并跑测试" --workspace /path/to/project --wait --json
doubao headless ext "看一下当前目录并跑测试" --workspace /path/to/project --wait --json
```

需要先完成 Headless 登录：

```bash
doubao headless login
```

其他命令、参数和说明与上游一致，见 [README](../README.md) 和 [Headless 文档](headless.md)。
