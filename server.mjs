import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {createCodex} from "./codex.mjs";
import {createOpencode} from "./opencode.mjs";

const host = "127.0.0.1";
const port = Number(process.env.QIUSHI_PORT || "8764");
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("QIUSHI_PORT 必须是 1024 到 65535 的端口号。");
}
const origin = `http://${host}:${port}`;
const mime = {
  "/index.html": "text/html; charset=utf-8",
  "/style.css": "text/css; charset=utf-8",
  "/cases.js": "text/javascript; charset=utf-8",
  "/bodies.js": "text/javascript; charset=utf-8",
  "/demo-article.js": "text/javascript; charset=utf-8",
  "/engine.js": "text/javascript; charset=utf-8",
  "/app.js": "text/javascript; charset=utf-8"
};
const assets = Object.fromEntries(await Promise.all(Object.keys(mime).map(async path =>
  [path, await readFile(new URL(`./public${path}`, import.meta.url), "utf8")]
)));
const review = runInNewContext(`${assets["/engine.js"]}\nreview;`, {URL});
const backends = {codex: createCodex(), opencode: createOpencode()};
const backendName = (process.env.QIUSHI_BACKEND || "auto").toLowerCase();
const knownBackends = ["auto", ...Object.keys(backends)];
if (!knownBackends.includes(backendName)) {
  throw new Error(`QIUSHI_BACKEND 必须是 ${knownBackends.join("、")} 之一。`);
}
let selectedBackend;

async function backend() {
  if (backendName !== "auto") return backends[backendName];
  if (!selectedBackend) {
    const codex = await backends.codex.account();
    selectedBackend = codex.status === "ready" ? backends.codex : backends.opencode;
  }
  return selectedBackend;
}

async function accountState() {
  const engine = await backend();
  const state = await engine.account();
  return {...state, provider: state.provider ?? "codex"};
}
const maxBody = 192 * 1024;
let busy = false;

function json(res, status, data) {
  if (res.destroyed) return;
  res.writeHead(status, {"Content-Type": "application/json; charset=utf-8"});
  res.end(JSON.stringify(data));
}

async function payload(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBody) throw new RangeError("body");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function handle(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  if (req.headers.host !== `${host}:${port}`) return json(res, 403, {error: "请从本机打开求实。"});
  const path = new URL(req.url, origin).pathname;

  if (req.method === "POST" && ["/api/review", "/api/account/login"].includes(path)) {
    if (req.headers.origin !== origin || req.headers["content-type"] !== "application/json") {
      return json(res, 403, {error: "请从求实页面提交请求。"});
    }
    if (path === "/api/account/login") {
      const engine = await backend();
      const state = await engine.startLogin();
      return json(res, 200, {...state, provider: state.provider ?? "codex"});
    }
    if (busy) return json(res, 409, {error: "另一篇稿件正在核查。请等待它完成。"});
    let data;
    try {
      if (Number(req.headers["content-length"]) > maxBody) throw new RangeError("body");
      data = await payload(req);
    } catch (error) {
      return json(res, 400, {error: error instanceof RangeError ? "稿件超过上传限制。" : "无法读取稿件。"});
    }
    if (typeof data?.draft !== "string" || !data.draft.trim() || data.draft.length > review.limit) {
      return json(res, 400, {error: "请提交 30,000 字符以内的非空稿件。"});
    }
    if (busy) return json(res, 409, {error: "另一篇稿件正在核查。请等待它完成。"});
    const controller = new AbortController();
    res.once("close", () => { if (!res.writableEnded) controller.abort(); });
    busy = true;
    try {
      const outcome = await (await backend()).audit(review.draftLines(data.draft), controller.signal);
      if (outcome.error) return json(res, outcome.status, {error: outcome.error});
      return json(res, 200, review.importReport(outcome.report, data.draft));
    } catch {
      return json(res, 502, {error: "核查未能完成，或核查结果与稿件原文不匹配。请拆分稿件后重试。"});
    } finally {
      busy = false;
    }
  }
  if (req.method === "GET" && path === "/api/account") {
    return json(res, 200, await accountState());
  }
  const file = path === "/" ? "/index.html" : path;
  if (["GET", "HEAD"].includes(req.method) && Object.hasOwn(assets, file)) {
    res.writeHead(200, {"Content-Type": mime[file]});
    return res.end(req.method === "HEAD" ? undefined : assets[file]);
  }
  return json(res, 404, {error: "未找到页面。"});
}

const server = createServer((req, res) => {
  handle(req, res).catch(() => json(res, 500, {error: "本机求实服务暂时无法完成请求。"}));
});
server.on("error", error => {
  if (error.code === "EADDRINUSE") {
    console.error(`端口 ${port} 已被使用。请关闭旧实例，或设置 QIUSHI_PORT 后重试。`);
    process.exitCode = 1;
  } else {
    console.error(`无法启动求实（${error.code || "未知错误"}）。`);
    process.exitCode = 1;
  }
});
server.listen(port, host, () => {
  console.log(`求实本地版已启动。用浏览器打开 ${origin}/`);
  if (!process.argv.includes("--open")) return;
  const open = process.platform === "win32" ? "explorer.exe"
    : process.platform === "darwin" ? "open" : "xdg-open";
  spawn(open, [origin], {detached: true, stdio: "ignore"}).on("error", () => {}).unref();
});
