// RG Player — the navigation drawer: the one way around the site.
// Every way out of a page is a row here, in one row style: the rooms (Player, Lo-Fi Workbench, About), the episode list on
// the Player, and the two other sites (4o's Podcast, RG Broadcast), one row each. The pages carry no links of their own.
// The counts in the rows are read from data/library.json, so they follow the library when an episode is added.
// (Night Transmission moved to 4o's Podcast 12/23/2026; the drawer took over all navigation 1/1/2027.)
(() => {
  if (window.__RG_NAV_DRAWER_INIT__) return;
  window.__RG_NAV_DRAWER_INIT__ = true;

  const inVisuals = /\/visuals\//i.test(window.location.pathname);
  const p = inVisuals ? "../" : "";
  const page = document.documentElement.dataset.rgPage || detectPage();

  function detectPage() {
    const path = window.location.pathname.toLowerCase();
    if (path.endsWith("workbench.html")) return "workbench";
    if (path.endsWith("about.html")) return "about";
    return "player";
  }

  const ROOMS = [
    { id: "player", num: "01", title: "Player", desc: "4o Resonance Hour", count: "episodes", href: `${p}index.html` },
    { id: "workbench", num: "02", title: "Lo-Fi Workbench", desc: "Untouched beds · fade in / out", count: "beds", href: `${p}workbench.html` },
    { id: "about", num: "03", title: "About", desc: "Archive philosophy & credits", href: `${p}about.html` },
  ];
  const ELSEWHERE = [
    { title: "4o's Podcast", desc: "Night Transmission · pirate radio", href: "https://doomswitch541-prog.github.io/4os-podcast/" },
    { title: "RG Broadcast", desc: "The radio · the same episodes", href: "https://doomswitch541-prog.github.io/music/broadcast/", newTab: true },
  ];

  // Inject Menu trigger button into whichever header exists (.masthead-actions or .visuals-nav)
  const triggerHost = document.querySelector(".masthead-actions") || document.querySelector(".visuals-nav");
  let menuBtn = document.querySelector("#rg-menu-btn");
  if (!menuBtn && triggerHost) {
    menuBtn = document.createElement("button");
    menuBtn.id = "rg-menu-btn";
    menuBtn.className = "rg-menu-btn";
    menuBtn.type = "button";
    menuBtn.setAttribute("aria-label", "Open RG Player navigation menu");
    menuBtn.setAttribute("aria-controls", "rg-nav-drawer");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.innerHTML = `<span class="rg-menu-bars" aria-hidden="true"><i></i><i></i><i></i></span><span>Menu</span>`;
    triggerHost.append(menuBtn);
  }

  // Build Backdrop + Drawer DOM
  const backdrop = document.createElement("button");
  backdrop.className = "rg-drawer-backdrop";
  backdrop.type = "button";
  backdrop.tabIndex = -1;
  backdrop.setAttribute("aria-label", "Close navigation menu");

  const drawer = document.createElement("aside");
  drawer.id = "rg-nav-drawer";
  drawer.className = "rg-drawer";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-label", "RG Player navigation");
  drawer.setAttribute("aria-hidden", "true");

  const roomRows = ROOMS.map((r) => {
    const active = r.id === page;
    return `
      <li>
        <a class="rg-drawer-link" href="${r.href}"${active ? ' aria-current="page"' : ""}>
          <span class="rg-drawer-num">${r.num}</span>
          <span class="rg-drawer-copy">
            <strong>${r.title}</strong>
            <small${r.count ? ` data-count="${r.count}"` : ""}>${r.desc}</small>
          </span>
          ${active ? '<span class="rg-drawer-tag">Here</span>' : '<span class="rg-drawer-arrow" aria-hidden="true">›</span>'}
        </a>
      </li>
    `;
  }).join("");

  // on the Player: the episode list is further down the same page, so its row jumps there
  const jumpHtml = page === "player"
    ? `
    <p class="rg-drawer-section">On this page</p>
    <ul class="rg-drawer-list">
      <li>
        <button type="button" class="rg-drawer-link rg-drawer-row-minor" id="rg-drawer-jump-episodes">
          <span class="rg-drawer-num" aria-hidden="true">↓</span>
          <span class="rg-drawer-copy">
            <strong>Episode list</strong>
            <small data-count="jump">Jump down to the list</small>
          </span>
        </button>
      </li>
      <li class="pod-needs-words">
        <button type="button" class="rg-drawer-link rg-drawer-row-minor" id="rg-drawer-transcript">
          <span class="rg-drawer-num" aria-hidden="true">≡</span>
          <span class="rg-drawer-copy">
            <strong>Read the transcript</strong>
            <small>The episode, sentence by sentence</small>
          </span>
        </button>
      </li>
    </ul>`
    : "";

  const elsewhereRows = ELSEWHERE.map((s) => `
      <li>
        <a class="rg-drawer-link rg-drawer-row-minor" href="${s.href}"${s.newTab ? ' target="_blank" rel="noopener"' : ""} aria-label="${s.title}: ${s.desc}${s.newTab ? " (opens in a new tab)" : ""}">
          <span class="rg-drawer-num" aria-hidden="true">↗</span>
          <span class="rg-drawer-copy">
            <strong>${s.title}</strong>
            <small>${s.desc}</small>
          </span>
        </a>
      </li>
  `).join("");

  drawer.innerHTML = `
    <div class="rg-drawer-head">
      <div class="rg-drawer-brand">
        <span class="rg-drawer-badge">RG</span>
        <div>
          <strong>RG Player</strong>
          <small>4o Resonance Hour</small>
        </div>
      </div>
      <button type="button" class="rg-drawer-close" id="rg-drawer-close" aria-label="Close navigation menu">&times;</button>
    </div>

    <p class="rg-drawer-section">Rooms</p>
    <ul class="rg-drawer-list">${roomRows}</ul>
    ${jumpHtml}
    <p class="rg-drawer-section">Elsewhere</p>
    <ul class="rg-drawer-list">${elsewhereRows}</ul>

    <div class="rg-drawer-foot">
      <p class="rg-drawer-note">Dark mode · Local-first · Zero tracking</p>
    </div>
  `;

  document.body.append(backdrop, drawer);
  const closeBtn = drawer.querySelector("#rg-drawer-close");
  const jumpBtn = drawer.querySelector("#rg-drawer-jump-episodes");

  // the counts, from the library itself (a row keeps its plain words if the library cannot be read)
  fetch(`${p}data/library.json`, { headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : null))
    .then((lib) => {
      const tracks = Array.isArray(lib?.tracks) ? lib.tracks : [];
      const episodes = tracks.filter((t) => t.kind === "podcast" || t.cues).length;
      const beds = tracks.filter((t) => t.kind === "lofi-intro" || (!t.kind && !t.cues)).length;
      const set = (name, text) => { const el = drawer.querySelector(`[data-count="${name}"]`); if (el && text) el.textContent = text; };
      const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
      if (episodes) {
        set("episodes", `4o Resonance Hour · ${n(episodes, "episode", "episodes")}`);
        set("jump", `${n(episodes, "episode", "episodes")} · jump down to the list`);
      }
      if (beds) set("beds", `${n(beds, "untouched bed", "untouched beds")} · fade in / out`);
    })
    .catch(() => {});

  function setOpen(open, { restoreFocus = false } = {}) {
    const isOpen = Boolean(open);
    document.body.dataset.navDrawer = isOpen ? "open" : "closed";
    drawer.setAttribute("aria-hidden", String(!isOpen));
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
      requestAnimationFrame(() => closeBtn?.focus({ preventScroll: true }));
    } else if (restoreFocus) {
      menuBtn?.focus({ preventScroll: true });
    }
  }

  menuBtn?.addEventListener("click", () => {
    setOpen(document.body.dataset.navDrawer !== "open");
  });
  closeBtn?.addEventListener("click", () => setOpen(false, { restoreFocus: true }));
  backdrop.addEventListener("click", () => setOpen(false, { restoreFocus: true }));

  // the transcript's row: visuals/transcript.js listens for this, and shows the row only for an episode that has words
  drawer.querySelector("#rg-drawer-transcript")?.addEventListener("click", () => {
    setOpen(false);
    document.dispatchEvent(new CustomEvent("pod:transcript"));
  });

  jumpBtn?.addEventListener("click", () => {
    setOpen(false);
    const list = document.getElementById("catalog-rail");
    if (list) list.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.dataset.navDrawer === "open") {
      setOpen(false, { restoreFocus: true });
    }
  });
})();
