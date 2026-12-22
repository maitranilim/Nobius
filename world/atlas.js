"use strict";

// The chart uses the same X,Z coordinates and height sampler as the scene.
function createAtlas({ $, canvas, stops, height, active, travel, look, use, blocked, motion, cancelDrag }) {
  const ui = $("#ui"), drawer = $("#drawer"), help = $("#shortcuts");
  const map = $("#atlas"), menu = $("#menu"), keys = $("#keys");
  const points = stops.map(([,x,z]) => [188 + x * 2.50, 115 + z * 1.63]);
  const held = new Set();
  const saveKey = "nobius.signals.v1";
  let found = 0, plotted = false, tracing = false, hover = -1, hold;
  try { found = Number(localStorage.getItem(saveKey)) & ((1 << stops.length)-1); } catch {}
  function updateSignals() {
    let count = 0;
    nodes.forEach((node, i) => {
      const done = !!(found & (1 << i));
      if (done) count++;
      node.classList.toggle("found", done);
      node.setAttribute("aria-label", stops[i][0] + (done ? ", signal found" : ", unexplored"));
    });
    $("#journal").textContent = count === stops.length ? "All signals found" : count + " / " + stops.length + " signals";
  }
  function discover() {
    if (found & (1 << active())) return;
    found |= 1 << active();
    try { localStorage.setItem(saveKey, String(found)); } catch {}
    updateSignals();
  }
  function contourMap() {
    if (plotted) return;
    plotted = true;
    const step = 5, heights = [];
    for (let y = 0; y <= 230; y += step) {
      const row = [];
      for (let x = 0; x <= 360; x += step)
        row.push(height((x-188)/2.5, (y-115)/1.63));
      heights.push(row);
    }
    // Linear interpolation along crossed cell edges. A saddle has two segments.
    const paths = [];
    for (let r=1; r<heights.length; r++) {
      for (let c=1; c<heights[r].length; c++) {
        const f = [heights[r-1][c-1], heights[r-1][c], heights[r][c], heights[r][c-1]];
        const corner = [[c-1,r-1],[c,r-1],[c,r],[c-1,r]];
        for (let h = Math.ceil(Math.min(...f)); h <= Math.max(...f); h++) {
          let pen = "M";
          for (let i=0; i<4; i++) {
            const j=(i+1)%4;
            if ((f[i]<h) === (f[j]<h)) continue;
            const t = (h-f[i])/(f[j]-f[i]);
            const xy = corner[i].map((v,k) => ((v + (corner[j][k]-v)*t)*step).toFixed(1));
            paths.push(pen + xy.join(","));
            pen = pen === "L" ? "M" : "L";
          }
        }
      }
    }
    $("#contours").setAttribute("d", paths.join(""));
  }
  function preview(i) {
    hover = i;
    const here=active(), dest=i<0 ? here : i;
    const [name,x,z]=stops[dest];
    $("#preview").textContent=name;
    $("#location").textContent = dest === here ? "You are here" :
      Math.round(Math.hypot(x-stops[here][1],z-stops[here][2])) + " m";
    const pos = k => points[k][0]+","+(points[k][1]-10);
    $("#course").setAttribute("d", i<0 ? "" : "M"+pos(here)+"L"+pos(dest));
    nodes.forEach((node,j) => node.classList.toggle("picked",j===i && i!==here));
  }
  const nodes = stops.map(([name],i) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.style.left = points[i][0]/3.6+"%";
    b.style.top = points[i][1]/2.3+"%";
    b.title = (i+1)+" · "+name;
    b.onclick = () => go(i);
    b.onfocus = b.onpointerenter = () => preview(i);
    b.onblur = b.onpointerleave = () => preview(-1);
    $("#places").append(b);
    return b;
  });
  function sync() {
    nodes.forEach((node,j) => node.setAttribute("aria-current",String(j===active())));
    $("#ordinal").textContent = String(active()+1).padStart(2,"0");
    preview(-1);
  }
  function open(which,focus=false) {
    held.clear();
    ui.hidden = false;
    $("#show").hidden = true;
    ui.classList.toggle("expanded",!!which);
    drawer.hidden = which !== drawer;
    help.hidden = which !== help;
    menu.setAttribute("aria-expanded",String(!drawer.hidden));
    keys.setAttribute("aria-expanded",String(!help.hidden));
    if (!drawer.hidden) {
      contourMap();
      sync();
      drawer.scrollTop = 0;
      if (focus) nodes[active()].focus({preventScroll:true});
    } else {
      $("#sound").hidden = true;
      $("#mix").setAttribute("aria-expanded","false");
    }
  }
  function go(i) {
    open(null);
    travel(i);
    const hash = "#"+stops[i][0].toLowerCase().replaceAll(" ","-");
    try { history.replaceState(null,"",hash); } catch {}
  }
  menu.onclick = e => open(drawer.hidden ? drawer : null, e.detail === 0);
  keys.onclick = () => open(help.hidden ? help : null);
  $("#mix").onclick = () => {
    const sound = $("#sound");
    sound.hidden = !sound.hidden;
    $("#mix").setAttribute("aria-expanded", String(!sound.hidden));
    if (!sound.hidden) sound.scrollIntoView({block:"nearest"});
  };
  $("#hide").onclick = () => {
    open(null);
    ui.hidden = true;
    $("#show").hidden = false;
  };
  $("#show").onclick = () => open(null);
  $("#action").onclick = () => { open(null); use(); };

  // A stationary hold opens a temporary map at the centre. Pointer capture
  // keeps the same contact from both panning the view and selecting a stop.
  function stopHold() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
    if (tracing) {
      tracing = false;
      ui.classList.remove("tracing");
      open(null);
    }
  }
  canvas.addEventListener("pointerdown",e => {
    if (blocked() || !e.isPrimary || e.button !== 0 || ui.hidden) return;
    if (!drawer.hidden || !help.hidden) {
      open(null);
      e.stopImmediatePropagation();
      return;
    }
    const timer = setTimeout(() => {
      tracing = true;
      cancelDrag();
      ui.classList.add("tracing");
      open(drawer);
      hold.rect = map.getBoundingClientRect();
    },350);
    hold = {id:e.pointerId,x:e.clientX,y:e.clientY,timer};
  },true);
  canvas.addEventListener("pointermove",e => {
    if (!hold || e.pointerId !== hold.id) return;
    const moved = Math.hypot(e.clientX-hold.x,e.clientY-hold.y);
    if (!tracing) {
      if (moved>6) stopHold();
      return;
    }
    const r=hold.rect;
    let best=-1, radius=Math.min(55,r.width*.16);
    if (moved>7) points.forEach(([x,y],i) => {
      const delta=Math.hypot(e.clientX-r.left-x*r.width/360,e.clientY-r.top-y*r.height/230);
      if (delta<radius) { best=i; radius=delta; }
    });
    if (hover!==best) preview(best);
  });
  canvas.addEventListener("pointerup",e => {
    if (e.pointerId !== hold?.id) return;
    const chosen=hover, wasTracing=tracing;
    stopHold();
    if (!wasTracing) return;
    e.stopImmediatePropagation();
    if (chosen>=0) go(chosen);
    else open(drawer);
  },true);
  for(const event of ["pointercancel","lostpointercapture"])
    canvas.addEventListener(event,stopHold);
  canvas.addEventListener("contextmenu",e => e.preventDefault());
  window.addEventListener("blur",() => { stopHold(); held.clear(); });
  window.addEventListener("keyup", e => held.delete(e.key));
  function steer(dt) {
    if (!held.size || blocked()) return;
    const t=Math.min(dt,.05);
    look((held.has("ArrowRight")-held.has("ArrowLeft"))*t*2.8,
         (held.has("ArrowUp")-held.has("ArrowDown"))*t*1.96);
  }
  window.addEventListener("keydown",e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || blocked(true)) return;
    if (e.key==="Escape") {
      const restore = !drawer.hidden ? menu : !help.hidden ? keys : null;
      stopHold();
      open(null);
      restore?.focus({preventScroll:true});
      return;
    }
    if (tracing || e.target.tagName==="INPUT") return;
    if (e.key.startsWith("Arrow")) {
      if (blocked()) return;
      e.preventDefault();
      if (!held.has(e.key)) {
        held.add(e.key);
        motion();
        steer(.036);
      }
      return;
    }
    if (e.repeat) return;
    const next = (active()+1)%stops.length, prev = (active()+stops.length-1)%stops.length;
    if (/^[1-9]$/.test(e.key)) go(Number(e.key)-1);
    else if (e.key==="[") go(prev);
    else if (e.key==="]") go(next);
    else if (e.code==="KeyM") menu.click();
    else if (e.code==="KeyN") $("#phase").click();
    else if (e.key==="?") keys.click();
    else if (e.code==="Space" && e.target.tagName!=="BUTTON") {
      e.preventDefault();
      open(null);
      use();
    }
  });
  updateSignals();
  sync();
  return {sync, discover, steer, close: () => open(null)};
}
