import {spawn} from "node:child_process";
import {isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {instructions, schema} from "./codex.mjs";

const projectDir = fileURLToPath(new URL(".", import.meta.url));
const maxOutput = 4 * 1024 * 1024;
const defaultModel = process.env.QIUSHI_OPENCODE_MODEL || "opencode/deepseek-v4.1-flash-free";
const defaultAgent = process.env.QIUSHI_OPENCODE_AGENT || "qiushi";

function resolveCli() {
  const explicit = process.env.QIUSHI_OPENCODE_BIN;
  if (explicit && isAbsolute(explicit)) return explicit;
  return process.platform === "win32" ? "opencode.exe" : "opencode";
}

function urlKey(value) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    url.hash = "";
    return url.href.replace(/\/$/u, "");
  } catch {
    return "";
  }
}

function collectUrls(text, into) {
  for (const match of String(text ?? "").matchAll(/https?:\/\/[^\s<>"'`）)]+/gu)) {
    const key = urlKey(match[0].replace(/[.,;:]+$/u, ""));
    if (key) into.add(key);
  }
}

function runCli(cli, args, {input = "", timeout = 240000, signal} = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cli, args, {
      cwd: projectDir, env: process.env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let timer;
    const stop = () => {
      try { child.kill(); } catch {}
    };
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    };
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      stdout += chunk;
      if (stdout.length + stderr.length > maxOutput) stop();
    });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", error => { cleanup(); reject(error); });
    child.once("close", code => { cleanup(); resolve({code, stdout, stderr, timedOut}); });
    timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, {once: true});
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

function parseEvents(stdout) {
  const events = [];
  for (const line of stdout.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try { events.push(JSON.parse(trimmed)); } catch {}
  }
  return events;
}

function extractReport(texts) {
  const text = texts.join("\n");
  const candidates = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "{") continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let j = i; j < text.length; j++) {
      const char = text[j];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === "{") depth += 1;
      else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          try {
            const value = JSON.parse(text.slice(i, j + 1));
            if (value && typeof value === "object" && typeof value.summary === "string" &&
                Array.isArray(value.findings)) candidates.push(value);
          } catch {}
          i = j;
          break;
        }
      }
    }
  }
  if (!candidates.length) throw new Error("report");
  return candidates.at(-1);
}

function reportWithEvidence(report, seen) {
  if (!Array.isArray(report?.findings) || report.findings.length > 12) throw new Error("findings");
  let missingEvidence = false;
  report.findings = report.findings.map(({basis, ...item}) => {
    const evidence = (Array.isArray(item.evidence) ? item.evidence : []).filter(source =>
      source && seen.has(urlKey(source.url)));
    if (!evidence.length && basis !== "internal" && item.status !== "pending") {
      missingEvidence = true;
      return {...item, status: "pending", revision: "", evidence,
        reason: "opencode 没有返回可核对的来源链接。请补充对应的原始资料后确认。"};
    }
    return {...item, evidence};
  });
  if (missingEvidence) report.summary = "已完成联网核查。缺少可核对来源的主张已列为待核实。";
  return report;
}

export function createOpencode({
  run = runCli,
  cli = resolveCli(),
  model = defaultModel,
  agent = defaultAgent
} = {}) {
  async function account() {
    if (!cli) return {status: "missing", provider: "opencode"};
    try {
      const result = await run(cli, ["models"], {timeout: 15000});
      if (result.timedOut) return {status: "unavailable", provider: "opencode"};
      const available = result.stdout.split(/\r?\n/u).map(line => line.trim());
      if (result.code === 0 && available.includes(model)) {
        return {status: "ready", provider: "opencode", model};
      }
      return {status: "unavailable", provider: "opencode",
        error: `未在 opencode 中找到模型 ${model}，请检查 opencode 配置或 QIUSHI_OPENCODE_MODEL。`};
    } catch (error) {
      return {status: error.code === "ENOENT" ? "missing" : "unavailable", provider: "opencode"};
    }
  }

  async function startLogin() {
    return account();
  }

  async function audit(lines, signal) {
    const state = await account();
    if (state.status !== "ready") {
      return {error: state.error || "请先安装并配置 opencode。", status: state.status === "missing" ? 503 : 502};
    }
    const prompt = [
      instructions,
      `输出必须严格符合下面的 JSON Schema，不要输出 Markdown 代码块，不要输出结构之外的文字：\n${JSON.stringify(schema)}`,
      `以下 JSON 是待核查稿件，location 为原文行号。\n${JSON.stringify(lines)}`
    ].join("\n\n");
    let result;
    try {
      result = await run(cli, ["run", "--format", "json", "--agent", agent, "-m", model, "--dir", projectDir],
        {input: prompt, timeout: 240000, signal});
    } catch (error) {
      if (error.code === "ENOENT") return {error: "未找到 opencode CLI。请安装后重新启动求实。", status: 503};
      return {error: "无法启动 opencode。请确认它已正确安装。", status: 502};
    }
    if (signal?.aborted) return {error: "已停止等待。", status: 499};
    if (result.timedOut) return {error: "核查超时。请缩短稿件后重试。", status: 504};

    const events = parseEvents(result.stdout);
    const failures = events.filter(event => event.type === "error");
    const reason = [
      result.stderr,
      ...failures.map(event => event.error?.data?.message ?? event.error?.message ?? "")
    ].join(" ");
    if (/free usage limit|usage limit|quota|rate.?limit/iu.test(reason)) {
      return {error: "当前 opencode 模型达到用量限制，请更换模型或稍后重试。", status: 429};
    }
    if (/auth|api.?key|unauthor|401/iu.test(reason)) {
      return {error: "opencode 模型认证失败，请检查 opencode 的 provider 配置。", status: 502};
    }
    if (failures.length || result.code !== 0 ||
        !events.some(event => event.type === "step_finish" && event.part?.reason === "stop")) {
      return {error: "opencode 没有完成这次核查。请确认模型与网络后重试。", status: 502};
    }

    const texts = events.filter(event => event.type === "text" && event.part?.text)
      .map(event => event.part.text);
    let report;
    try {
      report = extractReport(texts);
    } catch {
      return {error: "opencode 返回的核查结果无法读取，请重试。", status: 502};
    }

    const seen = new Set();
    for (const event of events) {
      if (event.type !== "tool_use") continue;
      const part = event.part;
      if (part?.tool === "deepseek_search" && part.state?.status === "completed") {
        collectUrls(part.state.output, seen);
      }
      if (part?.tool === "webfetch") {
        collectUrls(part.state?.input?.url, seen);
        if (part.state?.status === "completed") collectUrls(part.state.output, seen);
      }
    }
    try {
      return {report: reportWithEvidence(report, seen)};
    } catch {
      return {error: "opencode 返回的核查结果字段不完整，请重试。", status: 502};
    }
  }

  return {account, startLogin, audit};
}
