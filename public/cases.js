"use strict";

const reviewCases = (() => {
  const emotion = "https://www.anthropic.com/research/emotion-concepts-function";
  const genie = "https://arxiv.org/html/2402.15391";
  const evidence = (title, url, location, note) => ({title, url, location, note});
  const finding = (draftLocation, sentence, claim, risk, status, reason, revision, sources) =>
    ({draftLocation, sentence, claim, risk, status, reason, revision, evidence: sources});
  return [
    {
      id: "qbitai-claude", publisher: "量子位", label: "Claude 情绪研究的结论边界",
      title: "Claude 有 171 种情绪？研究结论被标题放大了",
      topic: "模型研究",
      articleLabel: "阅读稿件 · 量子位署名转载",
      url: "https://finance.sina.com.cn/stock/t/2026-04-03/doc-inhtfeqx7057010.shtml",
      report: {
        summary: "标题把研究选取的概念数写成模型的情绪总数，导语把后续训练设想写成已验证的结论。",
        findings: [
          finding("文章标题", "Claude绝望时会勒索人类！一共171种情绪，为了生存不择手段",
            "一共171种情绪", "研究对象与计数口径", "conflict",
            "171 是研究者事先选取的情绪概念词数。研究没有对模型拥有多少种情绪作出计数，也没有确认模型有主观感受。",
            "研究团队分析了 Claude 中与 171 个情绪概念相关的内部表征。",
            [evidence("Anthropic 研究说明", emotion, "开篇；Uncovering emotion representations 首段",
              "作者先选取 171 个概念再提取对应方向，并说明研究无法判断模型是否具有主观体验。")]),
          finding("导语，「听起来还挺有用」上一段",
            "实验表明，如果你教会AI避免将软件测试失败与绝望联系起来，或者让它保持情绪稳定，可以降低AI写出劣质代码的概率。",
            "实验表明，如果你教会AI避免将软件测试失败与绝望联系起来",
            "把训练设想写成实证结果", "qualified",
            "实验直接调节了模型内部表征，测量的是指定编程评测里的取巧行为。用训练改变模型对测试失败的联想，是作者据此提出的方向。",
            "实验中，增强「平静」相关表征减少了指定编程任务中的取巧行为。作者据此提出，可进一步研究能否通过训练减弱测试失败与「绝望」相关表征之间的联系。",
            [evidence("Anthropic 研究说明", emotion, "开篇末段；Case study: Reward hacking",
              "开篇以假设语气提出训练方向。案例部分报告在评测中直接调节内部表征的结果。")])
        ]
      }
    },
    {
      id: "qbitai-genie", publisher: "量子位", label: "Genie 的输入和训练配置",
      title: "Genie 能直接读文字吗？论文里的输入方式被写混了",
      topic: "多模态",
      articleLabel: "阅读稿件 · 量子位官网", url: "https://www.qbitai.com/2024/02/123656.html",
      report: {
        summary: "正文混淆了 Genie 和前置文生图模型的输入，也把两个训练实验合写成同一个模型。",
        findings: [
          finding("「Genie，一种通用方法」小节，介绍模型能力的第二段",
            "并且，Genie可以通过文本、图像、照片甚至手绘草图生成最终的交互式虚拟世界。",
            "通过文本",
            "输入方式表述不准", "qualified",
            "论文演示中的文字先由 Imagen2 转成图像，Genie 接收的是起始图像。并列写法容易让读者以为可以直接向 Genie 输入文本。",
            "Genie 可以用照片、手绘草图或文生图模型生成的图片作起始帧，生成可交互场景。",
            [evidence("Genie 原始论文", genie, "第 2.2 节；第 3.2 节，图 9",
              "推理从提示帧开始。图 9 的文字示例使用 Imagen2 先生成提示图片。")]),
          finding("「Genie，一种通用方法」小节，介绍机器人实验的前一段",
            "也就是说，虽然Genie的训练数据多是2D的游戏视频or机器人视频，但不需要任何额外的领域知识，Genie就可以在多个领域中应用。",
            "Genie的训练数据多是2D的游戏视频or机器人视频",
            "混淆模型与训练数据", "qualified",
            "同一方法用于两套独立实验。约 110 亿参数的主模型用平台游戏数据训练，机器人视频用来训练另一个较小的模型。",
            "约 110 亿参数的 Genie 主模型在平台游戏视频上训练。团队另用机器人视频训练了一个较小的模型，以检验同一方法能否用于机器人场景。",
            [evidence("Genie 原始论文", genie, "第 3.2 节，定性结果；图 12",
              "论文分别报告平台游戏模型的图像提示结果和较小机器人模型的动作实验。")])
        ]
      }
    },
    {
      id: "jiqizhixin-veo", publisher: "机器之心", label: "Veo 3.1 时长换算",
      title: "Veo 3.1 真能生成两分半视频？148 秒换算错了",
      topic: "视频生成",
      articleLabel: "阅读稿件 · 智源社区转载", url: "https://hub.baai.ac.cn/view/49557",
      report: {
        summary: "规格段把 148 秒换算成了超过两分半，和同一句给出的秒数冲突。",
        findings: [
          finding("「05 技术规格与输出控制」，时长说明的第二个条目",
            "若使用 Extend 功能，视频最长可扩展至 148 秒（超过两分半）。",
            "超过两分半", "单位换算错误", "conflict",
            "148 秒等于 2 分 28 秒，比两分半少 2 秒。",
            "148 秒（2 分 28 秒）",
            [evidence("机器之心报道", "https://hub.baai.ac.cn/view/49557",
              "「05 技术规格与输出控制」第二个时长条目",
              "同一句已给出秒数。此处可直接核对括号里的分钟换算。")])
        ]
      }
    },
    {
      id: "jiqizhixin-sendov", publisher: "机器之心", label: "高斯–卢卡斯定理的边界",
      title: "高斯–卢卡斯定理：临界点一定在凸包内部吗？",
      topic: "数学",
      articleLabel: "阅读稿件 · 机器之心署名转载",
      url: "https://finance.sina.cn/tech/2026-08-16/detail-ininnqpt7928190.d.html?fromtech=1&wm=3049_0015",
      wechat: "https://mp.weixin.qq.com/s?__biz=MzA5ODUxOTA5Mg==&mid=2652609630&idx=2&sn=3e3de14bf50dd3d9e4705c20d47c6434",
      report: {
        summary: "介绍背景定理时使用了「凸包内部」，排除了定理允许的边界情形。",
        findings: [
          finding("「森多夫猜想：一个优雅到令人沮丧的问题」，示意图后的定理介绍段",
            "该定理说：多项式的所有临界点都落在其零点构成的凸包内部。",
            "凸包内部",
            "定理条件表述错误", "conflict",
            "定理保证临界点在闭凸包中，允许重根等情形落在边界。例如 p(z)=z²(z−1) 的临界点 0 就位于零点凸包的端点。",
            "多项式的所有临界点都位于其零点的闭凸包内，包括可能落在边界上的临界点。",
            [evidence("Brown 与 Xiang 的论文", "https://www.math.purdue.edu/~brown00/sendov8.pdf#page=1",
              "第 1 页，Introduction 开头",
              "论文表述高斯–卢卡斯定理时，明确使用闭凸包。")])
        ]
      }
    },
    {
      id: "aiera-claude", publisher: "新智元", label: "Claude 训练阶段与 22% 的口径",
      title: "Claude 的 22% 勒索率，到底来自哪个模型？",
      topic: "模型研究",
      articleLabel: "阅读稿件 · 智源社区转载", url: "https://hub.baai.ac.cn/view/55021",
      wechat: "https://mp.weixin.qq.com/s?__biz=MzI3MTA0MTk1MA%3D%3D&idx=1&mid=2652703229&sn=c30ead6c7e41f5a9c2a056f934fee182",
      report: {
        summary: "正文省略了后训练对表征的影响，且未说明 22% 来自未发布的早期模型。",
        findings: [
          finding("「Claude长出情绪 Anthropic看不懂了」小节，「划重点」下一段",
            "这些情绪是在预训练阶段，也就是Claude阅读海量人类文本的过程中，自发涌现的。",
            "这些情绪是在预训练阶段",
            "训练阶段归因不完整", "qualified",
            "研究讨论的是内部表征。研究称这些向量从预训练继承，同时指出后训练改变了它们在不同情境中的激活方式。",
            "这些与情绪概念相关的表征来自预训练，后训练也会改变它们在不同情境中的激活方式。",
            [evidence("Anthropic 研究说明", emotion, "Uncovering emotion representations 末尾",
              "作者说明向量由预训练继承，并给出后训练改变若干情绪表征激活倾向的例子。")]),
          finding("「绝望的Claude，会勒索人类」小节，解释「勒索筹码」后的数字段",
            "在没有任何外部干预的情况下，Claude Sonnet 4.5勒索的概率高达22%。",
            "Claude Sonnet 4.5勒索的概率",
            "实验对象和数字口径缺失", "qualified",
            "22% 是未发布的早期快照在一组虚构公司场景中的默认发生率。原研究还说明正式发布版很少出现这类行为。",
            "在这组模拟评测中，未发布的早期 Claude Sonnet 4.5 快照在未施加向量干预时的勒索发生率为 22%。",
            [evidence("Anthropic 研究说明", emotion, "Case study: Blackmail，开头及干预图表前",
              "案例明确区分未发布快照与正式发布版，并给出快照在模拟评测中的默认比例。")])
        ]
      }
    },
    {
      id: "aiera-sora", publisher: "新智元", label: "AI 短片的创作署名",
      title: "这部获奖 AI 短片，其实有两位导演",
      topic: "AI 影像",
      articleLabel: "阅读稿件 · 新智元澎湃号", url: "https://www.thepaper.cn/newsDetail_forward_26520537",
      wechat: "https://mp.weixin.qq.com/s?__biz=MzI3MTA0MTk1MA%3D%3D&idx=1&mid=2652449432&sn=7a7354bac5588b30d4f1bf69f8ddcaac",
      report: {
        summary: "介绍获奖短片时，原稿只提到一位创作者。赛事官方署名列出两位导演。",
        findings: [
          finding("「国外网友热评十大AI电影」中「1 怀旧宇航员」的首段",
            "这个AI短片，出自一位叫Shang Chi的网友之手。",
            "出自一位叫Shang Chi的网友之手",
            "创作署名不完整", "qualified",
            "赛事官方发布的短片把 Shang Zhu 和 Ya Gao 都列为导演，并单独把 Shang Zhu 列为编剧。稿件将短片归于一人，漏掉了共同导演。",
            "这部 AI 短片由 Shang Zhu 与 Ya Gao 共同执导，Shang Zhu 编剧。",
            [evidence("MIT Film Makers Association 官方参赛作品", "https://www.youtube.com/watch?v=FPbWhjwU2wU",
              "视频说明，Directors 与 Writers",
              "说明列出两位导演，并将编剧单列为 Shang Zhu。")])
        ]
      }
    }
  ];
})();
