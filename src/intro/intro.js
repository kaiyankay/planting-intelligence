// R3.1 · INTRO. Where a project begins: words, pictures, a site. Three ways in (2026-12-26):
//   Import a site    the designer's own site, from a layered drawing (DXF, GeoJSON): the layers are recognised and a site model
//                    is BUILT in the page (sitebuild.js, sitedesk.js), kept in this browser, and opened at 01. Contours or a mesh
//                    alone are read into the terrain of the open site (assembly.js); every other file is STAGED and said to be so.
//                    In a project space (a site of the build, an example) the card leads to the Tool's own page: that is where a
//                    project on a site of the designer's own lives.
//   Choose a site    the designer's own site, chosen by place. Not in this build; said so, not simulated.
//   Open an example  the finished designs of the build, one per site that has one (sites.js `example`): a picture each,
//                    which opens the design in its own example space. A site of the build is an example, not a way in of
//                    its own; a quiet line under each picture still starts an empty project on that site.
// "Interpret" does not call a model. With the assistant offline it saves the words and files as the project context
// and says that nothing was interpreted. The manual way on is always there.
import { ExampleBuilder } from '../project/example.js';
import { AssemblyDesk } from '../project/assembly.js';
import { topBar } from '../project/flow.js';
import { seedOf } from '../project/seed.js';
import { releasedPage, spaceOf, homeHref } from '../project/space.js';
import { dropOwnSite } from '../project/ownsite.js';
import { SITES, siteOf, siteHref, exampleHref } from '../project/sites.js';
import { loadBrief } from '../project/brief.js';

// the photograph of the demo site: kept with its credit (assets/demo/CREDITS.md) for the demo story, not shown and not attached here
export const DEMO_PHOTO = { id: 'demo-photo', name: 'UBC-Main-Mall.jpg', kind: 'demo-photo', mime: 'image/jpeg', url: 'assets/demo/ubc-main-mall.jpg', staged: false, credit: 'Photo: Xicotencatl, CC BY-SA 4.0, Wikimedia Commons', creditUrl: 'https://commons.wikimedia.org/wiki/File:UBC-Main-Mall.jpg' };
const KINDS = { 'site-photo': 'Site photo', reference: 'Reference image', drawing: 'Drawing file', 'demo-photo': 'Demo photograph' };
const ASSEMBLY = [['contours', 'Terrain'], ['hardscape', 'Paths'], ['softscape', 'Lawns and planting'], ['buildings', 'Buildings'], ['existingTrees', 'Existing trees'], ['fixedElements', 'Fixed elements'], ['candidatePlantable', 'Plantable areas'], ['labels', 'Names']];
// the slots of Import / input: [id, title, what it takes, accept, what this build does with it]
const SLOTS = [
  ['terrain', 'Site drawing', 'A layered drawing of your site, or contours / a mesh for the open site · DXF, GeoJSON, OBJ', '', ''],
  ['model', 'Other drawings', 'Plans and models kept with the project', '.dwg,.3dm,.vwx,.skp,.ifc,.pdf', 'Kept as a reference by name. DWG, 3DM, Vectorworks, SketchUp, IFC and PDF are not read into the site model.'],
  ['reference', 'Reference', 'Photographs of the site, precedents, sketches', 'image/*', 'Kept with the project in this browser and shown as references. Nothing is recognised in a picture.'],
];

export function initIntro(ui) { return new Intro(ui); }
class Intro {
  constructor(ui) {
    this.ui = ui; const Q = ui.Q, P = ui.project;
    // a first visit starts here; an address that names anything, and a project already started, do not
    this.open = Q.get('intro') === '1' || (!P.started && [...Q.keys()].length === 0) || (releasedPage() && !Q.has('step'));      /* RELEASE: the published Tool and Example always start at the Intro */      // the bare address of a new visitor; any address that names a state (tests, shared links) opens that state
    this.msg = null; this.dialog = false; this.grading = 'existing'; this.assembling = null; this._key = null; this.confirmNew = null;
    // a new project chosen on the page before this one: it starts as soon as the workspace is there
    try { this._auto = sessionStorage.getItem('gp.intro.start'); sessionStorage.removeItem('gp.intro.start'); } catch { this._auto = null; } if (this._auto && !P.started) this.open = true;
    // the address may ask the same of this page: "Start empty on this site" under an example leads here from another site's page.
    // The mark is taken out of the address at once, so a reload or a shared link does not ask again.
    if (Q.get('start') === 'import' && !spaceOf(Q)) { this._askImport = true; this.open = true; try { const u = new URL(location.href); u.searchParams.delete('start'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch { /* the address stays as it is */ } }
    if (Q.get('start') === 'site') { this._ask = true; this.open = true; try { const u = new URL(location.href); u.searchParams.delete('start'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch { /* the address stays as it is */ } }
    this.examples = Q.get('examples') === '1';      // the examples of the build shown in place of the three ways in
    this.el = ui.h('section', { id: 'intro', 'aria-label': 'Intro', hidden: true }); this.dlg = ui.h('div', { id: 'siteinput', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Import / input', hidden: true }); this.chip = ui.h('div', { id: 'assemble', role: 'status', hidden: true });
    ui.app.append(this.el, this.dlg, this.chip);
  }
  get P() { return this.ui.project; }
  show() { if (this.open) return; this.open = true; this.ui.applyAll(); }
  hide() { if (!this.open) return; this.open = false; this.ui.applyAll(); }
  api() { return { isOpen: () => this.open, show: () => this.show(), hide: () => this.hide(), start: (entry) => this.start(entry), interpret: () => this.interpret(), siteInput: () => this.siteInput(), state: () => ({ open: this.open, entry: this.P.d.entry, text: this.P.d.intro.text, kept: this.P.d.intro.kept, attachments: this.P.d.attachments.map((a) => ({ name: a.name, kind: a.kind, staged: !!a.staged })) }) }; }

  // ---- what the buttons do
  interpret() {
    const P = this.P, text = (P.d.intro.text || '').trim(), n = P.d.attachments.filter((a) => a.kind !== 'plant-photo').length;
    if (!text && !n) { this.msg = { kind: 'warn', text: 'Write a sentence or attach a file first.' }; this.render(true); return; }
    P.d.intro.kept = text || null; P.note('intro', text ? `Goal: ${text.slice(0, 140)}` : `${n} file${n === 1 ? '' : 's'} attached`);
    this.msg = { kind: 'ok', text: `Saved as the project brief${n ? `, with ${n} file${n === 1 ? '' : 's'}` : ''}. It travels with the project. Choose a way to start below.` }; this.render(true);
  }
  start(entry) {
    const P = this.P, ui = this.ui;
    if (entry === 'choose' || entry === 'create') { this.confirmNew = null; this.msg = { kind: 'warn', text: 'Choosing a site by its place is not available in this build yet: it needs published ground, building and tree data for that place, and none is made up. Import a site builds a site from your own layered drawing; Open an example opens a site that is ready.' }; this.render(true); return; }
    if (entry === 'import' && spaceOf(ui.Q)) { location.href = homeHref() + '?start=import'; return; }
    if (entry === 'import') { if (P.started) { this.confirmNew = 'import'; this.msg = null; this.render(true); return; } this.confirmNew = null; this.siteInput(); return; }
    // a project is already saved here: opening the demo again would be a second project, so that is asked, never done silently
    // RELEASE · in the UBC Main Mall Example, Main Mall IS the finished design: it opens at 05 Design Review, nothing is replaced
    if (entry === 'demo' && seedOf(ui.Q) && P.started) { this.confirmNew = null; this.msg = null; ui.setStage(seedOf(ui.Q).open); return; }
    if (P.started) { this.confirmNew = entry; this.msg = null; this.render(true); return; }
    if ((P.d.intro.text || '').trim() && !P.d.intro.kept) P.d.intro.kept = P.d.intro.text.trim();
    P.start('demo', siteOf(ui.Q)); this.open = false; this.examples = false; this.msg = null; ui.siteObj = null; if (ui.S.step !== 'site') ui.setStep('site'); this.assemble();
  }
  continueProject() { this.confirmNew = null; this.msg = null; this.open = false; this.ui.applyAll(); }
  // the saved project is removed and the page starts again on the chosen way in; the words on the page go with the new project
  startNew(entry) { const P = this.P, text = (P.d.intro.text || '').trim(), own = !!(P.d.site && P.d.site.own); P.startNew(); try { sessionStorage.setItem('gp.intro.start', entry); if (text) sessionStorage.setItem('gp.intro.text', text); } catch { /* without session storage the fresh Intro opens and the way in is chosen again */ }
    // a site the designer imported goes with the project that stood on it; the page then opens on the site of the build again
    const go = () => location.replace(location.pathname); if (own) dropOwnSite().then(go, go); else go(); }
  // imported inputs: the files are kept, the workspace opens on the demo model, and both facts are said
  startImport() { const P = this.P; if ((P.d.intro.text || '').trim() && !P.d.intro.kept) P.d.intro.kept = P.d.intro.text.trim(); P.start('import'); this.dialog = false; this.open = false; this.msg = null; if (this.ui.S.step !== 'site') this.ui.setStep('site'); else this.ui.applyAll(); this.ui.hint('Your files are kept as references and the workspace shows the site that is open. To work on a site of your own, bring a layered drawing under Import a site.', 'info'); }
  // the model comes together once, layer by layer: a short moment, not a sequence of steps to click through
  assemble() {
    const ui = this.ui, S = ui.S, still = ui.Q.get('motion') === '0' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (still) { ui.applyAll(); return; }
    const want = { ...S.base }; for (const [k] of ASSEMBLY) S.base[k] = false; let i = 0; clearInterval(this._t);
    const step = () => { if (i >= ASSEMBLY.length) { clearInterval(this._t); this.assembling = null; S.base = { ...S.base, ...want }; ui.applyAll(); return; } const [k, label] = ASSEMBLY[i++]; S.base[k] = want[k]; this.assembling = label; ui.applyAll(); };
    step(); this._t = setInterval(step, 260);
  }
  siteInput() { this.dialog = true; this.render(true); const b = this.dlg.querySelector('button, input'); if (b) b.focus(); }
  closeInput() { this.dialog = false; this.render(true); }
  attach(files, kind, slot) { for (const f of files) { const a = this.P.attach(f, kind); if (slot) a.slot = slot; if (slot === 'terrain') a.grading = this.grading; if (a.staged) a.note = 'staged: kept as a reference, not read by this build'; } this.P.save(); this.msg = null; this.render(true); }

  // ---- drawing
  thumb(a) {
    const h = this.ui.h, url = this.P.urlOf(a.id) || a.url || null, image = /^image\//.test(a.mime || '');
    return h('figure', { class: 'att' + (url ? '' : ' nofile'), 'data-attachment': a.kind, title: a.name },
      url ? h('img', { src: url, alt: a.name, loading: 'lazy', onerror: (e) => { const f = e.target.closest('figure'); e.target.remove(); f.classList.add('nofile'); f.prepend(h('span', { class: 'ph' }, 'image not available')); } }) : h('span', { class: 'ph' }, image ? 'This picture was not kept by the browser. Attach it again.' : (a.name.split('.').pop() || 'file').toUpperCase()),
      h('figcaption', {}, h('b', {}, a.name), h('small', {}, KINDS[a.kind] + (a.staged ? ' · staged' : '') + (a.grading ? ` · ${a.grading} grading` : '') + (image && a.kept === false && url ? ' · this session only' : '')), a.credit ? h('small', {}, h('a', { href: a.creditUrl, target: '_blank', rel: 'noopener' }, a.credit)) : null),
      h('button', { class: 'x', 'aria-label': 'Remove ' + a.name, 'data-detach': a.id, onclick: () => { this.P.detach(a.id); this.render(true); } }, '×'));
  }
  pick(label, kind, accept, slot = null, attr = 'data-attach', title = null) { const h = this.ui.h; return h('label', { class: 'btn file', [attr]: slot || kind, ...(title ? { title } : {}) }, label, h('input', { type: 'file', accept, multiple: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) this.attach(fs, kind, slot); } })); }
  render(force = false) {
    const ui = this.ui, h = ui.h, P = this.P, d = P.d;
    if (this._auto) { const e = this._auto; this._auto = null; try { const t = sessionStorage.getItem('gp.intro.text'); sessionStorage.removeItem('gp.intro.text'); if (t) d.intro.text = t; } catch { /* nothing carried */ } if (!P.started && e === 'demo') { setTimeout(() => this.start('demo'), 0); return; } if (!P.started && e === 'import') setTimeout(() => this.siteInput(), 0); }
    if (this._ask) { this._ask = false; setTimeout(() => this.start('demo'), 0); }
    if (this._askImport) { this._askImport = false; setTimeout(() => this.start('import'), 0); }
    this.chip.hidden = !this.assembling; if (this.assembling) this.chip.textContent = `Assembling the site model · ${this.assembling}`;
    this.renderDialog();
    const key = JSON.stringify([this.open, d.entry, d.intro.kept, d.attachments, this.msg, P.urls.size, this.confirmNew, this.examples]); if (!force && key === this._key) return; this._key = key;
    this.el.hidden = !this.open; ui.app.dataset.intro = this.open ? '1' : '0'; if (!this.open) { this.el.replaceChildren(); return; }
    // THE CONFIRMED PAGE: one centred column. A title, the composer with its three attachments and Interpret, then the three
    // ways in as rows. Nothing else stands here by default; what a way in cannot do is said when it is chosen.
    const started = P.started; let live = false; try { live = !!ui.provider.describe().live; } catch { live = false; }
    const ta = h('textarea', { id: 'introText', rows: 3, 'aria-label': 'Describe the landscape you want to design', placeholder: 'Describe the landscape you want to design…', oninput: (e) => { d.intro.text = e.target.value; P.save(); } }, d.intro.text || '');
    const atts = d.attachments.filter((a) => a.kind !== 'demo-photo' && a.kind !== 'plant-photo');
    // FINAL IMPLEMENTATION (v2 shell, U01 / N01): the brief comes first, in the upper part of the page, with its three
    // attachments and one send action. Under it the three ways into a site, equal and side by side. Going on with a saved project
    // and the Composition Example are secondary links under the cards. A way that would replace the saved project is asked first.
    const hasBrief = !!(d.intro.text || '').trim() || atts.length > 0 || !!d.intro.kept;
    // A STARTING BRIEF OF THE SITE (brief.js): offered while the page holds no words. A hypothetical one is named so on the button,
    // in the text itself and in the note under it; taking it only fills the composer, which is edited and saved like any brief.
    if (this._brief === undefined) { this._brief = null; loadBrief(siteOf(ui.Q)).then((B) => { this._brief = B; ui.siteBrief = B; if (B) this.render(true); }); }
    const SB = this._brief, offer = SB && !hasBrief ? h('p', { class: 'msg context', 'data-intro-sitebrief': SB.hypothetical ? 'hypothetical' : 'brief' }, SB.hypothetical ? 'No client was asked for this site. ' : '', h('button', { class: 'link', type: 'button', 'data-intro-usebrief': '', title: SB.disclosure || '', onclick: () => { d.intro.text = SB.text; d.intro.briefFrom = { siteId: SB.siteId, hypothetical: !!SB.hypothetical, label: SB.label || 'Brief' }; P.save(); this.msg = { kind: 'ok', text: `${SB.label || 'Brief'} placed in the box${SB.hypothetical ? ': it was written for this study and is not a client\'s words' : ''}. Edit it, then open the site; its conditions can be applied in Spatial Planning as assumptions.` }; this.render(true); } }, SB.hypothetical ? 'Start from a hypothetical brief' : 'Start from the site brief')) : null;
    const clear = () => { for (const a of d.attachments.filter((x) => x.kind !== 'demo-photo' && x.kind !== 'plant-photo')) P.detach(a.id); d.intro.text = ''; d.intro.kept = null; this.msg = null; P.touch('intro'); this.render(true); };
    const composer = h('div', { class: 'composer' }, ta,
      atts.length ? h('div', { class: 'atts', 'data-attachments': '' }, atts.map((a) => this.thumb(a))) : null,
      h('div', { class: 'row' }, this.pick('+ Site photo', 'site-photo', 'image/*'), this.pick('+ Reference', 'reference', 'image/*'), this.pick('+ Drawing', 'drawing', '.dwg,.dxf,.3dm,.vwx,.skp,.ifc,.pdf,.geojson,.json'), h('span', { class: 'sp' }),
        live ? null : h('span', { class: 'aioff', 'data-ai-state': 'offline', title: 'No model is connected. The brief is kept with the project, not interpreted. Nothing is sent anywhere.' }, 'AI offline'),   // GATE B · F09: said at the send arrow, not in the header
        hasBrief ? h('button', { class: 'link', type: 'button', 'data-intro-clear': '', title: 'Removes the words and the files attached here; a saved design is not touched', onclick: clear }, 'Clear') : null,
        h('button', { class: 'btn send', type: 'button', 'data-interpret': '', 'aria-label': live ? 'Interpret the brief' : 'Save the brief', title: live ? 'Reads your words and files into the project brief' : 'Keeps your words and files as the project brief. Optional: a site can be opened without it.', onclick: () => this.interpret() }, '↑')));
    const note = this.msg ? h('p', { class: 'msg ' + this.msg.kind, 'data-intro-msg': this.msg.kind, role: 'status' }, this.msg.text) : d.intro.kept ? h('p', { class: 'msg context', 'data-intro-context': '' }, 'Project brief: ' + d.intro.kept, ' ', h('button', { class: 'link', onclick: () => { d.intro.kept = null; P.touch('intro'); this.render(true); } }, 'Edit')) : null;
    const ex = !!seedOf(ui.Q);      // an example space (seed.js): its own picture opens the finished design; no "continue" link
    const card = (id, icon, title, attrs = {}, onclick = () => this.start(id)) => h('button', { class: 'way', type: 'button', 'data-start-card': id, ...attrs, onclick }, h('span', { class: 'icon', 'aria-hidden': 'true' }, icon), h('h2', {}, title), started && id === 'import' ? h('small', { class: 'newp' }, 'New project') : null);
    const here = siteOf(ui.Q);
    const stackNote = offer ? h('div', { class: 'stacknotes' }, offer) : null;
    // THE THREE WAYS IN. The first two bring a site of the designer's own; the third opens the examples of the build.
    const ways = h('div', { class: 'ways', 'data-intro-entries': '', 'data-ways': '3' }, card('import', '⇧', 'Import a site', { 'data-start': 'import' }), card('choose', '⊕', 'Choose a site', { 'data-start': 'choose' }),
      card('examples', '◎', 'Open an example', { 'data-intro-examples-open': '' }, () => { this.examples = true; this.msg = null; this.confirmNew = null; this.render(true); }));
    // THE EXAMPLES OF THE BUILD (sites.js `example`): one picture per finished design. A picture opens the design in its own
    // example space, on its own page, so nothing the visitor started on that site is read or replaced. In an example space the
    // picture of that example opens its 05 Design Review. Under each, the quiet way to an empty project on the same site: here
    // when this page is that site's project, else that site's page asked to start at once (siteHref).
    const tile = (s) => { const E = s.example, mine = s.id === here.id, inside = ex && mine;
      const body = [h('span', { class: 'pic' }, h('img', { src: E.image, alt: E.alt || '', width: 1200, height: 750, decoding: 'async' })), h('h2', {}, E.name), h('small', { class: 'newp' }, inside ? 'The finished design' : E.line)];
      const open = inside ? h('button', { class: 'extile', type: 'button', 'data-start': 'demo', 'data-start-card': 'demo', 'data-example-design': '', onclick: () => this.start('demo') }, ...body)
        : h('a', { class: 'extile', href: exampleHref(s), 'data-start-card': 'example', 'data-example-open': s.id, title: `The finished ${E.name} design, open to explore and edit. It keeps its own project in this browser and never changes yours.` }, ...body);
      const empty = mine && !ex ? h('button', { class: 'link', type: 'button', 'data-start': 'demo', 'data-site-start': s.id, title: `An empty project on ${s.name}: the site as it is, nothing planted`, onclick: () => this.start('demo') }, 'Start empty on this site')
        : h('a', { class: 'link', href: siteHref(s, 'site'), 'data-site-open': s.id, 'data-site-start': s.id, title: `An empty project on ${s.name}, kept apart from this one in this browser` }, 'Start empty on this site');
      return h('div', { class: 'excard', 'data-example': s.id }, open, empty); };
    const withExample = Object.values(SITES).filter((s) => s.example);
    const shown = h('div', { class: 'examples', 'data-intro-examples': String(withExample.length) }, h('div', { class: 'exhead' }, h('h2', {}, 'Examples'), h('button', { class: 'link', type: 'button', 'data-intro-examples-back': '', onclick: () => { this.examples = false; this.confirmNew = null; this.render(true); } }, '← Import or choose a site')),
      h('div', { class: 'exgrid' }, withExample.map(tile)));
    const stack = this.examples ? shown : ways;
    const links = h('div', { class: 'links' },
      started && !ex ? h('button', { class: 'link go', type: 'button', 'data-intro-continue': '', 'data-intro-resume': '', title: [d.name || siteOf(ui.Q).line, P.contextLine()].filter(Boolean).join(' · '), onclick: () => this.continueProject() }, 'Continue saved project →') : h('span'),
      // the introduction (what the project is and how it works). The examples are the third way in above.
      h('span', { class: 'right' }, h('a', { class: 'link go about', href: new URL('about/', document.baseURI).pathname, 'data-intro-about': '', title: 'What Planting Intelligence is, how it works and why it was made' }, 'About this project →')));
    // a way in while a project is saved: said plainly what each choice does; Import may also add to the saved project
    const imp = this.confirmNew === 'import';
    const ask = this.confirmNew ? h('div', { class: 'msg warn confirm', 'data-intro-confirm': this.confirmNew, role: 'alertdialog', 'aria-label': imp ? 'Import a site' : 'Start a new project' }, h('p', {}, imp ? 'A project is saved in this browser. Add files to it (terrain for its site, references), or start a new project to bring a site of your own: a new project removes its beds, condition records, mixes and placements here (your own plant knowledge is not removed; it stays with the site it was entered on).' : 'A project is saved in this browser. A new project removes its beds, condition records, mixes and placements here. Your own plant knowledge is kept. Export the design file first (Project menu) if you need it again.'),
      h('div', { class: 'row' }, imp ? h('button', { class: 'btn', 'data-intro-confirm-add': '', onclick: () => { this.confirmNew = null; this.siteInput(); } }, 'Add files to the saved project') : h('button', { class: 'btn', 'data-intro-confirm-continue': '', onclick: () => this.continueProject() }, 'Continue the saved project'), h('button', { class: 'btn', 'data-intro-confirm-new': '', onclick: () => this.startNew(this.confirmNew) }, 'Start a new project'), h('button', { class: 'link', 'data-intro-confirm-cancel': '', onclick: () => { this.confirmNew = null; this.render(true); } }, 'Cancel'))) : null;
    this.el.replaceChildren(topBar(ui, 'intro'), h('main', {}, h('div', { class: 'introbox' }, h('h1', {}, 'What are you working on?'), composer, note, stackNote, stack, ask, links)));
  }
  renderDialog() {
    const ui = this.ui, h = ui.h, P = this.P, el = this.dlg; el.hidden = !this.dialog; if (!this.dialog) { el.replaceChildren(); return; }
    const of = (slot) => P.d.attachments.filter((a) => a.slot === slot);
    const box = h('div', { class: 'sheet' }, h('header', {}, h('h2', {}, 'Import / input'), h('button', { class: 'x', 'aria-label': 'Close', 'data-input-close': '', onclick: () => this.closeInput() }, '×')),
      // GATE B · F10: the terrain path (layers → units and coordinates → check → assemble) is the page; the files kept beside the
      // model (other drawings, references) are one quieter group under it, open when it holds a file; what each does is said on its button
      ...(() => { const slot = ([id, title, what, accept, does]) => h('section', { class: 'slot', 'data-slot': id }, h('h3', {}, title, h('small', {}, what)),
          id === 'terrain' ? (this.desk || (this.desk = new AssemblyDesk(ui, () => this.render(true)))).render(h) : h('div', { class: 'row' }, this.pick('Choose files', id === 'reference' ? 'reference' : 'drawing', accept, id, 'data-input-slot', does)),
          of(id).length ? h('ul', { class: 'files' }, of(id).map((a) => h('li', {}, h('b', {}, a.name), h('span', { class: 'st ' + (a.staged ? 'estimated' : 'source') }, a.staged ? 'staged' : 'reference'), a.grading ? h('span', { class: 'st' }, a.grading) : null, h('button', { class: 'x', 'aria-label': 'Remove ' + a.name, onclick: () => { P.detach(a.id); this.render(true); } }, '×')))) : null);
        const rest = SLOTS.filter((x) => x[0] !== 'terrain'), held = rest.some((x) => of(x[0]).length);
        return [h('div', { class: 'slots' }, slot(SLOTS[0])), h('details', { class: 'slots others', 'data-input-others': '', open: held ? '' : null }, h('summary', {}, 'Other drawings and references', h('small', {}, ' · kept with the project, not read into the model')), ...rest.map(slot))]; })(),
      h('footer', {}, h('small', {}, 'Files stay in this browser: a site is built here, nothing is uploaded. Conditions and bed outlines are imported in 02.'), h('span', { class: 'sp' }), h('button', { class: 'btn', 'data-input-done': '', onclick: () => this.closeInput() }, P.started ? 'Close' : 'Cancel')));
    el.replaceChildren(h('div', { class: 'scrim', onclick: () => this.closeInput() }), box);
  }
}
