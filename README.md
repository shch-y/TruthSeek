# 求实 · 科技稿件核查阅读器

求实把已复核的科技报道整理成一个可阅读的核查流：首页只给标题和摘要，点进去是原文全文，有问题的句子在文中标出，旁边以批注的形式给出问题、建议表述和来源。

求实是一个面向读者的核查阅读器。仓库中的服务端接口仍保留本地核查能力（本地初筛 + Codex/opencode 联网核查）；读者版直接读取内置的已复核案例，不调用模型，也不需要登录。

![求实读者版](docs/reader-feed.png)

![原文全文与批注](docs/reader-detail.png)

## 功能

- **核查信息流**：标题、摘要、媒体、主题和问题类型，按「事实错误 / 表述修正 / 待补证据」筛选，支持搜索。
- **完整原文 + 批注**：详情页展示原文全文；有问题的句子在文中标出，右侧（移动端为下方）的批注卡给出问题、建议表述和来源。点击文中标出的句子可以跳到对应批注。
- **逐字差异**：能逐字对齐的句子，在文中标出删除、在批注中标出新增；无法逐字对齐时，红色标出原稿中的问题表述，批注单独给出改写建议。
- **来源可核对**：每条问题都附原句位置、风险说明和公开来源链接。
- **读者视角**：不出现「稿件第几行」这类审稿术语，统一为「文章标题」「导语」「某小节」等阅读定位。
- **核查流程页**：导入新报道后，按「前置过滤 → LLM 核查 → 生成批注」展示每一步；可以直接预览、加入本地信息流，或导出 JSON 永久加入仓库。
- **响应式**：桌面为信息流 + 侧栏，移动端自动单列。
- **无外部依赖**：读者版是静态页面，不需要数据库、账号或模型额度。

## 快速开始

```bash
npm start
```

或直接运行：

```bash
node server.mjs --open
```

Windows 用户也可以双击 `启动求实.cmd`。

浏览器会打开 <http://127.0.0.1:8764/>。只需要 Node.js 22 或更新版本；读者版不要求安装 Codex CLI 或 opencode。

自定义端口：

```bash
QIUSHI_PORT=9000 node server.mjs
```

## 添加或修改报道

所有内容在 [public/cases.js](public/cases.js)。每篇报道的结构：

```js
{
  id: "qbitai-claude",
  publisher: "量子位",
  title: "Claude 有 171 种情绪？研究结论被标题放大了",
  topic: "模型研究",
  articleLabel: "阅读稿件 · 量子位署名转载",
  url: "https://…",
  wechat: "https://…", // 可选
  report: {
    summary: "一句话说明这篇报道的问题。",
    findings: [{
      draftLocation: "文章标题",
      sentence: "原稿中的完整句子",
      claim: "其中实际有问题的连续字词",
      risk: "问题类型",
      status: "conflict", // conflict | qualified | pending
      reason: "为什么有问题",
      revision: "核查建议的表述",
      evidence: [{title: "来源标题", url: "https://…", location: "页码或章节", note: "来源说明了什么"}]
    }]
  }
}
```

`status` 的三种取值对应页面上的三种标签：

| 取值 | 页面标签 | 含义 |
| --- | --- | --- |
| `conflict` | 事实错误 | 与可靠的原始来源冲突 |
| `qualified` | 表述修正 | 遗漏条件、归因偏差或过度推断 |
| `pending` | 待补证据 | 暂时缺少可核对的关键来源 |

页面会在客户端计算原文与建议的差异，`claim` 必须出现在 `sentence` 中，`evidence[].url` 必须是可打开的 http(s) 链接。

原文全文在 [public/bodies.js](public/bodies.js) 中按 `id` 对应：

```js
{
  "qbitai-claude": {
    originalTitle: "原稿标题",
    paragraphs: ["第一段", "第二段"]
  }
}
```

`findings[].sentence` 需要能在 `paragraphs` 中找到（只忽略空白差异）；`draftLocation` 含「标题」的批注会锚定 `originalTitle`。原文来自公开报道，版权归原作者与媒体所有。

## 导入新报道与核查流程

打开顶部「核查流程」（或信息流里的「+ 导入新报道」），粘贴标题和正文即可走完整条流水线：

![核查流程](docs/pipeline.png)

1. **导入原文**：填写标题、媒体、主题、原文链接和正文。正文不要重复标题。
2. **前置过滤**（规则引擎，离线、即时）：在浏览器本地逐句扫描，产出「候选问题」。它只负责找可疑处，不判断真假。
3. **LLM 核查**（本机 Codex 或 opencode）：把标题和正文交给本机模型联网检索，返回事实错误、表述修正和待补证据，并附来源。
4. **生成批注**：合并 LLM 结论和规则补漏，预览原文批注；可以加入本地信息流，或导出 JSON。

### 前置过滤和 LLM 各做什么

| 阶段 | 类型 | 位置 | 负责的内容 | 输出 |
| --- | --- | --- | --- | --- |
| 前置过滤 | 规则 | 浏览器本地 | 百分比越界、非法日期、单位换算冲突、绝对化断言、来源缺失、标题夸大、数值与排名声明 | 候选句与规则标签 |
| LLM 核查 | 语义 | 本机 Codex / opencode | 事实冲突、遗漏条件、归因偏差、过度推断；联网找来源 | findings、证据链接 |
| 后置过滤 | 校验 | 前端 + 服务端 | 结论落回原句、证据必须在检索记录中、去重、规范三种状态、规则补漏 | 可读批注 |

前置过滤的规则是**高召回**的：它宁可多报，也不直接下结论。LLM 没有给出结论的高/中风险候选会以「待补证据」保留，避免漏掉明显的数字或日期问题。

### 永久加入仓库

在流程最后点「导出案例 JSON」，得到：

```json
{
  "case": { "id": "local-…", "title": "…", "report": { "summary": "…", "findings": [] } },
  "body": { "originalTitle": "…", "paragraphs": ["…"] }
}
```

把 `case` 加入 [public/cases.js](public/cases.js)，把 `body` 以 `case.id` 为键加入 [public/bodies.js](public/bodies.js)，刷新页面即可。页面里的「加入信息流」只写入当前浏览器的 localStorage，适合演示和试用，不会改仓库文件。

流程页的示例是 NeuralTalk 公开发布的公众号文章《MLSys 26 NVIDIA Blackwell 内核竞赛纯智能体方案 Kernel Design Agents》；核查结果来自真实检索，示例只用于演示流程。

## 目录结构

```
.
├── server.mjs          # 本机 HTTP 服务与可选核查接口
├── codex.mjs           # Codex CLI 调用、登录状态与结果校验
├── opencode.mjs        # opencode 调用、模型检查与结果校验
├── .opencode/agent/
│   └── qiushi.md       # 受限核查 agent：仅联网检索，禁用终端与文件读写
├── public/
│   ├── index.html      # 读者版页面结构
│   ├── style.css       # 信息流、详情与差异样式
│   ├── app.js          # 路由、筛选、搜索、批注与核查流程
│   ├── engine.js       # 共享的稿件解析、状态与结果校验逻辑
│   ├── cases.js        # 内置报道（标题、摘要、批注）
│   ├── bodies.js       # 六篇报道的原文全文
│   └── demo-article.js # 核查流程页的示例文章
├── docs/
│   ├── reader-feed.png # 读者版信息流截图
│   ├── reader-detail.png # 原文全文与批注截图
│   └── pipeline.png    # 核查流程截图
├── 启动求实.cmd         # Windows 启动脚本
└── 使用说明.txt         # 面向使用者的简短说明
```

## 本地核查引擎（可选）

读者版页面不调用模型。仓库中的服务端接口保留本地核查能力，可通过环境变量选择引擎：

| `QIUSHI_BACKEND` | 行为 |
| --- | --- |
| `auto`（默认） | Codex 已登录时用 Codex，否则用 opencode |
| `codex` | 本机 Codex CLI + ChatGPT 登录 |
| `opencode` | 本机 opencode 及配置的模型 |

```bash
QIUSHI_BACKEND=opencode npm start
```

opencode 相关环境变量：

- `QIUSHI_OPENCODE_MODEL`：模型名，默认 `opencode/deepseek-v4.1-flash-free`
- `QIUSHI_OPENCODE_AGENT`：默认 `qiushi`
- `QIUSHI_OPENCODE_BIN`：opencode 可执行文件的绝对路径

受限 agent 只允许联网检索，禁用终端、读写文件等能力。opencode 模式不会在求实中保存凭据，稿件会发送给 opencode 中配置的模型服务商处理。

## 隐私与安全

- 服务只监听 `127.0.0.1`，并校验 Host、Origin 与 Content-Type，避免被其他页面调用。
- 读者版只读取仓库内的案例数据，不需要账号，也不会向外发送阅读内容。
- Codex 模式会清除子进程中的 API Key、Base URL 等环境变量，并以只读沙箱、临时会话运行。
- 页面启用了 CSP、`no-store` 缓存策略与 `nosniff` 等响应头。

## 许可

暂未声明开源许可。
