/* Centi FPS edge chart: 1.618:1 mini graph (0-60 FPS, last 60s).
   Tap to expand to full screen width, 3x as high, with axes/notches/values.
   Self-contained: samples requestAnimationFrame, no game coupling. */
(() => {
  if (window.__centiFpsChart) return;
  window.__centiFpsChart = true;

  const WINDOW_MS = 60000, SAMPLE_MS = 250, MAX_FPS = 60;
  const samples = []; // {t, fps}
  let frames = 0, lastSample = performance.now(), lastFrame = lastSample;
  let currentFps = 0, expanded = false;

  const style = document.createElement("style");
  style.textContent = `
    #fps-chart{position:fixed;right:8px;bottom:8px;z-index:9999;width:97px;height:60px;
      padding:0;margin:0;border:1px solid rgba(255,255,255,.35);border-radius:6px;
      background:rgba(8,12,16,.78);color:#e8f6ff;cursor:pointer;touch-action:manipulation;
      font:600 11px/1 system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
    #fps-chart canvas{display:block;width:100%;height:100%}
    #fps-chart .fps-now{position:absolute;top:3px;left:5px;pointer-events:none;
      text-shadow:0 1px 2px #000}
    #fps-chart.expanded{left:0;right:0;bottom:0;width:100vw;height:180px;border-radius:0;
      border-left:0;border-right:0;border-bottom:0}
    #fps-chart.expanded .fps-now{font-size:14px;top:6px;left:8px}`;
  document.head.appendChild(style);

  const box = document.createElement("button");
  box.id = "fps-chart";
  box.type = "button";
  box.title = "FPS, last minute. Tap to expand";
  box.setAttribute("aria-label", "FPS chart, last minute. Tap to expand");
  box.setAttribute("aria-expanded", "false");
  const canvas = document.createElement("canvas");
  const label = document.createElement("span");
  label.className = "fps-now";
  label.textContent = "-- FPS";
  box.append(canvas, label);
  document.body.appendChild(box);

  box.addEventListener("click", () => {
    expanded = !expanded;
    box.classList.toggle("expanded", expanded);
    box.setAttribute("aria-expanded", String(expanded));
    box.title = expanded ? "FPS, last minute. Tap to shrink" : "FPS, last minute. Tap to expand";
    draw();
  });

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Plot area: expanded reserves room for axis values; mini uses full box.
    const padL = expanded ? 34 : 2, padR = expanded ? 8 : 2;
    const padT = expanded ? 22 : 14, padB = expanded ? 20 : 2;
    const pw = w - padL - padR, ph = h - padT - padB;
    const x = t => padL + pw * (1 - (performance.now() - t) / WINDOW_MS);
    const y = fps => padT + ph * (1 - Math.max(0, Math.min(MAX_FPS, fps)) / MAX_FPS);

    // Gridlines + y notches/values every 15 FPS.
    ctx.font = "10px system-ui,sans-serif";
    for (let v = 0; v <= MAX_FPS; v += 15) {
      const yy = y(v);
      ctx.strokeStyle = v === 0 || v === MAX_FPS ? "rgba(255,255,255,.45)" : "rgba(255,255,255,.16)";
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pw, yy); ctx.stroke();
      if (expanded) {
        ctx.fillStyle = "#cfe8f5"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(String(v), padL - 5, yy);
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.beginPath(); ctx.moveTo(padL - 3, yy); ctx.lineTo(padL, yy); ctx.stroke();
      }
    }
    if (expanded) {
      // X notches/values every 15s, axis titles.
      ctx.fillStyle = "#cfe8f5"; ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let s = 60; s >= 0; s -= 15) {
        const xx = padL + pw * (1 - s / 60);
        ctx.strokeStyle = "rgba(255,255,255,.16)";
        ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + ph); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.beginPath(); ctx.moveTo(xx, padT + ph); ctx.lineTo(xx, padT + ph + 4); ctx.stroke();
        ctx.fillText(s === 0 ? "now" : `-${s}s`, xx, padT + ph + 6);
      }
      ctx.textAlign = "right";
      ctx.fillText("FPS", padL - 5, 6);
    }

    // Line.
    if (samples.length > 1) {
      ctx.strokeStyle = currentFps >= 50 ? "#5ee08a" : currentFps >= 30 ? "#ffd166" : "#ff6b6b";
      ctx.lineWidth = expanded ? 2 : 1.5;
      ctx.beginPath();
      samples.forEach((s, i) => { const xx = x(s.t), yy = y(s.fps); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
      ctx.stroke();
    }
    label.textContent = `${Math.round(currentFps)} FPS`;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    frames++;
    if (now - lastSample >= SAMPLE_MS) {
      currentFps = frames * 1000 / (now - lastSample);
      frames = 0; lastSample = now;
      samples.push({ t: now, fps: currentFps });
      while (samples.length && now - samples[0].t > WINDOW_MS) samples.shift();
      draw();
    }
    lastFrame = now;
  }
  requestAnimationFrame(frame);
  window.addEventListener("resize", draw);
})();
