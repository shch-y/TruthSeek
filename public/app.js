"use strict";

const app = document.getElementById("app");
const tabs = document.getElementById("tabs");
const search = document.getElementById("search");
const live = document.getElementById("live");

const state = {filter: "all", query: ""};

const statusInfo = {
  conflict: {short: "事实错误", hint: "与可靠的原始来源冲突"},
  qualified: {short: "表述修正", hint: "遗漏条件、归因偏差或过度推断"},
  pending: {short: "待补证据", hint: "暂时缺少可核对的关键来源"}
};

const toneById = {
  "qbitai-claude": "sage",
  "qbitai-genie": "blue",
  "jiqizhixin-veo": "amber",
  "jiqizhixin-sendov": "ink",
  "aiera-claude": "rose",
  "aiera-sora": "teal"
};

const glyphById = {
  "qbitai-claude": "情",
  "qbitai-genie": "入",
  "jiqizhixin-veo": "秒",
  "jiqizhixin-sendov": "界",
  "aiera-claude": "率",
  "aiera-sora": "署"
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function extLink(href, text, className) {
  const anchor = el("a", className, text);
  if (review.validUrl(href)) {
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }
  return anchor;
}

function headline(item) {
  return item.title || item.label;
}

const IMPORT_KEY = "qiushi.imported.v1";

function readImported() {
  try {
    const value = JSON.parse(localStorage.getItem(IMPORT_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(item => item && item.id && item.report && Array.isArray(item.report.findings) && item.body);
  } catch {
    return [];
  }
}

function allCases() {
  return [...readImported(), ...reviewCases];
}

function bodyOf(item) {
  return item.body || articleBodies[item.id];
}

function countsOf(item) {
  const counts = {conflict: 0, qualified: 0, pending: 0};
  for (const finding of item.report.findings) {
    if (Object.hasOwn(counts, finding.status)) counts[finding.status] += 1;
  }
  counts.total = counts.conflict + counts.qualified + counts.pending;
  return counts;
}

function allFindings() {
  return allCases().flatMap(item => item.report.findings);
}

function matchesFilter(item) {
  if (state.filter === "all") return true;
  return countsOf(item)[state.filter] > 0;
}

function matchesQuery(item) {
  if (!state.query) return true;
  const haystack = [
    headline(item), item.label, item.topic, item.publisher, item.report.summary,
    ...item.report.findings.flatMap(f => [f.sentence, f.claim, f.reason])
  ].join(" ").toLowerCase();
  return haystack.includes(state.query.toLowerCase());
}

function filteredCases() {
  return allCases().filter(item => matchesFilter(item) && matchesQuery(item));
}

function updateTabs() {
  for (const button of tabs.querySelectorAll("button[data-filter]")) {
    const active = button.dataset.filter === state.filter;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

/* ---------- feed ---------- */

function stat(number, label) {
  const node = el("span", "stat");
  node.append(el("b", null, String(number)), document.createTextNode(` ${label}`));
  return node;
}

function heroArt() {
  const art = el("div", "hero-art");
  art.setAttribute("aria-hidden", "true");

  const original = el("div", "paper-card original");
  original.append(el("span", "paper-tag", "原文"));
  const a = el("p");
  a.append("OpenAI于", el("mark", "del", "2023年"), "发布了", el("span", "nowrap", "GPT-5"), "。");
  original.append(a);

  const checked = el("div", "paper-card checked");
  checked.append(el("span", "paper-tag", "核查后"));
  const b = el("p");
  b.append("OpenAI于", el("ins", "ins", "2025年8月7日"), "发布了", el("span", "nowrap", "GPT-5"), "。");
  checked.append(b);

  art.append(original, el("span", "hero-arrow", "→"), checked);
  return art;
}

function renderHero() {
  const hero = el("section", "hero");
  const copy = el("div", "hero-copy");
  copy.append(el("p", "eyebrow", "求实 · 读者版"));
  const title = el("h1");
  title.append("先看原文，", el("br"), "再看核查后的版本。");
  copy.append(title);
  copy.append(el("p", "hero-lede",
    "科技报道里的数字、时间和归因，常常在转发中走样。求实把每处问题的原句、核查依据和建议表述放在一起，让读者自己看见差异。"));
  const stats = el("div", "hero-stats");
  stats.append(
    stat(allCases().length, "篇已核查"),
    stat(allFindings().length, "条批注"),
    el("span", "stat stat-quiet", "每条结论都附来源")
  );
  copy.append(stats);
  hero.append(copy, heroArt());
  return hero;
}

function storyBadges(item) {
  const counts = countsOf(item);
  const row = el("div", "story-badges");
  for (const key of ["conflict", "qualified", "pending"]) {
    if (counts[key]) row.append(el("span", `badge ${key}`, `${counts[key]} 处${statusInfo[key].short}`));
  }
  return row;
}

function storyCard(item) {
  const card = el("article", "story");
  card.tabIndex = 0;
  card.setAttribute("role", "link");
  card.setAttribute("aria-label", `阅读核查：${headline(item)}`);

  const body = el("div", "story-body");
  const meta = el("div", "story-meta");
  meta.append(el("span", "media", item.publisher));
  meta.append(el("span", "meta-dot"));
  meta.append(el("span", null, item.topic));
  meta.append(el("span", "meta-dot"));
  meta.append(el("span", item.imported ? "local-badge" : "verified",
    item.imported ? (item.verified ? "本地核查" : "仅规则") : "已复核"));
  body.append(meta, el("h2", "story-title", headline(item)));
  body.append(el("p", "story-dek", item.report.summary));
  const foot = el("div", "story-foot");
  foot.append(storyBadges(item), el("span", "story-cta", "查看差异 →"));
  body.append(foot);

  const thumb = el("div", `thumb tone-${toneById[item.id] || "sage"}`);
  thumb.setAttribute("aria-hidden", "true");
  thumb.append(el("span", "glyph", glyphById[item.id] || "核"), el("small", null, "已核查"));

  card.append(body, thumb);
  const open = () => { window.location.hash = `#/a/${encodeURIComponent(item.id)}`; };
  card.addEventListener("click", open);
  card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
  return card;
}

function legend() {
  const box = el("section", "rail-card");
  box.append(el("h3", null, "怎么看核查结果"));
  const list = el("ul", "legend");
  for (const key of ["conflict", "qualified", "pending"]) {
    const item = el("li");
    item.append(el("span", `legend-dot ${key}`));
    const text = el("div");
    text.append(el("b", null, statusInfo[key].short), el("p", null, statusInfo[key].hint));
    item.append(text);
    list.append(item);
  }
  box.append(list);
  return box;
}

function rail() {
  const aside = el("aside", "rail");
  aside.append(legend());
  const open = el("section", "rail-card rail-open");
  open.append(el("h3", null, "开源项目"));
  open.append(el("p", null, "代码、运行说明和案例数据都在 GitHub。"));
  open.append(extLink("https://github.com/shch-y/TruthSeek", "github.com/shch-y/TruthSeek", "rail-link"));
  aside.append(open);
  return aside;
}

function emptyState() {
  const box = el("div", "empty");
  let title = "没有找到相关报道";
  let text = "换个关键词，或清除筛选后看看全部核查。";
  if (state.query) {
    text = `没有与「${state.query}」匹配的核查。`;
  } else if (state.filter === "pending") {
    title = "本期没有待补证据的报道";
    text = "现有核查都已给出可核对来源或明确的修正建议。";
  }
  box.append(el("h3", null, title), el("p", null, text));
  const button = el("button", "empty-reset", "看全部核查");
  button.type = "button";
  button.addEventListener("click", () => {
    state.filter = "all";
    state.query = "";
    search.value = "";
    updateTabs();
    renderFeed();
  });
  box.append(button);
  return box;
}

function renderFeed() {
  updateTabs();
  const items = filteredCases();
  app.replaceChildren();

  if (!state.query && state.filter === "all") app.append(renderHero());

  const layout = el("div", "feed-layout");
  const feed = el("section", "feed");
  const head = el("div", "feed-head");
  const actions = el("div", "feed-head-actions");
  const importLink = el("a", "feed-import", "+ 导入新报道");
  importLink.href = "#/pipeline";
  actions.append(el("span", "feed-count", `${items.length} 篇`), importLink);
  head.append(el("h2", null, state.query ? "搜索结果" : "最新核查"), actions);
  feed.append(head);

  if (!items.length) {
    feed.append(emptyState());
  } else {
    const list = el("div", "stories");
    for (const item of items) list.append(storyCard(item));
    feed.append(list);
  }

  layout.append(feed, rail());
  app.append(layout);
  document.title = state.query ? `搜索：${state.query} · 求实` : "求实 · 核查过的科技新闻";
  live.textContent = `找到 ${items.length} 篇核查报道`;
}

/* ---------- detail ---------- */

function diffOps(original, revised) {
  const n = original.length;
  const m = revised.length;
  const dp = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = original[i] === revised[j]
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  const push = (type, text) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.text += text;
    else ops.push({type, text});
  };
  while (i < n && j < m) {
    if (original[i] === revised[j]) {
      push("same", original[i]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push("del", original[i]);
      i += 1;
    } else {
      push("ins", revised[j]);
      j += 1;
    }
  }
  while (i < n) { push("del", original[i]); i += 1; }
  while (j < m) { push("ins", revised[j]); j += 1; }
  return ops;
}

function diffStats(ops) {
  let removed = 0;
  let added = 0;
  for (const op of ops) {
    if (op.type === "del") removed += op.text.length;
    if (op.type === "ins") added += op.text.length;
  }
  return {removed, added};
}

function renderDiffText(node, ops, side) {
  for (const op of ops) {
    if (op.type === "same") node.append(document.createTextNode(op.text));
    else if (side === "original" && op.type === "del") node.append(el("del", "del", op.text));
    else if (side === "revision" && op.type === "ins") node.append(el("ins", "ins", op.text));
  }
}

function renderClaimText(node, sentence, claim, markClass = "claim") {
  const span = review.quoteSpan(sentence, claim);
  if (!span) {
    node.textContent = sentence;
    return;
  }
  node.append(
    document.createTextNode(sentence.slice(0, span.start)),
    el("mark", markClass, sentence.slice(span.start, span.end)),
    document.createTextNode(sentence.slice(span.end))
  );
}

function statusPill(status) {
  const pill = el("span", `pill ${status}`, statusInfo[status].short);
  return pill;
}

function evidenceBlock(finding) {
  const box = el("div", "evidence");
  box.append(el("p", "evidence-title", "核查来源"));
  const list = el("ul");
  for (const source of finding.evidence) {
    const item = el("li");
    item.append(extLink(source.url, source.title));
    item.append(el("span", "source-note", `${source.location} · ${source.note}`));
    list.append(item);
  }
  box.append(list);
  return box;
}

function diffCard(finding) {
  const card = el("article", `diff-card ${finding.status}`);
  const head = el("div", "diff-head");
  head.append(statusPill(finding.status), el("span", "diff-loc", finding.draftLocation));
  card.append(head);

  const ops = finding.revision ? diffOps(finding.sentence, finding.revision) : null;
  const stats = ops ? diffStats(ops) : null;
  const comparable = Boolean(ops) && finding.revision.length >= finding.sentence.length * 0.7;
  const smallChange = Boolean(stats) &&
    stats.removed <= finding.sentence.length * 0.4 &&
    stats.added <= finding.revision.length * 0.5;
  const inline = comparable && smallChange;
  if (ops && !inline) {
    card.classList.add("rewrite");
    head.append(el("span", "rewrite-tag", "改写"));
  }

  const originalRow = el("div", "diff-row original");
  originalRow.append(el("span", "diff-label", "原文"));
  const originalText = el("p", "diff-text");
  if (inline) renderDiffText(originalText, ops, "original");
  else renderClaimText(originalText, finding.sentence, finding.claim, ops ? "claim-bad" : "claim");
  originalRow.append(originalText);
  card.append(originalRow);

  const revisionRow = el("div", "diff-row revision");
  revisionRow.append(el("span", "diff-label", "核查建议"));
  const revisionText = el("p", ops && !inline ? "diff-text rewrite-text" : "diff-text");
  if (ops) {
    if (inline) renderDiffText(revisionText, ops, "revision");
    else revisionText.textContent = finding.revision;
  } else {
    revisionText.append(el("span", "no-revision", "暂未给出改写建议；核查记录认为这里还需要补充关键证据。"));
  }
  revisionRow.append(revisionText);
  card.append(revisionRow);

  if (ops) {
    card.append(el("p", "diff-stats",
      inline ? `删除 ${stats.removed} 字 · 新增 ${stats.added} 字` : "红色为原稿中的问题表述，绿色为核查建议"));
  }

  const why = el("div", "diff-why");
  const whyText = el("p");
  whyText.append(el("strong", null, finding.risk), document.createTextNode(`。${finding.reason}`));
  why.append(whyText);
  card.append(why);

  card.append(evidenceBlock(finding));
  return card;
}

function backButton() {
  const back = el("button", "back");
  back.type = "button";
  back.append(el("span", "back-arrow", "←"), document.createTextNode(" 返回核查列表"));
  back.addEventListener("click", () => { window.location.hash = "#/"; });
  return back;
}

function articleRail(item) {
  const aside = el("aside", "rail");
  const info = el("section", "rail-card");
  info.append(el("h3", null, "这篇报道"));
  const list = el("dl", "article-facts");
  const add = (term, value) => {
    list.append(el("dt", null, term), el("dd", null, value));
  };
  add("媒体", item.publisher);
  add("主题", item.topic);
  add("核查", `${countsOf(item).total} 处问题`);
  info.append(list);
  const links = el("div", "article-links");
  links.append(extLink(item.url, item.articleLabel || "阅读原文"));
  if (item.wechat) links.append(extLink(item.wechat, "微信公众号原页"));
  info.append(links);
  aside.append(info, legend());

  const related = allCases()
    .filter(other => other.id !== item.id)
    .sort((a, b) => (b.topic === item.topic) - (a.topic === item.topic))
    .slice(0, 2);
  if (related.length) {
    const more = el("section", "rail-card");
    more.append(el("h3", null, "继续阅读"));
    const ul = el("ul", "related");
    for (const other of related) {
      const li = el("li");
      const anchor = el("a", "related-link", headline(other));
      anchor.href = `#/a/${encodeURIComponent(other.id)}`;
      li.append(anchor, el("span", "related-meta", `${other.publisher} · ${countsOf(other).total} 处问题`));
      ul.append(li);
    }
    more.append(ul);
    aside.append(more);
  }
  return aside;
}

function normalizeWithMap(text) {
  const chars = [];
  const map = [];
  for (let i = 0; i < text.length; i += 1) {
    if (/\s/u.test(text[i])) continue;
    chars.push(text[i]);
    map.push(i);
  }
  return {text: chars.join(""), map};
}

function locateInParagraph(paragraph, sentence) {
  const exact = paragraph.indexOf(sentence);
  if (exact >= 0) return {start: exact, end: exact + sentence.length, exact: true};
  const target = sentence.replace(/\s+/gu, "");
  if (!target) return null;
  const normalized = normalizeWithMap(paragraph);
  const at = normalized.text.indexOf(target);
  if (at < 0) return null;
  return {
    start: normalized.map[at],
    end: normalized.map[at + target.length - 1] + 1,
    exact: false
  };
}

function locateInBody(paragraphs, sentence) {
  for (let index = 0; index < paragraphs.length; index += 1) {
    const located = locateInParagraph(paragraphs[index], sentence);
    if (located) return {...located, index};
  }
  return null;
}

function prepareArticle(item, body) {
  const entries = item.report.findings.map(finding => {
    const ops = finding.revision ? diffOps(finding.sentence, finding.revision) : null;
    const stats = ops ? diffStats(ops) : null;
    const comparable = Boolean(ops) && finding.revision.length >= finding.sentence.length * 0.7;
    const smallChange = Boolean(stats) &&
      stats.removed <= finding.sentence.length * 0.4 &&
      stats.added <= finding.revision.length * 0.5;
    return {finding, ops, stats, inline: comparable && smallChange, ref: 0};
  });
  const titleItems = [];
  const paragraphItems = body.paragraphs.map(() => []);
  const unplaced = [];
  let ref = 0;
  for (const entry of entries) {
    if (entry.finding.draftLocation.includes("标题")) {
      entry.ref = ++ref;
      titleItems.push(entry);
    }
  }
  for (const entry of entries) {
    if (entry.ref) continue;
    const located = locateInBody(body.paragraphs, entry.finding.sentence);
    if (!located) {
      entry.ref = ++ref;
      unplaced.push(entry);
      continue;
    }
    entry.ref = ++ref;
    entry.start = located.start;
    entry.end = located.end;
    if (!located.exact) entry.inline = false;
    paragraphItems[located.index].push(entry);
  }
  for (const list of paragraphItems) list.sort((a, b) => a.start - b.start);
  return {titleItems, paragraphItems, unplaced};
}

function bindNote(node, ref) {
  const focus = () => {
    const note = document.getElementById(`note-${ref}`);
    if (!note) return;
    note.scrollIntoView({behavior: "smooth", block: "center"});
    note.classList.add("is-active");
    window.setTimeout(() => note.classList.remove("is-active"), 1800);
  };
  node.addEventListener("click", focus);
  node.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      focus();
    }
  });
  node.addEventListener("mouseenter", () => document.getElementById(`note-${ref}`)?.classList.add("is-active"));
  node.addEventListener("mouseleave", () => document.getElementById(`note-${ref}`)?.classList.remove("is-active"));
}

function noteCard(entry) {
  const {finding, ops, inline, ref} = entry;
  const card = el("aside", `note-card ${finding.status}`);
  card.id = `note-${ref}`;
  const head = el("div", "note-head");
  head.append(el("span", "note-num", String(ref)), statusPill(finding.status));
  card.append(head);
  card.append(el("p", "note-risk", finding.risk));
  card.append(el("p", "note-reason", finding.reason));
  if (finding.revision) {
    const fix = el("div", "note-fix");
    fix.append(el("span", "note-fix-label", "建议表述"));
    const text = el("p", "note-text");
    if (inline) renderDiffText(text, ops, "revision");
    else text.textContent = finding.revision;
    fix.append(text);
    card.append(fix);
  } else {
    card.append(el("p", "note-pending", "暂未给出改写建议，需要补充关键证据。"));
  }
  if (finding.evidence.length) {
    const sources = el("div", "note-src");
    sources.append(el("span", "note-src-label", "来源"));
    for (const source of finding.evidence.slice(0, 2)) {
      const line = el("p", "note-source");
      line.append(extLink(source.url, source.title));
      line.append(el("span", "note-source-loc", source.location));
      sources.append(line);
    }
    card.append(sources);
  }
  return card;
}

function annotatedText(paragraph, group) {
  const entry = group.items[0];
  const {finding, ops, inline} = entry;
  const refs = group.items.map(item => item.ref).join(",");
  const mark = el("mark", `note-anchor ${inline ? "inline" : "rewrite"}`);
  mark.dataset.note = String(entry.ref);
  mark.tabIndex = 0;
  mark.setAttribute("role", "button");
  mark.setAttribute("aria-label", `查看批注 ${refs}：${finding.risk}`);
  const sentence = paragraph.slice(group.start, group.end);
  if (inline) {
    renderDiffText(mark, ops, "original");
  } else {
    const span = review.quoteSpan(sentence, finding.claim);
    if (span) {
      mark.append(
        document.createTextNode(sentence.slice(0, span.start)),
        el("span", "claim-bad", sentence.slice(span.start, span.end)),
        document.createTextNode(sentence.slice(span.end))
      );
    } else {
      mark.textContent = sentence;
    }
  }
  mark.append(el("sup", "note-ref", refs));
  bindNote(mark, entry.ref);
  return mark;
}

function readerBlock(paragraph, entries, index) {
  const block = el("div", "reader-block");
  block.id = `block-${index}`;
  const prose = el("div", "prose");
  const p = el("p");
  const groups = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && entry.start < last.end) {
      last.items.push(entry);
      last.end = Math.max(last.end, entry.end);
    } else {
      groups.push({start: entry.start, end: entry.end, items: [entry]});
    }
  }
  let cursor = 0;
  for (const group of groups) {
    if (group.start < cursor) continue;
    if (group.start > cursor) p.append(document.createTextNode(paragraph.slice(cursor, group.start)));
    p.append(annotatedText(paragraph, group));
    cursor = group.end;
  }
  p.append(document.createTextNode(paragraph.slice(cursor)));
  prose.append(p);

  const notes = el("div", "margin-notes");
  for (const entry of entries) notes.append(noteCard(entry));
  block.append(prose, notes);
  return block;
}

function readerTitle(item, body, titleItems, counts) {
  const left = el("div", "reader-title");
  const meta = el("div", "article-meta");
  meta.append(el("span", "media", item.publisher));
  meta.append(el("span", "meta-dot"));
  meta.append(el("span", null, item.topic));
  meta.append(el("span", "meta-dot"));
  meta.append(el("span", item.imported ? "local-badge" : "verified",
    item.imported ? (item.verified ? "本地核查" : "仅规则") : "已复核"));
  left.append(el("p", "eyebrow", "求实核查 · 读者版"), meta);

  const h1 = el("h1");
  if (titleItems.length) {
    const entry = titleItems[0];
    const title = body.originalTitle;
    if (entry.inline) {
      const anchor = el("span", "note-anchor title-anchor");
      anchor.dataset.note = String(entry.ref);
      anchor.tabIndex = 0;
      anchor.setAttribute("role", "button");
      anchor.setAttribute("aria-label", `查看批注 ${entry.ref}：${entry.finding.risk}`);
      renderDiffText(anchor, entry.ops, "original");
      bindNote(anchor, entry.ref);
      const refText = titleItems.map(item => item.ref).join(",");
      const ref = el("sup", "note-ref title-ref", refText);
      ref.tabIndex = 0;
      ref.setAttribute("role", "button");
      ref.setAttribute("aria-label", `查看批注 ${refText}`);
      bindNote(ref, entry.ref);
      h1.append(anchor, ref);
    } else {
      const span = review.quoteSpan(title, entry.finding.claim);
      if (span) {
        const anchor = el("span", "note-anchor title-anchor");
        anchor.dataset.note = String(entry.ref);
        anchor.tabIndex = 0;
        anchor.setAttribute("role", "button");
        anchor.setAttribute("aria-label", `查看批注 ${entry.ref}：${entry.finding.risk}`);
        anchor.append(el("span", "claim-bad", title.slice(span.start, span.end)));
        bindNote(anchor, entry.ref);
        const refText = titleItems.map(item => item.ref).join(",");
        const ref = el("sup", "note-ref title-ref", refText);
        ref.tabIndex = 0;
        ref.setAttribute("role", "button");
        ref.setAttribute("aria-label", `查看批注 ${refText}`);
        bindNote(ref, entry.ref);
        h1.append(
          document.createTextNode(title.slice(0, span.start)),
          anchor,
          document.createTextNode(title.slice(span.end)),
          ref
        );
      } else {
        h1.textContent = title;
      }
    }
  } else {
    h1.textContent = body.originalTitle;
  }
  left.append(h1);
  left.append(el("p", "lede", item.report.summary));

  const stats = el("div", "article-stats");
  for (const key of ["conflict", "qualified", "pending"]) {
    if (counts[key]) stats.append(el("span", `badge ${key}`, `${counts[key]} 处${statusInfo[key].short}`));
  }
  stats.append(el("span", "stat-total", `共 ${counts.total} 处批注`));
  left.append(stats);

  const sources = el("div", "reader-source");
  if (review.validUrl(item.url)) sources.append(extLink(item.url, item.articleLabel || "阅读完整原文"));
  if (item.wechat) sources.append(extLink(item.wechat, "微信公众号原页"));
  if (sources.childNodes.length) left.append(sources);
  left.append(el("p", "reader-hint", "原文全文如下；批注对应文中标出的句子。"));

  const notes = el("div", "margin-notes reader-title-notes");
  for (const entry of titleItems) notes.append(noteCard(entry));

  const head = el("header", "reader-head");
  head.append(left, notes);
  return head;
}

function readerBottom(item) {
  const bottom = el("section", "reader-bottom");
  const legendBox = legend();
  bottom.append(legendBox);
  const related = el("section", "rail-card");
  related.append(el("h3", null, "继续阅读"));
  const list = el("ul", "related");
  for (const other of allCases().filter(entry => entry.id !== item.id).slice(0, 3)) {
    const li = el("li");
    const anchor = el("a", "related-link", headline(other));
    anchor.href = `#/a/${encodeURIComponent(other.id)}`;
    li.append(anchor, el("span", "related-meta", `${other.publisher} · ${countsOf(other).total} 处批注`));
    list.append(li);
  }
  related.append(list);
  bottom.append(related);
  return bottom;
}

function renderArticleFallback(item) {
  const counts = countsOf(item);
  const article = el("article", "article");
  article.append(backButton());
  const head = el("header", "article-head");
  head.append(el("p", "eyebrow", "求实核查 · 读者版"));
  head.append(el("h1", null, headline(item)));
  head.append(el("p", "lede", item.report.summary));
  article.append(head);
  const main = el("section", "diff-main");
  main.append(el("p", "diff-help", "这篇报道暂未收录原文全文，下面保留核查记录中的原句与建议。"));
  for (const finding of item.report.findings) main.append(diffCard(finding));
  article.append(main);
  app.replaceChildren(article);
  document.title = `${headline(item)} · 求实`;
  window.scrollTo({top: 0, behavior: "instant"});
}

function renderArticle(id) {
  const item = allCases().find(entry => entry.id === id);
  if (!item) {
    renderNotFound();
    return;
  }
  const body = bodyOf(item);
  if (!body) {
    renderArticleFallback(item);
    return;
  }
  const counts = countsOf(item);
  const prepared = prepareArticle(item, body);
  const article = el("article", "article reader");
  article.append(backButton());
  article.append(readerTitle(item, body, prepared.titleItems, counts));

  const reader = el("section", "reader-body");
  for (let i = 0; i < body.paragraphs.length; i += 1) {
    reader.append(readerBlock(body.paragraphs[i], prepared.paragraphItems[i], i));
  }
  article.append(reader);

  if (prepared.unplaced.length) {
    const extra = el("section", "reader-extra");
    extra.append(el("h2", null, "未能在正文中定位的批注"));
    for (const entry of prepared.unplaced) extra.append(noteCard(entry));
    article.append(extra);
  }

  article.append(readerBottom(item));
  article.append(el("p", "reader-disclaimer",
    "原文全文来自公开报道，版权归原作者与媒体所有；批注为求实的核查记录。"));
  app.replaceChildren(article);
  document.title = `${body.originalTitle} · 求实`;
  live.textContent = `正在阅读：${body.originalTitle}，共 ${counts.total} 处批注`;
  window.scrollTo({top: 0, behavior: "instant"});
}

function renderNotFound() {
  const box = el("section", "article not-found");
  box.append(el("h1", null, "没有找到这篇核查"));
  box.append(el("p", null, "链接可能已经失效，回到列表看看其他报道。"));
  box.append(backButton());
  app.replaceChildren(box);
  document.title = "未找到 · 求实";
}

/* ---------- about ---------- */

function renderAbout() {
  const article = el("article", "article about-page");
  article.append(backButton());
  const head = el("header", "article-head");
  head.append(el("p", "eyebrow", "关于求实"));
  head.append(el("h1", null, "我们怎么核查一条科技报道"));
  head.append(el("p", "lede",
    "求实把核查记录整理成读者可读的版本：保留原句、问题、依据和建议表述，不替读者下没有来源的结论。"));
  article.append(head);

  const body = el("div", "about-body");
  const methods = [
    ["先定位，再判断", "每条问题都先回到稿件原句，标出具体有问题的连续字词。读者可以看到问题落在哪句话上，而不是只看到一句笼统的评价。"],
    ["三类结论", "事实错误指与可靠的原始来源冲突；表述修正指遗漏了会改变理解的条件、归因偏差或过度推断；待补证据指暂时缺少可核对的关键来源。"],
    ["来源必须可打开", "核查记录中的来源链接都来自实际查阅的公开页面。没有可靠来源时，结论会保留为待核实，不编造引用。"],
    ["隐私与边界", "求实默认在本机运行，只监听 127.0.0.1，并校验请求来源；联网核查使用受限工具，不读取本地文件。读者版只展示已复核的公开报道。"]
  ];
  for (const [title, text] of methods) {
    const block = el("section", "about-block");
    block.append(el("h2", null, title), el("p", null, text));
    body.append(block);
  }
  const links = el("section", "about-block");
  links.append(el("h2", null, "代码与运行说明"));
  links.append(el("p", null, "求实的代码、案例数据和运行说明都在 GitHub 上。"));
  links.append(extLink("https://github.com/shch-y/TruthSeek", "github.com/shch-y/TruthSeek", "about-link"));
  body.append(links);
  article.append(body);

  app.replaceChildren(article);
  document.title = "核查说明 · 求实";
  window.scrollTo({top: 0, behavior: "instant"});
}

/* ---------- pipeline ---------- */

const pipelineState = {
  stage: 1,
  title: "",
  publisher: "",
  topic: "",
  url: "",
  body: "",
  pre: null,
  llm: null,
  report: null,
  mergeStats: null,
  status: "idle",
  error: "",
  account: null,
  accountChecked: false,
  accountLoading: false,
  controller: null,
  startedAt: 0,
  savedId: null
};

let elapsedTimer;

const exampleArticle = typeof demoArticle === "undefined" ? {
  title: "OpenAI发布GPT-5：准确率120%，彻底取代人类编辑",
  publisher: "求实演示",
  topic: "演示稿件",
  url: "",
  body: "OpenAI于2023年发布了GPT-5，训练成本约为1亿美元。\n据统计，该模型在多项任务上的准确率高达120%，已经完全取代了所有人类编辑。"
} : demoArticle;

function pipelineButton(text, className, handler) {
  const button = el("button", className, text);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function ruleLabel(key) {
  return pipelineState.pre?.rules.find(rule => rule.key === key)?.label || key;
}

function candidateLocation(candidate) {
  return candidate.line === 1 ? "文章标题" : `正文第 ${candidate.line - 1} 段`;
}

function ensurePipelineAccount() {
  if (pipelineState.accountChecked || pipelineState.accountLoading) return;
  pipelineState.accountLoading = true;
  fetch("./api/account", {cache: "no-store"})
    .then(response => response.json())
    .then(account => { pipelineState.account = account; })
    .catch(() => { pipelineState.account = {status: "unavailable"}; })
    .finally(() => {
      pipelineState.accountLoading = false;
      pipelineState.accountChecked = true;
      refreshEngineBadge();
    });
}

function engineSummary() {
  const account = pipelineState.account;
  if (!pipelineState.accountChecked) {
    return {label: "检查本机引擎…", hint: "前置过滤不依赖引擎，可以先开始。", tone: "checking"};
  }
  if (account?.status === "ready") {
    return {
      label: account.provider === "opencode" ? "本机 opencode 已就绪" : "Codex 已登录",
      hint: account.model ? `模型：${account.model}` : "LLM 阶段会使用本机登录和额度。",
      tone: "ready"
    };
  }
  if (account?.status === "signedOut") {
    return {label: "Codex 未登录", hint: "前置过滤仍可用；LLM 阶段需要登录 Codex 或配置 opencode。", tone: "warn"};
  }
  if (account?.status === "missing") {
    return {label: "未找到核查引擎", hint: "前置过滤仍可用；LLM 阶段需要安装 Codex CLI 或 opencode。", tone: "warn"};
  }
  return {label: "引擎暂不可用", hint: account?.error || "前置过滤仍可用，LLM 阶段可能失败。", tone: "warn"};
}

function engineBadgeNodes() {
  const summary = engineSummary();
  const nodes = [el("b", null, summary.label), el("p", null, summary.hint)];
  return nodes;
}

function refreshEngineBadge() {
  const box = document.getElementById("pipe-engine");
  if (box) box.replaceChildren(...engineBadgeNodes());
}

function pipelineField(label, id, value, placeholder, type = "text") {
  const wrap = el("label", "pipe-field");
  wrap.append(el("span", null, label));
  const input = el("input");
  input.id = id;
  input.type = type;
  input.value = value || "";
  input.placeholder = placeholder || "";
  wrap.append(input);
  return wrap;
}

function pipelineCount() {
  const body = pipelineState.body;
  const lines = body.split(/\r?\n/u).filter(line => line.trim()).length;
  return `${body.length.toLocaleString("zh-CN")} 字 · ${lines} 段`;
}

function bindPipelineField(id, key) {
  const node = document.getElementById(id);
  if (!node) return;
  node.addEventListener("input", () => {
    pipelineState[key] = node.value;
    const count = document.getElementById("p-count");
    if (count) count.textContent = pipelineCount();
  });
}

function pipelineForm() {
  const card = el("section", "pipe-card");
  const head = el("div", "pipe-card-head");
  head.append(el("span", "step-no", "01"));
  const title = el("div");
  title.append(el("h2", null, "导入原文"),
    el("p", null, "粘贴标题和正文。前置过滤会先找出可疑句，再交给 LLM 复核。"));
  head.append(title, el("span", "pipe-tag rule", "规则 + LLM"));
  card.append(head);

  const fields = el("div", "pipe-fields");
  fields.append(pipelineField("标题", "p-title", pipelineState.title, "例如：OpenAI 发布 GPT-5"));
  const row = el("div", "pipe-row");
  row.append(
    pipelineField("媒体", "p-publisher", pipelineState.publisher, "例如：量子位"),
    pipelineField("主题", "p-topic", pipelineState.topic, "例如：模型研究"),
    pipelineField("原文链接", "p-url", pipelineState.url, "https://…", "url")
  );
  fields.append(row);

  const bodyLabel = el("label", "pipe-field pipe-body-field");
  bodyLabel.append(el("span", null, "正文"));
  const textarea = el("textarea");
  textarea.id = "p-body";
  textarea.rows = 11;
  textarea.value = pipelineState.body;
  textarea.placeholder = "把报道正文粘贴到这里。标题单独填在上方，不要重复。";
  bodyLabel.append(textarea);
  fields.append(bodyLabel);
  card.append(fields);

  const error = el("p", "pipe-error", pipelineState.error);
  card.append(error);

  const foot = el("div", "pipe-foot");
  foot.append(el("span", "pipe-count", "0 字 · 0 段"));
  const actions = el("div", "pipe-actions");
  actions.append(
    pipelineButton("载入示例", "btn-quiet", () => {
      Object.assign(pipelineState, exampleArticle, {pre: null, report: null, llm: null, error: "", stage: 1, savedId: null});
      renderPipeline();
    }),
    pipelineButton("开始前置过滤", "btn-primary", () => {
      const titleValue = pipelineState.title.trim();
      const bodyValue = pipelineState.body.trim();
      if (!titleValue) {
        pipelineState.error = "请先填写标题。";
        renderPipeline();
        return;
      }
      if (!bodyValue) {
        pipelineState.error = "请先粘贴正文。";
        renderPipeline();
        return;
      }
      if (bodyValue.length > review.limit) {
        pipelineState.error = `正文超过 ${review.limit.toLocaleString("zh-CN")} 字符，请分段处理。`;
        renderPipeline();
        return;
      }
      pipelineState.pre = review.prefilter(`${titleValue}\n${bodyValue}`);
      pipelineState.report = null;
      pipelineState.llm = null;
      pipelineState.mergeStats = null;
      pipelineState.error = "";
      pipelineState.stage = 2;
      pipelineState.status = "prefiltered";
      pipelineState.savedId = null;
      renderPipeline();
    })
  );
  foot.append(actions);
  card.append(foot);
  card.append(el("p", "pipe-example-note", "示例为 NeuralTalk 公开发布的公众号文章；核查结果来自真实检索。"));
  card.querySelector(".pipe-count").textContent = pipelineCount();

  bindPipelineField("p-title", "title");
  bindPipelineField("p-publisher", "publisher");
  bindPipelineField("p-topic", "topic");
  bindPipelineField("p-url", "url");
  bindPipelineField("p-body", "body");
  return card;
}

function pipelineFunnel() {
  const pre = pipelineState.pre;
  if (!pre) return null;
  const card = el("section", "rail-card");
  card.append(el("h3", null, "过滤漏斗"));
  const funnel = el("div", "funnel");
  const step = (number, label) => {
    const item = el("div", "funnel-step");
    item.append(el("b", null, String(number)), el("span", null, label));
    return item;
  };
  funnel.append(step(pre.stats.sentences, "全文句子"), el("span", "funnel-arrow", "→"),
    step(pre.stats.candidates, "规则候选"));
  if (pipelineState.report) {
    funnel.append(el("span", "funnel-arrow", "→"));
    funnel.append(step(pipelineState.report.findings.length, pipelineState.llm ? "最终批注" : "规则批注"));
  }
  card.append(funnel);
  if (pipelineState.mergeStats) {
    card.append(el("p", "funnel-note",
      `LLM 覆盖 ${pipelineState.mergeStats.confirmed} 条规则候选，规则补漏 ${pipelineState.mergeStats.ruleOnly} 条。`));
  }
  return card;
}

function pipelineSide() {
  const aside = el("aside", "rail pipe-side");
  const roles = el("section", "rail-card");
  roles.append(el("h3", null, "过滤分工"));
  const role = (name, tag, tagClass, text) => {
    const block = el("div", "filter-role");
    const line = el("div", "filter-role-head");
    line.append(el("b", null, name), el("span", `filter-tag ${tagClass}`, tag));
    block.append(line, el("p", null, text));
    return block;
  };
  roles.append(
    role("前置过滤", "规则", "rule", "离线、即时。查百分比、日期、单位换算、绝对化词、来源缺失和标题夸大，只找可疑处，不判断真假。"),
    role("LLM 过滤", "语义", "llm", "联网检索后判断事实冲突、遗漏条件、归因偏差和过度推断，并返回可核对来源。"),
    role("后置过滤", "校验", "post", "把结论落回原句，校验证据链接确实出现在检索记录中，去重并规范三种状态。")
  );
  aside.append(roles);

  const engine = el("section", "rail-card");
  engine.append(el("h3", null, "当前引擎"));
  const engineBox = el("div", "engine-box");
  engineBox.id = "pipe-engine";
  engineBox.append(...engineBadgeNodes());
  engine.append(engineBox);
  aside.append(engine);

  const funnel = pipelineFunnel();
  if (funnel) aside.append(funnel);
  return aside;
}

function pipelineStepper() {
  const steps = [
    ["导入原文", "粘贴或载入"],
    ["前置过滤", "规则引擎 · 离线"],
    ["LLM 核查", "Codex / opencode"],
    ["生成批注", "预览与保存"]
  ];
  const list = el("ol", "stepper");
  const current = pipelineState.savedId ? 4 : pipelineState.stage;
  steps.forEach(([title, subtitle], index) => {
    const number = index + 1;
    const stateClass = pipelineState.savedId || number < current ? "done" : number === current ? "active" : "";
    const item = el("li", stateClass);
    item.append(el("span", "step-index", String(number).padStart(2, "0")));
    const text = el("div", "step-text");
    text.append(el("b", null, title), el("small", null, subtitle));
    item.append(text);
    list.append(item);
  });
  return list;
}

function pipelinePrefilter() {
  const pre = pipelineState.pre;
  const card = el("section", "pipe-card");
  const head = el("div", "pipe-card-head");
  head.append(el("span", "step-no", "02"));
  const title = el("div");
  title.append(el("h2", null, "前置过滤"),
    el("p", null, pre.summary));
  head.append(title, el("span", "pipe-tag rule", "规则引擎 · 离线"));
  card.append(head);

  const funnel = el("div", "funnel funnel-wide");
  const step = (number, label) => {
    const item = el("div", "funnel-step");
    item.append(el("b", null, String(number)), el("span", null, label));
    return item;
  };
  funnel.append(step(pre.stats.sentences, "全文句子"), el("span", "funnel-arrow", "→"),
    step(pre.stats.candidates, "规则候选"), el("span", "funnel-arrow", "→"),
    step(pre.candidates.length, "待复核"));
  card.append(funnel);

  const rules = el("div", "rule-grid");
  for (const rule of pre.rules) {
    const chip = el("div", `rule-chip ${rule.count ? "has" : "empty"}`);
    const line = el("div", "rule-chip-head");
    line.append(el("b", null, rule.label), el("span", null, String(rule.count)));
    chip.append(line, el("small", null, rule.description));
    rules.append(chip);
  }
  card.append(rules);

  if (pre.candidates.length) {
    const list = el("div", "candidate-list");
    for (const candidate of pre.candidates) {
      const item = el("article", "candidate");
      const candidateHead = el("div", "candidate-head");
      candidateHead.append(
        el("span", `candidate-rule ${candidate.severity}`, ruleLabel(candidate.rule)),
        el("span", "candidate-loc", candidateLocation(candidate))
      );
      item.append(candidateHead);
      const sentence = el("p", "candidate-sentence");
      const span = review.quoteSpan(candidate.sentence, candidate.claim);
      if (span) {
        sentence.append(
          document.createTextNode(candidate.sentence.slice(0, span.start)),
          el("mark", "claim-bad", candidate.sentence.slice(span.start, span.end)),
          document.createTextNode(candidate.sentence.slice(span.end))
        );
      } else {
        sentence.textContent = candidate.sentence;
      }
      item.append(sentence, el("p", "candidate-reason", candidate.reason));
      list.append(item);
    }
    card.append(list);
  } else {
    card.append(el("p", "pipe-empty", "前置过滤没有命中。仍可以交给 LLM 通读全文做语义核查。"));
  }

  const account = engineSummary();
  if (account.tone === "warn") card.append(el("p", "pipe-warn", `${account.label}：${account.hint}`));

  const actions = el("div", "pipe-actions");
  actions.append(
    pipelineButton("修改原文", "btn-quiet", () => {
      pipelineState.stage = 1;
      pipelineState.pre = null;
      pipelineState.status = "idle";
      renderPipeline();
    }),
    pipelineButton("仅用规则生成批注", "btn-secondary", () => {
      pipelineState.report = ruleOnlyReport(pipelineState.pre);
      pipelineState.llm = null;
      pipelineState.mergeStats = {confirmed: 0, added: 0, ruleOnly: pipelineState.report.findings.length};
      pipelineState.status = "done";
      pipelineState.stage = 4;
      renderPipeline();
    }),
    pipelineButton("交给 LLM 复核", "btn-primary", () => startLlmReview())
  );
  card.append(actions);
  return card;
}

async function startLlmReview() {
  pipelineState.status = "running";
  pipelineState.error = "";
  pipelineState.stage = 3;
  pipelineState.startedAt = Date.now();
  pipelineState.controller = new AbortController();
  renderPipeline();
  const draft = `${pipelineState.title.trim()}\n${pipelineState.body.trim()}`;
  try {
    const response = await fetch("./api/review", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({draft}),
      signal: pipelineState.controller.signal
    });
    const type = response.headers.get("Content-Type") || "";
    if (!type.includes("application/json")) throw new Error("本机核查服务没有返回 JSON，请确认求实正在运行。");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "核查未完成，请稍后重试。");
    const mapped = mapLlmReport(data);
    const merged = mergeWithRules(mapped, pipelineState.pre);
    review.validate(merged.report);
    pipelineState.llm = data;
    pipelineState.report = merged.report;
    pipelineState.mergeStats = merged.stats;
    pipelineState.status = "done";
  } catch (error) {
    if (error.name === "AbortError") {
      pipelineState.status = "prefiltered";
      pipelineState.error = "已停止等待。已经开始的请求可能仍会计入模型用量。";
    } else {
      pipelineState.status = "error";
      pipelineState.error = error.message;
    }
  } finally {
    pipelineState.controller = null;
    if (window.location.hash === "#/pipeline") renderPipeline();
  }
}

function readableLocations(text) {
  return String(text || "").replace(/第\s*([0-9、,，\s]+)\s*行/gu, (match, numbers) => {
    const list = [...numbers.matchAll(/\d+/gu)].map(item => Number(item[0]));
    const labels = [...new Set(list.map(line => line <= 1 ? "标题" : `正文第 ${line - 1} 段`))];
    return labels.join("、");
  });
}

function mapLlmReport(report) {
  const findings = (report.findings || []).map(finding => {
    let location = finding.draftLocation;
    const match = location.match(/第\s*([0-9、,，\s]+)\s*行/u);
    if (match) {
      const lines = [...match[1].matchAll(/\d+/gu)].map(item => Number(item[0]));
      const bodyLines = [...new Set(lines.filter(line => line > 1))];
      location = bodyLines.length
        ? bodyLines.map(line => `正文第 ${line - 1} 段`).join("、")
        : "文章标题";
    }
    return {...finding, draftLocation: location};
  });
  return {...report, summary: readableLocations(report.summary), findings};
}

function ruleFinding(candidate) {
  return {
    draftLocation: candidateLocation(candidate),
    sentence: candidate.sentence,
    claim: candidate.claim,
    risk: candidate.risk,
    status: "pending",
    basis: "missing",
    reason: `${candidate.reason} 这条来自前置过滤，LLM 没有给出对应结论，先保留为待核实。`,
    revision: "",
    evidence: [],
    ruleLabel: ruleLabel(candidate.rule)
  };
}

function mergeWithRules(report, pre) {
  const normalizeText = text => (text || "").replace(/\s+/gu, "");
  const findings = [];
  const seen = new Set();
  for (const finding of report.findings || []) {
    const key = `${normalizeText(finding.sentence)}|${normalizeText(finding.claim)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(finding);
  }
  let confirmed = 0;
  let ruleOnly = 0;
  for (const candidate of pre?.candidates || []) {
    const covered = findings.some(finding =>
      normalizeText(finding.sentence).includes(normalizeText(candidate.claim)) ||
      normalizeText(finding.sentence) === normalizeText(candidate.sentence));
    if (covered) {
      confirmed += 1;
      continue;
    }
    if (candidate.severity === "high" || candidate.severity === "medium") {
      findings.push(ruleFinding(candidate));
      ruleOnly += 1;
    }
  }
  const summary = ruleOnly
    ? `${report.summary} 另有 ${ruleOnly} 条规则候选没有拿到 LLM 结论，已保留为待核实。`
    : report.summary;
  return {report: {...report, findings, summary}, stats: {confirmed, added: ruleOnly, ruleOnly}};
}

function ruleOnlyReport(pre) {
  const findings = (pre?.candidates || []).map(ruleFinding);
  return {
    summary: findings.length
      ? `仅完成前置过滤，共 ${findings.length} 条候选，尚未联网核实。`
      : "前置过滤没有命中；尚未进行联网核查。",
    findings
  };
}

function pipelineLlm() {
  const card = el("section", "pipe-card");
  const head = el("div", "pipe-card-head");
  head.append(el("span", "step-no", "03"));
  const title = el("div");
  title.append(el("h2", null, "LLM 核查"));
  head.append(title, el("span", "pipe-tag llm", "联网 · 本机引擎"));
  card.append(head);

  if (pipelineState.status === "running") {
    title.querySelector("p")?.remove();
    title.append(el("p", null, "正在把候选句和上下文交给本机模型，让它检索并判断。"));
    const progress = el("div", "pipe-progress");
    progress.append(el("span", "spinner"));
    const text = el("div");
    text.append(el("b", null, "正在核查"),
      el("p", null, `${engineSummary().label} · 已等待 `));
    const elapsed = el("b", "elapsed");
    elapsed.id = "pipe-elapsed";
    elapsed.textContent = "0 秒";
    text.querySelector("p").append(elapsed);
    progress.append(text);
    card.append(progress);
    card.append(el("p", "pipe-note", "核查在后台继续。可以离开这个页面，回来后仍能看到结果。"));
    const actions = el("div", "pipe-actions");
    actions.append(pipelineButton("停止等待", "btn-quiet", () => pipelineState.controller?.abort()));
    card.append(actions);
    return card;
  }

  if (pipelineState.status === "error") {
    title.append(el("p", null, "这次核查没有完成。"));
    card.append(el("div", "pipe-error-box", pipelineState.error));
    const actions = el("div", "pipe-actions");
    actions.append(
      pipelineButton("返回前置过滤", "btn-quiet", () => {
        pipelineState.stage = 2;
        pipelineState.error = "";
        pipelineState.status = "prefiltered";
        renderPipeline();
      }),
      pipelineButton("仅用规则生成", "btn-secondary", () => {
        pipelineState.report = ruleOnlyReport(pipelineState.pre);
        pipelineState.llm = null;
        pipelineState.mergeStats = {confirmed: 0, added: 0, ruleOnly: pipelineState.report.findings.length};
        pipelineState.status = "done";
        pipelineState.stage = 4;
        renderPipeline();
      }),
      pipelineButton("重试", "btn-primary", () => startLlmReview())
    );
    card.append(actions);
    return card;
  }

  if (pipelineState.report) {
    title.append(el("p", null, pipelineState.report.summary));
    const stats = pipelineState.mergeStats;
    if (stats) {
      card.append(el("p", "pipe-merge-note",
        `规则候选 ${pipelineState.pre.stats.candidates} 条 · LLM 覆盖 ${stats.confirmed} 条 · 规则补漏 ${stats.ruleOnly} 条`));
    }
    const list = el("div", "pipe-findings");
    for (const finding of pipelineState.report.findings) list.append(pipeFinding(finding));
    if (!pipelineState.report.findings.length) {
      list.append(el("p", "pipe-empty", "这次核查没有发现需要处理的问题。"));
    }
    card.append(list);
    const actions = el("div", "pipe-actions");
    actions.append(
      pipelineButton("返回前置过滤", "btn-quiet", () => {
        pipelineState.stage = 2;
        pipelineState.report = null;
        pipelineState.status = "prefiltered";
        renderPipeline();
      }),
      pipelineButton("生成批注", "btn-primary", () => {
        pipelineState.stage = 4;
        renderPipeline();
      })
    );
    card.append(actions);
    return card;
  }

  title.append(el("p", null, "还没有开始核查。"));
  const actions = el("div", "pipe-actions");
  actions.append(pipelineButton("开始核查", "btn-primary", () => startLlmReview()));
  card.append(actions);
  return card;
}

function pipeFinding(finding) {
  const card = el("article", "pipe-finding");
  const head = el("div", "pipe-finding-head");
  head.append(statusPill(finding.status), el("span", "pipe-loc", finding.draftLocation));
  if (finding.ruleLabel) head.append(el("span", "filter-tag post", "规则补漏"));
  card.append(head);
  const sentence = el("p", "pipe-sentence");
  const span = review.quoteSpan(finding.sentence, finding.claim);
  if (span) {
    sentence.append(
      document.createTextNode(finding.sentence.slice(0, span.start)),
      el("mark", "claim-bad", finding.sentence.slice(span.start, span.end)),
      document.createTextNode(finding.sentence.slice(span.end))
    );
  } else {
    sentence.textContent = finding.sentence;
  }
  card.append(sentence, el("p", "pipe-why", `${finding.risk}。${finding.reason}`));
  if (finding.evidence.length) {
    const links = el("p", "pipe-links");
    links.append(document.createTextNode("来源："));
    finding.evidence.forEach((source, index) => {
      if (index) links.append(document.createTextNode("、"));
      links.append(extLink(source.url, source.title));
    });
    card.append(links);
  }
  return card;
}

function buildImportedCase() {
  const id = pipelineState.savedId || `local-${Date.now().toString(36)}`;
  const title = pipelineState.title.trim();
  return {
    id,
    title,
    publisher: pipelineState.publisher.trim() || "本地导入",
    topic: pipelineState.topic.trim() || "本地核查",
    articleLabel: review.validUrl(pipelineState.url) ? "阅读原文" : "本地导入",
    url: pipelineState.url.trim(),
    imported: true,
    verified: Boolean(pipelineState.llm),
    report: pipelineState.report,
    body: {
      originalTitle: title,
      paragraphs: pipelineState.body.split(/\r?\n/u).map(line => line.trim()).filter(Boolean)
    }
  };
}

function saveImportedCase() {
  const item = buildImportedCase();
  try {
    const list = readImported();
    const index = list.findIndex(entry => entry.id === item.id);
    if (index >= 0) list[index] = item;
    else list.unshift(item);
    localStorage.setItem(IMPORT_KEY, JSON.stringify(list));
    pipelineState.savedId = item.id;
    pipelineState.error = "";
    renderPipeline();
  } catch {
    pipelineState.error = "无法写入浏览器本地存储，请检查隐私模式设置。";
    renderPipeline();
  }
}

function exportImportedCase() {
  const item = buildImportedCase();
  const {body, ...caseData} = item;
  const payload = {
    _note: "case 加入 public/cases.js；body 加入 public/bodies.js，并以 case.id 为键。",
    case: caseData,
    body
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = `qiushi-${item.id}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function pipelinePreview() {
  const card = el("section", "pipe-card");
  const head = el("div", "pipe-card-head");
  head.append(el("span", "step-no", "04"));
  const title = el("div");
  title.append(el("h2", null, "生成批注"));
  head.append(title, el("span", "pipe-tag post", "预览 · 保存"));
  card.append(head);

  const findings = pipelineState.report?.findings || [];
  title.append(el("p", null,
    findings.length ? `共 ${findings.length} 条批注。保存后会出现在信息流和原文批注里。` : "这次核查没有发现需要处理的问题。"));
  if (pipelineState.mergeStats?.ruleOnly) {
    card.append(el("p", "pipe-merge-note",
      `其中 ${pipelineState.mergeStats.ruleOnly} 条来自规则补漏，状态为待核实；${pipelineState.llm ? "其余来自 LLM 联网核查。" : "本次没有运行 LLM。"}`));
  }

  const preview = el("div", "pipe-preview");
  for (const finding of findings) preview.append(diffCard(finding));
  if (!findings.length) preview.append(el("p", "pipe-empty", "没有可生成的批注。"));
  card.append(preview);

  const actions = el("div", "pipe-actions");
  actions.append(
    pipelineButton("重新开始", "btn-quiet", () => {
      Object.assign(pipelineState, {
        stage: 1, pre: null, llm: null, report: null, mergeStats: null,
        status: "idle", error: "", savedId: null
      });
      renderPipeline();
    }),
    pipelineButton("导出案例 JSON", "btn-secondary", exportImportedCase),
    pipelineButton("加入信息流", "btn-primary", saveImportedCase)
  );
  card.append(actions);
  return card;
}

function pipelineSaved() {
  const item = buildImportedCase();
  const card = el("section", "pipe-card pipe-success");
  const head = el("div", "pipe-card-head");
  head.append(el("span", "step-no", "04"));
  const title = el("div");
  title.append(el("h2", null, "已加入信息流"),
    el("p", null, pipelineState.llm ? "这次核查包含 LLM 联网结论和规则补漏。" : "这次只用了前置过滤，批注状态为待核实。"));
  head.append(title, el("span", "pipe-tag post", "本地保存"));
  card.append(head);
  card.append(el("p", "pipe-saved-summary", pipelineState.report?.summary || ""));

  const actions = el("div", "pipe-actions");
  const view = el("a", "btn-primary", "查看这篇核查");
  view.href = `#/a/${encodeURIComponent(item.id)}`;
  actions.append(
    pipelineButton("再导入一篇", "btn-quiet", () => {
      Object.assign(pipelineState, {
        stage: 1, title: "", publisher: "", topic: "", url: "", body: "",
        pre: null, llm: null, report: null, mergeStats: null,
        status: "idle", error: "", savedId: null
      });
      renderPipeline();
    }),
    pipelineButton("导出案例 JSON", "btn-secondary", exportImportedCase),
    view
  );
  card.append(actions);
  card.append(el("p", "pipe-note",
    "这条记录保存在当前浏览器的 localStorage。要把报道永久加入仓库，请导出 JSON，按说明加入 public/cases.js 和 public/bodies.js。"));
  return card;
}

function renderPipelineStage() {
  if (pipelineState.savedId) return pipelineSaved();
  if (pipelineState.stage === 4) return pipelinePreview();
  if (pipelineState.stage === 3) return pipelineLlm();
  if (pipelineState.stage === 2) return pipelinePrefilter();
  return pipelineForm();
}

function startElapsedTimer() {
  clearInterval(elapsedTimer);
  const tick = () => {
    const node = document.getElementById("pipe-elapsed");
    if (!node) return;
    node.textContent = `${Math.max(0, Math.round((Date.now() - pipelineState.startedAt) / 1000))} 秒`;
  };
  tick();
  elapsedTimer = setInterval(tick, 1000);
}

function renderPipeline() {
  ensurePipelineAccount();
  if (pipelineState.status === "running") startElapsedTimer();
  else clearInterval(elapsedTimer);

  const page = el("section", "pipeline");
  page.append(backButton());

  const head = el("header", "pipeline-head");
  head.append(el("p", "eyebrow", "核查流水线"));
  head.append(el("h1", null, "从一篇报道，到可读的批注"));
  head.append(el("p", "lede",
    "前置过滤负责找可疑处，LLM 负责判断并找来源，后置过滤把结论落回原句。每一步都在页面上。"));
  page.append(head, pipelineStepper());

  const grid = el("div", "pipeline-grid");
  grid.append(renderPipelineStage(), pipelineSide());
  page.append(grid);

  app.replaceChildren(page);
  document.title = "核查流程 · 求实";
  window.scrollTo({top: 0, behavior: "instant"});
}

/* ---------- routing ---------- */

function route() {
  let hash = window.location.hash || "#/";
  try { hash = decodeURIComponent(hash); } catch {}
  if (hash === "#/pipeline") {
    renderPipeline();
  } else if (hash.startsWith("#/a/")) {
    renderArticle(hash.slice(4));
  } else if (hash === "#/about") {
    renderAbout();
  } else {
    renderFeed();
  }
}

tabs.addEventListener("click", event => {
  const button = event.target.closest("button[data-filter]");
  if (!button) return;
  state.filter = button.dataset.filter;
  updateTabs();
  if (window.location.hash && window.location.hash !== "#/") window.location.hash = "#/";
  else renderFeed();
});

search.addEventListener("input", () => {
  state.query = search.value.trim();
  if (window.location.hash && window.location.hash !== "#/") window.location.hash = "#/";
  else renderFeed();
});

window.addEventListener("hashchange", route);
route();