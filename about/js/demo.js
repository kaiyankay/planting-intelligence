// Narrative R1 · Demo. A clean 16:9 stage for the final film.
// The film is named in media/film.json ({ "src": "media/<file>.mp4", "poster": "media/<file>.jpg" }). Until then the stage
// shows the real outlines of the eleven Main Mall beds (every part, data/mainmall_plan.json) and takes a local file: the button, or a drop.
// A local file is played from memory in this browser tab only; nothing is uploaded and nothing is saved.
// Beside the stage: the two released addresses (the Tool, the Main Mall Example), so the room can open them, and the
// design's own numbers.
import { r1 } from './draw.js';
import { head, para } from './chapter.js';
import { mainMall } from './site.js';

// the released addresses (planting-intelligence on GitHub Pages)
const TOOL = 'https://kaiyankay.github.io/planting-intelligence/', host = TOOL.replace(/^https:\/\//, '').replace(/\/$/, '');

export async function mountDemo(root) {
  const [M, cfg, PL] = await Promise.all([mainMall(), fetch('media/film.json').then((r) => r.json()).catch(() => ({})), fetch('data/mainmall_plan.json').then((r) => r.json())]);
  // the beds, turned so the Mall runs across the stage
  const all = M.beds.flatMap((b) => b.ring), n = all.length, mx = all.reduce((a, p) => a + p[0], 0) / n, my = all.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of all) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const ang = -0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang), T = ([x, y]) => [((x - mx) * ca - (y - my) * sa) * 10, ((x - mx) * sa + (y - my) * ca) * 10];
  // every part of every bed (B03 and B04 are in two parts), from the final checkpoint as on the close
  const beds = PL.beds.flatMap((b) => b.rings.map((r) => ({ id: b.id, R: r.map(T) }))), pts = beds.flatMap((b) => b.R), x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const w = x1 - x0, h = y1 - y0, H = (w + 240) * 9 / 16, vb = [x0 - 120, (y0 + y1) / 2 - H / 2, w + 240, H];
  // the numbers of the design in the film (the released Example, cf_final_main_mall); the older checkpoint's totals otherwise
  const t = M.example || M.totals;
  root.innerHTML = `${head('demo', 'line')}
    <div class="dm">
      <div class="dm-main">
      <div class="dm-stage" data-state="empty">
        <svg class="dm-beds" viewBox="${vb.map(r1).join(' ')}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The eleven planting beds of the Main Mall design, in plan">
          ${beds.map((b, i) => `<path style="--i:${i}" pathLength="1" d="${b.R.map((p, j) => `${j ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join('')}Z"/>`).join('')}
        </svg>
        <video playsinline controls preload="metadata" hidden></video>
        <div class="dm-over">
          <p class="dm-act"><button type="button" class="pill go" data-act="pick">Choose the film</button></p>
          <input type="file" accept="video/*" hidden>
        </div>
      </div>
      <p class="dm-foot"><span class="dm-name"></span><button type="button" class="pill" data-act="clear" hidden>Remove</button></p>
      </div>
      <div class="dm-text">${para('demo')}
        <div class="dm-case"><p class="dm-case-n"><span>Case study</span>UBC Main Mall, Vancouver</p>
          <dl><div><dt>Plants</dt><dd>${t.plants.toLocaleString('en-CA')}</dd></div><div><dt>Beds</dt><dd>${t.beds}</dd></div><div><dt>Species</dt><dd>${t.species}</dd></div><div><dt>Area</dt><dd>${t.areaM2.toLocaleString('en-CA')} m²</dd></div></dl></div>
        <p class="dm-cta"><a class="dm-go first" href="${TOOL}" target="_blank" rel="noopener">Open Planting Intelligence<span aria-hidden="true">↗</span></a><a class="dm-go" href="${TOOL}example/" target="_blank" rel="noopener">Explore the Main Mall example<span aria-hidden="true">↗</span></a></p>
      </div>
    </div>`;
  const stage = root.querySelector('.dm-stage'), video = root.querySelector('video'), input = root.querySelector('input'), name = root.querySelector('.dm-name'), clear = root.querySelector('[data-act="clear"]');
  let url = null;
  function show(src, label, poster) { video.src = src; if (poster) video.poster = poster; video.hidden = false; stage.dataset.state = 'film'; name.textContent = label; }
  function local(file) { if (!file || !/^video\//.test(file.type)) { name.textContent = 'That file is not a video. Choose an .mp4 or .webm file.'; return; }
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(file); show(url, file.name); clear.hidden = false; video.focus({ preventScroll: true }); }
  root.querySelector('[data-act="pick"]').addEventListener('click', () => input.click());
  input.addEventListener('change', () => local(input.files[0]));
  clear.addEventListener('click', () => { video.pause(); video.removeAttribute('src'); video.load(); video.hidden = true; if (url) URL.revokeObjectURL(url); url = null; clear.hidden = true; input.value = '';
    if (cfg.src) show(cfg.src, '', cfg.poster); else { stage.dataset.state = 'empty'; name.textContent = ''; } });
  for (const ev of ['dragenter', 'dragover']) stage.addEventListener(ev, (e) => { e.preventDefault(); stage.classList.add('drop'); });
  for (const ev of ['dragleave', 'drop']) stage.addEventListener(ev, (e) => { e.preventDefault(); stage.classList.remove('drop'); });
  stage.addEventListener('drop', (e) => local(e.dataTransfer.files[0]));
  video.addEventListener('error', () => { if (!video.hidden) { name.textContent = 'This film could not be played in the browser.'; } });
  if (cfg.src) show(cfg.src, '', cfg.poster);
  // the published site without a film shows the beds only: choosing a film is for the room (localhost)
  else if (location.hostname !== 'localhost') root.querySelector('.dm-over').style.display = 'none';
  // Space / P on this page: the film plays or stops; the page never turns by itself when it ends
  return { setStep() {}, leave() { if (!video.paused) video.pause(); }, toggle() { if (video.hidden || !video.src) return; if (video.paused) video.play().catch(() => {}); else video.pause(); } };
}
