(function () {
  // ============================================================
  // Feed configuration
  // Add, remove, or recategorize feeds here. `category` groups
  // feeds in the left rail tree; `tags` are invisible metadata
  // reserved for future filtering and are also searchable.
  // ============================================================

  const DEFAULT_FEEDS = [
    {
      name: "Word of the Day",
      url: "https://www.thefreedictionary.com/_/WoD/rss.aspx",
      type: "article",
      category: "Language",
      tags: ["dictionary", "vocabulary", "english"]
    },
    {
      name: "Bank of England",
      url: "https://www.bankofengland.co.uk/rss/news",
      type: "article",
      category: "Finance",
      tags: ["central-bank", "uk", "monetary-policy"]
    },
    {
      name: "CodePen",
      url: "https://codepen.io/spark/feed",
      type: "article",
      category: "Programming",
      tags: ["education"]
    },
    {
      name: "REPO",
      url: "https://store.steampowered.com/feeds/news/app/3241660",
      type: "article",
      category: "Gaming",
      tags: ["co-op", "horror"]
    },
    {
      name: "Skate.",
      url: "https://store.steampowered.com/feeds/news/app/3354750",
      type: "article",
      category: "Gaming",
      tags: ["sports", "multiplayer"]
    },
    {
      name: "Phasmophobia",
      url: "https://store.steampowered.com/feeds/news/app/739630",
      type: "article",
      category: "Gaming",
      tags: ["horror", "co-op"]
    },
    {
      name: "Tabletop Simulator",
      url: "https://store.steampowered.com/feeds/news/app/286160",
      type: "article",
      category: "Gaming",
      tags: ["simulation", "tabletop"]
    },
    {
      name: "Borderlands 4",
      url: "https://store.steampowered.com/feeds/news/app/1285190",
      type: "article",
      category: "Gaming",
      tags: ["looter-shooter", "fps"]
    },
    {
      name: "Wreckfest",
      url: "https://store.steampowered.com/feeds/news/app/228380",
      type: "article",
      category: "Gaming",
      tags: ["racing", "destruction"]
    },
    // Paradox Games (all games) cannot be represented by a single Steam feed URL.
    // You would need to add each Paradox game individually using their specific App IDs.
    {
      name: "Mewgenics",
      url: "https://store.steampowered.com/feeds/news/app/686060",
      type: "article",
      category: "Gaming",
      tags: ["roguelike", "tactics"]
    }
  ];

  // Online version: intentionally keyless. Leave as "" (do not delete the
  // constant; buildProxyUrl and loadFeed both reference it).
  const RSS2JSON_API_KEY = "";
  const WORDS_PER_MIN = 200;
  const PROXY = "https://api.rss2json.com/v1/api.json?rss_url=";
  const FETCH_LIMIT = 4;
  const THROTTLE_MS = 300;
  const STALE_MS = 5 * 60 * 1000;
  const SEARCH_DEBOUNCE_MS = 250;
  const RENDER_BATCH_SIZE = 10;
  const MAX_SNIPPET_CHARS = 220;

  // ---- DOM refs (scoped to this page's namespaced ids) ----
  const feedNav = document.getElementById("page08-feed-nav");
  const content = document.getElementById("page08-content");
  const feedTitle = document.getElementById("page08-feed-title");
  const feedUpdated = document.getElementById("page08-feed-updated");
  const refreshBtn = document.getElementById("page08-refresh-btn");
  const searchInput = document.getElementById("page08-search-input");
  const searchAllBtn = document.getElementById("page08-search-all-btn");
  const searchHint = document.getElementById("page08-search-hint");

  // ---- State ----
  const FEEDS_KEY = "searchhub_rss_feeds";
  function httpUrl(value){
    try {
      const url = new URL(value);
      if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {}
    return "";
  }

  function loadSubscriptions(){
    try {
      const saved = JSON.parse(localStorage.getItem(FEEDS_KEY));
      if (Array.isArray(saved)) return saved.filter(feed => feed && typeof feed.name === "string" && httpUrl(feed.url));
    } catch {}
    return DEFAULT_FEEDS;
  }

  let FEEDS = loadSubscriptions();
  const cache = Object.create(null);
  const failures = new Map();
  const pendingFeeds = new Map();
  const openCategories = new Set(FEEDS.map(f => f.category || "Uncategorized")); // start expanded
  let view = { mode: "feed", index: 0 };   // {mode:'feed', index} | {mode:'all'} | {mode:'search', query}
  let searchTimer = null;
  let observer = null;

  const manager = document.getElementById("rss-manage");
  const manageButton = document.getElementById("rss-manage-open");
  const feedForm = document.getElementById("rss-feed-form");
  const manageStatus = document.getElementById("rss-manage-status");
  const editorTitle = document.getElementById("rss-editor-title");
  const subscriptionFilter = document.getElementById("rss-subscription-filter");
  let editingUrl = "";

  function categoryColour(category){
    const palette = window.searchHubCategoryColors;
    const name = { Language: "Language Learning", Finance: "Money" }[category] || category;
    return Object.hasOwn(palette, name) ? palette[name] : "var(--accent)";
  }

  function saveSubscriptions(feeds, message){
    try {
      localStorage.setItem(FEEDS_KEY, JSON.stringify(feeds));
    } catch {
      manageStatus.textContent = "Could not save subscriptions in this browser.";
      return false;
    }

    const currentUrl = view.mode === "feed" ? FEEDS[view.index]?.url : "";
    const urls = new Set(feeds.map(feed => feed.url));
    for (const feed of FEEDS) {
      if (!urls.has(feed.url)) {
        delete cache[feed.url];
        failures.delete(feed.url);
      }
    }
    FEEDS = feeds;
    FEEDS.forEach(feed => openCategories.add(feed.category));
    for (const feed of FEEDS) {
      const entry = cache[feed.url];
      if (entry) entry.items.forEach(item => { item._feed = feed; });
    }
    renderManager();
    manageStatus.textContent = message;
    const index = FEEDS.findIndex(feed => feed.url === currentUrl);
    selectFeed(index >= 0 ? index : 0);
    return true;
  }

  function resetEditor(){
    editingUrl = "";
    feedForm.reset();
    editorTitle.textContent = "Add a feed";
    feedForm.elements.url.readOnly = false;
    document.getElementById("rss-feed-save").textContent = "Add feed";
    document.getElementById("rss-feed-reset").hidden = true;
  }

  function buildSubscriptionRow(feed){
    const row = document.createElement("li");
    row.className = "rss-subscription-row";

    const details = document.createElement("div");
    details.className = "rss-subscription-details";
    const label = document.createElement("strong");
    label.textContent = feed.name;
    const url = document.createElement("small");
    url.textContent = url.title = feed.url;
    details.append(label, url);

    const actions = document.createElement("div");
    actions.className = "rss-subscription-actions";
    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", "Edit " + feed.name);
    edit.onclick = () => {
      editingUrl = feed.url;
      editorTitle.textContent = "Edit feed";
      feedForm.elements.name.value = feed.name;
      feedForm.elements.url.value = feed.url;
      feedForm.elements.url.readOnly = true;
      feedForm.elements.category.value = feed.category || "";
      document.getElementById("rss-feed-save").textContent = "Save changes";
      document.getElementById("rss-feed-reset").hidden = false;
      feedForm.elements.name.focus();
    };

    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove " + feed.name);
    remove.onclick = () => {
      if (saveSubscriptions(FEEDS.filter(item => item.url !== feed.url), `Removed ${feed.name}.`)) {
        if (editingUrl === feed.url) resetEditor();
        subscriptionFilter.focus();
      }
    };

    actions.append(edit, remove);
    row.append(details, actions);
    return row;
  }

  function renderSubscriptions(){
    const list = document.getElementById("rss-manage-list");
    list.replaceChildren();
    const query = subscriptionFilter.value.trim().toLowerCase();
    for (const [category, entries] of groupByCategory()) {
      const matches = entries.filter(({ feed }) => [feed.name, feed.url, category]
        .some(value => value.toLowerCase().includes(query)));
      if (!matches.length) continue;

      const group = document.createElement("section");
      group.className = "rss-subscription-group";
      group.style.setProperty("--rss-category-colour", categoryColour(category));
      const heading = document.createElement("h4");
      const title = document.createElement("span");
      title.textContent = category;
      const count = document.createElement("span");
      count.textContent = matches.length;
      heading.append(title, count);
      const rows = document.createElement("ul");
      rows.append(...matches.map(({ feed }) => buildSubscriptionRow(feed)));
      group.append(heading, rows);
      list.append(group);
    }
    if (!list.childElementCount) {
      const empty = document.createElement("p");
      empty.className = "rss-subscription-empty";
      empty.textContent = FEEDS.length ? "No subscriptions match your filter." : "Add a feed or import an OPML file to get started.";
      list.append(empty);
    }
  }

  function renderManager(){
    const categories = document.getElementById("rss-categories");
    categories.replaceChildren();
    for (const category of groupByCategory().keys()) {
      const option = document.createElement("option");
      option.value = category;
      categories.append(option);
    }
    document.getElementById("rss-subscription-count").textContent =
      `${FEEDS.length} ${FEEDS.length === 1 ? "subscription" : "subscriptions"}`;
    renderSubscriptions();
  }

  subscriptionFilter.addEventListener("input", renderSubscriptions);
  document.getElementById("rss-opml-open").onclick = () => document.getElementById("rss-opml-import").click();
  manageButton.addEventListener("click", () => {
    resetEditor();
    manageStatus.textContent = "";
    subscriptionFilter.value = "";
    renderManager();
    manager.showModal();
    document.getElementById("rss-manage-close").focus();
  });
  document.getElementById("rss-manage-close").onclick = () => manager.close();
  manager.addEventListener("close", () => manageButton.focus());
  document.getElementById("rss-feed-reset").onclick = () => {
    resetEditor();
    feedForm.elements.name.focus();
  };
  feedForm.addEventListener("submit", event => {
    event.preventDefault();
    const name = feedForm.elements.name.value.trim();
    const url = httpUrl(feedForm.elements.url.value);
    const category = feedForm.elements.category.value.trim() || "Uncategorized";
    if (!name || !url) {
      manageStatus.textContent = "Enter a name and an HTTP or HTTPS feed URL.";
      return;
    }
    if (!editingUrl && FEEDS.some(feed => feed.url === url)) {
      manageStatus.textContent = "That URL is already subscribed.";
      return;
    }
    const feeds = editingUrl
      ? FEEDS.map(feed => feed.url === editingUrl ? { ...feed, name, category } : feed)
      : [...FEEDS, { name, url, category, type: "article", tags: [] }];
    if (saveSubscriptions(feeds, editingUrl ? "Feed updated." : "Feed added.")) resetEditor();
  });

  document.getElementById("rss-opml-import").addEventListener("change", async event => {
    const input = event.target;
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      const doc = new DOMParser().parseFromString(await file.text(), "application/xml");
      const body = doc.querySelector("opml > body");
      if (doc.querySelector("parsererror") || !body) throw new Error("Invalid OPML");
      const existing = new Set(FEEDS.map(feed => feed.url));
      const added = [];
      for (const outline of body.querySelectorAll("outline[xmlUrl]")) {
        const url = httpUrl(outline.getAttribute("xmlUrl"));
        if (!url || existing.has(url)) continue;
        existing.add(url);
        const folder = outline.parentElement.closest("outline");
        const name = outline.getAttribute("title") || outline.getAttribute("text") || url;
        const category = folder?.getAttribute("title") || folder?.getAttribute("text") || "Uncategorized";
        added.push({ name, url, category, type: "article", tags: [] });
      }
      if (added.length) saveSubscriptions([...FEEDS, ...added], `Imported ${added.length} feed(s).`);
      else manageStatus.textContent = "No new feed URLs found in this OPML file.";
    } catch {
      manageStatus.textContent = "Could not read this OPML file.";
    }
  });
  document.getElementById("rss-opml-export").onclick = () => {
    const groups = [...groupByCategory()].map(([category, entries]) =>
      `<outline text="${escapeHtml(category)}">${entries.map(({ feed }) =>
        `<outline type="rss" text="${escapeHtml(feed.name)}" xmlUrl="${escapeHtml(feed.url)}"/>`
      ).join("")}</outline>`
    ).join("");
    const url = URL.createObjectURL(new Blob([
      `<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>SearchHub feeds</title></head><body>${groups}</body></opml>`
    ], { type: "application/xml" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "searchhub-feeds.opml";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Group feeds by category, preserving subscription order.
  function groupByCategory(){
    const groups = new Map();
    FEEDS.forEach((feed, i) => {
      const cat = feed.category || "Uncategorized";
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat).push({ feed, index: i });
    });
    return groups;
  }

  // ============================================================
  // Rendering: left rail (category tree)
  // ============================================================
  function renderNav(){
    const focused = feedNav.contains(document.activeElement) ? document.activeElement : null;
    feedNav.innerHTML = "";

    // "All" aggregate view
    const allBtn = document.createElement("button");
    allBtn.className = "rss-nav-item" + (view.mode === "all" ? " rss-active" : "");
    allBtn.type = "button";
    const totalLoaded = FEEDS.reduce((sum, f) => sum + (cache[f.url] ? cache[f.url].items.length : 0), 0);
    allBtn.innerHTML = `<span class="rss-dot"></span><span>All feeds</span><span class="rss-count">${totalLoaded || ""}</span>`;
    allBtn.addEventListener("click", () => selectAll());
    feedNav.appendChild(allBtn);

    const groups = groupByCategory();
    groups.forEach((entries, category) => {
      const isOpen = openCategories.has(category);

      const group = document.createElement("div");
      group.className = "rss-category-group";
      group.style.setProperty("--rss-category-colour", categoryColour(category));

      const header = document.createElement("button");
      header.type = "button";
      header.setAttribute("aria-expanded", String(isOpen));
      header.dataset.feedCategory = category;
      header.className = "rss-category-header" + (isOpen ? " rss-open" : "");
      header.innerHTML = `<span class="rss-chevron">▸</span><span>${escapeHtml(category)}</span><span class="rss-count">${entries.length}</span>`;
      header.addEventListener("click", () => {
        if (openCategories.has(category)) openCategories.delete(category);
        else openCategories.add(category);
        renderNav();
      });
      group.appendChild(header);

      const feedsWrap = document.createElement("div");
      feedsWrap.className = "rss-category-feeds" + (isOpen ? " rss-open" : "");
      entries.forEach(({ feed, index }) => {
        const btn = document.createElement("button");
        btn.className = "rss-nav-item" + (view.mode === "feed" && view.index === index ? " rss-active" : "");
        btn.type = "button";
        const count = cache[feed.url] ? cache[feed.url].items.length : "";
        btn.innerHTML = `<span class="rss-dot"></span><span>${escapeHtml(feed.name)}</span><span class="rss-count">${count}</span>`;
        btn.dataset.feedUrl = feed.url;
        btn.addEventListener("click", () => selectFeed(index));
        const health = document.createElement("div");
        health.className = "rss-feed-health";
        const status = document.createElement("span");
        status.textContent = feedHealth(feed);
        health.append(status);
        if (failures.has(feed.url)) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.textContent = "Retry";
          retry.disabled = pendingFeeds.has(feed.url);
          retry.setAttribute("aria-label", "Retry " + feed.name);
          retry.addEventListener("click", () => {
            btn.focus();
            retryFeed(feed);
          });
          health.append(retry);
        }
        feedsWrap.append(btn, health);
      });
      group.appendChild(feedsWrap);

      feedNav.appendChild(group);
    });
    if (focused?.dataset.feedCategory) {
      [...feedNav.querySelectorAll("[data-feed-category]")]
        .find(btn => btn.dataset.feedCategory === focused.dataset.feedCategory)?.focus();
    }
    if (focused?.dataset.feedUrl) {
      [...feedNav.querySelectorAll("[data-feed-url]")].find(btn => btn.dataset.feedUrl === focused.dataset.feedUrl)?.focus();
    }
  }

  // ============================================================
  // Helpers
  // ============================================================
  function escapeHtml(str){
    return String(str).replace(/[&<>"']/g, s => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[s]));
  }

  function stripHtml(html){
    const tmp = document.createElement("template");
    tmp.innerHTML = html || "";
    return tmp.content.textContent || "";
  }

  function extractThumbnail(item){
    // 1. Thumbnail provided by rss2json.
    if (item.thumbnail && item.thumbnail.trim()) return item.thumbnail.trim();

    // 2. <enclosure url="..."> — rss2json exposes it as item.enclosure.link
    if (item.enclosure && item.enclosure.link && item.enclosure.link.trim()){
      return item.enclosure.link.trim();
    }

    // 3. Media RSS <media:content url="..."> if the proxy passed it through
    if (item.media && item.media.content && item.media.content.url){
      return item.media.content.url;
    }

    // 4. <img> inside description/content HTML (generic feeds)
    const source = item.description || item.content || "";
    const match = source.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match) return match[1];

    // 5. Steam fallback: store header capsule from the App ID in the feed URL.
    //    Only reached if the update body had no image at all. Every item
    //    from the same game will share this image — acceptable last resort.
    const feed = item._feed || {};
    if (feed.url){
      const appIdMatch = feed.url.match(/\/app\/(\d+)/);
      if (appIdMatch){
        return `https://cdn.akamai.steamstatic.com/steam/apps/${appIdMatch[1]}/header.jpg`;
      }
    }

    return null;
  }

  function wordCount(text){
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }

  function readingTime(words){
    return Math.max(1, Math.round(words / WORDS_PER_MIN));
  }

  function formatDate(iso){
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function timeAgo(iso){
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${Math.max(mins,0)}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return formatDate(iso);
  }

  // ============================================================
  // Data loading
  // ============================================================

  // Builds the full rss2json proxy URL for a feed, appending the item
  // count and (if configured) the API key. Kept in one place so every
  // request is built identically.
  function buildProxyUrl(feedUrl){
    let url = PROXY + encodeURIComponent(feedUrl) + "&count=" + FETCH_LIMIT;
    if (RSS2JSON_API_KEY){
      url += "&api_key=" + encodeURIComponent(RSS2JSON_API_KEY);
    }
    return url;
  }

  function feedHealth(feed){
    const saved = cache[feed.url];
    const updated = saved ? "Updated " + saved.fetchedAt.toLocaleString() : "";
    if (pendingFeeds.has(feed.url)) return updated ? "Refreshing · " + updated : "Loading…";
    if (failures.has(feed.url)) return updated ? "Refresh failed · " + updated : "Load failed";
    return updated || "Never loaded";
  }

  function loadFeed(feed, force){
    const pending = pendingFeeds.get(feed.url);
    if (pending) return pending;
    const saved = cache[feed.url];
    if (!force && !failures.has(feed.url) && saved && Date.now() - saved.fetchedAt.getTime() <= STALE_MS) {
      return Promise.resolve(saved);
    }
    const request = fetchFeed(feed)
      .then(entry => {
        const current = FEEDS.find(item => item.url === feed.url);
        if (current) {
          entry.items.forEach(item => { item._feed = current; });
          cache[feed.url] = entry;
        }
        failures.delete(feed.url);
        return entry;
      })
      .catch(error => {
        if (FEEDS.some(item => item.url === feed.url)) failures.set(feed.url, error);
        throw error;
      })
      .finally(() => {
        pendingFeeds.delete(feed.url);
        renderNav();
      });
    pendingFeeds.set(feed.url, request);
    renderNav();
    return request;
  }

  async function retryFeed(feed){
    if (view.mode === "feed" && FEEDS[view.index]?.url === feed.url) {
      await selectFeed(view.index, true);
      return;
    }
    try { await loadFeed(feed, true); } catch {}
    if (view.mode === "all") renderAllItems();
    if (view.mode === "search") filterAndRender(view.query);
  }

  async function fetchFeed(feed){
    const res = await fetch(buildProxyUrl(feed.url));
    if (!res.ok){
      if (res.status === 429){
        throw new Error("Network error (429 — rate-limited by rss2json). Wait a moment and try again.");
      }
      throw new Error("Network error (" + res.status + ")");
    }

    const data = await res.json();
    if (data.status !== "ok") throw new Error(data.message || "Feed could not be parsed");

    const items = (data.items || []).map(item => ({ ...item, _feed: feed }));
    return { items, fetchedAt: new Date() };
  }

  async function ensureAllLoaded(force){
    for (const f of FEEDS) {
      const cached = cache[f.url];
      const isStale = cached && (Date.now() - cached.fetchedAt.getTime() > STALE_MS);
      if (cached && !force && !isStale && !failures.has(f.url)) continue;
      try {
        await loadFeed(f, force);
      } catch (err) {
        console.warn("Feed failed:", f.name, err.message);
      }
      await new Promise(r => setTimeout(r, THROTTLE_MS));
    }
  }

  // ============================================================
  // Rendering: item list (shared by feed / all / search views)
  // Batched rendering + "load more" sentinel keeps large result
  // sets cheap to paint instead of building thousands of DOM nodes
  // up front.
  // ============================================================
  function renderItemList(items, opts){
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    opts = opts || {};
    const showBadge = !!opts.showBadge;

    if (!items.length){
      content.innerHTML = `<p class="rss-status">${escapeHtml(opts.emptyText || "No items to show.")}</p>`;
      return;
    }

    content.innerHTML = "";
    const list = document.createElement("ul");
    list.className = "rss-items";
    content.appendChild(list);

    const sentinel = document.createElement("div");
    sentinel.className = "rss-load-more-sentinel";
    content.appendChild(sentinel);

    let rendered = 0;

    function renderBatch(){
      const next = items.slice(rendered, rendered + RENDER_BATCH_SIZE);
      next.forEach(item => list.appendChild(buildItemNode(item, showBadge)));
      rendered += next.length;
      sentinel.textContent = rendered < items.length
        ? `Loading more… (${rendered} / ${items.length})`
        : "";
      if (rendered >= items.length && observer){
        observer.disconnect();
        observer = null;
      }
    }

    renderBatch();

    if (rendered < items.length){
      if (observer) observer.disconnect();
      observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) renderBatch();
      });
      observer.observe(sentinel);
    }
  }

  function buildItemNode(item, showBadge){
    const feed = item._feed || {};
    const li = document.createElement("li");
    li.className = "rss-item";

    const snippetText = stripHtml(item.description || item.content || "").trim();
    const thumbUrl = httpUrl(extractThumbnail(item));
    const articleUrl = httpUrl(item.link);
    const initial = (item.title || "?").trim().charAt(0).toUpperCase();

    const thumbHtml = thumbUrl
      ? `<img class="rss-thumb" src="${escapeHtml(thumbUrl)}" alt="" loading="lazy">`
      : `<div class="rss-thumb rss-placeholder">${escapeHtml(initial)}</div>`;

    // Reading-time estimate disabled — RSS summaries are too short/unreliable
    // to give a meaningful read-time for the full article. Left in place,
    // commented, in case a full-text fetch is added later.
    // const words = wordCount(snippetText);
    // const mins = words > 0 ? readingTime(words) : null;

    const badgeHtml = showBadge && feed.name
      ? `<span class="rss-source-badge">${escapeHtml(feed.name)}</span><span class="rss-sep">·</span>`
      : "";
    const categoryHtml = feed.category
      ? `<span class="rss-category" style="--rss-category-colour:${categoryColour(feed.category)}">${escapeHtml(feed.category)}</span><span class="rss-sep">·</span>`
      : "";
    const tagsAttr = (feed.tags || []).join(",");

    li.innerHTML = `
      <div class="rss-thumb-wrap">
        ${thumbHtml}
        <div class="rss-date">${formatDate(item.pubDate)}</div>
      </div>
      <div>
        <h3>${articleUrl ? `<a href="${escapeHtml(articleUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>` : escapeHtml(item.title)}</h3>
        ${snippetText ? `<p class="rss-snippet">${escapeHtml(snippetText.slice(0, MAX_SNIPPET_CHARS))}${snippetText.length > MAX_SNIPPET_CHARS ? "…" : ""}</p>` : ""}
        <div class="rss-meta">
          ${badgeHtml}
          ${categoryHtml}
          <span>${timeAgo(item.pubDate)}</span>
        </div>
      </div>
    `;
    li.dataset.tags = tagsAttr; // invisible — not rendered, used by search
    return li;
  }

  function renderSkeleton(){
    content.innerHTML = `
      <div class="rss-skeleton"></div>
      <div class="rss-skeleton"></div>
      <div class="rss-skeleton"></div>
    `;
  }

  // ============================================================
  // View controllers
  // ============================================================
  async function selectFeed(i, force){
    searchInput.value = "";
    searchHint.textContent = "";
    searchAllBtn.disabled = true;
    const feed = FEEDS[i];
    const selected = view = { mode: "feed", index: i };
    renderNav();
    if (!feed) {
      feedTitle.textContent = "No feeds";
      feedUpdated.textContent = "";
      renderItemList([], { emptyText: "Add a subscription in Manage feeds." });
      return;
    }
    feedTitle.textContent = feed.name;
    const cached = cache[feed.url];
    if (cached) renderItemList(cached.items, { showBadge: false });
    else renderSkeleton();

    const request = loadFeed(feed, force);
    feedUpdated.textContent = feedHealth(feed);
    try {
      const entry = await request;
      if (view !== selected) return;
      renderItemList(entry.items, { showBadge: false });
    } catch (error) {
      if (view !== selected) return;
      if (!cached) {
        const msg = error instanceof TypeError ? "Network unreachable or request blocked" : error.message;
        content.innerHTML = `<p class="rss-status rss-error">Could not load this feed. ${escapeHtml(msg)}</p>`;
      }
    }
    feedUpdated.textContent = feedHealth(feed);
  }

  function renderAllItems(){
    const merged = FEEDS.flatMap(feed => cache[feed.url]?.items || [])
      .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
    const failed = FEEDS.filter(feed => failures.has(feed.url)).length;
    feedUpdated.textContent = failed ? `${failed} feed(s) failed. Cached articles are shown when available.` : "";
    renderItemList(merged, { showBadge: true, emptyText: "No items loaded yet." });
  }

  async function selectAll(force){
    searchInput.value = "";
    searchHint.textContent = "";
    searchAllBtn.disabled = true;
    const selected = view = { mode: "all" };
    feedTitle.textContent = "All feeds";
    renderAllItems();
    feedUpdated.textContent = "Loading feeds…";
    renderNav();
    await ensureAllLoaded(force);
    if (view === selected) renderAllItems();
  }

  async function runSearch(query){
    view = { mode: "search", query };
    feedTitle.textContent = `Search: "${query}"`;
    feedUpdated.textContent = "";
    filterAndRender(query);
  }

  // Filters whatever is currently cached — no network requests.
  // This is what runs on every keystroke.
  function filterAndRender(query){
    const q = query.trim().toLowerCase();
    const all = FEEDS.flatMap(f => (cache[f.url] ? cache[f.url].items : []));
    const results = all.filter(item => {
      const feed = item._feed || {};
      const haystack = [
        item.title,
        stripHtml(item.description || item.content || ""),
        feed.name,
        feed.category,
        ...(feed.tags || [])
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    }).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

    renderItemList(results, {
      showBadge: true,
      emptyText: `No items match "${query}".`
    });

    const loadedCount = FEEDS.filter(f => cache[f.url]).length;
    searchHint.textContent = loadedCount < FEEDS.length
      ? `Showing results from ${loadedCount}/${FEEDS.length} loaded feeds. Press Enter or "Search all feeds" for full coverage.`
      : "";
    searchAllBtn.disabled = loadedCount >= FEEDS.length && !FEEDS.some(feed => failures.has(feed.url));
  }

  // Loads every not-yet-cached feed, then re-filters. Only runs on
  // explicit user action (Enter key or the "Search all feeds" button) —
  // never automatically while typing, since at scale that would mean
  // firing off requests for every feed on every keystroke.
  async function searchAllFeeds(){
    const query = searchInput.value.trim();
    if (!query) return;
    const selected = view = { mode: "search", query };
    feedTitle.textContent = `Search: "${query}"`;
    searchAllBtn.disabled = true;
    searchAllBtn.textContent = "Searching all feeds…";

    await ensureAllLoaded(false);

    searchAllBtn.textContent = "Search all feeds";
    if (view === selected) filterAndRender(query);
    renderNav();
  }

  // ============================================================
  // Search input wiring
  // Typing filters cached data only (debounced, no network calls).
  // A full search across every feed only happens on Enter or the
  // "Search all feeds" button — see searchAllFeeds().
  // ============================================================
  function onSearchInput(){
    const q = searchInput.value.trim();
    clearTimeout(searchTimer);
    if (!q){
      searchHint.textContent = "";
      searchAllBtn.disabled = true;
      selectFeed(view.mode === "feed" ? view.index : 0);
      return;
    }
    searchAllBtn.disabled = false;
    searchTimer = setTimeout(() => runSearch(q), SEARCH_DEBOUNCE_MS);
  }

  function onSearchKeydown(e){
    if (e.key === "Enter"){
      clearTimeout(searchTimer);
      searchAllFeeds();
    }
  }

  function onSearchAllClick(){ searchAllFeeds(); }

  function onRefreshClick(){
    if (view.mode === "feed") selectFeed(view.index, true);
    else if (view.mode === "all") selectAll(true);
    else if (view.mode === "search") runSearch(view.query);
  }

  searchInput.addEventListener("input", onSearchInput);
  searchInput.addEventListener("keydown", onSearchKeydown);
  searchAllBtn.addEventListener("click", onSearchAllClick);
  refreshBtn.addEventListener("click", onRefreshClick);

  // ---- Init ----
  searchAllBtn.disabled = true;
  renderNav();
  selectFeed(0);

  // ============================================================
  // Shell integration
  // ============================================================
  // Focus hook: called by the shell whenever this page becomes visible
  // (matches the pattern the shell already uses for other pages).
  window.__pageFocus = window.__pageFocus || {};
  window.__pageFocus.rss = function () {
    searchInput.focus();
  };

  // Cleanup hook: called by the shell right before this fragment is
  // reloaded, so a stale timer or observer from a previous load doesn't
  // keep running against DOM nodes that are about to be replaced.
  window.__pageCleanup = window.__pageCleanup || {};
  window.__pageCleanup.rss = function () {
    clearTimeout(searchTimer);
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  };

})();
