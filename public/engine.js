"use strict";

const review = (() => {
  const statuses = {
    qualified: "需修正表述",
    conflict: "事实错误",
    pending: "需补关键证据"
  };
  const limit = 30000;
  const sentenceSegmenter = new Intl.Segmenter("zh", {granularity: "sentence"});

  function draftLines(draft) {
    return draft.split(/\r\n|\n|\r/u).map((line, index) => ({
      text: line.trim(), location: `稿件第 ${index + 1} 行`
    })).filter(line => line.text);
  }

  const normalize = text => text.replace(/\s+/gu, "");

  function quoteSpan(sentence, claim) {
    const exact = sentence.indexOf(claim);
    if (exact >= 0) return {start: exact, end: exact + claim.length};

    const target = normalize(claim);
    const start = normalize(sentence).indexOf(target);
    if (!target || start < 0) return null;

    const offsets = Array.from(sentence.matchAll(/\S/g), match => match.index);
    return {start: offsets[start], end: offsets[start + target.length - 1] + 1};
  }

  function recoverExcerpt(draft, item) {
    const target = normalize(item.claim);
    const hint = typeof item.sentence === "string" ? normalize(item.sentence) : "";
    const requestedLine = typeof item.draftLocation === "string"
      ? item.draftLocation.match(/稿件第\s*\d+\s*行/u)?.[0].replace(/\s+/gu, "")
      : null;
    const candidates = [];
    for (const {text, location} of draftLines(draft)) {
      const textKey = normalize(text);
      if (!textKey.includes(target)) continue;
      const isRequestedLine = normalize(location) === requestedLine;
      if (hint === textKey && (isRequestedLine || !requestedLine) &&
          typeof item.draftLocation === "string" && item.draftLocation.includes("标题")) {
        candidates.push({sentence: text, location, isRequestedLine});
      }
      for (const {segment} of sentenceSegmenter.segment(text)) {
        const sentence = segment.trim();
        if (normalize(sentence).includes(target)) {
          candidates.push({sentence, location, isRequestedLine});
        }
      }
    }
    const match = candidates.find(candidate => candidate.isRequestedLine && normalize(candidate.sentence) === hint)
      ?? candidates.find(candidate => candidate.isRequestedLine)
      ?? candidates.find(candidate => normalize(candidate.sentence) === hint)
      ?? candidates[0];
    if (match) return match;

    const span = quoteSpan(draft, item.claim);
    if (!span) return null;
    const segments = sentenceSegmenter.segment(draft);
    const first = segments.containing(span.start);
    const last = segments.containing(span.end - 1);
    const location = `稿件第 ${draft.slice(0, first.index).split(/\r\n|\n|\r/u).length} 行`;
    return {sentence: draft.slice(first.index, last.index + last.segment.length).trim(), location};
  }

  function localAnomaly(sentence) {
    const plain = sentence.replace(/[！-～]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0));
    if (/(?:例如|假设|误写|误报|谣言|有人声称|怎么可能|不可能|写错|如何会|声称有误)/u.test(plain)) {
      return null;
    }
    const rates = plain.matchAll(/(?:成功率|准确率|召回率|通过率|命中率|占比|发生率)\s*(?:为|是|高达|达到|达|等于|大于|超过|小于|低于)\s*(([+\-−]?\d+(?:\.\d+)?)\s*%)/dgu);
    for (const match of rates) {
      const [, , value] = match;
      const rate = Number(value.replace("−", "-"));
      if (rate < 0 || rate > 100) {
        const [start, end] = match.indices[1];
        return {
          claim: sentence.slice(start, end), risk: "百分比超出常规取值",
          reason: "按通常定义，这个比例应在 0% 到 100% 之间。请核对是否把相对增幅写成了比例。"
        };
      }
    }
    for (const match of plain.matchAll(/(?<!\d)([1-9]\d{3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/gu)) {
      const [date, y, m, d] = match;
      const month = Number(m);
      const day = Number(d);
      const end = new Date(Date.UTC(Number(y), month, 0)).getUTCDate();
      if (month < 1 || month > 12 || day < 1 || day > end) {
        return {
          claim: sentence.slice(match.index, match.index + date.length), risk: "日期无效",
          reason: "这一天不存在，请核对稿件使用的公历日期。"
        };
      }
    }
    return null;
  }

  const prefilterRules = [
    {key: "percentage", label: "百分比越界", severity: "high",
      description: "成功率、准确率、占比等比例超出 0–100%"},
    {key: "date", label: "日期无效", severity: "high",
      description: "公历中不存在的日期，例如 2 月 30 日"},
    {key: "unit", label: "单位换算不一致", severity: "high",
      description: "秒、分钟等同一句里的换算互相冲突"},
    {key: "absolute", label: "绝对化断言", severity: "medium",
      description: "完全、彻底、所有、100% 等绝对表述"},
    {key: "attribution", label: "来源缺失", severity: "medium",
      description: "研究表明、据统计等说法没有可核对来源"},
    {key: "metric", label: "数值与排名声明", severity: "medium",
      description: "加速比、性能对比、比赛名次等强声明，需要核对原始报告"},
    {key: "headline", label: "标题夸大", severity: "low",
      description: "标题中的震惊、颠覆、史上最等强刺激词"}
  ];

  function cnNumber(text) {
    if (!text) return NaN;
    if (/^\d+(?:\.\d+)?$/u.test(text)) return Number(text);
    const digits = {零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9};
    let total = 0;
    let section = 0;
    let number = 0;
    for (const char of text) {
      if (digits[char] !== undefined) number = digits[char];
      else if (char === "十") { section += (number || 1) * 10; number = 0; }
      else if (char === "百") { section += (number || 1) * 100; number = 0; }
      else if (char === "千") { section += (number || 1) * 1000; number = 0; }
      else if (char === "万") { total += (section + number) * 10000; section = 0; number = 0; }
      else return NaN;
    }
    return total + section + number;
  }

  function percentageHit(sentence) {
    const pattern = /(?:成功率|准确率|召回率|通过率|命中率|占比|发生率|概率)\s*(?:为|是|高达|达到|达|等于|大于|超过|小于|低于)\s*([+\-−]?\d+(?:\.\d+)?)\s*%/dgu;
    for (const match of sentence.matchAll(pattern)) {
      const value = Number(match[1].replace("−", "-"));
      if (value < 0 || value > 100) {
        return {rule: "percentage", claim: match[0], severity: "high",
          risk: "百分比超出常规取值",
          reason: "按通常定义，这个比例应在 0% 到 100% 之间。请核对是否把相对增幅写成了比例。"};
      }
    }
    return null;
  }

  function dateHit(sentence) {
    for (const match of sentence.matchAll(/(?<!\d)([1-9]\d{3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/dgu)) {
      const month = Number(match[2]);
      const day = Number(match[3]);
      const end = new Date(Date.UTC(Number(match[1]), month, 0)).getUTCDate();
      if (month < 1 || month > 12 || day < 1 || day > end) {
        return {rule: "date", claim: match[0], severity: "high",
          risk: "日期无效", reason: "这一天不存在，请核对稿件使用的公历日期。"};
      }
    }
    return null;
  }

  function unitHit(sentence) {
    const exact = /(\d+(?:\.\d+)?)\s*秒[^。；！？]{0,8}?[（(]\s*(\d+)\s*分\s*(\d+)\s*秒\s*[）)]/dgu;
    for (const match of sentence.matchAll(exact)) {
      const seconds = Number(match[1]);
      const minutes = Number(match[2]);
      const rest = Number(match[3]);
      if (seconds !== minutes * 60 + rest) {
        return {rule: "unit", claim: match[0], severity: "high",
          risk: "单位换算不一致",
          reason: `${minutes} 分 ${rest} 秒等于 ${minutes * 60 + rest} 秒，与文中的 ${seconds} 秒不一致。`};
      }
      return null;
    }
    const pattern = /(\d+(?:\.\d+)?)\s*秒[^。；！？]{0,20}?[（(]\s*(超过|约|近|不足|不到|至少)?\s*([一二两三四五六七八九十百千]+(?:点[一二三四五六七八九])?|\d+(?:\.\d+)?)\s*分(?:钟)?(半)?\s*[）)]/dgu;
    for (const match of sentence.matchAll(pattern)) {
      const seconds = Number(match[1]);
      const qualifier = match[2] || "";
      const minutes = cnNumber(match[3]) + (match[4] ? 0.5 : 0);
      if (!Number.isFinite(minutes)) continue;
      const target = minutes * 60;
      const mismatch = (qualifier.startsWith("超过") && seconds <= target) ||
        (["不足", "不到"].includes(qualifier) && seconds >= target) ||
        (!qualifier && Math.abs(seconds - target) > 30);
      if (mismatch) {
        return {rule: "unit", claim: match[0], severity: "high",
          risk: "单位换算不一致",
          reason: `${seconds} 秒等于 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒，与文中的「${match[0]}」不一致。`};
      }
    }
    return null;
  }

  const absolutePatterns = [
    /100\s*%/u,
    /完全(?:替代|取代|解决|消除|避免|改变|掌握|超过|碾压)/u,
    /彻底(?:改变|解决|消除|取代|颠覆|改写)/u,
    /所有(?:人类|人|编辑|记者|行业|企业|岗位|问题|场景|任务)/u,
    /(?:一定|必然)(?:会|能|可以|是)/u,
    /从未(?:有|出现|发生)/u,
    /唯一(?:的)?(?:方法|途径|答案|选择|出路)/u,
    /史上最/u,
    /前所未有/u,
    /颠覆(?:整个|行业|所有|传统)/u,
    /零风险/u,
    /绝对(?:可靠|安全|准确|领先)/u
  ];

  function absoluteHit(sentence) {
    for (const pattern of absolutePatterns) {
      const match = sentence.match(pattern);
      if (!match) continue;
      const before = sentence.slice(Math.max(0, match.index - 4), match.index);
      if (/(?:不|未|无|非|难以|无法|并非)$/u.test(before)) continue;
      return {rule: "absolute", claim: match[0], severity: "medium",
        risk: "绝对化断言",
        reason: "该说法使用了绝对化表述。需要确认正文或来源是否真的支持这个范围，避免把局部结果写成普遍结论。"};
    }
    return null;
  }

  const attributionPattern = /(研究表明|数据显示|据统计|调查显示|实验表明|专家(?:表示|指出|认为)|业内人士|有消息称|据悉|研究团队(?:表示|发现)|报告(?:显示|指出))/u;

  function attributionHit(sentence) {
    const match = sentence.match(attributionPattern);
    if (!match) return null;
    if (/https?:\/\/|来源[：:]|《[^》]+》/u.test(sentence)) return null;
    return {rule: "attribution", claim: match[0], severity: "medium",
      risk: "来源缺失",
      reason: "这句话引用了研究、数据或专家说法，但没有在句子里给出可核对的来源。建议补充论文、报告或原始链接。"};
  }

  function metricHit(sentence) {
    const patterns = [
      /\d+(?:\.\d+)?\s*倍[^。；！？]{0,10}(?:加速|提升|性能|速度|快)/u,
      /(?:加速比|性能提升|提速|速度提升)[^。；！？]{0,12}\d+(?:\.\d+)?\s*倍/u,
      /(?:第[一二三四五六七八九十]+名|赛道第[一二三四五六七八九十]+|排名第[一二三四五六七八九十]+|冠军|登顶|榜首)/u,
      /(?:超越|超过|高于|领先|超(?:越|过)?)\s*(?:FlashInfer|baseline|基线|SOTA|官方)/u
    ];
    for (const pattern of patterns) {
      const match = sentence.match(pattern);
      if (!match) continue;
      return {rule: "metric", claim: match[0], severity: "medium",
        risk: "数值或排名声明缺少核对",
        reason: "这句话给出了加速比、性能对比或比赛名次。需要核对原始报告、评测条件和基线版本，避免把特定工作负载的结果写成普遍结论。"};
    }
    return null;
  }

  const headlinePattern = /(震惊|炸裂|颠覆|史上最?|最强|彻底|逆天|封神|王炸|碾压|完爆|绝望|不择手段|末日|毁灭|取代人类|全面超越)/u;

  function headlineHit(sentence) {
    const match = sentence.match(headlinePattern);
    if (!match) return null;
    return {rule: "headline", claim: match[0], severity: "low",
      risk: "标题夸大",
      reason: "标题使用了强刺激或绝对化的词。需要确认正文是否真的支持这个力度，避免标题比事实走得更远。"};
  }

  function prefilter(draft) {
    const candidates = [];
    const counts = {};
    let sentences = 0;
    const lines = draft.split(/\r\n|\n|\r/u).map((text, index) => ({text: text.trim(), line: index + 1}))
      .filter(line => line.text);
    for (const {text, line} of lines) {
      const location = `稿件第 ${line} 行`;
      for (const {segment} of sentenceSegmenter.segment(text)) {
        const sentence = segment.trim();
        if (!sentence) continue;
        sentences += 1;
        const hits = [
          line === 1 ? headlineHit(sentence) : null,
          percentageHit(sentence),
          dateHit(sentence),
          unitHit(sentence),
          absoluteHit(sentence),
          attributionHit(sentence),
          metricHit(sentence)
        ].filter(Boolean);
        for (const hit of hits) {
          candidates.push({...hit, sentence, location, line});
          counts[hit.rule] = (counts[hit.rule] || 0) + 1;
        }
      }
    }
    const seen = new Set();
    const unique = candidates.filter(candidate => {
      const key = `${candidate.rule}|${normalize(candidate.sentence)}|${candidate.claim}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const rules = prefilterRules.map(rule => ({...rule, count: counts[rule.key] || 0}));
    const severity = key => unique.filter(candidate => candidate.severity === key).length;
    return {
      summary: `共 ${sentences} 句，前置过滤筛出 ${unique.length} 条候选。`,
      stats: {sentences, candidates: unique.length, high: severity("high"), medium: severity("medium"), low: severity("low")},
      rules,
      candidates: unique.slice(0, 40)
    };
  }

  function screen(draft) {
    const matches = [];
    for (const {text, location} of draftLines(draft)) {
      for (const {segment} of sentenceSegmenter.segment(text)) {
        const sentence = segment.trim();
        const anomaly = localAnomaly(sentence);
        if (!anomaly) continue;
        matches.push({...anomaly, sentence, draftLocation: location, status: "pending", revision: "", evidence: []});
      }
    }
    return {
      summary: matches.length
        ? `本地初筛发现 ${matches.length} 处明显异常${matches.length > 20 ? "，显示前 20 处" : ""}。请核对原稿。`
        : "本地初筛未发现明显的数字或日期异常。核对稿件与原始证据，请使用 GPT 核查。",
      findings: matches.slice(0, 20)
    };
  }

  function validUrl(value) {
    if (typeof value !== "string") return false;
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  function validate(value) {
    const nonempty = str => typeof str === "string" && str.trim().length > 0;
    if (!value || !nonempty(value.summary) || !Array.isArray(value.findings) || value.findings.length > 100) {
      throw new Error("结果需要包含 summary 和 findings，最多 100 条。");
    }
    for (const [index, item] of value.findings.entries()) {
      if (!item || ![item.draftLocation, item.sentence, item.claim, item.risk, item.reason].every(nonempty) ||
          !Object.hasOwn(statuses, item.status) || typeof item.revision !== "string" || !Array.isArray(item.evidence)) {
        throw new Error(`第 ${index + 1} 条字段不完整，请按核查内容里的 JSON 格式重试。`);
      }
      if (!quoteSpan(item.sentence, item.claim)) {
        throw new Error(`第 ${index + 1} 条的高亮片段需要出现在原句中。`);
      }
      if (item.evidence.some(source =>
        !source || ![source.title, source.location, source.note].every(nonempty) || !validUrl(source.url)
      )) {
        throw new Error(`第 ${index + 1} 条需要有效的来源链接、证据位置和释义。`);
      }
    }
    return value;
  }

  async function readWord(file) {
    const zip = await file.arrayBuffer();
    const bytes = new Uint8Array(zip);
    const data = new DataView(zip);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (data.getUint32(i, true) === 0x06054b50 && i + 22 + data.getUint16(i + 20, true) === bytes.length) {
        end = i;
        break;
      }
    }
    if (end < 0) throw new Error("无法读取 DOCX 文件。请重新保存为 DOCX 或 TXT。");
    const decoder = new TextDecoder("utf-8", {fatal: true});
    let offset = data.getUint32(end + 16, true);
    for (let i = 0; i < data.getUint16(end + 10, true) && offset + 46 <= end; i++) {
      if (data.getUint32(offset, true) !== 0x02014b50) break;
      const nameLength = data.getUint16(offset + 28, true);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
      if (name === "word/document.xml") {
        const position = data.getUint32(offset + 42, true);
        const size = data.getUint32(offset + 20, true);
        const method = data.getUint16(offset + 10, true);
        const maxXml = 3 * 1024 * 1024;
        if (position + 30 > offset || data.getUint32(position, true) !== 0x04034b50 ||
            data.getUint32(offset + 24, true) > maxXml || ![0, 8].includes(method)) break;
        const start = position + 30 + data.getUint16(position + 26, true) + data.getUint16(position + 28, true);
        if (start + size > offset) break;
        const compressed = bytes.subarray(start, start + size);
        const stream = new Blob([compressed]).stream();
        const reader = (method === 8 ? stream.pipeThrough(new DecompressionStream("deflate-raw")) : stream).getReader();
        let xml = "";
        let decoded = 0;
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          decoded += chunk.value.length;
          if (decoded > maxXml) {
            await reader.cancel();
            throw new Error("DOCX 正文过大，请复制需要核查的段落。");
          }
          xml += decoder.decode(chunk.value, {stream: true});
        }
        const doc = new DOMParser().parseFromString(xml + decoder.decode(), "application/xml");
        if (doc.querySelector("parsererror")) break;
        const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        return [...doc.getElementsByTagNameNS(ns, "p")].map(p =>
          [...p.getElementsByTagNameNS(ns, "t")].map(node => node.textContent).join("")
        ).join("\n");
      }
      offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true);
    }
    throw new Error("无法读取 DOCX 正文。请重新保存为 DOCX 或 TXT。");
  }

  async function readDraft(file) {
    if (file.size > 4 * 1024 * 1024) throw new Error("请上传 4 MB 以内的文件。");
    if (!/\.(txt|md|docx)$/iu.test(file.name)) throw new Error("请选择 TXT、MD 或 DOCX 文件。");
    let draft;
    if (/\.docx$/iu.test(file.name)) {
      draft = await readWord(file);
    } else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const bom = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le"
        : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
      try {
        draft = new TextDecoder(bom, {fatal: true}).decode(bytes);
      } catch {
        throw new Error("无法识别文本编码。请另存为 UTF-8 或直接粘贴稿件。");
      }
    }
    if (!draft.trim()) throw new Error("文件没有可读取的正文。");
    if (draft.length > limit) throw new Error("稿件超过 30,000 字符，请分段上传。");
    return draft;
  }

  function importReport(value, draft) {
    if (!Array.isArray(value?.findings)) return validate(value);
    const findings = value.findings.filter(item => item?.status !== "supported").map(item => {
      if (!item || typeof item.claim !== "string" || !normalize(item.claim)) return item;
      const excerpt = recoverExcerpt(draft, item);
      if (!excerpt) {
        throw new Error("部分原句找不到。请确认使用了当前稿件，并要求 GPT 原样引用稿件。");
      }
      return {...item, sentence: excerpt.sentence, draftLocation: item.draftLocation || excerpt.location};
    });
    if (findings.length !== value.findings.length) {
      return validate({...value, findings,
        summary: findings.length ? `核查记录中有 ${findings.length} 处需要处理的问题。` : "这份核查记录没有需要处理的问题。"});
    }
    return validate({...value, findings});
  }

  return {statuses, limit, screen, prefilter, draftLines, quoteSpan, validUrl, validate, readDraft, importReport};
})();
