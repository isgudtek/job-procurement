import { boot } from "./runtime/index.js";

const GREETING =
  "I'm Sourcing Desk. Tell me what AI training or data annotation work you need — role, skills, pay, platform, or timing. I'll ask AIworkboard, the connected provider network, for current offers and hand you the apply links to accept yourself.";

const DETAIL_HOST = "aiworkboard.github.io";
const SELF_HOST = location.hostname;
const IGNORED_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  DETAIL_HOST,
  SELF_HOST,
]);

const accepted = new Set();
let lastUserCount = 0;
let queued = false;

/* Linkify raw Markdown and bare URLs in bot messages, like Bob's page. */
const SKIP_TAGS = new Set(["A", "CODE", "PRE", "SCRIPT", "STYLE", "TEXTAREA", "BUTTON", "INPUT", "SELECT", "OPTION"]);
const LINK_PATTERN = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g;

function linkifyText(text) {
  if (!/https?:\/\//.test(text)) return null;
  LINK_PATTERN.lastIndex = 0;
  let match;
  let last = 0;
  let changed = false;
  const fragment = document.createDocumentFragment();
  while ((match = LINK_PATTERN.exec(text))) {
    changed = true;
    if (match.index > last) fragment.append(document.createTextNode(text.slice(last, match.index)));
    let label = match[1];
    let href = match[2];
    let trailing = "";
    if (!label) {
      href = match[3].replace(/[.,;:!?]+$/, "");
      trailing = match[3].slice(href.length);
      label = href;
    }
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    fragment.append(link);
    if (trailing) fragment.append(document.createTextNode(trailing));
    last = match.index + match[0].length;
  }
  if (!changed) return null;
  if (last < text.length) fragment.append(document.createTextNode(text.slice(last)));
  return fragment;
}

function linkifyMessage(message) {
  const root = message.querySelector(".ns-rich") || message;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.nodeValue || !/https?:\/\//.test(node.nodeValue)) continue;
    let parent = node.parentElement;
    let skip = false;
    while (parent && parent !== root.parentElement) {
      if (SKIP_TAGS.has(parent.tagName)) {
        skip = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (!skip) nodes.push(node);
  }
  for (const node of nodes) {
    if (!node.isConnected) continue;
    const fragment = linkifyText(node.nodeValue);
    if (fragment) node.replaceWith(fragment);
  }
  for (const anchor of message.querySelectorAll("a[href]")) {
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }
}

function shorten(text, max) {
  const compact = String(text || "").replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max - 1)}…` : compact;
}

function classifyLink(href) {
  try {
    const url = new URL(href, location.href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.origin === location.origin || url.hostname === SELF_HOST) return null;
    if (url.hostname === DETAIL_HOST) {
      if (url.pathname.startsWith("/jobs/")) return "detail";
      return null;
    }
    if (IGNORED_HOSTS.has(url.hostname)) return null;
    if (/\.(?:json|js|css|png|jpg|jpeg|svg|webp)(?:$|[?#])/i.test(url.pathname)) return null;
    return "apply";
  } catch {
    return null;
  }
}

const GENERIC_LINK_TEXT =
  /^(?:apply|apply\s+link|apply\s+now|job\s+details?|view\s+(?:job\s+)?details?|details?|open|open\s+job\s+details?|link|here|view\s+job|job\s+link)$/i;
const GENERIC_WORDS =
  /\b(?:apply|apply link|apply now|job details?|view (?:job )?details?|details?|open|link|here|view job|job link)\b/gi;
const PAY_PATTERN =
  /\$\s?\d[\d,]*(?:\s?[–—-]\s?\$?\d[\d,]*)?(?:\s*(?:\/\s*(?:hr|hour|task|yr)|one[-\s]time|per\s+(?:hour|hr|task|year|month)))?|\bpay not listed\b|\bunlisted pay\b/i;
const PLATFORMS = [
  { name: "Mercor", pattern: /\bmercor\b/i, host: /(?:^|\.)mercor\.com$/i },
  { name: "Micro1", pattern: /\bmicro\s*1\b/i, host: /(?:^|\.)micro1\.ai$/i },
  { name: "Begun", pattern: /\bbegun\b/i, host: /(?:^|\.)begun\.com$/i },
  { name: "Terac", pattern: /\bterac\b/i, host: /(?:^|\.)terac\.com$/i },
];

function cleanText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function cleanAnchorLabel(text) {
  return cleanText(text).replace(/^[\s·•|:–—-]+|[\s·•|:–—-]+$/g, "");
}

function isUrlLike(text) {
  return /^https?:\/\//i.test(text) || /^www\./i.test(text) || /^[\w.-]+\.[a-z]{2,}\//i.test(text);
}

function isGenericLabel(text) {
  return !text || GENERIC_LINK_TEXT.test(text) || isUrlLike(text);
}

function isGenericSegment(segment) {
  const stripped = segment.text.replace(GENERIC_WORDS, "").replace(/[\s·•|:–,.;-]/g, "");
  return !stripped;
}

function anchorsFor(node) {
  if (node.nodeType === 1 && node.matches?.("a[href]")) return [node];
  return node.querySelectorAll ? [...node.querySelectorAll("a[href]")] : [];
}

function messageSegments(message) {
  const root = message.querySelector(".ns-rich") || message;
  const segments = [];

  const push = (text, anchors) => {
    const clean = cleanText(text);
    if (clean && anchors.length) segments.push({ text: clean, anchors });
  };

  const walk = (node) => {
    for (const child of node.children) {
      const tag = child.tagName;
      if (tag === "UL" || tag === "OL") {
        for (const item of child.children) {
          if (item.tagName === "LI") push(item.textContent, anchorsFor(item));
          else walk(item);
        }
      } else if (["LI", "TD", "TH", "H1", "H2", "H3", "H4", "H5", "H6", "PRE"].includes(tag)) {
        push(child.textContent, anchorsFor(child));
      } else if (tag === "P") {
        let buffer = [];
        const flush = () => {
          const anchors = buffer.flatMap((part) => anchorsFor(part));
          push(buffer.map((part) => part.textContent || "").join(""), anchors);
          buffer = [];
        };
        for (const part of child.childNodes) {
          if (part.nodeType === 1 && part.tagName === "BR") flush();
          else buffer.push(part);
        }
        flush();
      } else if (tag === "TABLE") {
        for (const row of child.querySelectorAll("tr")) {
          for (const cell of row.children) push(cell.textContent, anchorsFor(cell));
        }
      } else if (["DIV", "SECTION", "ARTICLE", "BLOCKQUOTE", "DETAILS"].includes(tag)) {
        walk(child);
      }
    }
  };
  walk(root);

  if (!segments.length) {
    const anchors = anchorsFor(root);
    if (anchors.length) push(root.textContent, anchors);
  }
  return segments;
}

function classifyAnchors(segment) {
  const entries = [];
  for (const anchor of segment.anchors) {
    const href = anchor.href;
    const kind = classifyLink(href);
    if (!kind) continue;
    let host = "";
    try {
      host = new URL(href).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (entries.some((entry) => entry.href === href)) continue;
    const label = cleanAnchorLabel(shorten(anchor.textContent || "", 110));
    entries.push({ href, kind, label, host });
  }
  return entries;
}

function payFromText(text) {
  const match = text.match(PAY_PATTERN);
  return match ? cleanText(match[0]) : "";
}

function marketFromHost(host) {
  for (const platform of PLATFORMS) {
    if (platform.host.test(host)) return platform.name;
  }
  return "";
}

function marketFromText(text) {
  for (const platform of PLATFORMS) {
    if (platform.pattern.test(text)) return platform.name;
  }
  return "";
}

function titleFromText(text, pay) {
  let source = text.replace(/https?:\/\/\S+/gi, " ");
  if (pay) {
    const index = source.toLowerCase().indexOf(pay.toLowerCase());
    if (index > 0) source = source.slice(0, index);
  }
  const platformNames = PLATFORMS.map((platform) => platform.name).join("|");
  source = source
    .replace(/\b(?:role|title|position)\s*[:\-]\s*/i, "")
    .replace(new RegExp(`\\s+(?:at|on|via)\\s+(?:${platformNames})\\b.*$`, "i"), "")
    .replace(new RegExp(`\\s*[—–|,;\\-]\\s*(?:${platformNames})\\b.*$`, "i"), "")
    .replace(new RegExp(`\\s*\\((?:${platformNames})\\)\\s*$`, "i"), "");
  const piece =
    source
      .split(/\s*[—–|]\s*|\s+-\s+/)
      .map((part) => cleanAnchorLabel(part))
      .find((part) => part && !isGenericLabel(part)) || "";
  return shorten(piece, 110);
}

function contextForSegment(segment, entries, fallback) {
  const detailEntries = entries.filter((entry) => entry.kind === "detail");
  const applyEntries = entries.filter((entry) => entry.kind === "apply");
  const meaningful = (list) =>
    list.map((entry) => entry.label).filter((label) => label && !isGenericLabel(label) && !isUrlLike(label));
  const pay = payFromText(segment.text);
  const market =
    marketFromText(segment.text) ||
    applyEntries.map((entry) => marketFromHost(entry.host)).find(Boolean) ||
    "";
  let title = meaningful(detailEntries)[0] || meaningful(entries)[0] || "";
  if (!title) title = titleFromText(segment.text, pay);
  if (title && (isGenericLabel(title) || /https?:\/\//i.test(title))) title = "";
  const context = { title, pay, market };
  const generic = isGenericSegment(segment);
  const canInherit =
    fallback &&
    (generic ? !market || market === fallback.market : !title && !market && !pay);
  if (canInherit) {
    context.title = context.title || fallback.title;
    context.pay = context.pay || fallback.pay;
    context.market = context.market || fallback.market;
  }
  return context;
}

function collectOffers() {
  const offers = [];

  for (const message of document.querySelectorAll("#ns-msgs .ns-msg.bot")) {
    if (message.matches(".ns-consent, .ns-turn-status, .ns-linker, .ns-private-note")) continue;
    let lastContext = null;
    let lastOffer = null;

    for (const segment of messageSegments(message)) {
      const entries = classifyAnchors(segment);
      if (!entries.length) continue;
      const detailEntries = entries.filter((entry) => entry.kind === "detail");
      const applyEntries = entries.filter((entry) => entry.kind === "apply");
      const context = contextForSegment(segment, entries, lastContext);
      if (context.title || context.pay || context.market) lastContext = context;

      if (applyEntries.length) {
        for (const apply of applyEntries) {
          const detail = detailEntries.shift();
          if (!detail && lastOffer && !lastOffer.applyHref && !lastOffer.detailHref) {
            lastOffer.applyHref = apply.href;
            lastOffer.host = apply.host;
            lastOffer.displayUrl = shorten(apply.href, 125);
            lastOffer.kind = "apply";
            lastOffer.title = lastOffer.title || context.title;
            lastOffer.pay = lastOffer.pay || context.pay;
            lastOffer.market = lastOffer.market || context.market || marketFromHost(apply.host);
            continue;
          }
          const offer = {
            applyHref: apply.href,
            detailHref: detail ? detail.href : null,
            title: context.title,
            pay: context.pay,
            market: context.market || marketFromHost(apply.host),
            host: apply.host,
            displayUrl: shorten(apply.href, 125),
            kind: "apply",
          };
          offers.push(offer);
          lastOffer = offer;
        }
      } else if (detailEntries.length) {
        for (const detail of detailEntries) {
          const offer = {
            applyHref: null,
            detailHref: detail.href,
            title: context.title || (isGenericLabel(detail.label) ? "" : detail.label),
            pay: context.pay,
            market: context.market,
            host: detail.host,
            displayUrl: shorten(detail.href, 125),
            kind: "detail",
          };
          offers.push(offer);
          lastOffer = offer;
        }
      }
    }
  }

  const unique = [];
  for (const offer of offers) {
    const key = offer.applyHref || offer.detailHref;
    if (!key) continue;
    const existing =
      unique.find((entry) => entry.applyHref === offer.applyHref && entry.applyHref) ||
      unique.find((entry) => entry.detailHref && entry.detailHref === offer.detailHref) ||
      (offer.applyHref && offer.title
        ? unique.find(
            (entry) =>
              !entry.applyHref &&
              entry.title === offer.title &&
              (!offer.market || !entry.market || offer.market === entry.market),
          )
        : null);
    if (existing) {
      existing.title = existing.title || offer.title;
      existing.pay = existing.pay || offer.pay;
      existing.market = existing.market || offer.market;
      if (!existing.applyHref && offer.applyHref) {
        existing.applyHref = offer.applyHref;
        existing.host = offer.host;
        existing.displayUrl = offer.displayUrl;
        existing.kind = "apply";
      }
      continue;
    }
    unique.push({
      ...offer,
      title: offer.title || "",
      pay: offer.pay || "",
      market: offer.market || "",
      acceptHref: offer.applyHref || offer.detailHref,
    });
  }

  return unique.sort((left, right) => (left.kind === "apply" ? 0 : 1) - (right.kind === "apply" ? 0 : 1));
}

function renderHandoff(offers) {
  const list = document.querySelector("#handoff-list");
  const empty = document.querySelector("#handoff-empty");
  const count = document.querySelector("#handoff-count");
  if (!list || !empty || !count) return;
  count.textContent = `${offers.length} offer${offers.length === 1 ? "" : "s"}`;
  empty.hidden = offers.length > 0;
  list.replaceChildren();

  for (const item of offers.slice(0, 8)) {
    const key = item.acceptHref || item.applyHref || item.detailHref;
    const article = document.createElement("article");
    article.className = "handoff-item";

    const meta = document.createElement("div");
    meta.className = "handoff-meta";
    const tag = document.createElement("span");
    tag.className = `handoff-tag${item.kind === "detail" ? " detail" : ""}`;
    tag.textContent = item.kind === "apply" ? "Apply link" : "Job details";
    const host = document.createElement("span");
    host.className = "handoff-host";
    host.textContent = item.host;
    meta.append(tag, host);

    const title = document.createElement("p");
    title.className = "handoff-title";
    const titleText = item.title || (item.kind === "apply" ? "Offer" : "Job details");
    if (item.detailHref && item.applyHref) {
      const link = document.createElement("a");
      link.href = item.detailHref;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = titleText;
      title.append(link);
    } else {
      title.textContent = titleText;
    }

    const facts = document.createElement("p");
    facts.className = "handoff-facts";
    if (item.pay) {
      const pay = document.createElement("span");
      pay.className = "handoff-pay";
      pay.textContent = item.pay;
      facts.append(pay);
    }
    if (item.market) {
      const market = document.createElement("span");
      market.className = "handoff-market";
      market.textContent = item.market;
      facts.append(market);
    }

    const url = document.createElement("p");
    url.className = "handoff-url";
    url.textContent = item.displayUrl;

    const button = document.createElement("a");
    button.className = `handoff-btn${item.kind === "detail" ? " detail-btn" : ""}${accepted.has(key) ? " is-accepted" : ""}`;
    button.href = key;
    button.target = "_blank";
    button.rel = "noopener noreferrer";
    button.textContent = accepted.has(key)
      ? "Accepted — opened in new tab"
      : item.kind === "apply"
        ? "Accept & open apply link"
        : "Open job details";
    if (accepted.has(key)) {
      button.removeAttribute("href");
      button.setAttribute("aria-disabled", "true");
    } else {
      button.addEventListener("click", () => {
        accepted.add(key);
        const status = document.querySelector("#handoff-status");
        if (status) {
          const label = item.title ? ` for ${shorten(item.title, 60)}` : "";
          status.textContent =
            item.kind === "apply"
              ? `Apply link${label} accepted — opened ${item.host} in a new tab. Nothing was submitted for you.`
              : `Job details${label} opened on ${item.host}. Use the apply link inside if you decide to apply.`;
        }
        window.setTimeout(() => {
          const next = collectOffers();
          renderHandoff(next);
          updateStages(next);
        }, 0);
        document.querySelector("#handoff")?.classList.add("is-used");
        document.querySelector("#handoff")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }

    article.append(meta, title);
    if (facts.childNodes.length) article.append(facts);
    article.append(url, button);
    list.append(article);
  }
}

function updateStages(offers = collectOffers()) {
  const userCount = document.querySelectorAll("#ns-msgs .ns-msg.user").length;
  const active = userCount === 0 ? 0 : offers.length === 0 ? 1 : accepted.size === 0 ? 2 : 3;
  document.querySelectorAll("#stage-list [data-stage]").forEach((item, index) => {
    item.classList.toggle("is-done", index < active);
    item.classList.toggle("is-active", index === active);
    if (index === active) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
}

function processMessages() {
  queued = false;
  document.querySelectorAll("#ns-msgs .ns-msg.bot").forEach(linkifyMessage);

  const userCount = document.querySelectorAll("#ns-msgs .ns-msg.user").length;
  if (userCount === 0 && lastUserCount > 0) {
    accepted.clear();
    const status = document.querySelector("#handoff-status");
    if (status) status.textContent = "";
  }
  lastUserCount = userCount;

  const offers = collectOffers();
  renderHandoff(offers);
  updateStages(offers);
}

function scheduleProcess() {
  if (queued) return;
  queued = true;
  window.setTimeout(processMessages, 120);
}

function startMessageObserver() {
  const list = document.querySelector("#ns-msgs");
  if (!list) {
    window.setTimeout(startMessageObserver, 100);
    return;
  }
  new MutationObserver(scheduleProcess).observe(list, { childList: true, subtree: true, characterData: true });
  scheduleProcess();
}

function bindSamples() {
  document.querySelectorAll("[data-sample]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.querySelector("#ns-input");
      if (!input) return;
      input.value = button.dataset.sample || "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      document.querySelector("#ns-send")?.click();
    });
  });
}

function markControls() {
  const marks = [
    ["#ns-key", "key"],
    ["#ns-apply", "key-save"],
    ["#ns-input", "input"],
    ["#ns-send", "send"],
  ];
  for (const [selector, role] of marks) {
    document.querySelector(selector)?.setAttribute("data-agent-check", role);
  }
}

async function start() {
  const status = document.querySelector("#assistant-status");
  bindSamples();
  try {
    const booted = await boot("#agent-app", {
      originUrl: new URL("./", import.meta.url).href,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", import.meta.url).href,
    });
    const { engine } = booted;
    if (status) {
      status.textContent = engine.publisherFundedLLM
        ? "Connected with this page's default inference. Provider network: AIworkboard (1 connected)."
        : "Connected. Choose default inference or Gemini Nano (local) under AI model settings.";
    }
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = GREETING;
    markControls();
    window.setTimeout(markControls, 50);
    startMessageObserver();
  } catch (error) {
    if (status) {
      status.textContent =
        "Sourcing Desk could not load. You can still inspect the AIworkboard provider network above.";
    }
    console.error("Sourcing Desk startup failed", error);
  }
}

start();
