"use strict";

const get = id => document.getElementById(id);
const draft = get("draft");
const file = get("file");
const result = get("result");
const fileStatus = get("file-status");
const inputError = get("input-error");
const reviewError = get("review-error");
let fileRead = 0;
let activeReview;
let accountStatus = "checking";
let accountTimer;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, url, className) {
  const anchor = element("a", text, className);
  if (review.validUrl(url)) anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function render(report, mode, sample) {
  get("mode").textContent = mode;
  result.replaceChildren();
  result.append(element("p", report.summary, "summary"));
  if (sample) {
    const sources = element("div", "", "article-links");
    sources.append(link(sample.articleLabel, sample.url, "article-link"));
    if (sample.wechat) sources.append(link("微信公众号原页", sample.wechat, "article-link"));
    result.append(sources);
  }
  const findings = element("div", "", "findings");
  for (const item of report.findings) {
    const card = element("article", "", "finding");
    const location = element("p", item.draftLocation, "draft-location");
    if (sample && review.validUrl(sample.url)) {
      const original = new URL(sample.url);
      original.hash = `:~:text=${encodeURIComponent(item.sentence).replaceAll("-", "%2D")}`;
      location.append(document.createTextNode(" · "), link("定位原句", original.href));
    }
    const head = element("div", "", "finding-head");
    const status = element("span", review.statuses[item.status], "pill");
    status.dataset.status = item.status;
    const quote = element("h3", "", "draft-quote");
    const {start, end} = review.quoteSpan(item.sentence, item.claim);
    quote.append(
      document.createTextNode(item.sentence.slice(0, start)),
      element("mark", item.sentence.slice(start, end)),
      document.createTextNode(item.sentence.slice(end))
    );
    head.append(quote, status);
    card.append(location, head, element("p", `${item.risk}。 ${item.reason}`));
    if (item.evidence.length) {
      const sources = element("ul");
      for (const source of item.evidence) {
        const entry = element("li");
        entry.append(link(source.title, source.url),
          element("span", `${source.location} · ${source.note}`, "source-line"));
        sources.append(entry);
      }
      card.append(sources);
    }
    if (item.revision) {
      const revision = element("p", "", "revision");
      revision.append(element("strong", "建议改写 "), document.createTextNode(item.revision));
      card.append(revision);
    }
    findings.append(card);
  }
  result.append(findings);
}

function showEmpty() {
  get("mode").textContent = "等待分析";
  const empty = element("div", "", "empty");
  const icon = element("span", "", "report-icon");
  icon.setAttribute("aria-hidden", "true");
  empty.append(icon, element("h3", "还没有分析结果"),
    element("p", "上传或粘贴稿件后开始核查。也可以从下方选择一篇已复核的案例。"));
  result.replaceChildren(empty);
}

function updateDraft() {
  get("count").textContent = `${draft.value.length.toLocaleString("zh-CN")} 字`;
  const hasDraft = Boolean(draft.value.trim());
  get("analyze").disabled = !hasDraft || Boolean(activeReview);
  get("open-gpt").disabled = !hasDraft || Boolean(activeReview) || accountStatus !== "ready";
  get("open-gpt").textContent = activeReview ? "正在联网核查…" : "开始联网核查";
  get("cancel-review").hidden = !activeReview;
  result.setAttribute("aria-busy", String(Boolean(activeReview)));
}

function stopReview() {
  activeReview?.abort();
  activeReview = undefined;
  reviewError.textContent = "";
  updateDraft();
}

async function loadFile(selected) {
  if (!selected) return;
  const revision = ++fileRead;
  fileStatus.textContent = "正在读取文件…";
  inputError.textContent = "";
  try {
    const text = await review.readDraft(selected);
    if (revision !== fileRead) return;
    stopReview();
    draft.value = text;
    fileStatus.textContent = `已读取 ${selected.name}`;
    updateDraft();
    showEmpty();
  } catch (error) {
    if (revision !== fileRead) return;
    fileStatus.textContent = "";
    inputError.textContent = error.message;
  }
}

draft.addEventListener("input", () => {
  fileRead += 1;
  stopReview();
  inputError.textContent = "";
  fileStatus.textContent = "";
  updateDraft();
  showEmpty();
});
file.addEventListener("change", () => {
  const selected = file.files[0];
  file.value = "";
  void loadFile(selected);
});

const drop = get("drop");
drop.addEventListener("dragover", event => {
  event.preventDefault();
  drop.classList.add("drag");
});
drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
drop.addEventListener("drop", event => {
  event.preventDefault();
  drop.classList.remove("drag");
  void loadFile(event.dataTransfer.files[0]);
});

get("clear").addEventListener("click", () => {
  draft.value = "";
  draft.dispatchEvent(new Event("input"));
  draft.focus();
});
get("analyze").addEventListener("click", () => {
  if (!draft.value.trim()) return;
  reviewError.textContent = "";
  render(review.screen(draft.value), "本地规则初筛");
  if (window.matchMedia("(max-width: 800px)").matches) get("results").scrollIntoView({block: "start"});
});

function showAccount(account) {
  accountStatus = account.status;
  const label = get("account-state");
  const hint = get("account-hint");
  const login = get("login");
  const resume = get("resume-login");
  const install = get("install-codex");
  login.hidden = !["signedOut", "unavailable"].includes(accountStatus);
  resume.hidden = !account.url;
  install.hidden = accountStatus !== "missing";
  if (account.url) resume.href = account.url;
  if (accountStatus === "ready") {
    if (account.provider === "opencode") {
      label.textContent = "本机 opencode 已就绪";
      hint.textContent = `使用本机 opencode 联网核查${account.model ? `（${account.model}）` : ""}；稿件会发送给该模型服务商。`;
    } else {
      label.textContent = "已登录 ChatGPT";
      hint.textContent = "使用本机 Codex 的 ChatGPT 登录和订阅额度。";
    }
  } else if (accountStatus === "signingIn") {
    label.textContent = "等待登录";
    hint.textContent = "请在 Codex 打开的浏览器页面完成登录，然后回到这里。";
  } else if (accountStatus === "missing") {
    label.textContent = account.provider === "opencode" ? "需要 opencode CLI" : "需要 Codex CLI";
    hint.textContent = account.provider === "opencode"
      ? "请安装 opencode 并让 opencode 命令出现在 PATH 中，再重新启动求实。"
      : "请安装 Codex CLI 并让 codex 命令出现在 PATH 中，再重新启动求实。";
  } else {
    label.textContent = accountStatus === "signedOut" ? "待登录" : "暂时无法检查登录";
    hint.textContent = account.error ||
      (account.provider === "opencode"
        ? "请检查 opencode 的模型配置，完成后刷新页面。"
        : "用你的 ChatGPT 账号登录 Codex，网页就能直接核查稿件。");
  }
  updateDraft();
  clearTimeout(accountTimer);
  if (accountStatus === "signingIn") accountTimer = setTimeout(checkAccount, 1800);
}

async function checkAccount() {
  try {
    const response = await fetch("./api/account", {cache: "no-store"});
    if (!response.ok) throw new Error("account");
    showAccount(await response.json());
  } catch {
    showAccount({status: "unavailable"});
  }
}

get("login").addEventListener("click", async () => {
  get("login").disabled = true;
  try {
    const response = await fetch("./api/account/login", {
      method: "POST", headers: {"Content-Type": "application/json"}, body: "{}"
    });
    if (!response.ok) throw new Error("login");
    showAccount(await response.json());
  } catch {
    showAccount({status: "unavailable", error: "无法启动浏览器登录。请在终端运行 codex login，再刷新页面。"});
  } finally {
    get("login").disabled = false;
  }
});

get("open-gpt").addEventListener("click", async () => {
  if (activeReview || !draft.value.trim() || accountStatus !== "ready") return;
  reviewError.textContent = "";
  const controller = new AbortController();
  activeReview = controller;
  updateDraft();
  get("mode").textContent = "正在联网核查";
  result.replaceChildren(element("p", "正在核对标题、正文和相关来源。结果会显示在这里。", "summary"));
  try {
    const response = await fetch("./api/review", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({draft: draft.value}),
      signal: controller.signal
    });
    const type = response.headers.get("Content-Type") ?? "";
    if (!type.includes("application/json")) {
      throw new Error("本机核查服务没有返回结果，请确认求实正在运行。");
    }
    const data = await response.json();
    if (activeReview !== controller) return;
    if (!response.ok) {
      if (response.status === 401) void checkAccount();
      throw new Error(data.error || "核查未完成，请稍后重试。");
    }
    render(review.validate(data), "联网核查");
    if (window.matchMedia("(max-width: 800px)").matches) get("results").scrollIntoView({block: "start"});
  } catch (error) {
    if (activeReview !== controller) return;
    reviewError.textContent = error instanceof TypeError
      ? "连接中断，请检查网络后重试。" : error.message;
    get("mode").textContent = "核查未完成";
    result.replaceChildren(element("p", "请处理稿件下方提示后再重试。", "summary"));
  } finally {
    if (activeReview === controller) {
      activeReview = undefined;
      updateDraft();
    }
  }
});
get("cancel-review").addEventListener("click", () => {
  stopReview();
  showEmpty();
  reviewError.textContent = "已停止等待。已经开始的 Codex 请求可能已计入订阅用量。";
});

for (const sample of reviewCases) {
  const button = element("button", "", "case");
  button.type = "button";
  button.append(element("span", sample.publisher), document.createTextNode(sample.label));
  button.addEventListener("click", () => {
    stopReview();
    fileRead += 1;
    draft.value = [...new Set(sample.report.findings.map(item => item.sentence))].join("\n");
    fileStatus.textContent = "已载入包含问题的完整原句。可从右侧打开完整稿件。";
    inputError.textContent = "";
    updateDraft();
    render(sample.report, "全文复核记录", sample);
    get("results").scrollIntoView({block: "start"});
  });
  get("cases").append(button);
}
updateDraft();
void checkAccount();
