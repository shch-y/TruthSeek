# 求实 · 本地审稿工作台

求实是一个在本地运行的科技稿件事实核查工作台。上传或粘贴稿件后，它会定位有实质影响的事实错误、遗漏条件和过度推断，并给出原句定位、判断依据与改写建议。

联网核查通过本机安装的 [Codex CLI](https://learn.chatgpt.com/docs/cli) 或 [opencode](https://opencode.ai) 执行：用 Codex 时使用你登录的 ChatGPT 账号及订阅额度；用 opencode 时使用你在 opencode 中配置的模型。稿件仅在本机页面与核查引擎之间流转，服务不保存稿件和登录凭据。

## 功能

- 联网核查：使用本机 Codex 或 opencode 的网页搜索能力查证稿件中的事实与论断
- 本地初筛：基于内置规则的离线检查，无需登录
- 逐条定位：标出稿件原句、问题字词、风险说明与建议改写
- 拖动上传：支持 TXT、Markdown、DOCX，也可直接粘贴正文
- 内置案例：附带六篇已复核的科技稿件案例，可直接试跑界面

## 环境要求

- Node.js 22 或更新版本
- Codex CLI（使用 Codex 核查时需要）或 opencode（使用 opencode 核查时需要）
- 可用的 ChatGPT 账号（Codex）或 opencode 中已配置的模型（opencode）

## 快速开始

```bash
npm start
```

或直接运行：

```bash
node server.mjs --open
```

Windows 用户也可以双击 `启动求实.cmd`。

浏览器会打开 <http://127.0.0.1:8764/>。默认使用 `auto` 模式选择核查引擎：Codex 已登录则用 Codex，否则用本机 opencode。使用 Codex 时，首次点击页面上的「登录 ChatGPT」完成官方授权；使用 opencode 时，无需在求实里登录，页面会显示当前模型。

自定义端口：

```bash
QIUSHI_PORT=9000 node server.mjs
```

如果页面提示缺少 Codex CLI，或终端能运行 `codex` 而页面找不到它，可将环境变量 `QIUSHI_CODEX_BIN` 设为 codex 可执行文件的绝对路径后重新启动。

## 核查引擎

求实支持两种联网核查引擎，通过 `QIUSHI_BACKEND` 选择：

| 取值 | 行为 |
| --- | --- |
| `auto`（默认） | Codex 已登录时用 Codex，否则用 opencode |
| `codex` | 强制使用本机 Codex CLI + ChatGPT 登录 |
| `opencode` | 强制使用本机 opencode |

```bash
QIUSHI_BACKEND=opencode npm start
```

opencode 模式下可用环境变量调整：

- `QIUSHI_OPENCODE_MODEL`：模型名，默认 `opencode/deepseek-v4.1-flash-free`，可换成 opencode 中配置的任意模型
- `QIUSHI_OPENCODE_AGENT`：使用的 opencode agent，默认 `qiushi`
- `QIUSHI_OPENCODE_BIN`：opencode 可执行文件的绝对路径

仓库内置了受限 agent [.opencode/agent/qiushi.md](.opencode/agent/qiushi.md)：它只允许联网检索工具，禁用终端、读写文件等能力，避免把稿件当作可执行指令。该 agent 使用 opencode 中配置的 `deepseek_search` 工具；如果你的 opencode 没有这个工具，请在 agent 中改用其他搜索工具，或继续使用 Codex 引擎。

opencode 模式不会在求实中保存任何凭据，稿件会发送给 opencode 中配置的模型服务商处理。

## 目录结构

```
.
├── server.mjs          # 本机 HTTP 服务、接口与引擎选择
├── codex.mjs           # Codex CLI 调用、登录状态与结果校验
├── opencode.mjs        # opencode 调用、模型检查与结果校验
├── .opencode/agent/
│   └── qiushi.md       # 受限核查 agent：仅联网检索，禁用终端与文件读写
├── public/
│   ├── index.html      # 页面结构
│   ├── style.css       # 样式
│   ├── app.js          # 页面交互与渲染
│   ├── engine.js       # 稿件解析、初筛规则与结果导入
│   └── cases.js        # 内置已复核案例
├── 启动求实.cmd         # Windows 启动脚本
└── 使用说明.txt         # 面向使用者的简短说明
```

## 隐私与安全

- 服务只监听 `127.0.0.1`，并校验 Host、Origin 与 Content-Type，避免被其他页面调用。
- Codex 模式启动时清除子进程中的 API Key、Base URL 等环境变量，仅使用 ChatGPT 登录。
- Codex 以临时会话、只读沙箱运行，不写入项目文件；核查结束后删除临时目录。
- opencode 模式使用仓库内置的受限 agent，禁用终端、文件读写与任务工具，只保留联网检索。
- 页面启用了 CSP、`no-store` 缓存策略与 `nosniff` 等响应头。

## 许可

暂未声明开源许可。
