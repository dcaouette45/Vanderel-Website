/* Vanderel — page interactions
   1. Nav background after scrolling
   2. Hero: the mark draws itself, with echoes of its two branches folding into it (canvas)
   3. How we work: the logo draws itself as you scroll, one branch per step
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

  const BONE = "236, 232, 225";
  const EMBER = "227, 161, 90";
  /* The Vanderel mark (same geometry as the SVG in index.html).
     Both branches are scaled around the tip, so every echo shares it. */
  const BRANCHES = [
    [0, 0, 197, 0, 250, 91, 212, 159, 158, 69, 119, 69, 311, 395, 271, 461],
    [344, 0, 541, 0, 331, 360, 291, 293, 423, 69, 383, 69, 271, 258, 232, 192],
  ];
  const TIP = [271, 461];
  const ECHOES = 9;          // nested copies of the mark folding inward
  const ECHO_MAX = 4.2;      // largest echo, as a multiple of the mark
  const CYCLE = 14000;       // ms for one echo to travel from edge to mark
  const INTRO = 2200;        // ms for the mark to draw itself on load

  const perimeter = (pts) => {
    let len = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      len += Math.hypot(pts[j] - pts[i], pts[j + 1] - pts[i + 1]);
    }
    return len;
  };
  const PERIMS = BRANCHES.map(perimeter);

  let W = 0, H = 0;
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

  /* Where the mark sits: its tip (mx, my) and the px per logo unit */
  function layout() {
    const narrow = W < 720;
    const markH = narrow
      ? Math.min(H * 0.26, W * 0.5 * (461 / 541))
      : Math.min(H * 0.4, W * 0.3 * (461 / 541));
    return {
      mx: W * (narrow ? 0.5 : 0.7),
      my: H * (narrow ? 0.44 : 0.64),
      unit: markH / 461,
      narrow,
    };
  }

  /* Trace one branch, scaled by k around the shared tip */
  function branchPath(pts, mx, my, k) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = mx + (pts[i] - TIP[0]) * k;
      const y = my + (pts[i + 1] - TIP[1]) * k;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawFrame(rawTime) {
    // Reduced motion: skip the intro and show the finished composition
    const time = reduceMotion.matches ? INTRO * 2 + rawTime : rawTime;
    ctx.clearRect(0, 0, W, H);
    const { mx, my, unit, narrow } = layout();
    ctx.lineJoin = "miter";

    // Echoes: outlines of each branch, larger copies of the mark that fold
    // inward toward it. The two branches run half a step apart, so their
    // edges interleave the way the strokes of the logo do.
    const gate = span(time, INTRO * 0.55, INTRO * 1.5);
    if (gate > 0) {
      ctx.lineWidth = 1;
      for (let b = 0; b < BRANCHES.length; b++) {
        for (let i = 0; i < ECHOES; i++) {
          const f = 1 - ((time / CYCLE + (i + b * 0.5) / ECHOES) % 1); // 1 = outermost
          const k = unit * Math.pow(ECHO_MAX, f);
          const alpha = 0.16 * gate * clamp((1 - f) / 0.3) * clamp(f / 0.18);
          if (alpha <= 0.002) continue;
          branchPath(BRANCHES[b], mx, my, k);
          ctx.strokeStyle = `rgba(${BONE}, ${alpha})`;
          ctx.stroke();
        }
      }
    }

    // Warm glow gathered at the tip
    const meet = span(time, INTRO * 0.7, INTRO * 1.2);
    const r = 461 * unit * 0.7;
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, r);
    g.addColorStop(0, `rgba(${EMBER}, ${0.22 * meet})`);
    g.addColorStop(1, `rgba(${EMBER}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);

    // The mark itself: left branch draws, then right, then both fill in
    const draws = [span(time, 0, INTRO * 0.5), span(time, INTRO * 0.25, INTRO * 0.75)];
    const fill = span(time, INTRO * 0.6, INTRO);
    ctx.lineWidth = 1.5;
    for (let b = 0; b < BRANCHES.length; b++) {
      const len = PERIMS[b] * unit;
      if (fill > 0) {
        branchPath(BRANCHES[b], mx, my, unit);
        ctx.fillStyle = `rgba(${BONE}, ${0.94 * fill})`;
        ctx.fill();
      }
      if (draws[b] > 0 && fill < 1) {
        branchPath(BRANCHES[b], mx, my, unit);
        ctx.setLineDash([len, len]);
        ctx.lineDashOffset = len * (1 - draws[b]);
        ctx.strokeStyle = `rgba(${BONE}, 0.9)`;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Ember node where the two branches meet, and one line moving forward
    if (meet > 0) {
      const s = 7 * meet;
      ctx.fillStyle = `rgba(${EMBER}, ${meet})`;
      ctx.beginPath();
      ctx.moveTo(mx, my + 8 - s);
      ctx.lineTo(mx + s, my + 8);
      ctx.lineTo(mx, my + 8 + s);
      ctx.lineTo(mx - s, my + 8);
      ctx.closePath();
      ctx.fill();

      if (!narrow) {
        const trunk = span(time, INTRO * 0.9, INTRO * 1.6);
        ctx.beginPath();
        ctx.moveTo(mx, my + 18);
        ctx.lineTo(mx, my + 18 + (H - my) * trunk);
        ctx.strokeStyle = `rgba(${EMBER}, 0.5)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function loop(now) {
    pausedAt = now - startTime;
    drawFrame(pausedAt);
    rafId = requestAnimationFrame(loop);
  }

  function play() {
    if (rafId) return;
    startTime = performance.now() - pausedAt;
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

  /* ------------------------------------------------------------------ */
  /* 3. How we work — the logo draws itself                              */
  /* ------------------------------------------------------------------ */
  const branch = document.getElementById("approach");
  const stage = branch.querySelector(".branch__stage");
  const art = document.getElementById("art");
  const mark = document.getElementById("mark");
  const steps = [...document.querySelectorAll("#steps .step")];
  const meter = [...document.querySelectorAll("#meter li")];
  const lineL = document.getElementById("line-left");
  const lineR = document.getElementById("line-right");
  const fillL = document.getElementById("fill-left");
  const fillR = document.getElementById("fill-right");
  const node = document.getElementById("node");
  const halo = document.getElementById("halo-dot");
  const stem = document.getElementById("stem");
  const TIP_X = 271 / 541; // merge point as a fraction of the mark's viewBox

  const lenL = lineL.getTotalLength();
  const lenR = lineR.getTotalLength();
  lineL.style.strokeDasharray = `${lenL}`;
  lineR.style.strokeDasharray = `${lenR}`;

  let currentStep = -1;

  function setStep(i) {
    if (i === currentStep) return;
    currentStep = i;
    steps.forEach((el, n) => {
      el.classList.toggle("is-active", n === i);
      el.setAttribute("aria-hidden", String(n !== i));
    });
    meter.forEach((el, n) => {
      el.classList.toggle("is-active", n === i);
      el.classList.toggle("is-done", n < i);
    });
  }

  /* The tip of the V, relative to .branch__art */
  function tipInArt() {
    const m = mark.getBoundingClientRect();
    const a = art.getBoundingClientRect();
    return { x: m.left - a.left + m.width * TIP_X, y: m.bottom - a.top, a };
  }

  function updateBranch() {
    const rect = branch.getBoundingClientRect();
    const travel = branch.offsetHeight - stage.offsetHeight;
    const p = clamp(-rect.top / travel);

    setStep(Math.min(steps.length - 1, Math.floor(p * steps.length)));

    // Step 1: your business (left branch draws, then fills)
    lineL.style.strokeDashoffset = `${lenL * (1 - span(p, 0.02, 0.2))}`;
    const fl = span(p, 0.17, 0.25);

    // Step 2: our software (right branch)
    lineR.style.strokeDashoffset = `${lenR * (1 - span(p, 0.27, 0.45))}`;
    const fr = span(p, 0.42, 0.5);

    fillL.style.opacity = `${fl * 0.94}`;
    fillR.style.opacity = `${fr * 0.94}`;

    // Step 3: they meet at the tip
    const meet = span(p, 0.52, 0.64);
    node.style.opacity = `${meet}`;
    halo.style.opacity = `${meet}`;

    // Step 4: one line moves forward, out of the stage
    const tip = tipInArt();
    const stageBottom = stage.getBoundingClientRect().bottom - tip.a.top;
    stem.style.left = `${tip.x}px`;
    stem.style.top = `${tip.y + 4}px`;
    stem.style.height = `${Math.max(0, stageBottom - tip.y - 4)}px`;
    stem.style.transform = `scaleY(${span(p, 0.76, 0.96)})`;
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
    if (live) {
      updateBranch();
      updateThread();
    }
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
    branch.classList.toggle("is-static", !live);
    thread.hidden = !live;
    if (live) {
      currentStep = -1;
      updateBranch();
      measureThread();
      updateThread();
      return;
    }
    // Reduced motion: show the finished mark and every step at once
    lineL.style.strokeDashoffset = lineR.style.strokeDashoffset = "0";
    fillL.style.opacity = fillR.style.opacity = "0.94";
    node.style.opacity = halo.style.opacity = "1";
    steps.forEach((el) => {
      el.classList.add("is-active");
      el.removeAttribute("aria-hidden");
    });
    pigeon.classList.add("is-landed");
  }

  function onResize() {
    sizeCanvas();
    if (!rafId) drawFrame(pausedAt);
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
  setMode();
  updateNav();
  syncFilm();
})();
