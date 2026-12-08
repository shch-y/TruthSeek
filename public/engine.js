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

  return {statuses, limit, screen, draftLines, quoteSpan, validUrl, validate, readDraft, importReport};
})();
