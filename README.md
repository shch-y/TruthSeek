# 求实 · 本地审稿工作台

求实是一个在本地运行的科技稿件事实核查工作台。上传或粘贴稿件后，它会定位有实质影响的事实错误、遗漏条件和过度推断，并给出原句定位、判断依据与改写建议。

联网核查通过本机安装的 [Codex CLI](https://learn.chatgpt.com/docs/cli) 执行，使用你登录的 ChatGPT 账号及订阅额度，不依赖额外的 API Key。稿件仅在本机页面与 Codex 之间流转，服务不保存稿件和登录凭据。

## 功能

- 联网核查：使用本机 Codex 的网页搜索能力查证稿件中的事实与论断
- 本地初筛：基于内置规则的离线检查，无需登录
- 逐条定位：标出稿件原句、问题字词、风险说明与建议改写
- 拖动上传：支持 TXT、Markdown、DOCX，也可直接粘贴正文
- 内置案例：附带六篇已复核的科技稿件案例，可直接试跑界面

## 环境要求

- Node.js 22 或更新版本
- Codex CLI（联网核查需要，本地初筛不需要）
- 可用的 ChatGPT 账号（联网核查需要）

## 快速开始

```bash
npm start
```

或直接运行：

```bash
node server.mjs --open
```

Windows 用户也可以双击 `启动求实.cmd`。

浏览器会打开 <http://127.0.0.1:8764/>。首次使用联网核查时，点击页面上的「登录 ChatGPT」完成官方授权；如果本机 Codex CLI 已登录，可直接使用。

自定义端口：

```bash
QIUSHI_PORT=9000 node server.mjs
```

如果页面提示缺少 Codex CLI，或终端能运行 `codex` 而页面找不到它，可将环境变量 `QIUSHI_CODEX_BIN` 设为 codex 可执行文件的绝对路径后重新启动。

## 目录结构

```
.
├── server.mjs          # 本机 HTTP 服务与接口
├── codex.mjs           # Codex CLI 调用、登录状态与结果校验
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
- 启动时清除 Codex 子进程中的 API Key、Base URL 等环境变量，仅使用 ChatGPT 登录。
- Codex 以临时会话、只读沙箱运行，不写入项目文件；核查结束后删除临时目录。
- 页面启用了 CSP、`no-store` 缓存策略与 `nosniff` 等响应头。

## 许可

暂未声明开源许可。
