/* Vanderel — page interactions
   1. Nav background after scrolling
   2. Hero "film": strands from two sides converge into one (canvas)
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
  const STRANDS = 64;
  const SAMPLES = 90;

  let W = 0, H = 0;
  let strands = [];
  let playing = !reduceMotion.matches;
  let heroVisible = true;
  let rafId = 0;
  let startTime = performance.now();
  let pausedAt = 0;

  function seed() {
    strands = [];
    for (let i = 0; i < STRANDS; i++) {
      strands.push({
        left: i % 2 === 0,
        u: Math.random(),                      // position across its stream
        phase: Math.random() * Math.PI * 2,
        speed: 0.035 + Math.random() * 0.05,
        pulse: Math.random(),
        width: 0.5 + Math.random() * 0.9,
        alpha: 0.05 + Math.random() * 0.09,
      });
    }
  }

  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function mergePoint() {
    const narrow = W < 720;
    return { mx: W * (narrow ? 0.5 : 0.7), my: H * (narrow ? 0.42 : 0.56) };
  }

  /* Point on a cubic bezier */
  function bez(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return m * m * m * p0 + 3 * m * m * t * p1 + 3 * m * t * t * p2 + t * t * t * p3;
  }

  /* One strand: top edge → merge point → straight down off the bottom */
  function strandPath(s, time) {
    const { mx, my } = mergePoint();
    const drift = Math.sin(time * 0.00018 + s.phase) * W * 0.02;
    const x0 = s.left
      ? -W * 0.1 + s.u * (mx + W * 0.05)
      : mx - W * 0.05 + s.u * (W * 1.1 - mx + W * 0.05);
    const y0 = -20 - (1 - Math.abs(s.u - 0.5)) * H * 0.1;
    const spread = (s.u - 0.5) * 10;           // strands stay a few px apart in the trunk
    const ex = mx + spread * 0.6;

    const pts = new Float32Array(SAMPLES * 2);
    const upper = Math.floor(SAMPLES * 0.72);
    for (let i = 0; i < upper; i++) {
      const t = i / (upper - 1);
      pts[i * 2] = bez(x0 + drift, x0 + drift * 0.5, ex + (s.left ? -1 : 1) * W * 0.06, ex, t);
      pts[i * 2 + 1] = bez(y0, my * 0.45, my * 0.8, my, t);
    }
    for (let i = upper; i < SAMPLES; i++) {
      const t = (i - upper + 1) / (SAMPLES - upper);
      pts[i * 2] = ex + spread * t * 0.4;
      pts[i * 2 + 1] = my + t * (H - my + 30);
    }
    return { pts, upper };
  }
  function drawFrame(time) {
    ctx.clearRect(0, 0, W, H);
    const { mx, my } = mergePoint();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const s of strands) {
      const { pts, upper } = strandPath(s, time);

      // faint full strand
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 1; i < SAMPLES; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
      ctx.strokeStyle = `rgba(${BONE}, ${s.alpha})`;
      ctx.lineWidth = s.width;
      ctx.stroke();

      // a short bright pulse travelling toward the merge, turning ember after it
      const head = ((s.pulse + time * 0.001 * s.speed) % 1) * (SAMPLES - 1);
      const tail = 9;
      for (let k = 0; k < tail; k++) {
        const i = Math.floor(head) - k;
        if (i < 1) break;
        ctx.beginPath();
        ctx.moveTo(pts[(i - 1) * 2], pts[(i - 1) * 2 + 1]);
        ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
        ctx.strokeStyle = `rgba(${i >= upper ? EMBER : BONE}, ${(1 - k / tail) * 0.55})`;
        ctx.lineWidth = s.width + 0.6;
        ctx.stroke();
      }
    }

    // soft glow where everything meets
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, Math.max(W, H) * 0.22);
    g.addColorStop(0, `rgba(${EMBER}, 0.16)`);
    g.addColorStop(1, `rgba(${EMBER}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // the single trunk below the merge
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx, H);
    ctx.strokeStyle = `rgba(${EMBER}, 0.5)`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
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

  seed();
  sizeCanvas();
  setMode();
  updateNav();
  syncFilm();
})();
