/* Vanderel — page interactions
   1. Nav background after scrolling
   2. Hero: particles gather into the mark, one branch from each side (canvas)
   3. How we work: each step called out against its part of the logo
   4. The thread leaving the logo's tip lands on Invoice Pigeon
*/
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  /* eased progress of `p` within [a, b] */
  const span = (p, a, b) => ease(clamp((p - a) / (b - a)));

  /* ------------------------------------------------------------------ */
  /* 1. Nav                                                              */
  /* ------------------------------------------------------------------ */
  const nav = document.getElementById("nav");
  const updateNav = () => nav.classList.toggle("is-scrolled", window.scrollY > 24);

  /* ------------------------------------------------------------------ */
  /* 2. Hero film                                                        */
  /* ------------------------------------------------------------------ */
  const canvas = document.getElementById("film");
  const ctx = canvas.getContext("2d");
  const toggle = document.getElementById("film-toggle");
  const toggleLabel = document.getElementById("film-label");
  const toggleIcon = document.getElementById("film-icon");

  const BONE = [236, 232, 225];
  const EMBER = [227, 161, 90];
  /* The Vanderel mark (same geometry as the SVG in index.html) */
  const BRANCHES = [
    [0, 0, 197, 0, 250, 91, 212, 159, 158, 69, 119, 69, 311, 395, 271, 461],
    [344, 0, 541, 0, 331, 360, 291, 293, 423, 69, 383, 69, 271, 258, 232, 192],
  ];
  const TIP = [271, 461];
  const MARK_W = 541;
  const MARK_H = 461;
  const MAX_DOTS = 7000;     // upper bound on particles, whatever the screen size
  const DOT_ALPHA = 0.5;     // the mark sits behind the headline, so it is dimmed
  const ASSEMBLE = 2400;     // ms until every particle has reached the mark
  const PULSE = 5200;        // ms between glows travelling down to the tip
  const LEVELS = 10;         // colour steps from bone (0) to ember (LEVELS - 1)
  const NAV_H = 72;

  /* Pre-built fill colours, so each frame batches particles by level */
  const PALETTE = Array.from({ length: LEVELS }, (_, i) => {
    const t = i / (LEVELS - 1);
    const c = BONE.map((b, n) => Math.round(b + (EMBER[n] - b) * t));
    return `rgba(${c.join(", ")}, ${0.78 + 0.22 * t})`;
  });

  const polyArea = (p) => {
    let a = 0;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      a += p[i] * p[j + 1] - p[j] * p[i + 1];
    }
    return Math.abs(a) / 2;
  };
  const inPoly = (p, x, y) => {
    let hit = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const MARK_AREA = BRANCHES.reduce((sum, p) => sum + polyArea(p), 0);
  const MAX_D = Math.hypot(TIP[0], TIP[1]); // tip to the far top corner

  let W = 0, H = 0;
  let geo = null;             // where the mark sits on screen
  let dots = [];
  let lastNow = 0;
  const pointer = { x: -1e4, y: -1e4 };
  let playing = !reduceMotion.matches;
  let heroVisible = true;
  let rafId = 0;
  let startTime = performance.now();
  let pausedAt = 0;

  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* Where the mark sits on screen: nearly the whole hero, its left branch
     running behind the headline. On phones it is wider than the screen,
     with its tip landing behind the headline. `unit` is px per logo unit. */
  function layout() {
    const narrow = W < 720;
    const ratio = MARK_H / MARK_W;
    const room = H - NAV_H;
    const markH = narrow
      ? Math.min(room * 0.7, W * 1.15 * ratio)
      : Math.min(room * 0.97, W * 0.94 * ratio);
    const unit = markH / MARK_H;
    const left = W * (narrow ? 0.5 : 0.56) - (MARK_W * unit) / 2;
    const top = NAV_H + (narrow ? room * 0.17 : Math.max(4, (room - markH) * 0.5));
    return { unit, left, top, tipX: left + TIP[0] * unit, tipY: top + TIP[1] * unit };
  }

  /* Fill both branches with particles on a grid. Each particle remembers
     its place in the mark, where it flies in from, and when it leaves. */
  function buildDots(settled) {
    geo = layout();
    const { unit, left, top } = geo;
    const gap = Math.max(3.4, Math.sqrt((MARK_AREA * unit * unit) / MAX_DOTS));
    const step = gap / unit; // grid step in logo units
    geo.size = gap * 0.6;
    dots = [];
    BRANCHES.forEach((poly, b) => {
      // the right branch's grid is offset half a step, so the two read as separate weaves
      const shift = b * step * 0.5;
      for (let y = shift; y <= MARK_H; y += step) {
        for (let x = shift; x <= MARK_W; x += step) {
          if (!inPoly(poly, x, y)) continue;
          const d = Math.hypot(x - TIP[0], y - TIP[1]) / MAX_D; // 0 at the tip, 1 at the top
          // each branch gathers from its own side of the screen
          const sx = b === 0
            ? -W * 0.15 + Math.random() * W * 0.6
            : W * 0.55 + Math.random() * W * 0.6;
          dots.push({
            hx: left + x * unit,
            hy: top + y * unit,
            sx,
            sy: -H * 0.15 + Math.random() * H * 1.3,
            d,
            ox: 0, oy: 0, vx: 0, vy: 0,
            delay: settled ? -ASSEMBLE : ASSEMBLE * (0.12 * Math.random() + 0.28 * d),
            dur: ASSEMBLE * (0.45 + 0.15 * Math.random()),
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    });
  }

  function drawFrame(rawTime, dt = 16.7) {
    // Reduced motion: skip the gathering and show the finished mark
    const time = reduceMotion.matches ? ASSEMBLE * 1.5 + rawTime : rawTime;
    ctx.clearRect(0, 0, W, H);
    if (!geo) return;
    const { tipX, tipY, size, unit } = geo;
    const half = size / 2;
    const f = clamp(dt / 16.7, 0, 3); // keeps the spring physics frame-rate independent

    // Every few seconds a warm glow runs down both branches and gathers at the tip
    const settled = span(time, ASSEMBLE * 0.8, ASSEMBLE * 1.2);
    const cycle = ((((time - ASSEMBLE) % PULSE) + PULSE) % PULSE) / PULSE;
    const front = time > ASSEMBLE && cycle < 0.55 ? 1.1 - (cycle / 0.55) * 1.25 : -1;

    // Soft warmth where the two branches meet, brightest as the glow arrives
    const arrive = front > -1 ? clamp(1 - Math.abs(front) / 0.2) : 0;
    const r = MARK_H * unit * (0.45 + 0.1 * arrive);
    const g = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, r);
    g.addColorStop(0, `rgba(${EMBER.join(", ")}, ${(0.16 + 0.12 * arrive) * settled})`);
    g.addColorStop(1, `rgba(${EMBER.join(", ")}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(tipX - r, tipY - r, r * 2, r * 2);

    const reach = Math.max(70, size * 22); // how far the pointer pushes particles
    const buckets = PALETTE.map(() => []);

    for (const p of dots) {
      const t = span(time, p.delay, p.delay + p.dur);
      let x = p.sx + (p.hx - p.sx) * t;
      let y = p.sy + (p.hy - p.sy) * t;

      if (t >= 1) {
        // Particles part around the pointer, then spring back into the mark
        const dx = p.hx + p.ox - pointer.x;
        const dy = p.hy + p.oy - pointer.y;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < reach * reach) {
          const dist = Math.sqrt(dist2) || 1;
          const push = (1 - dist / reach) * 1.6 * f;
          p.vx += (dx / dist) * push;
          p.vy += (dy / dist) * push;
        }
        const damp = Math.pow(0.86, f);
        p.vx = (p.vx - p.ox * 0.06 * f) * damp;
        p.vy = (p.vy - p.oy * 0.06 * f) * damp;
        p.ox += p.vx * f;
        p.oy += p.vy * f;
        x += p.ox + Math.sin(time * 0.0011 + p.phase) * 0.5;
        y += p.oy + Math.cos(time * 0.0009 + p.phase) * 0.5;
      }

      // Ember near the tip and where the glow passes, bone everywhere else
      const wave = front > -1 ? Math.exp(-Math.pow((p.d - front) / 0.07, 2)) : 0;
      const warm = clamp(1 - p.d / 0.14) * 0.85 * settled;
      const lvl = Math.round(clamp(Math.max(wave, warm)) * (LEVELS - 1));
      buckets[lvl].push(x - half, y - half);
    }

    // Particles in flight are faint, then reach full strength as they land
    ctx.globalAlpha = DOT_ALPHA * (0.35 + 0.65 * span(time, 0, ASSEMBLE * 0.9));
    buckets.forEach((list, lvl) => {
      if (!list.length) return;
      ctx.fillStyle = PALETTE[lvl];
      ctx.beginPath();
      for (let i = 0; i < list.length; i += 2) ctx.rect(list[i], list[i + 1], size, size);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = lastNow ? now - lastNow : 16.7;
    lastNow = now;
    pausedAt = now - startTime;
    drawFrame(pausedAt, dt);
    rafId = requestAnimationFrame(loop);
  }

  function play() {
    if (rafId) return;
    startTime = performance.now() - pausedAt;
    lastNow = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function syncFilm() {
    if (playing && heroVisible) {
      play();
    } else {
      stop();
      drawFrame(pausedAt);
    }
    toggle.setAttribute("aria-pressed", String(!playing));
    toggleLabel.textContent = playing ? "Pause animation" : "Play animation";
    toggleIcon.innerHTML = playing
      ? '<rect x="1" y="1" width="3" height="8"/><rect x="6" y="1" width="3" height="8"/>'
      : '<polygon points="2,1 9,5 2,9"/>';
  }

  toggle.addEventListener("click", () => {
    playing = !playing;
    syncFilm();
  });

  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    syncFilm();
  }).observe(canvas);

  /* Particles part around the pointer. Listen on the hero, since its
     text and buttons sit above the canvas. */
  const hero = canvas.parentElement;
  hero.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
  });
  const clearPointer = () => { pointer.x = pointer.y = -1e4; };
  hero.addEventListener("pointerleave", clearPointer);
  hero.addEventListener("pointercancel", clearPointer);

  /* ------------------------------------------------------------------ */
  /* 3. How we work — the logo as an annotated drawing                   */
  /*    Each step has a leader line to its part of the mark. Tapping     */
  /*    (or hovering with a mouse) either one highlights the pair. The   */
  /*    drawing plays once, the first time the section comes into view.  */
  /* ------------------------------------------------------------------ */
  const how = document.getElementById("approach");
  const figure = document.getElementById("how-figure");
  const leaders = document.getElementById("leaders");
  const mark = document.getElementById("mark");
  const howSteps = [...figure.querySelectorAll(".step")];
  const markParts = [...mark.querySelectorAll("[data-light]")];
  const TIP_X = 271 / 541; // merge point as a fraction of the mark's viewBox
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* Where each leader lands on the mark, in logo units. 1 and 2 sit on the
     outer edge of each branch; 3 is just beside the tip. */
  const ANCHORS = { 1: [100, 170], 2: [467, 126], 3: [256, 453] };

  const svgEl = (tag, attrs) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };

  function drawLeaders() {
    leaders.replaceChildren();
    // Single-column layouts hide the leaders and use the per-step glyphs
    if (getComputedStyle(leaders).display === "none") return;

    const box = how.getBoundingClientRect();
    const m = mark.getBoundingClientRect();
    const unit = m.width / 541;
    const toPx = ([x, y]) => [m.left - box.left + x * unit, m.top - box.top + y * unit];
    const tipX = m.left - box.left + m.width * TIP_X;
    const tipY = m.top - box.top + 461 * unit;
    leaders.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);

    howSteps.forEach((step) => {
      const part = step.dataset.part;
      const num = step.querySelector(".step__num").getBoundingClientRect();
      const fromLeft = part === "1" || part === "3"; // step sits left of the mark
      const sx = fromLeft ? num.right - box.left + 14 : num.left - box.left - 14;
      const sy = num.top - box.top + num.height / 2;
      let ax, ay;
      if (part === "4") {
        [ax, ay] = [tipX, sy]; // straight across to the stem
      } else {
        [ax, ay] = toPx(ANCHORS[part]);
      }
      // A horizontal run, then a 45-degree drop onto the anchor
      const dy = Math.abs(ay - sy);
      const ex = fromLeft ? Math.max(sx, ax - dy) : Math.min(sx, ax + dy);
      leaders.append(
        svgEl("path", {
          class: "leader",
          "data-light": part,
          pathLength: "1",
          d: `M${sx},${sy} H${ex} L${ax},${ay}`,
        }),
        svgEl("circle", { class: "leader-dot", "data-light": part, cx: ax, cy: ay, r: 3.5 })
      );
    });

    // Step 4: the one line that leaves the tip and runs on to the products
    const stem = svgEl("path", {
      class: "leader leader--stem",
      "data-light": "4",
      pathLength: "1",
      d: `M${tipX},${tipY + 10 * unit} V${box.height}`,
    });
    leaders.insertBefore(stem, leaders.firstChild);
  }

  /* Highlighting. `selected` is what a tap (or click, or Enter on a step
     number) has chosen and it stays until tapped again or tapped away.
     A mouse hover previews another pair; leaving falls back to the
     selection. Touch never triggers hover, so taps don't flicker. */
  const numButtons = howSteps.map((s) => s.querySelector(".step__num"));
  let selected = null;
  let hovered = null;

  function paint() {
    const part = hovered || selected;
    if (part) how.dataset.active = part;
    else delete how.dataset.active;
    numButtons.forEach((btn, i) => {
      btn.setAttribute("aria-pressed", String(howSteps[i].dataset.part === selected));
    });
  }

  const partOf = (el) => el.dataset.part || el.dataset.light;

  [...howSteps, ...markParts].forEach((el) => {
    const part = partOf(el);
    el.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      hovered = part;
      paint();
    });
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      hovered = null;
      paint();
    });
  });

  // One listener for the whole section: tap a step or part to select it,
  // tap it again (or anywhere else in the section) to clear.
  how.addEventListener("click", (e) => {
    // Don't treat selecting text in a step as a tap
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && how.contains(sel.anchorNode)) return;
    const hit = e.target.closest(".step, [data-light]");
    const part = hit && how.contains(hit) ? partOf(hit) : null;
    selected = part && part !== selected ? part : null;
    paint();
  });

  // Tapping outside the section clears the selection too
  document.addEventListener("click", (e) => {
    if (selected && !how.contains(e.target)) {
      selected = null;
      paint();
    }
  });
  how.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selected) {
      selected = null;
      paint();
    }
  });

  /* The one orchestrated moment: draw, fill, meet, then the callouts.
     When it finishes the classes come off, leaving the plain finished
     drawing so hovering responds without the reveal's delays. */
  let revealed = false;
  const REVEAL_MS = 3400;

  const revealObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || revealed) return;
    revealed = true;
    revealObserver.disconnect();
    requestAnimationFrame(() => {
      how.classList.add("is-drawn");
      setTimeout(() => how.classList.remove("is-armed", "is-drawn"), REVEAL_MS);
    });
  }, { rootMargin: "0px 0px -25% 0px" }); // starts once the figure is a quarter of the way up the screen; works however tall it is

  function armReveal() {
    if (revealed) return;
    if (reduceMotion.matches) {
      // Reduced motion: the finished drawing, no reveal
      how.classList.remove("is-armed", "is-drawn");
      revealObserver.disconnect();
      return;
    }
    how.classList.add("is-armed");
    revealObserver.observe(figure);
  }

  /* ------------------------------------------------------------------ */
  /* 4. Thread → Invoice Pigeon                                          */
  /* ------------------------------------------------------------------ */
  const products = document.getElementById("products");
  const thread = document.getElementById("thread");
  const pigeon = document.getElementById("pigeon");
  let threadH = 0;

  function measureThread() {
    // Continue straight down from the logo's tip so the line reads as one
    const m = mark.getBoundingClientRect();
    const pr = products.getBoundingClientRect();
    const x = m.left + m.width * TIP_X - pr.left;
    threadH = pigeon.getBoundingClientRect().top - pr.top;
    thread.style.setProperty("--thread-x", `${x}px`);
    thread.style.setProperty("--thread-h", `${threadH}px`);
  }

  function updateThread() {
    if (!threadH) return;
    const top = products.getBoundingClientRect().top;
    const p = clamp((window.innerHeight * 0.85 - top) / threadH);
    thread.style.setProperty("--thread-p", p.toFixed(4));
    pigeon.classList.toggle("is-landed", p >= 1);
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */
  let live = false;
  let ticking = false;

  function refresh() {
    updateNav();
    if (live) updateThread();
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      refresh();
      ticking = false;
    });
  }

  function setMode() {
    live = !reduceMotion.matches;
    thread.hidden = !live;
    armReveal();
    drawLeaders();
    if (live) {
      measureThread();
      updateThread();
      return;
    }
    // Reduced motion: the thread is hidden, so the tile shows as landed
    pigeon.classList.add("is-landed");
  }

  function onResize() {
    const prevW = W, prevH = H;
    sizeCanvas();
    // Re-lay the particles only if the hero actually changed size. Once the
    // mark has formed, rebuild it in place rather than replaying the intro.
    if (W !== prevW || H !== prevH) buildDots(pausedAt > ASSEMBLE);
    if (!rafId) drawFrame(pausedAt);
    drawLeaders();
    if (live) {
      measureThread();
      refresh();
    }
  }

  reduceMotion.addEventListener("change", () => {
    playing = !reduceMotion.matches;
    setMode();
    syncFilm();
  });

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);
  // Web fonts change layout; re-measure once they arrive
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);

  sizeCanvas();
  buildDots(reduceMotion.matches);
  setMode();
  updateNav();
  syncFilm();
})();
