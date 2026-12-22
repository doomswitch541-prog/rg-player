// RG Player — Unified Cohesive Navigation Drawer across all 5 rooms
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
    if (path.endsWith("night-transmission.html")) return "night";
    if (inVisuals) return "visuals";
    return "player";
  }

  const ROOMS = [
    { id: "player", num: "01", title: "Player", desc: "4o Resonance Hour · 6 episodes", href: `${p}index.html` },
    { id: "workbench", num: "02", title: "Lo-Fi Workbench", desc: "4 untouched beds · fade in / out", href: `${p}workbench.html` },
    { id: "visuals", num: "03", title: "Visuals Lab", desc: "Alternate audio-reactive rooms", href: `${p}visuals/index.html` },
    { id: "night", num: "04", title: "Night Transmission", desc: "Y2K waveform & spectrum room", href: `${p}visuals/night-transmission.html` },
    { id: "about", num: "05", title: "About", desc: "Archive philosophy & credits", href: `${p}about.html` },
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

  const jumpEpisodesHtml = page === "player"
    ? `<button type="button" class="rg-drawer-ext" id="rg-drawer-jump-episodes"><span>Jump to Episode Playlist (06)</span><span aria-hidden="true">↓</span></button>`
    : "";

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
    <ul class="rg-drawer-list">
      ${ROOMS.map((r) => {
        const active = r.id === page;
        return `
          <li>
            <a class="rg-drawer-link" href="${r.href}"${active ? ' aria-current="page"' : ""}>
              <span class="rg-drawer-num">${r.num}</span>
              <span class="rg-drawer-copy">
                <strong>${r.title}</strong>
                <small>${r.desc}</small>
              </span>
              ${active ? '<span class="rg-drawer-tag">Here</span>' : '<span class="rg-drawer-arrow" aria-hidden="true">›</span>'}
            </a>
          </li>
        `;
      }).join("")}
    </ul>

    <div class="rg-drawer-foot">
      ${jumpEpisodesHtml}
      <a class="rg-drawer-ext" href="https://doomswitch541-prog.github.io/music/broadcast/" target="_blank" rel="noopener">
        <span>RG Broadcast Radio</span>
        <span aria-hidden="true">↗</span>
      </a>
      <p class="rg-drawer-note">Dark mode · Local-first · Zero tracking</p>
    </div>
  `;

  document.body.append(backdrop, drawer);
  const closeBtn = drawer.querySelector("#rg-drawer-close");
  const jumpBtn = drawer.querySelector("#rg-drawer-jump-episodes");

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
