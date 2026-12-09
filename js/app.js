(function () {
  'use strict';
  const API = window.API, CATS = window.CATS, QDATA = window.QDATA, IDEAS = window.IDEAS;
  const QLIST = window.QLIST || [];
  const PAIR = {}; (window.PAIRS || []).forEach((p) => { PAIR[p[0]] = p[1]; PAIR[p[1]] = p[0]; });
  const SOFT_START = 10; // les premières questions ne sont jamais intimes
  const CAT_KEYS = ['so', 'ma', 'co', 'en', 'i1', 'i2', 'i3', 'i4'];
  const DEFAULT_CFG = { home: 'E', since: '2', kids: [] };
  const CFG_LABELS = { home: { E: 'Vous vivez ensemble', S: 'Vous vivez chacun chez soi', D: 'Vous vivez à distance' },
    since: { 1: 'Ensemble depuis moins de 2 ans', 2: 'Ensemble depuis 2 à 7 ans', 3: 'Ensemble depuis plus de 7 ans' },
    kids: { b: '0 à 2 ans', p: '3 à 5 ans', e: '6 à 11 ans', a: '12 à 17 ans' } };
  const STYLE = window.CAT_STYLE || {};
  const BIO_KEY = 'duo.bio';
  let tonight = null;     // match tiré au sort pour « Ce soir »
  let story = null;       // histoire guidée en cours : { s, i, recv, playing, left, tick, token, lock }
  let storyRecv = 1;      // qui reçoit : 0 = moi, 1 = ma moitié
  let openMatch = null;   // match déplié dans la liste
  let openThread = null;  // discussion ouverte
  let recent = new Set();  // discussions avec du nouveau depuis l'ouverture de la page des matchs
  let lastBanner = 0;      // dernière annonce de match (pour ne pas en afficher à chaque réponse)
  const de = (n) => (/^[aeiouyhàâéèêëîïôöùûü]/i.test(n) ? "d'" : 'de ') + n;
  let confirmDel = false;

  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LABELS = { 1: 'Non', 2: 'Plutôt non', 3: 'Curieux·se', 4: 'Oui', 5: "J'adore" };
  const UNLOCK = 20; // réponses nécessaires pour ouvrir le niveau suivant (mode progressif)
  const PIN_KEY = 'duo.pin';
  const DEFAULT_WELCOME =
    "Mon amour,\n\n" +
    "J'ai préparé ce petit espace rien que pour nous deux.\n\n" +
    "L'idée est simple : j'aimerais qu'on se découvre encore un peu plus. Dans les petites choses du quotidien, nos envies de sorties, nos projets, et aussi dans notre intimité. Il y a parfois des choses qu'on n'ose pas dire, ou qu'on ne pense tout simplement pas à se demander.\n\n" +
    "Ici, il n'y a rien à réussir et aucune bonne réponse. Tu réponds de ton côté, je réponds du mien, et on ne voit que ce qui nous fait envie à tous les deux. Ce qui ne te dit rien reste à toi : je ne le saurai jamais, et c'est très bien comme ça.\n\n" +
    "Prends ton temps, réponds quand tu en as envie, passe ce qui ne t'inspire pas. Ce n'est ni un test ni une liste de demandes : juste une façon de plus de prendre soin de nous.\n\n" +
    "Je t'aime.";

  let session = API.session();
  let state = null;       // données renvoyées par le serveur
  let questions = [];     // questions intégrées + questions du couple
  let qmap = {};
  let view = 'deck';
  let current = null;     // question affichée
  let seqQ = [], seqI = []; // ordre commun aux deux partenaires
  const COOL = 3; // questions du quotidien après un « Non » intime
  let invite = null;
  let pin = null;         // { mode, buf, first }
  let editing = null;     // id de la réponse en cours de modification
  let confirmOut = false;
  let deferredInstall = null; // invite d'installation fournie par le navigateur (Android, ordinateur)
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });
  window.addEventListener('appinstalled', () => { deferredInstall = null; toast('Appli installée'); });

  /* ---------- utilitaires ---------- */
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  const api = () => API.for(session);
  const prefsKey = () => 'duo.prefs.' + (session.mode === 'local' ? 'l' + session.token : 'r');
  const prefs = () => Object.assign({ later: [], seen: [] }, API.readJSON(prefsKey(), {}));
  const setPrefs = (patch) => API.writeJSON(prefsKey(), Object.assign(prefs(), patch));
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const inviteLink = () => location.origin + location.pathname + '?c=' + state.code;
  const fmtCode = (c) => (c && c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c);

  async function sha(text) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('duo:' + text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return 'h' + hash('duo:' + text);
  }

  // Une question est-elle adaptée à la situation du couple ?
  function fits(q, cfg) {
    const c = cfg || DEFAULT_CFG; const k = c.kids || []; const cond = q.cond || [];
    for (const o of cond) {
      if (o === 'hE' && c.home !== 'E') return false;
      if (o === 'hX' && c.home === 'E') return false;
      if (o === 'hD' && c.home !== 'D') return false;
      if (o === 'a1' && c.since !== '1') return false;
      if (o === 'a3' && c.since !== '3') return false;
      if (o === 'k0' && k.length) return false;
      if (o === 'k+' && !k.length) return false;
      if (o === 'ks' && (k.includes('b') || k.includes('p'))) return false;
    }
    const bands = cond.filter((o) => /^k[bpea]$/.test(o));
    return !bands.length || bands.some((b) => k.includes(b[1]));
  }
  function buildQuestions() {
    qmap = {};
    const all = QLIST.map((q) => Object.assign({ kind: CATS[q.cat].kind, level: CATS[q.cat].level }, q));
    all.forEach((q) => { qmap[q.id] = q; });
    // Questions adaptées à votre situation, plus celles auxquelles tu as déjà répondu.
    questions = all.filter((q) => fits(q, state.config) || state.answers[q.id] != null);
    // Une question personnelle ressemble à n'importe quelle autre : seul(e) son auteur(e) la reconnaît.
    (state.custom || []).forEach((c) => { const cat = CATS[c.cat] ? c.cat : 'so';
      const q = { id: 'x:' + c.id, cat, type: 'q', text: c.text, detail: '', custom: true, kind: CATS[cat].kind, level: CATS[cat].level, mine: !!c.mine };
      questions.push(q); qmap[q.id] = q; });
    buildOrder();
  }

  // Ordre des questions : le même pour les deux partenaires, car il ne dépend que du code du couple.
  // Deux files (quotidien, intime) ; les propositions miroir donner / recevoir se suivent.
  function buildOrder() {
    // Hachage bien mélangé : sans cela, les questions d'un même thème sortaient à la suite.
    const rank = (id) => { let h = 2166136261; const str = state.code + ':' + id;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return h >>> 0; };
    const byRank = (a, b) => rank(a.id) - rank(b.id) || (a.id < b.id ? -1 : 1);
    const custom = questions.filter((q) => q.id.startsWith('x:'));   // questions personnelles : en tête, par ordre d'ajout
    const builtin = questions.filter((q) => !q.id.startsWith('x:') && fits(q, state.config));
    seqQ = custom.filter((q) => q.kind === 'q').concat(builtin.filter((q) => q.kind === 'q').sort(byRank));
    const first = {}; (window.PAIRS || []).forEach((p) => { first[p[0]] = p[1]; });
    const second = new Set(Object.values(first));
    let pool = builtin.filter((q) => q.kind === 'i' && !second.has(q.id)).sort(byRank);
    // Début de la file intime : une question tendre, puis une pratique à découvrir, et ainsi de suite,
    // pour que ces pratiques arrivent diluées dans les cinquante premières questions.
    // Ordre : yeux bandés, caresses avec des objets, plaisir avec la bouche, facesitting,
    // une autre femme, un autre homme, jouet porté à la taille.
    const FEATURED = ['i204', 'i206', 'i301', 'i401', 'i407', 'i406', 'i403'];
    const feat = FEATURED.map((id) => pool.find((q) => q.id === id)).filter(Boolean);
    pool = pool.filter((q) => !FEATURED.includes(q.id));
    const units = [];
    const take = (n, max) => { for (let k = 0; k < pool.length && n > 0;) { if (pool[k].level <= max) { units.push(pool.splice(k, 1)[0]); n--; } else k++; } };
    feat.forEach((f, n) => { if (n < feat.length - 1) take(1, 1); units.push(f); });
    // Ensuite, montée en douceur, puis tout le reste.
    take(4, 2); take(6, 3); pool.forEach((q) => units.push(q));
    seqI = custom.filter((q) => q.kind === 'i');
    units.forEach((q) => { seqI.push(q); if (first[q.id] && qmap[first[q.id]]) seqI.push(qmap[first[q.id]]); });
  }

  async function refresh() {
    state = await api().getState(session);
    state.notes = state.notes || {};
    buildQuestions();
  }

  const answeredIn = (cat) => questions.filter((q) => q.cat === cat && state.answers[q.id] != null).length;
  function unlockedLevel() {
    return 4; // un seul mode : toutes les questions sont ouvertes dès le départ
    let lvl = 1;
    while (lvl < 4 && answeredIn('i' + lvl) >= UNLOCK) lvl++;
    return lvl;
  }

  function pick() {
    const p = prefs(); const later = new Set(p.later);
    const open = (q) => q && state.answers[q.id] == null;
    const next = (seq, withLater) => seq.find((q) => open(q) && (withLater || !later.has(q.id))) || null;
    const give = (q, fromLater) => (q ? Object.assign({ fromLater: !!fromLater }, q) : null);
    let nq = next(seqQ), ni = next(seqI);
    if (!nq && !ni) return give(next(seqQ, true) || next(seqI, true), true); // il ne reste que les questions mises de côté
    const soft = Object.keys(state.answers).length < SOFT_START;
    // 1. Le miroir (donner / recevoir) de la question précédente arrive juste après elle.
    const mirror = p.lastId && qmap[PAIR[p.lastId]];
    if (open(mirror) && !later.has(mirror.id) && (!soft || mirror.kind === 'q')) return give(mirror);
    // 2. Démarrage en douceur : rien d'intime avant quelques questions du quotidien.
    if (soft && nq) return give(nq);
    // 3. Après un « Non » ou « Plutôt non » intime : quelques questions du quotidien avant de reprendre.
    if (p.cool > 0 && nq) return give(nq);
    // 4. Sinon, on alterne quotidien et intime : la proportion reste 50/50.
    const want = p.lastKind === 'q' ? 'i' : 'q';
    return give(want === 'i' ? (ni || nq) : (nq || ni));
  }
  // Mémorise où on en est après une réponse donnée sur la page des questions.
  function track(q, v) {
    const p = prefs(); let cool = p.cool || 0;
    if (q.kind === 'i' && q.type !== 'c' && v != null && v <= 2) cool = COOL;
    else if (q.kind === 'i' && PAIR[q.id] && p.lastId === PAIR[q.id]) cool = Math.max(cool, 2); // deux intimes d'affilée : deux du quotidien ensuite
    else if (q.kind === 'q' && cool > 0) cool--;
    setPrefs({ lastId: q.id, lastKind: q.kind, cool });
  }
  // Annonce les matchs apparus depuis la dernière fois, y compris ceux déclenchés par l'autre.
  function announceNew() {
    const p = prefs(); const keys = state.matches.map((m) => m.key || m.q);
    if (!p.announced) { setPrefs({ announced: keys }); return; }
    const known = new Set(p.announced); const fresh = state.matches.filter((m) => !known.has(m.key || m.q) && qmap[m.q]);
    if (!fresh.length) return;
    setPrefs({ announced: keys });
    // Au plus une annonce par minute : au-delà, la pastille de l'onglet Matchs suffit.
    if (!document.querySelector('.overlay') && Date.now() - lastBanner > 60000) { lastBanner = Date.now(); celebrate(fresh[0].q, fresh.length); }
    return fresh;
  }
  // Bandeau quand un message de l'autre arrive.
  function announceMessages() {
    const total = unreadTotal(); const last = prefs().lastUnread || 0;
    setPrefs({ lastUnread: total });
    if (total <= last || document.querySelector('.overlay')) return;
    const m = state.matches.find((x) => unreadOf(x) && qmap[x.q]); if (!m) return;
    if (view === 'matches' && openThread === m.key) return; // la discussion est déjà sous les yeux
    banner(`Nouveau message ${de(state.partner.name)}`, qmap[m.q].text, () => { recent.add(m.key); openThread = m.key; openMatch = m.key; view = 'matches'; render(); });
  }
  async function sync() {
    if (document.hidden || !session || !state || pin || !state.me || story) return;
    try {
      const cfgBefore = JSON.stringify(state.config);
      await refresh(); announceNew(); announceMessages();
      if (state.config && JSON.stringify(state.config) !== cfgBefore) {
        current = null; if (view === 'deck') render();
        if (state.config.by && state.config.by !== state.me.name) banner(`${state.config.by} a mis à jour votre situation`, 'Les questions s\'adaptent.', () => { view = 'settings'; render(); });
      }
      if (view === 'matches' || view === 'progress') {
        // On garde le message en cours de saisie et la position dans la page.
        const box = document.querySelector('.msgform input[name=body]'); const typed = box ? box.value : ''; const focused = box && document.activeElement === box;
        const y = window.scrollY; render(); window.scrollTo(0, y);
        const again = document.querySelector('.msgform input[name=body]'); if (again && typed) { again.value = typed; if (focused) again.focus(); }
      }
      else { const t = document.querySelector('.tabs'); if (t) t.outerHTML = shellTabs(); }
    } catch (e) {}
  }

  // Messages de l'autre pas encore lus, par discussion.
  const theirMsgs = (m) => (m.msgs || []).filter((x) => !x.mine).length;
  const unreadOf = (m) => Math.max(0, theirMsgs(m) - ((prefs().read || {})[m.key] || 0));
  const unreadTotal = () => state.matches.reduce((n, m) => n + unreadOf(m), 0);
  function markRead(key) { const m = state.matches.find((x) => x.key === key); if (!m) return; if (unreadOf(m)) recent.add(key); const r = prefs().read || {}; r[key] = theirMsgs(m); setPrefs({ read: r, lastUnread: unreadTotal() }); }
  const unseenCount = () => { const seen = new Set(prefs().seen); return state.matches.filter((m) => !seen.has(m.q)).length + unreadTotal(); };
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';

  // Libellé d'une réponse (niveau d'envie, ou option choisie pour un choix).
  const labelOf = (q, v) => (q && q.type === 'c' ? (v === 1 ? q.a : v === 2 ? q.b : 'Ça dépend') : LABELS[v]);
  const isChoice = (id) => !!(qmap[id] && qmap[id].type === 'c');
  const cfgOf = () => state.config || DEFAULT_CFG;
  function configSummary(c) {
    c = c || DEFAULT_CFG; const kids = (c.kids || []);
    return [CFG_LABELS.home[c.home], CFG_LABELS.since[c.since],
      kids.length ? 'Enfants à la maison : ' + ['b', 'p', 'e', 'a'].filter((k) => kids.includes(k)).map((k) => CFG_LABELS.kids[k]).join(', ') : "Pas d'enfant à la maison"];
  }
  // Champs du configurateur : logement, ancienneté, âges des enfants.
  function configFields(cfg) {
    const c = cfg || DEFAULT_CFG;
    const radio = (name, val, label) => `<label class="opt"><input type="radio" name="${name}" value="${val}" ${c[name] === val ? 'checked' : ''}><span>${label}</span></label>`;
    const check = (val) => `<label class="opt"><input type="checkbox" name="kids" value="${val}" ${(c.kids || []).includes(val) ? 'checked' : ''}><span>${CFG_LABELS.kids[val]}</span></label>`;
    return `<fieldset class="cfg"><legend>Vous vivez…</legend><div class="opts">${radio('home', 'E', 'Ensemble')}${radio('home', 'S', 'Chacun chez soi')}${radio('home', 'D', 'À distance')}</div></fieldset>
      <fieldset class="cfg"><legend>Ensemble depuis…</legend><div class="opts">${radio('since', '1', 'Moins de 2 ans')}${radio('since', '2', '2 à 7 ans')}${radio('since', '3', 'Plus de 7 ans')}</div></fieldset>
      <fieldset class="cfg"><legend>Enfants à la maison</legend><div class="opts">${['b', 'p', 'e', 'a'].map(check).join('')}</div>
        <p class="small muted" style="margin:8px 0 0">Coche chaque tranche d'âge concernée. Ne coche rien s'il n'y a pas d'enfant à la maison.</p></fieldset>`;
  }
  const readConfig = (f) => ({ home: (f.querySelector('[name=home]:checked') || {}).value || 'E', since: (f.querySelector('[name=since]:checked') || {}).value || '2',
    kids: Array.from(f.querySelectorAll('[name=kids]:checked')).map((x) => x.value) });
  const sameConfig = (a, b) => !!a && !!b && a.home === b.home && a.since === b.since && (a.kids || []).slice().sort().join() === (b.kids || []).slice().sort().join();
  const noteBox = (value, open) => `<details class="notebox" ${open ? 'open' : ''}><summary>Avant de répondre, glisser un mot (lu seulement en cas de match)</summary>
    <textarea id="note" maxlength="300" placeholder="Ex. : J'y pense depuis longtemps…" aria-label="Mot révélé en cas de match">${esc(value || '')}</textarea></details>`;
  const todayKey = () => new Date().toDateString();
  function addFormHTML() {
    if (!state.can_add) return `<p class="small muted" style="margin-top:8px">Tu as déjà proposé ta question aujourd'hui. Reviens demain pour la suivante.</p>`;
    return `<form class="stack" style="margin-top:12px" data-form="addq">
      <div><label for="qt">Ta proposition du jour</label><input id="qt" name="text" type="text" maxlength="240" placeholder="Ex. : Partir un week-end à la mer" required></div>
      <div><label for="qk">Thème</label><select id="qk" name="cat">${CAT_KEYS.map((k) => `<option value="${k}">${CATS[k].kind === 'i' ? 'Intime · ' : ''}${esc(CATS[k].label)}</option>`).join('')}</select></div>
      <button class="btn ghost" type="submit">Ajouter ma question</button>
      <p class="small muted">Une seule par jour. Ta moitié la verra passer comme n'importe quelle autre question, sans savoir qu'elle vient de toi.</p></form>`;
  }

  /* ---------- briques d'affichage ---------- */
  const st = (cat) => STYLE[cat] || { bg: '#E4EADC', fg: '#4F5E42', card: '#FFFDF9', icon: '' };
  const pictoHTML = (cat) => `<svg class="picto" viewBox="0 0 24 24" aria-hidden="true">${st(cat).icon}</svg>`;
  // Thème en couleur avec son pictogramme ; pour l'intime, le niveau s'affiche en points.
  function tagHTML(q) {
    const c = CATS[q.cat], z = st(q.cat);
    const label = c.kind === 'i'
      ? `Intime <span class="lvl" role="img" aria-label="${esc(c.label)}, niveau ${c.level} sur 4">${[1, 2, 3, 4].map((n) => `<i class="${n <= c.level ? 'on' : ''}"></i>`).join('')}</span>`
      : esc(c.label);
    return `<span class="tag" style="background:${z.bg};color:${z.fg}">${pictoHTML(q.cat)}${label}</span>`;
  }
  const activeMatches = () => state.matches.filter((m) => qmap[m.q] && !m.done_at);
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); } catch (e) { return ''; } };

  function explainBody() {
    return `
      <div>
        <h2>Comment ça marche</h2>
        <ol class="steps">
          <li><b>Chacun répond de son côté.</b> Des propositions défilent : des idées de sorties, de vie à deux, de projets, et d'autres plus intimes. Elles sont mélangées, moitié-moitié.</li>
          <li><b>Tu nuances ton envie.</b> Pas seulement oui ou non, mais cinq réponses possibles.
            <div class="scale-demo"><span class="v1">Non</span><span class="v2">Plutôt non</span><span class="v3">Curieux·se</span><span class="v4">Oui</span><span class="v5">J'adore</span></div></li>
          <li><b>On découvre seulement ce qu'on partage.</b> Quand nous sommes tous les deux au moins curieux, la proposition apparaît dans nos matchs, avec une idée pour passer à l'action. Tu peux aussi y glisser un petit mot : il ne sera lu qu'en cas de match.</li>
        </ol>
      </div>
      <div class="card sage">
        <h3>Ce qui reste secret</h3>
        <p style="margin-top:8px">Si l'un de nous répond « Non » ou « Plutôt non », l'autre ne le saura jamais et ne verra pas non plus ce qu'il avait répondu. Aucune liste de refus, aucun compteur : seuls les matchs existent.</p>
      </div>
      <div class="card">
        <h3>Tu restes libre</h3>
        <p style="margin-top:8px">Tu peux mettre une question de côté, t'arrêter quand tu veux et changer d'avis à tout moment. Un match est une envie partagée, jamais une obligation.</p>
      </div>`;
  }
  function explainHTML(creator, welcome) {
    return `
      <div class="card rose">
        <div class="letter">${esc(welcome || DEFAULT_WELCOME)}</div>
        ${creator ? `<div class="letter-sign">${esc(creator)}</div>` : ''}
      </div>${explainBody()}`;
  }

  const heroHTML = (title, sub) => `
    <div class="hero">
      <div class="rings" aria-hidden="true"><span></span><span></span></div>
      <h1>${title}</h1>
      ${sub ? `<p>${sub}</p>` : ''}
    </div>`;

  const ICONS = {
    deck: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 9h6M9 13h4"/></svg>',
    matches: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z"/></svg>',
    progress: '<svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
    games: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="11" height="15" rx="2.5" transform="rotate(-8 9.5 12.5)"/><rect x="10" y="4" width="11" height="15" rx="2.5" transform="rotate(8 15.5 11.5)"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>'
  };
  function shell(inner) {
    const n = unseenCount();
    const on = (id) => view === id || (id === 'games' && ['cards', 'mycards', 'stories', 'story'].includes(view)) || (id === 'settings' && ['progress', 'answers', 'config', 'explain'].includes(view));
    const tab = (id, label) => `<button data-act="tab" data-v="${id}" class="${on(id) ? 'on' : ''}" ${on(id) ? 'aria-current="page"' : ''}>${ICONS[id]}${label}${id === 'matches' && n ? `<span class="badge">${n}</span>` : ''}</button>`;
    return `
      <header class="topbar"><div class="brand">Entre <i>nous</i>${window.DUO_PROFIL ? ` <span class="tag plain" style="font-family:var(--sans)">profil ${esc(window.DUO_PROFIL)}</span>` : ''}</div>
        ${view === 'deck' ? '' : `<div class="small muted">${esc(state.me.name)}${state.partner ? ' & ' + esc(state.partner.name) : ''}</div>`}</header>
      <main class="page with-tabs">${inner}</main>
      <nav class="tabs" aria-label="Navigation"><div>${tab('deck', 'Questions')}${tab('matches', 'Matchs')}${tab('games', 'Jeux')}${tab('settings', 'Réglages')}</div></nav>`;
  }

  function installHTML(dismissible) {
    if (standalone() || (dismissible && localStorage.getItem('duo.noinstall'))) return '';
    return `<div class="card sage" style="margin-bottom:16px"><h3>Installer l'appli</h3>
      <p class="small" style="margin:6px 0 12px">Une icône sur ton écran d'accueil, en plein écran, comme une vraie appli.</p>
      <button class="btn" data-act="install">Installer sur cet appareil</button>
      ${dismissible ? '<button class="btn quiet" data-act="noinstall">Plus tard</button>' : ''}</div>`;
  }

  function viewInstall() {
    const ios = `<ol class="steps">
        <li>Ouvre cette page dans <b>Safari</b> (pas depuis une autre appli).</li>
        <li>Touche le bouton <b>Partager</b> : le carré avec une flèche vers le haut, en bas de l'écran.</li>
        <li>Fais défiler et choisis <b>« Sur l'écran d'accueil »</b>.</li>
        <li>Touche <b>Ajouter</b>. L'icône « Entre nous » apparaît sur ton téléphone.</li></ol>`;
    const android = `<ol class="steps">
        <li>Ouvre cette page dans <b>Chrome</b>.</li>
        <li>Touche le menu <b>⋮</b> en haut à droite.</li>
        <li>Choisis <b>« Installer l'application »</b> ou <b>« Ajouter à l'écran d'accueil »</b>.</li>
        <li>Confirme. L'icône « Entre nous » apparaît sur ton téléphone.</li></ol>`;
    const remote = session && session.mode === 'remote';
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML("Installer l'appli", 'Trente secondes, sans passer par un magasin d\'applications.')}
      ${isIOS ? `<div><h2>Sur iPhone</h2>${ios}</div>` : `<div><h2>Sur Android</h2>${android}</div><div><h2>Sur iPhone</h2>${ios}</div>`}
      ${remote ? `<div class="card rose"><h3>Avant d'installer sur iPhone</h3>
        <p class="small" style="margin:8px 0 12px">L'appli installée ne reprend pas la session de Safari. Copie ton lien personnel, puis, dans l'appli installée, choisis « J'ai déjà un espace » et colle-le.</p>
        <button class="btn ghost" data-act="mylink">Copier mon lien personnel</button></div>` : ''}
      <button class="btn ghost" data-act="go" data-v="${session ? 'deck' : 'landing'}">Retour</button></main>`;
  }

  function viewRestore() {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML('Retrouver mon espace', 'Colle ici ton lien personnel (Réglages → Copier mon lien personnel).')}
      <form class="stack" data-form="restore">
        <div><label for="k">Ton lien personnel</label><input id="k" name="link" type="text" autocomplete="off" required></div>
        <button class="btn" type="submit">Continuer</button>
        <button class="btn quiet" type="button" data-act="go" data-v="landing">Retour</button>
      </form></main>`;
  }

  /* ---------- écrans hors session ---------- */
  // Page de présentation pour les personnes qui découvrent l'appli.
  function viewLanding() {
    const cfg = API.configured;
    const sample = (cat, type, text, detail, extra) => `<div class="card sample" style="background:${st(cat).card}">
        <div>${tagHTML({ cat })}${type ? ` <span class="tag plain">${type}</span>` : ''}</div>
        <div class="qtext">${text}</div>${detail ? `<div class="qdetail">${detail}</div>` : ''}${extra || ''}</div>`;
    const cta = `<div class="stack">
        ${cfg ? `<button class="btn" data-act="go" data-v="create">Créer notre espace</button>
                 <button class="btn ghost" data-act="go" data-v="join">J'ai reçu un code</button>
                 <button class="btn quiet" data-act="go" data-v="restore">J'ai déjà un espace</button>` : `<p class="small muted center">La synchronisation entre deux téléphones n'est pas encore activée (voir le fichier README).</p>`}
        <button class="btn ${cfg ? 'quiet' : ''}" data-act="go" data-v="createLocal">Essayer à deux sur cet appareil</button></div>`;
    app.innerHTML = `<main class="page stack-lg landing">
      ${heroHTML('Entre <i style="color:var(--terra)">nous</i>', "Découvrez ce dont vous avez envie tous les deux, du quotidien à l'intimité, sans jamais avoir à dire non en face.")}
      ${cta}

      <section><h2>Le principe</h2>
        <ol class="steps">
          <li><b>Chacun répond de son côté.</b> Sur son téléphone, à son rythme, aux mêmes questions dans le même ordre.</li>
          <li><b>Cinq nuances d'envie.</b> Pas seulement oui ou non.
            <div class="scale-demo"><span class="v1">Non</span><span class="v2">Plutôt non</span><span class="v3">Curieux·se</span><span class="v4">Oui</span><span class="v5">J'adore</span></div></li>
          <li><b>Seuls les matchs se dévoilent.</b> Une envie n'apparaît que si vous la partagez. Un « non » reste secret, pour toujours.</li>
        </ol></section>

      <section><h2>Des questions qui vous ressemblent</h2>
        <p class="muted" style="margin:6px 0 14px">Moitié vie à deux, moitié intimité : sorties, maison, tendresse, vie de parents, puis des questions plus sensuelles qui montent en douceur.</p>
        <div class="stack">
          ${sample('so', '', "Aimerais-tu qu'on refasse notre tout premier rendez-vous, au même endroit ?", "Même lieu, même heure, et on se raconte ce qu'on a pensé l'un de l'autre ce jour-là.")}
          ${sample('co', 'Scénario', "Tu rentres d'une journée difficile. Je te fais couler un bain, je prépare à manger et je m'occupe de tout ce soir. Tu aimerais ?", '')}
          ${sample('i1', 'Choix', "Pour faire monter l'envie, plutôt…", '', '<div class="mini-ab"><span><b>A</b> La lenteur</span><span><b>B</b> La fougue</span></div>')}
        </div></section>

      <section class="card sage"><h3>Adaptée à votre situation</h3>
        <p style="margin-top:8px">Vous vivez ensemble ou à distance ? Un bébé, des ados ? Vous l'indiquez une fois, et les questions s'ajustent : pas de grasse matinée improvisée avec un tout-petit, mais des idées pour souffler à deux.</p></section>

      <section><h2>Donner et recevoir</h2>
        <p class="muted" style="margin:6px 0 0">« Aimerais-tu que je t'écrive une lettre ? » et « Aimerais-tu m'écrire une lettre ? » sont deux questions. Le match se fait quand l'un a envie de donner et l'autre de recevoir.</p></section>

      <section><h2>Une fois le match trouvé</h2>
        <ul class="feat">
          <li><b>Un mot rien que pour l'autre</b>, lu seulement si ça matche.</li>
          <li><b>Une discussion</b> sous chaque match pour fixer une date ou préciser une envie.</li>
          <li><b>« Ce soir, on fait quoi ? »</b> tire au sort une de vos envies partagées.</li>
          <li><b>Vos souvenirs</b> : marquez ce que vous avez réalisé.</li>
        </ul></section>

      <section class="card rose"><h3>Pensée pour rester discrète</h3>
        <ul class="feat" style="margin-top:8px">
          <li>Aucun compte ni adresse e-mail : un simple code à partager.</li>
          <li>Les réponses de l'autre ne sont jamais consultables, seuls les matchs existent.</li>
          <li>Code PIN ou empreinte à l'ouverture.</li>
          <li>Notifications au texte neutre, sans détail et sans son.</li>
        </ul></section>

      ${cta}
      <div class="stack">
        ${standalone() ? '' : '<button class="btn quiet" data-act="install">Installer l\'appli sur cet appareil</button>'}
        <p class="small muted center">Gratuit. Réservé aux adultes.</p>
      </div></main>`;
  }

  function viewCreate(local) {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML(local ? 'Essai sur cet appareil' : 'Créer notre espace', local ? 'Vous répondez à tour de rôle sur ce téléphone.' : 'Tu recevras un lien à envoyer à ta moitié.')}
      <form class="stack" data-form="${local ? 'createLocal' : 'create'}">
        <div><label for="n1">Ton prénom</label><input id="n1" name="name" type="text" maxlength="40" autocomplete="given-name" required></div>
        ${local ? `<div><label for="n2">Le prénom de ta moitié</label><input id="n2" name="partner" type="text" maxlength="40" required></div>` : ''}
        <div><h2>Votre situation</h2><p class="small muted" style="margin:6px 0 0">Elle sert à cibler les questions : pas de petit-déjeuner au lit avec un bébé, des questions de parents selon l'âge des enfants. Ta moitié la verra et pourra la corriger.</p></div>
        ${configFields(null)}
        <p class="small muted">Un mot d'accueil est déjà écrit pour ta moitié : elle le lira en ouvrant ton invitation. Tu pourras le relire ou le retoucher dans les réglages.</p>
        <button class="btn" type="submit">Continuer</button>
        <button class="btn quiet" type="button" data-act="go" data-v="landing">Retour</button>
      </form></main>`;
  }

  function viewJoin() {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML('Rejoindre un espace', 'Saisis le code que ta moitié t\'a envoyé.')}
      <form class="stack" data-form="code">
        <div><label for="c">Code couple</label><input id="c" name="code" class="code-input" type="text" maxlength="9" autocapitalize="characters" autocomplete="off" required></div>
        <button class="btn" type="submit">Continuer</button>
        <button class="btn quiet" type="button" data-act="go" data-v="landing">Retour</button>
      </form></main>`;
  }

  function viewInvite() {
    const who = esc(invite.creator || 'Ta moitié');
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML(`${who} t'invite`, 'Deux minutes pour tout comprendre.')}
      <div class="card rose">
        <div class="letter">${esc(invite.welcome || DEFAULT_WELCOME)}</div>
        ${invite.creator ? `<div class="letter-sign">${who}</div>` : ''}
      </div>
      <div class="card"><h3>En bref</h3>
        <ul class="feat" style="margin-top:8px">
          <li>Chacun répond de son côté, avec cinq nuances de « Non » à « J'adore ».</li>
          <li>On ne voit que ce qui nous fait envie à tous les deux.</li>
          <li>Un « Non » reste secret : l'autre ne le saura jamais.</li>
          <li>Tu peux passer une question, t'arrêter ou changer d'avis à tout moment.</li>
        </ul>
        <details class="more"><summary>En savoir plus</summary><div class="stack-lg" style="margin-top:14px">${explainBody()}</div></details>
      </div>
      ${invite.full ? `<p class="center muted">Cet espace est déjà complet. Si tu l'avais déjà rejoint, utilise ton lien personnel.</p>
        <button class="btn ghost" data-act="go" data-v="landing">Retour à l'accueil</button>` : `
      <form class="stack" data-form="join">
        <div><h2>Votre situation</h2><p class="small muted" style="margin:6px 0 0">${invite.config ? `Indiquée par ${who} pour cibler les questions. Corrige si besoin : vous verrez tous les deux le résultat.` : 'Elle sert à cibler les questions. Vous la verrez tous les deux.'}</p></div>
        ${configFields(invite.config)}
        <div><label for="n1">Ton prénom</label><input id="n1" name="name" type="text" maxlength="40" autocomplete="given-name" required></div>
        <button class="btn" type="submit">Je me lance</button>
        <p class="small muted center">Rien ne presse : tu peux aussi revenir plus tard avec le même lien.</p>
      </form>`}</main>`;
  }

  /* ---------- écrans en session ---------- */
  function choicesHTML(qid, sel, row, big) {
    const q = qmap[qid];
    if (q && q.type === 'c') {
      const b = (v, letter, text) => `<button class="choice ab ${sel === v ? 'on' : ''}" data-act="answer" data-q="${esc(qid)}" data-v="${v}" ${sel === v ? 'aria-pressed="true"' : ''}><b>${letter}</b><span>${esc(text)}</span></button>`;
      return `<div class="choices abs">${b(1, 'A', q.a)}${b(2, 'B', q.b)}
        <button class="choice v1 dep ${sel === 3 ? 'on' : ''}" data-act="answer" data-q="${esc(qid)}" data-v="3">Ça dépend</button></div>`;
    }
    return `<div class="choices row ${big ? 'big' : ''}">${[1, 2, 3, 4, 5].map((v) =>
      `<button class="choice v${v} ${sel === v ? 'on' : ''}" data-act="answer" data-q="${esc(qid)}" data-v="${v}" ${sel === v ? 'aria-pressed="true"' : ''}>${LABELS[v]}</button>`).join('')}</div>`;
  }

  function viewDeck() {
    if (!current || state.answers[current.id] != null) current = pick();
    let inner;
    if (!current) {
      const max = unlockedLevel();
      inner = `<div class="empty"><h2>Tu as répondu à tout</h2><p style="margin-top:10px">${max < 4 ? '' : 'Bravo ! '}Tu peux ajouter vos propres questions dans les réglages, ou revoir tes réponses dans la progression.</p></div>
        <button class="btn" data-act="tab" data-v="matches">Voir nos matchs</button>`;
    } else {
      const q = current; const done = Object.keys(state.answers).length;
      inner = `<div class="duohead"><div class="names">${esc(state.me.name)}${state.partner ? ` <i>&amp;</i> ${esc(state.partner.name)}` : ''}</div>
          <div class="small muted">${state.partner ? (state.matches.length ? `${state.matches.length} envie${state.matches.length > 1 ? 's' : ''} partagée${state.matches.length > 1 ? 's' : ''}` : 'Vos premières envies partagées arrivent') : 'En attente de ta moitié'}</div></div>
        ${!state.partner ? `<div class="card sage small" style="margin-bottom:16px">Ta moitié n'a pas encore rejoint l'espace. Tu peux déjà répondre : les matchs apparaîtront ensuite. <button class="linkbtn" data-act="share">Renvoyer l'invitation</button></div>` : ''}
        ${promoHTML(done)}
        <div class="card qcard" style="background:${st(q.cat).card}">
          <div>${tagHTML(q)}${q.type === 's' ? ' <span class="tag plain">Scénario</span>' : ''}${q.type === 'c' ? ' <span class="tag plain">Choix</span>' : ''}${q.mine ? ' <span class="tag mine">Ta question</span>' : ''}${q.fromLater ? ' <span class="tag plain">Mise de côté</span>' : ''}</div>
          <div>${q.custom ? '<div class="prompt">Est-ce que ça te dirait ?</div>' : ''}<div class="qtext ${q.type === 's' ? 'scen' : ''}">${esc(q.text)}</div>
            ${q.detail && q.type !== 'c' ? `<div class="qdetail">${esc(q.detail)}</div>` : ''}</div>
        </div>
        ${choicesHTML(q.id, null, true, true)}
        ${q.type === 'c' ? `<p class="qdetail center" style="margin-top:8px">${esc(q.detail)}</p>` : ''}
        ${noteBox('', false)}
        <button class="btn quiet" data-act="later" style="margin-top:8px">Plus tard</button>
        <p class="small muted center" style="margin-top:4px">Ta réponse reste secrète, sauf si vous en avez envie tous les deux.</p>`;
    }
    app.innerHTML = shell(inner);
  }

  function ideaFor(m, q) {
    const arr = IDEAS[q.cat] || ['Parlez-en ensemble ce soir, tranquillement.'];
    const base = arr[hash(q.id) % arr.length];
    const p = state.partner ? state.partner.name : 'Ta moitié';
    let pre = '';
    if (m.mine === 3 && m.theirs === 3) pre = "Vous êtes curieux tous les deux : commencez par en parler, sans engagement. ";
    else if (m.mine === 3) pre = `Tu es curieux·se et ${p} en a envie : avancez à ton rythme. `;
    else if (m.theirs === 3) pre = `${p} est curieux·se : avancez à son rythme. `;
    else if (m.mine === 5 && m.theirs === 5) pre = 'Vous en avez très envie tous les deux. ';
    if (q.type === 'c') pre = 'Vous avez fait le même choix. ';
    return pre + base;
  }

  function matchHTML(m, isNew, i) {
    const q = qmap[m.q]; if (!q) return '';
    const p = esc(state.partner.name); const opened = prefs().opened || []; const open = openThread === m.key;
    // Ligne compacte : le détail s'ouvre au toucher.
    if (openMatch !== m.key && !open) {
      const z = st(q.cat); const flags = [];
      if (unreadOf(m)) flags.push('<span class="new-dot" title="Message non lu"></span>');
      else if (isNew) flags.push('<span class="new-dot" title="Nouveau"></span>');
      if (m.note && !opened.includes(m.key)) flags.push('<span class="flag" title="Un mot t\'attend">✉</span>');
      if (m.pin_mine || m.pin_theirs) flags.push(`<span class="flag" title="Épinglé">${m.pin_mine && m.pin_theirs ? '★★' : '★'}</span>`);
      if (m.msgs && m.msgs.length) flags.push(`<span class="flag" title="Messages">${m.msgs.length} msg</span>`);
      return `<button class="mrow ${m.done_at ? 'done' : ''}" data-act="openmatch" data-k="${esc(m.key)}" aria-expanded="false" style="border-left-color:${z.fg}">
        <span class="mrow-ico" style="background:${z.bg};color:${z.fg}">${pictoHTML(q.cat)}</span>
        <span class="mrow-txt">${esc(q.type === 'c' ? q.text + ' ' + labelOf(q, m.mine) : q.text)}${flags.length ? `<span class="mrow-flags">${flags.join('')}</span>` : ''}</span>
        <span class="mrow-lv">${q.type === 'c' ? '<i class="v5" title="Même choix"></i><i class="v5"></i>' : `<i class="v${m.mine}" title="Toi : ${LABELS[m.mine]}"></i><i class="v${m.theirs}" title="${p} : ${LABELS[m.theirs]}"></i>`}</span>
      </button>`;
    }
    return `<div class="card match billet ${i % 2 ? 'tilt-r' : 'tilt-l'} ${m.done_at ? 'done' : ''}" style="border-top-color:${st(q.cat).fg}">
      <div class="rowline"><div>${tagHTML(q)}${q.mine ? ' <span class="tag mine">Ta question</span>' : ''}${isNew ? '<span class="new-dot" title="Nouveau"></span><span class="small muted"> nouveau</span>' : ''}</div>
        <button class="linkbtn" data-act="openmatch" data-k="${esc(m.key)}" aria-expanded="true" style="padding:0;min-height:36px">Replier</button></div>
      <div class="qtext">${esc(q.text)}</div>
      ${q.detail && q.type !== 'c' ? `<div class="qdetail" style="margin:-4px 0 10px">${esc(q.detail)}</div>` : ''}
      <div class="levels">
        ${q.type === 'c' ? `<span class="chip v5">Votre choix à tous les deux : ${esc(labelOf(q, m.mine))}</span>
        <span class="chip v1">Écarté par vous deux : ${esc(labelOf(q, m.mine === 1 ? 2 : 1))}</span>` : `<span class="chip v${m.mine}">Toi : ${LABELS[m.mine]}</span>
        <span class="chip v${m.theirs}">${p} : ${LABELS[m.theirs]}</span>`}
        ${m.pin_theirs ? `<span class="chip pinchip">Épinglé par ${p}</span>` : ''}
        ${m.done_at ? `<span class="chip donechip">Fait le ${esc(fmtDate(m.done_at))}</span>` : ''}
      </div>
      ${m.tq && m.tq !== m.q && qmap[m.tq] ? `<p class="small muted" style="margin:8px 0 0">De son côté, ${p} a répondu à : « ${esc(qmap[m.tq].text)} »</p>` : ''}
      ${m.note ? (opened.includes(m.key)
        ? `<div class="mnote"><b>Un mot ${esc(de(state.partner.name))}</b><br>${esc(m.note)}</div>`
        : `<button class="envelope" data-act="opennote" data-k="${esc(m.key)}"><svg viewBox="0 0 84 56" aria-hidden="true"><rect x="2" y="2" width="80" height="52" rx="6"/><path d="M3 5l39 27L81 5"/><circle cx="42" cy="32" r="7"/></svg><span><b>Un mot ${esc(de(state.partner.name))} t'attend</b><br><span class="small">Touche pour l'ouvrir</span></span></button>`) : ''}
      ${state.notes[m.q] ? `<p class="small muted" style="margin:8px 0 0">Ton mot : ${esc(state.notes[m.q])}</p>` : ''}
      <div class="idea"><b>Idée.</b> ${esc(ideaFor(m, q))}</div>
      <div class="mactions">
        <button data-act="pin" data-k="${esc(m.key)}" aria-pressed="${m.pin_mine}" class="${m.pin_mine ? 'on' : ''}">${m.pin_mine ? '★ Épinglé' : '☆ Épingler'}</button>
        <button data-act="done" data-k="${esc(m.key)}" aria-pressed="${!!m.done_at}" class="${m.done_at ? 'on' : ''}">${m.done_at ? '✓ Réalisé' : "C'est fait"}</button>
        <button data-act="thread" data-k="${esc(m.key)}" aria-expanded="${open}" class="${open ? 'on' : ''}">En parler${m.msgs && m.msgs.length ? ` (${m.msgs.length})` : ''}${unreadOf(m) ? '<span class="new-dot" title="Nouveau message"></span>' : ''}</button>
      </div>
      ${open ? `<div class="thread">${(m.msgs || []).map((x) => `<div class="msg ${x.mine ? 'me' : ''}"><span>${esc(x.body)}</span></div>`).join('') || '<p class="small muted center">Lancez la discussion : une date, une précision, une envie.</p>'}
        <form data-form="msg" class="msgform"><input type="hidden" name="key" value="${esc(m.key)}"><input id="msg-${esc(m.key)}" name="body" type="text" maxlength="500" placeholder="Écrire à ${p}…" aria-label="Message" autocomplete="off" required><button class="btn" type="submit">Envoyer</button></form></div>` : ''}
    </div>`;
  }

  function viewMatches() {
    if (openThread) markRead(openThread);
    const seen = new Set(prefs().seen);
    const rank = (m) => (m.pin_mine && m.pin_theirs ? 100 : 0) + (m.pin_mine || m.pin_theirs ? 20 : 0) + (isChoice(m.q) ? 8 : m.mine + m.theirs);
    setPrefs({ seen: state.matches.map((m) => m.q) }); // la pastille de l'onglet se met à jour tout de suite
    const list = state.matches.filter((m) => qmap[m.q]).sort((a, b) => rank(b) - rank(a));
    list.forEach((m) => { if (unreadOf(m)) recent.add(m.key); });
    const unread = list.filter((m) => recent.has(m.key)); // reste en tête tant qu'on est sur la page, même une fois lu
    const act = list.filter((m) => !m.done_at && !unread.includes(m)), done = list.filter((m) => m.done_at && !unread.includes(m));
    const both = act.filter((m) => m.pin_mine && m.pin_theirs);
    const rest = act.filter((m) => !(m.pin_mine && m.pin_theirs));
    const strong = rest.filter((m) => isChoice(m.q) || (m.mine >= 4 && m.theirs >= 4));
    const explore = rest.filter((m) => !isChoice(m.q) && (m.mine === 3 || m.theirs === 3));
    const sec = (title, arr, sub) => arr.length ? `<div class="section-title"><h2>${title}</h2><span>${arr.length}</span></div>${sub ? `<p class="small muted">${sub}</p>` : ''}<div class="mlist">${arr.map((m, i) => matchHTML(m, !seen.has(m.q), i)).join('')}</div>` : '';
    let inner = `<h1>Nos matchs</h1>`;
    if (!state.partner) inner += `<div class="empty">Les matchs apparaîtront dès que ta moitié aura rejoint l'espace et répondu.</div><button class="btn ghost" data-act="share">Envoyer l'invitation</button>`;
    else if (!list.length) inner += `<div class="empty">Pas encore de match. Continuez à répondre chacun de votre côté : ils se dévoileront ici.</div>`;
    else {
      const t = tonight && activeMatches().find((m) => m.key === tonight);
      const am = activeMatches(); const day = am.length ? am[hash(todayKey()) % am.length] : null;
      if (day) inner += `<button class="daycard" data-act="openmatch" data-k="${esc(day.key)}"><span class="small">Envie du jour</span><span class="dq">${esc(qmap[day.q].text)}</span></button>`;
      if (activeMatches().length) inner += `<div class="card rose tonight"><h3>Ce soir, on fait quoi ?</h3>
        ${t ? `<p class="dq" style="margin:10px 0 4px">${esc(qmap[t.q].text)}</p><p class="small" style="margin:0 0 10px">${esc(ideaFor(t, qmap[t.q]))}</p>` : '<p class="small" style="margin:6px 0 12px">Tire au sort une de vos envies partagées.</p>'}
        <div class="duo"><button class="btn" data-act="tonight" data-v="q">${t ? 'Autre idée du quotidien' : 'Quotidien'}</button><button class="btn ghost" data-act="tonight" data-v="i">${t ? 'Autre idée intime' : 'Intime'}</button></div></div>`;
      inner += sec('Messages récents', unread) + sec('Épinglés par vous deux', both) + sec('Envies partagées', strong) + sec('À explorer ensemble', explore, "Au moins l'un de vous est curieux, sans être encore sûr.") + sec('Vos souvenirs', done, 'Les envies que vous avez réalisées.');
    }
    app.innerHTML = shell(inner);
    setPrefs({ seen: state.matches.map((m) => m.q) });
  }

  function viewProgress() {
    const total = questions.length;
    const done = questions.filter((q) => state.answers[q.id] != null).length;
    const max = unlockedLevel();
    const strong = state.matches.filter((m) => isChoice(m.q) || (m.mine >= 4 && m.theirs >= 4)).length;
    const bars = '<div class="ringgrid">' + CAT_KEYS.map((cat) => {
      const n = questions.filter((q) => q.cat === cat).length; if (!n) return '';
      const a = answeredIn(cat); const c = CATS[cat]; const z = st(cat); const L = 2 * Math.PI * 20;
      return `<div class="ring"><svg viewBox="0 0 52 52" role="img" aria-label="${esc(c.label)} : ${a} sur ${n}">
          <circle cx="26" cy="26" r="20" fill="none" stroke="${z.bg}" stroke-width="6"/>
          ${a ? `<circle cx="26" cy="26" r="20" fill="none" stroke="${z.fg}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(a / n * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 26 26)"/>` : ''}
          <text x="26" y="30" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${Math.round(a / n * 100)}%</text></svg>
        <div class="small">${c.kind === 'i' ? 'Intime ' + c.level : esc(c.label)}</div><div class="small muted">${a} / ${n}</div></div>`;
    }).join('') + '</div>';
    const next = max < 4 ? `<p class="small muted" style="margin-top:14px">Encore ${Math.max(0, UNLOCK - answeredIn('i' + max))} réponse(s) dans « ${CATS['i' + max].label} » pour ouvrir « ${CATS['i' + (max + 1)].label} ».</p>` : '';
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="settings">← Réglages</button><h1>Progression</h1>
      <div class="duo" style="margin-top:18px">
        <div class="card"><div class="bignum">${done}</div><div class="small muted">réponse${done > 1 ? 's' : ''} sur ${total}</div></div>
        <div class="card rose"><div class="bignum">${state.matches.length}</div><div class="small">match${state.matches.length > 1 ? 's' : ''}${strong ? `, dont ${strong} où vous dites oui tous les deux` : ''}</div></div>
      </div>
      <div class="card" style="margin-top:12px"><h3>Tes réponses par thème</h3>${bars}${next}</div>
      <p class="small muted" style="margin-top:12px">${state.partner ? esc(state.partner.name) + " a rejoint l'espace. Le détail de ses réponses reste secret : seuls vos matchs sont visibles." : "Ta moitié n'a pas encore rejoint l'espace."}</p>
      <button class="btn ghost" style="margin-top:8px" data-act="tab" data-v="answers">Revoir ou modifier mes réponses</button>`);
  }

  function viewAnswers() {
    const p = prefs();
    const done = questions.filter((q) => state.answers[q.id] != null);
    const later = questions.filter((q) => p.later.includes(q.id) && state.answers[q.id] == null);
    const item = (q) => {
      const v = state.answers[q.id];
      return `<li>${tagHTML(q)}<div style="margin:6px 0">${esc(q.text)}</div>
        ${editing === q.id ? choicesHTML(q.id, v, true) + noteBox(state.notes[q.id], true) + `<div class="rowline">${v ? `<button class="linkbtn" data-act="savenote" data-q="${esc(q.id)}">Enregistrer le mot</button>` : '<span></span>'}<button class="linkbtn" data-act="clear" data-q="${esc(q.id)}">Effacer ma réponse</button></div>` :
          `<div class="rowline"><span class="chip v${q.type === 'c' ? (v === 3 ? 1 : 4) : (v || 1)}">${v ? esc(labelOf(q, v)) : 'Mise de côté'}</span><button class="linkbtn" data-act="edit" data-q="${esc(q.id)}">${v ? 'Modifier' : 'Répondre'}</button></div>`}</li>`;
    };
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="progress">← Progression</button><h1>Mes réponses</h1>
      <p class="muted small" style="margin-top:6px">Tu peux changer d'avis à tout moment. Un match peut alors apparaître ou disparaître.</p>
      ${later.length ? `<div class="section-title"><h2>Mises de côté</h2><span>${later.length}</span></div><div class="card"><ul class="list">${later.map(item).join('')}</ul></div>` : ''}
      <div class="section-title"><h2>Répondues</h2><span>${done.length}</span></div>
      ${done.length ? `<div class="card"><ul class="list">${done.map(item).join('')}</ul></div>` : '<div class="empty">Aucune réponse pour le moment.</div>'}`);
  }

  function viewSettings() {
    const p = prefs(); const hasPin = !!localStorage.getItem(PIN_KEY); const local = session.mode === 'local';
    const customs = (state.custom || []).filter((c) => c.mine);
    app.innerHTML = shell(`<h1>Réglages</h1>
      <div class="stack" style="margin-top:18px">
        <button class="btn ghost" data-act="tab" data-v="progress">Voir ma progression et mes réponses</button>
        <div class="card"><h3>Notre situation</h3>
          <ul class="cfglist">${configSummary(state.config).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          ${state.config && state.config.by ? `<p class="small muted" style="margin:0 0 10px">Dernière modification : ${esc(state.config.by)}. Vous voyez tous les deux la même situation.</p>` : ''}
          <button class="btn ghost" data-act="tab" data-v="config">Modifier notre situation</button></div>

        <div class="card"><h3>Notre espace</h3>
          ${local ? `<p class="small muted" style="margin-top:8px">Mode essai : vos réponses restent sur cet appareil.</p>
              <button class="btn ghost" data-act="switch">Passer le téléphone à ${esc(state.partner.name)}</button>` :
            `<p class="small muted" style="margin-top:8px">${state.partner ? 'Vous êtes réunis dans cet espace.' : 'Envoie ce code ou le lien à ta moitié.'}</p>
              <div class="codebox">${esc(fmtCode(state.code))}</div>
              ${state.partner ? '' : '<button class="btn" style="margin-top:12px" data-act="share">Envoyer l\'invitation</button>'}
              <button class="btn ghost" style="margin-top:12px" data-act="mylink">Copier mon lien personnel</button>
              <p class="small muted" style="margin:8px 0 0">Ton lien personnel te permet de retrouver tes réponses sur un autre appareil. Garde-le pour toi.</p>`}</div>

        <div class="card"><h3>Ta question du jour</h3>
          ${addFormHTML()}
          ${customs.length ? `<h3 style="margin-top:18px;font-size:.95rem">Tes questions ajoutées</h3><ul class="list">${customs.map((c) => `<li class="rowline"><span>${esc(c.text)}</span><button class="linkbtn" data-act="delq" data-id="${esc(c.id)}">Supprimer</button></li>`).join('')}</ul>` : ''}</div>

        ${state.me.role === 1 ? `<div class="card"><h3>Ton mot d'accueil</h3>
          <form class="stack" style="margin-top:12px" data-form="welcome"><textarea name="welcome" maxlength="2000" aria-label="Mot d'accueil">${esc(state.welcome || DEFAULT_WELCOME)}</textarea>
          <button class="btn ghost" type="submit">Enregistrer</button></form></div>` : ''}

        ${notifHTML()}
        <div class="card"><h3>Code PIN</h3>
          <p class="small muted" style="margin-top:8px">${hasPin ? "Un code à 4 chiffres est demandé à l'ouverture sur cet appareil." : "Protège l'ouverture de l'appli sur cet appareil."}</p>
          <button class="btn ghost" data-act="pinset">${hasPin ? 'Changer le code' : 'Définir un code'}</button>
          ${hasPin && window.PublicKeyCredential ? `<button class="btn ghost" style="margin-top:10px" data-act="${localStorage.getItem(BIO_KEY) ? 'biooff' : 'bioon'}">${localStorage.getItem(BIO_KEY) ? "Désactiver l'empreinte ou le visage" : "Déverrouiller par empreinte ou visage"}</button>` : ''}
          ${hasPin ? '<button class="btn quiet" data-act="pinoff">Retirer le code</button>' : ''}</div>

        ${installHTML(false)}
        <button class="btn ghost" data-act="tab" data-v="explain">Revoir la page d'explication</button>
        <button class="btn ghost" data-act="update">Mettre à jour l'appli</button>
        <button class="btn danger" data-act="delme">${confirmDel ? 'Confirmer : tout effacer définitivement' : 'Supprimer mes réponses et quitter l\'espace'}</button>
        ${confirmDel ? '<p class="small muted center">Tes réponses, tes mots, tes questions et vos discussions seront effacés. Cette action est irréversible.</p>' : ''}
        <button class="btn danger" data-act="logout">${confirmOut ? 'Confirmer : quitter cet espace sur cet appareil' : (local ? "Terminer l'essai" : 'Se déconnecter de cet appareil')}</button>
      </div>`);
  }

  function viewConfig() {
    const forced = !state.config;
    const inner = `${forced ? '' : '<button class="linkbtn" data-act="tab" data-v="settings">← Réglages</button>'}<h1>Notre situation</h1>
      <p class="muted small" style="margin:6px 0 16px">${forced ? "Avant de continuer, dites-nous où vous en êtes : les questions s'y adaptent." : "Chacun de vous peut la modifier ; l'autre en est informé."} Les questions qui ne vous concernent plus disparaissent, vos réponses sont conservées.</p>
      <form class="stack" data-form="config">${configFields(state.config)}<button class="btn" type="submit">Enregistrer</button></form>`;
    app.innerHTML = forced ? `<main class="page">${inner}</main>` : shell(inner);
  }

  /* ---------- jeux ---------- */
  function viewGames() {
    app.innerHTML = shell(`<h1>Jeux</h1>
      <p class="muted small" style="margin:6px 0 16px">À jouer à deux, quand vous avez du temps devant vous.</p>
      <div class="stack">
        <button class="card gamecard" data-act="tab" data-v="cards" style="background:${st('i3').card}"><h3>Cartes coquines</h3>
          <p>100 gages et défis sur quatre niveaux. Celui ou celle qui tire la carte reçoit.</p></button>
        <button class="card gamecard" data-act="tab" data-v="stories" style="background:${st('i2').card}"><h3>Histoires guidées</h3>
          <p>Une voix vous dit quoi faire, étape par étape.</p></button>
      </div>`);
  }

  /* Cartes coquines. La partie (G) est partagée par le couple ; en mode « deux téléphones », chacun la suit sur le sien. */
  const CARDS = window.CARDS || [], PENALTIES = window.PENALTIES || [];
  const LEVELS = { 1: 'Doux', 2: 'Sensuel', 3: 'Épicé', 4: 'Très osé' };
  let G = null, gameCards = [], myRole = 1, gamePoll = null, gameTick = null, gameSetup = null, gameBusy = false;
  const roleName = (r) => (r === myRole ? state.me.name : (state.partner ? state.partner.name : 'Ta moitié'));
  const other = (r) => (r === 1 ? 2 : 1);
  function cardText(t, r) {
    const g = other(r); const fem = (G.sex || {})[r] === 'f', gfem = (G.sex || {})[g] === 'f';
    return t.replace(/\{R\}/g, roleName(r)).replace(/\{G\}/g, roleName(g))
      .replace(/\{il\}/g, fem ? 'elle' : 'il').replace(/\{le\}/g, fem ? 'la' : 'le').replace(/\{dlui\}/g, fem ? "d'elle" : 'de lui')
      .replace(/\{lui\}/g, fem ? 'elle' : 'lui').replace(/\{e\}/g, fem ? 'e' : '').replace(/\{Gil\}/g, gfem ? 'elle' : 'il');
  }
  const findCard = (id) => CARDS.find((c) => c.id === id) || (gameCards.find((c) => 'p:' + c.id === id) ? (() => { const c = gameCards.find((x) => 'p:' + x.id === id); return { id, level: c.level, text: c.text, detail: 'Une carte écrite par ' + roleName(other(G.turn)) + '.', d: 0, custom: true }; })() : null);
  // Cartes que peut tirer la personne dont c'est le tour, au niveau choisi.
  function cardPool() {
    const r = G.turn; const sex = (G.sex || {})[r]; const drawn = new Set(G.drawn || []);
    const base = CARDS.filter((c) => c.level === G.lvl && !drawn.has(c.id) && (!c.sex || c.sex === sex) && (!c.toy || G.toy)).map((c) => c.id);
    // Cartes secrètes : seulement celles écrites par l'autre.
    const mineIsDrawer = r === myRole;
    const secret = gameCards.filter((c) => c.level === G.lvl && c.mine !== mineIsDrawer && !drawn.has('p:' + c.id)).map((c) => 'p:' + c.id);
    return base.concat(secret);
  }
  async function gameLoad() {
    const r = await api().gameGet(session); myRole = r.role; gameCards = r.cards || []; G = r.state && r.state.on ? r.state : null;
  }
  async function gameSave() { G.v = (G.v || 0) + 1; await api().gameSet(session, G); }
  const myTurn = () => !G || G.mode !== 'duo' || G.turn === myRole;
  function stopGameTimers() { clearInterval(gamePoll); clearInterval(gameTick); gamePoll = gameTick = null; }
  function beep() {
    try { const C = window.AudioContext || window.webkitAudioContext; const a = new C(); const o = a.createOscillator(); const g = a.createGain();
      o.frequency.value = 660; g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.12, a.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.9);
      o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 1); } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(200);
  }
  const fmtTime = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function timerLabel(c) {
    if (!c || !c.d) return '';
    const left = G.tEnd ? Math.ceil((G.tEnd - Date.now()) / 1000) : null;
    if (left == null) return `<button class="btn ghost" data-act="gametimer">Lancer le minuteur (${fmtTime(c.d)})</button>`;
    return `<div class="timer ${left <= 0 ? 'over' : ''}" id="gtimer">${left > 0 ? fmtTime(left) : 'Temps écoulé'}</div>`;
  }
  function viewCards() {
    stopGameTimers();
    if (!G) return viewCardsSetup();
    const drawer = G.turn; const c = G.card ? findCard(G.card) : null; const mine = myTurn(); const pool = cardPool();
    const lv = `<div class="lvls" role="group" aria-label="Niveau">${[1, 2, 3, 4].map((n) => `<button data-act="gamelvl" data-v="${n}" class="${G.lvl === n ? 'on' : ''}" aria-pressed="${G.lvl === n}">${LEVELS[n]}</button>`).join('')}</div>`;
    let body;
    if (!c) {
      body = `<p class="center" style="margin:14px 0 10px">${G.mode === 'duo' && !mine ? `C'est à <b>${esc(roleName(drawer))}</b> de tirer une carte, sur son téléphone.` : `À <b>${esc(roleName(drawer))}</b> de tirer une carte.`}</p>
        ${pool.length ? `<button class="pcard back" data-act="gamedraw" ${mine ? '' : 'disabled'} aria-label="Tirer une carte"><span class="pcard-rings"><i></i><i></i></span><span class="small">${mine ? 'Touche pour retourner' : 'En attente…'}</span></button>`
          : `<div class="empty">Plus de carte à ce niveau pour ${esc(roleName(drawer))}. Changez de niveau, ou remélangez le paquet.</div><div class="stack"><button class="btn" data-act="gamenext" ${mine ? '' : 'disabled'}>Passer la main à ${esc(roleName(other(drawer)))}</button><button class="btn ghost" data-act="gameshuffle">Remélanger le paquet</button></div>`}`;
    } else if (G.pen != null) {
      body = `<p class="center" style="margin:14px 0 10px"><b>${esc(roleName(drawer))}</b> a passé son tour. Son gage :</p>
        <div class="pcard face flipin" style="background:${st('co').card}"><div><span class="tag plain">Gage</span></div><div class="pcard-text">${esc(cardText(PENALTIES[G.pen % PENALTIES.length], drawer))}</div><div></div></div>
        <button class="btn" data-act="gamenext" ${mine ? '' : 'disabled'} style="margin-top:14px">Gage fait, à ${esc(roleName(other(drawer)))}</button>`;
    } else {
      body = `<p class="center" style="margin:14px 0 10px"><b>${esc(roleName(drawer))}</b> a tiré :</p>
        <div class="pcard face flipin" style="background:${st('i' + c.level).card}">
          <div>${tagHTML({ cat: 'i' + c.level })}${c.dare ? ' <span class="tag plain">Défi</span>' : ''}${c.custom ? ' <span class="tag mine">Carte secrète</span>' : ''}</div>
          <div><div class="pcard-text">${esc(cardText(c.text, drawer))}</div>${c.detail ? `<div class="qdetail">${esc(cardText(c.detail, drawer))}</div>` : ''}</div>
          <div>${timerLabel(c)}</div>
        </div>
        <div class="duo" style="margin-top:14px"><button class="btn" data-act="gamenext" ${mine ? '' : 'disabled'}>C'est fait</button><button class="btn ghost" data-act="gamepass" ${mine ? '' : 'disabled'}>Je passe</button></div>
        <p class="small muted center" style="margin-top:8px">${mine ? 'Passer coûte un petit gage, tiré au hasard.' : `C'est ${esc(roleName(drawer))} qui valide sur son téléphone.`}</p>`;
    }
    const y = window.scrollY;
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="games">← Jeux</button>
      <div class="rowline"><h1>Cartes coquines</h1>${G.lvl < 4 ? '<button class="btn hot" data-act="gamelvl" data-v="up">Plus chaud</button>' : ''}</div>
      ${lv}${body}
      <div class="stack" style="margin-top:26px">
        <button class="btn quiet" data-act="tab" data-v="mycards">Mes cartes secrètes</button>
        <button class="btn quiet" data-act="gameend">Terminer la partie</button>
      </div>`);
    window.scrollTo(0, y);
    // Minuteur en cours : mise à jour chaque seconde, petit son à la fin.
    if (c && G.tEnd && G.tEnd > Date.now()) gameTick = setInterval(() => {
      const el = document.getElementById('gtimer'); const left = Math.ceil((G.tEnd - Date.now()) / 1000);
      if (!el) return clearInterval(gameTick);
      if (left > 0) el.textContent = fmtTime(left); else { clearInterval(gameTick); el.textContent = 'Temps écoulé'; el.classList.add('over'); beep(); }
    }, 500);
    // Deux téléphones : on suit la partie de l'autre.
    if (G.mode === 'duo' && session.mode === 'remote') gamePoll = setInterval(async () => {
      if (view !== 'cards' || document.hidden || gameBusy) return;
      const before = G ? G.v : -1;
      try { await gameLoad(); } catch (e) { return; }
      if (!G || G.v !== before) viewCards();
    }, 2500);
  }
  function viewCardsSetup() {
    const s0 = gameSetup || (gameSetup = { mode: 'solo', sex: { 1: 'm', 2: 'f' }, toy: false, lvl: 1 });
    const seg = (act, items, cur) => `<div class="seg" role="group">${items.map((it) => `<button data-act="${act}" data-v="${it[0]}" class="${String(cur) === String(it[0]) ? 'on' : ''}">${it[1]}</button>`).join('')}</div>`;
    const who = (r) => `<div><label>${esc(roleName(r))}</label>${seg('gsex' + r, [['f', 'Une femme'], ['m', 'Un homme']], s0.sex[r])}</div>`;
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="games">← Jeux</button><h1>Cartes coquines</h1>
      <p class="muted small" style="margin:6px 0 16px">Chacun tire une carte à son tour. Celui ou celle qui tire <b>reçoit</b> ce que dit la carte. Vous montez d'un niveau quand vous voulez, et passer une carte coûte un petit gage.</p>
      <div class="stack">
        <div class="card"><h3>Comment jouez-vous ?</h3><div style="margin-top:12px">${seg('gmode', [['solo', 'Un téléphone'], ['duo', 'Chacun le sien']], s0.mode)}</div>
          <p class="small muted" style="margin:10px 0 0">${s0.mode === 'duo' ? "La carte tirée par l'un s'affiche aussi chez l'autre." : 'Vous vous passez le téléphone.'}</p></div>
        <div class="card"><h3>Qui êtes-vous ?</h3><p class="small muted" style="margin:6px 0 12px">Certaines cartes ne conviennent qu'à elle ou qu'à lui.</p><div class="stack">${who(myRole)}${who(other(myRole))}</div></div>
        <div class="card"><h3>Niveau de départ</h3><div class="lvls" style="margin-top:12px">${[1, 2, 3, 4].map((n) => `<button data-act="gstartlvl" data-v="${n}" class="${s0.lvl === n ? 'on' : ''}">${LEVELS[n]}</button>`).join('')}</div></div>
        <div class="card"><h3>Matériel</h3><p class="small muted" style="margin:6px 0 12px">À portée de main : un foulard, des glaçons, de l'huile ou une crème. Quatre cartes demandent en plus un jouet intime.</p>
          ${seg('gtoy', [['0', 'Sans jouet'], ['1', 'Avec un jouet']], s0.toy ? '1' : '0')}</div>
        <button class="btn" data-act="gamestart">Commencer la partie</button>
        <button class="btn quiet" data-act="tab" data-v="mycards">Mes cartes secrètes</button>
      </div>`);
  }
  function viewMyCards() {
    const mine = gameCards.filter((c) => c.mine);
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="cards">← Cartes coquines</button><h1>Mes cartes secrètes</h1>
      <p class="muted small" style="margin:6px 0 16px">Écris une carte : ta moitié la découvrira seulement en la tirant. Elle recevra ce que tu écris, alors adresse-toi à elle : « Je t'embrasse… ».</p>
      <form class="stack card" data-form="addcard">
        <div><label for="ct">Ta carte</label><input id="ct" name="text" type="text" maxlength="240" placeholder="Ex. : Je te masse le dos pendant cinq minutes" required></div>
        <div><label for="cl">Niveau</label><select id="cl" name="level">${[1, 2, 3, 4].map((n) => `<option value="${n}">${LEVELS[n]}</option>`).join('')}</select></div>
        <button class="btn ghost" type="submit">Glisser dans le paquet</button></form>
      ${mine.length ? `<div class="card" style="margin-top:14px"><h3>Tes cartes dans le paquet</h3><ul class="list">${mine.map((c) => `<li class="rowline"><span>${esc(c.text)} <span class="small muted">· ${LEVELS[c.level]}</span></span><button class="linkbtn" data-act="delcard" data-id="${esc(c.id)}">Retirer</button></li>`).join('')}</ul></div>` : ''}`);
  }

  /* ---------- histoires guidées ---------- */
  const STORIES = window.STORIES || [];
  const canSpeak = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  const frVoices = () => (canSpeak() ? speechSynthesis.getVoices() : []).filter((v) => /^fr/i.test(v.lang));
  function pickVoice() {
    const vs = frVoices(); const saved = localStorage.getItem('duo.voice');
    return vs.find((v) => v.name === saved) || vs.find((v) => /natural|premium|enhanced|améli|audrey|aurélie|thomas|google/i.test(v.name)) || vs[0] || null;
  }
  function storyText(t) {
    const me = state.me.name, other = state.partner ? state.partner.name : 'ta moitié';
    return t.replace(/\{R\}/g, story.recv === 0 ? me : other).replace(/\{G\}/g, story.recv === 0 ? other : me);
  }
  // Voix réaliste (IA) quand elle est disponible, sinon voix du téléphone.
  let aiVoice = null;           // null : pas encore essayé ; true : disponible ; false : indisponible
  const voiceCache = {};        // texte -> promesse d'adresse audio
  const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  let player = null;
  // À appeler pendant un toucher : débloque la lecture audio pour les étapes suivantes.
  function unlockPlayer() {
    if (!player) { player = new Audio(); player.preload = 'auto'; }
    try { player.src = SILENCE; const pr = player.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
  }
  function voiceUrl(text) {
    if (session.mode !== 'remote' || aiVoice === false || localStorage.getItem('duo.novoice') === '1') return Promise.resolve(null);
    if (!voiceCache[text]) voiceCache[text] = API.remote.voice(session, text).then((r) => {
      if (r.url) { aiVoice = true; return r.url; }
      if (r.error !== 'network') aiVoice = false; // pas de clé, quota atteint ou refus : voix du téléphone
      delete voiceCache[text]; return null;
    });
    return voiceCache[text];
  }
  function stopStory() {
    if (canSpeak()) speechSynthesis.cancel();
    if (player) { try { player.pause(); } catch (e) {} player.onended = player.onerror = null; }
    if (!story) return;
    clearInterval(story.tick); story.playing = false; story.token = null;
    if (story.lock) { story.lock.release().catch(() => {}); story.lock = null; }
  }
  const voiceKind = () => (aiVoice === true && localStorage.getItem('duo.novoice') !== '1' ? 'Voix réaliste générée par IA.' : (canSpeak() ? 'Voix de synthèse du téléphone.' : 'Sans voix : les étapes avancent seules.'));
  const countText = () => (!story.playing ? (story.i === story.s.steps.length - 1 && !story.left ? 'Fin de l\'histoire' : 'En pause') : (story.left > 0 ? `Prenez votre temps… ${story.left} s` : 'Écoutez…'));
  // Lit l'étape, laisse le temps de la vivre, puis passe à la suivante.
  function playStep() {
    const step = story.s.steps[story.i];
    clearInterval(story.tick); story.left = 0; story.playing = true; viewStory();
    if (!story.lock && navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (story) story.lock = l; else l.release(); }).catch(() => {});
    const token = story.token = Math.random();
    const after = () => {
      if (!story || story.token !== token || !story.playing) return;
      if (!step.p) { story.playing = false; return viewStory(); }
      story.left = step.p; const c = document.getElementById('cnt'); if (c) c.textContent = countText();
      story.tick = setInterval(() => {
        if (!story || story.token !== token) return;
        story.left--;
        if (story.left > 0) { const el = document.getElementById('cnt'); if (el) el.textContent = countText(); return; }
        clearInterval(story.tick);
        if (story.i < story.s.steps.length - 1) { story.i++; playStep(); } else { story.playing = false; viewStory(); }
      }, 1000);
    };
    const text = storyText(step.t);
    const device = () => {
      if (!story || story.token !== token) return;
      if (canSpeak()) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text); const v = pickVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'fr-FR';
        u.rate = Number(localStorage.getItem('duo.rate') || 0.85); u.pitch = 0.95;
        u.onend = after; u.onerror = after;
        speechSynthesis.speak(u);
      } else setTimeout(after, 5000); // sans voix : on laisse le temps de lire
    };
    if (canSpeak()) speechSynthesis.cancel();
    if (player) { try { player.pause(); } catch (e) {} player.onended = player.onerror = null; }
    voiceUrl(text).then((url) => {
      if (!story || story.token !== token) return;
      const label = document.getElementById('voicekind'); if (label) label.textContent = voiceKind();
      if (!url || !player) return device();
      player.onended = after; player.onerror = device;
      player.src = url; player.playbackRate = localStorage.getItem('duo.rate') === '0.75' ? 0.9 : 1;
      const pr = player.play(); if (pr && pr.catch) pr.catch(device);
      // On prépare l'étape suivante pendant l'écoute, pour enchaîner sans attente.
      const next = story.s.steps[story.i + 1]; if (next) voiceUrl(storyText(next.t));
    });
  }
  function viewStories() {
    const me = state.me.name, other = state.partner ? state.partner.name : 'Ma moitié';
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="games">← Jeux</button><h1>Histoires guidées</h1>
      <p class="muted small" style="margin:6px 0 14px">Posez le téléphone près de vous et montez le son. Une voix lit chaque étape, puis vous laisse le temps de la vivre. Un mot arrête tout : « pause ».</p>
      <div class="card"><h3>Qui se laisse faire ce soir ?</h3>
        <div class="seg" style="margin-top:12px" role="group" aria-label="Qui reçoit"><button data-act="storyrecv" data-v="1" class="${storyRecv === 1 ? 'on' : ''}">${esc(other)}</button><button data-act="storyrecv" data-v="0" class="${storyRecv === 0 ? 'on' : ''}">${esc(me)}</button></div></div>
      <div class="stack" style="margin-top:16px">${STORIES.map((x) => `<div class="card" style="background:${st('i' + x.level).card};border-color:transparent">
        <div>${tagHTML({ cat: 'i' + x.level })} <span class="tag plain">${x.minutes} min environ</span></div>
        <div class="qtext" style="font-family:var(--serif);font-size:1.3rem;margin:12px 0 6px">${esc(x.title)}</div>
        <p style="margin:0 0 6px">${esc(x.intro)}</p><p class="small muted" style="margin:0 0 12px">À prévoir : ${esc(x.needs)}.</p>
        <button class="btn" data-act="storyplay" data-id="${x.id}">Écouter</button></div>`).join('')}</div>
      <p class="small muted center" style="margin-top:14px">Voix réaliste générée par IA quand elle est disponible, sinon voix de synthèse du téléphone.</p>`);
  }
  function viewStory() {
    if (!story) return viewStories();
    const n = story.s.steps.length; const vs = frVoices(); const cur = pickVoice(); const rate = localStorage.getItem('duo.rate') || '0.85';
    const y = window.scrollY;
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="stories">← Histoires</button>
      <div class="storybox" style="background:${st('i' + story.s.level).card}">
        <div class="small muted">${esc(story.s.title)} · étape ${story.i + 1} sur ${n}</div>
        <div class="track" style="margin:10px 0 18px"><i class="fill" style="display:block;height:100%;width:${Math.round((story.i + 1) / n * 100)}%;background:var(--terra);border-radius:99px"></i></div>
        <p class="storytext" aria-live="polite">${esc(storyText(story.s.steps[story.i].t))}</p>
        <p id="cnt" class="small muted" style="margin:14px 0 0">${countText()}</p>
      </div>
      <div class="mactions" style="margin-top:14px">
        <button data-act="storyprev" ${story.i === 0 ? 'disabled' : ''}>◀ Précédent</button>
        <button data-act="storytoggle" class="on">${story.playing ? 'Pause' : (story.i === n - 1 && !story.playing && story.left === 0 ? 'Réécouter' : 'Reprendre')}</button>
        <button data-act="storynext" ${story.i === n - 1 ? 'disabled' : ''}>Suivant ▶</button>
      </div>
      <div class="card" style="margin-top:16px"><h3>Voix</h3>
        ${vs.length > 1 ? `<label for="voice" style="margin-top:10px">Choix de la voix</label><select id="voice" data-change="voice">${vs.map((v) => `<option value="${esc(v.name)}" ${cur && cur.name === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>` : ''}
        <div class="seg" style="margin-top:12px" role="group" aria-label="Vitesse"><button data-act="storyrate" data-v="0.75" class="${rate === '0.75' ? 'on' : ''}">Lente</button><button data-act="storyrate" data-v="0.85" class="${rate !== '0.75' ? 'on' : ''}">Posée</button></div>
        ${aiVoice === true ? `<div class="seg" style="margin-top:12px" role="group" aria-label="Type de voix"><button data-act="storyvoice" data-v="ia" class="${localStorage.getItem('duo.novoice') !== '1' ? 'on' : ''}">Voix réaliste</button><button data-act="storyvoice" data-v="tel" class="${localStorage.getItem('duo.novoice') === '1' ? 'on' : ''}">Voix du téléphone</button></div>` : ''}
        <p class="small muted" style="margin:10px 0 0"><span id="voicekind">${voiceKind()}</span>${aiVoice === true ? '' : ' Les voix dites « améliorées » ou « naturelles », à télécharger dans les réglages du téléphone, sont plus agréables.'}</p></div>`);
    window.scrollTo(0, y);
  }

  function viewAddq() {
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="deck">← Questions</button><h1>Ta question du jour</h1>${addFormHTML()}`);
  }

  function viewExplain() {
    const creator = state.me.role === 1 ? state.me.name : (state.partner && state.partner.name);
    app.innerHTML = shell(`<button class="linkbtn" data-act="tab" data-v="settings">← Réglages</button><div class="stack-lg" style="margin-top:8px">${explainHTML(creator, state.welcome)}</div>`);
  }

  function viewShare() {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML('Votre espace est prêt', "Relis ton mot, puis envoie l'invitation.")}
      <div class="card rose"><h3>Ton mot d'accueil</h3>
        <p class="small" style="margin:6px 0 10px">C'est la première chose que ta moitié lira. Adapte-le à ta façon de lui parler.</p>
        <form class="stack" data-form="welcome"><textarea name="welcome" maxlength="2000" aria-label="Mot d'accueil" style="min-height:220px">${esc(state.welcome || DEFAULT_WELCOME)}</textarea>
          <button class="btn ghost" type="submit">Enregistrer mon mot</button></form></div>
      <div class="codebox">${esc(fmtCode(state.code))}</div>
      <div class="stack"><button class="btn" data-act="share">Envoyer l'invitation</button>
      <button class="btn ghost" data-act="tab" data-v="deck">Commencer à répondre</button></div>
      ${pushSupported() && localStorage.getItem('duo.push') !== '1' ? `<div class="card sage"><h3>Être prévenu(e) quand elle répond</h3>
        <p class="small" style="margin:6px 0 12px">Notifications discrètes : texte neutre, sans prénom ni détail, sans son.</p>
        <button class="btn ghost" data-act="pushon">Autoriser les notifications</button></div>` : ''}</main>`;
  }

  function viewPin() {
    const titles = { unlock: 'Entre ton code', set1: 'Choisis un code à 4 chiffres', set2: 'Confirme ton code' };
    app.innerHTML = `<main class="pin">
      <div class="brand">Entre <i>nous</i></div>
      <h2 style="margin-top:20px">${titles[pin.mode]}</h2>
      <div class="dots" aria-label="${pin.buf.length} chiffre(s) saisi(s)">${[0, 1, 2, 3].map((i) => `<span class="${i < pin.buf.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-act="key" data-v="${n}">${n}</button>`).join('')}
        <button class="blank" aria-hidden="true" tabindex="-1"></button><button data-act="key" data-v="0">0</button><button data-act="key" data-v="del" aria-label="Effacer">⌫</button></div>
      ${pin.mode === 'unlock' && localStorage.getItem(BIO_KEY) && window.PublicKeyCredential ? '<button class="btn ghost" style="margin-top:24px;max-width:300px" data-act="biounlock">Empreinte ou visage</button>' : ''}
      ${pin.mode === 'unlock' ? `<form data-form="pinreset" style="margin-top:28px" class="stack"><p class="small muted">Code oublié ? Saisis votre code couple pour le réinitialiser.</p>
        <input name="code" class="code-input" type="text" maxlength="9" aria-label="Code couple" autocomplete="off"><button class="btn quiet" type="submit">Réinitialiser</button></form>`
        : '<button class="btn quiet" style="margin-top:20px" data-act="pincancel">Annuler</button>'}</main>`;
  }

  /* ---------- navigation ---------- */
  function render() {
    window.scrollTo(0, 0);
    if (pin) return viewPin();
    if (view === 'install') return viewInstall();
    if (!session) {
      if (view === 'create') return viewCreate(false);
      if (view === 'createLocal') return viewCreate(true);
      if (view === 'join') return viewJoin();
      if (view === 'restore') return viewRestore();
      if (view === 'invite' && invite) return viewInvite();
      return viewLanding();
    }
    if (state && !state.config && view !== 'share') return viewConfig();
    ({ deck: viewDeck, matches: viewMatches, progress: viewProgress, answers: viewAnswers, settings: viewSettings, explain: viewExplain, addq: viewAddq, config: viewConfig, stories: viewStories, story: viewStory, games: viewGames, cards: viewCards, mycards: viewMyCards, share: viewShare }[view] || viewDeck)();
  }

  async function enter(s, firstView) {
    session = s; API.saveSession(s);
    await refresh();
    history.replaceState(null, '', location.pathname);
    view = firstView || 'deck'; current = null; render();
  }

  async function share() {
    const text = "J'ai préparé quelque chose pour nous deux. Ouvre ce lien quand tu as un moment tranquille :";
    const url = inviteLink();
    try {
      if (navigator.share) await navigator.share({ title: 'Entre nous', text, url });
      else { await navigator.clipboard.writeText(text + ' ' + url); toast('Lien copié'); }
    } catch (e) { /* partage annulé */ }
  }

  /* ---------- actions ---------- */
  const actions = {
    go(el) { view = el.dataset.v; render(); },
    async tab(el) {
      if (story) { stopStory(); story = null; }
      stopGameTimers();
      if (el.dataset.v === 'cards' || el.dataset.v === 'mycards') { // le jeu a ses propres données
        try { await gameLoad(); } catch (e) { return toast(e.message || 'Connexion impossible'); }
        view = el.dataset.v; editing = null; return render();
      }
      if (el.dataset.v !== 'matches' || view !== 'matches') recent = new Set();
      view = el.dataset.v; editing = null; confirmOut = false; confirmDel = false; render();
      try { await refresh(); if (view !== 'deck') render(); } catch (e) {}
    },
    async answer(el) {
      const qid = el.dataset.q, v = Number(el.dataset.v);
      const before = new Set(state.matches.map((m) => m.q));
      const noteEl = document.getElementById('note');
      const note = noteEl ? noteEl.value.trim() : (state.notes[qid] || '');
      state.answers[qid] = v;
      if (note) state.notes[qid] = note; else delete state.notes[qid];
      setPrefs({ later: prefs().later.filter((x) => x !== qid) });
      if (view === 'deck') { if (qmap[qid]) track(qmap[qid], v); current = null; }
      editing = null; render();
      try {
        await api().setAnswer(session, qid, v, note);
        await refresh();
        const fresh = announceNew();
        if (fresh && fresh.length) api().notify(session, 'match', fresh[0].key);
        if (view !== 'deck') render(); else document.querySelector('.tabs') && (document.querySelector('.tabs').outerHTML = shellTabs());
      } catch (e) { toast(e.message); }
    },
    help(el) {
      const box = document.getElementById('help'); if (!box) return;
      box.hidden = !box.hidden; el.setAttribute('aria-expanded', String(!box.hidden));
    },
    skipday() { localStorage.setItem('duo.askday', todayKey()); render(); },
    async savenote(el) {
      const qid = el.dataset.q; const note = document.getElementById('note').value.trim();
      if (note) state.notes[qid] = note; else delete state.notes[qid];
      await api().setAnswer(session, qid, state.answers[qid], note);
      editing = null; await refresh(); render(); toast(note ? 'Mot enregistré' : 'Mot retiré');
    },
    later() {
      if (!current) return;
      const l = prefs().later.filter((x) => x !== current.id); l.push(current.id);
      setPrefs({ later: l, lastId: null, lastKind: current.kind }); current = null; render();
    },
    edit(el) { editing = el.dataset.q; viewAnswers(); },
    async clear(el) {
      const qid = el.dataset.q; delete state.answers[qid]; delete state.notes[qid]; editing = null; render();
      try { await api().setAnswer(session, qid, null); await refresh(); render(); } catch (e) { toast(e.message); }
    },
    share,
    async install() {
      if (deferredInstall) {
        const ev = deferredInstall; deferredInstall = null;
        ev.prompt(); try { await ev.userChoice; } catch (e) {}
        return render();
      }
      view = 'install'; render();
    },
    noinstall() { localStorage.setItem('duo.noinstall', '1'); render(); },
    async mylink() {
      const url = location.origin + location.pathname + '?k=' + session.token;
      try { await navigator.clipboard.writeText(url); toast('Lien personnel copié'); } catch (e) { toast(url); }
    },
    async switch() {
      session.token = 1 - session.token; API.saveSession(session); openThread = null; openMatch = null; tonight = null;
      await refresh(); view = 'deck'; current = null; render();
      toast('Au tour de ' + state.me.name);
    },
    async delq(el) {
      try { await api().deleteQuestion(session, el.dataset.id); await refresh(); render(); toast('Question supprimée'); } catch (e) { toast(e.message); }
    },
    async pin(el) { const m = state.matches.find((x) => x.key === el.dataset.k); if (!m) return; await api().setMatchFlag(session, m.key, 'pin', !m.pin_mine); await refresh(); render(); },
    async done(el) {
      const m = state.matches.find((x) => x.key === el.dataset.k); if (!m) return;
      await api().setMatchFlag(session, m.key, 'done', !m.done_at); await refresh(); render();
      toast(m.done_at ? 'Remis dans vos envies' : 'Ajouté à vos souvenirs');
    },
    async pushon() {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { render(); return toast('Notifications refusées : autorise-les dans les réglages du téléphone'); }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(await API.remote.pushKey()) });
        await API.remote.savePushSub(session, sub.toJSON());
        localStorage.setItem('duo.push', '1'); render(); toast('Notifications activées');
      } catch (e) { toast("Impossible d'activer les notifications sur cet appareil"); }
    },
    nopush() { localStorage.setItem('duo.nopush', '1'); render(); },
    async pushoff() {
      try {
        const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
        if (sub) { await API.remote.deletePushSub(session, sub.endpoint); await sub.unsubscribe(); }
      } catch (e) {}
      localStorage.removeItem('duo.push'); render(); toast('Notifications désactivées');
    },
    gmode(el) { gameSetup.mode = el.dataset.v; viewCardsSetup(); },
    gsex1(el) { gameSetup.sex[1] = el.dataset.v; viewCardsSetup(); },
    gsex2(el) { gameSetup.sex[2] = el.dataset.v; viewCardsSetup(); },
    gtoy(el) { gameSetup.toy = el.dataset.v === '1'; viewCardsSetup(); },
    gstartlvl(el) { gameSetup.lvl = Number(el.dataset.v); viewCardsSetup(); },
    async gamestart() {
      const s0 = gameSetup; if (s0.mode === 'duo' && session.mode !== 'remote') s0.mode = 'solo';
      G = { on: true, mode: s0.mode, sex: s0.sex, toy: s0.toy, lvl: s0.lvl, turn: myRole, card: null, pen: null, drawn: [], tEnd: null, v: 0 };
      await gameSave(); viewCards();
    },
    async gamedraw() {
      if (!G || !myTurn() || gameBusy) return; gameBusy = true;
      try {
        const pool = cardPool(); if (!pool.length) return viewCards();
        G.card = pool[Math.floor(Math.random() * pool.length)]; G.drawn = (G.drawn || []).concat(G.card); G.pen = null; G.tEnd = null;
        viewCards(); await gameSave();
      } finally { gameBusy = false; }
    },
    async gamenext() { if (!G || !myTurn()) return; G.card = null; G.pen = null; G.tEnd = null; G.turn = other(G.turn); viewCards(); await gameSave(); },
    async gamepass() { if (!G || !myTurn()) return; G.pen = Math.floor(Math.random() * PENALTIES.length); G.tEnd = null; viewCards(); await gameSave(); },
    async gametimer() { const c = G && G.card && findCard(G.card); if (!c || !c.d) return; G.tEnd = Date.now() + c.d * 1000; viewCards(); await gameSave(); },
    async gamelvl(el) { if (!G) return; G.lvl = el.dataset.v === 'up' ? Math.min(4, G.lvl + 1) : Number(el.dataset.v); viewCards(); await gameSave(); if (el.dataset.v === 'up') toast('Niveau ' + LEVELS[G.lvl].toLowerCase()); },
    async gameshuffle() { if (!G) return; G.drawn = []; viewCards(); await gameSave(); toast('Paquet remélangé'); },
    async gameend() { if (!G) return; stopGameTimers(); G = { on: false, v: (G.v || 0) + 1 }; await api().gameSet(session, G); G = null; gameSetup = null; viewCards(); },
    async delcard(el) { await api().cardDel(session, el.dataset.id); await gameLoad(); viewMyCards(); toast('Carte retirée'); },
    // Vide la mémoire de l'appli sur ce téléphone et recharge la dernière version (les réponses ne sont pas touchées).
    async update() {
      toast('Mise à jour…');
      try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); } } catch (e) {}
      try { if (navigator.serviceWorker) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.update().catch(() => {}))); } } catch (e) {}
      location.replace(location.pathname + '?maj=' + Date.now());
    },
    storyrecv(el) { storyRecv = Number(el.dataset.v); viewStories(); },
    storyplay(el) {
      const s0 = STORIES.find((x) => x.id === el.dataset.id); if (!s0) return;
      unlockPlayer();
      story = { s: s0, i: 0, recv: storyRecv, playing: false, left: 0 }; view = 'story'; window.scrollTo(0, 0); playStep();
    },
    storytoggle() { if (!story) return; if (story.playing) { stopStory(); viewStory(); } else { unlockPlayer(); playStep(); } },
    storynext() { if (story && story.i < story.s.steps.length - 1) { unlockPlayer(); story.i++; playStep(); } },
    storyprev() { if (story && story.i > 0) { unlockPlayer(); story.i--; playStep(); } },
    storyvoice(el) { if (el.dataset.v === 'ia') localStorage.removeItem('duo.novoice'); else localStorage.setItem('duo.novoice', '1'); if (story && story.playing) { unlockPlayer(); playStep(); } else viewStory(); },
    storyrate(el) { localStorage.setItem('duo.rate', el.dataset.v); if (story && story.playing) playStep(); else viewStory(); },
    openmatch(el) {
      const k = el.dataset.k; const closing = openMatch === k || openThread === k;
      openMatch = closing ? null : k; if (closing || openThread !== k) { openThread = null; }
      const y = window.scrollY; viewMatches(); window.scrollTo(0, y);
      if (!closing) { const c = document.querySelector('.match.billet'); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({ block: 'start' }); }
    },
    thread(el) {
      const m = state.matches.find((x) => x.key === el.dataset.k);
      openThread = openThread === el.dataset.k ? null : el.dataset.k; openMatch = el.dataset.k;
      const y = window.scrollY; viewMatches(); window.scrollTo(0, y); },
    opennote(el) { const o = prefs().opened || []; o.push(el.dataset.k); setPrefs({ opened: o }); const y = window.scrollY; viewMatches(); window.scrollTo(0, y); },
    tonight(el) {
      const pool = activeMatches().filter((m) => qmap[m.q].kind === el.dataset.v && m.key !== tonight);
      if (!pool.length) return toast(el.dataset.v === 'q' ? 'Pas encore d\'autre envie du quotidien' : 'Pas encore d\'autre envie intime');
      tonight = pool[Math.floor(Math.random() * pool.length)].key; viewMatches(); window.scrollTo(0, 0);
    },
    async bioon() {
      try {
        const cred = await navigator.credentials.create({ publicKey: {
          challenge: rnd(32), rp: { name: 'Entre nous', id: location.hostname },
          user: { id: rnd(16), name: 'entre-nous', displayName: 'Entre nous' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
        localStorage.setItem(BIO_KEY, b64(cred.rawId)); render(); toast('Déverrouillage biométrique activé');
      } catch (e) { toast("Ce téléphone n'a pas permis d'activer l'empreinte ou le visage"); }
    },
    biooff() { localStorage.removeItem(BIO_KEY); render(); toast('Déverrouillage biométrique désactivé'); },
    async biounlock() {
      try {
        await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
          allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(BIO_KEY)) }] } });
        pin = null; await start();
      } catch (e) { toast('Non reconnu : utilise ton code'); }
    },
    async delme() {
      if (!confirmDel) { confirmDel = true; return render(); }
      await api().deleteMe(session); confirmDel = false; confirmOut = true; actions.logout();
    },
    pinset() { pin = { mode: 'set1', buf: '', first: '' }; render(); },
    pinoff() { localStorage.removeItem(PIN_KEY); localStorage.removeItem(BIO_KEY); render(); toast('Code retiré'); },
    pincancel() { pin = null; render(); },
    async key(el) {
      const k = el.dataset.v;
      if (k === 'del') pin.buf = pin.buf.slice(0, -1); else if (pin.buf.length < 4) pin.buf += k;
      viewPin();
      if (pin.buf.length < 4) return;
      const code = pin.buf;
      if (pin.mode === 'set1') { pin = { mode: 'set2', buf: '', first: code }; return viewPin(); }
      if (pin.mode === 'set2') {
        if (code !== pin.first) { pin = { mode: 'set1', buf: '', first: '' }; viewPin(); return toast('Les deux codes ne correspondent pas'); }
        localStorage.setItem(PIN_KEY, await sha(code)); pin = null; render(); return toast('Code enregistré');
      }
      if ((await sha(code)) === localStorage.getItem(PIN_KEY)) { pin = null; return start(); }
      pin.buf = ''; viewPin(); toast('Code incorrect');
    },
    logout() {
      if (!confirmOut) { confirmOut = true; return render(); }
      if (localStorage.getItem('duo.push') === '1' && session.mode === 'remote') {
        const old = session; // cet appareil ne doit plus recevoir les notifications de cet espace
        navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then((sub) => { if (sub) { API.remote.deletePushSub(old, sub.endpoint).catch(() => {}); sub.unsubscribe(); } }).catch(() => {});
      }
      localStorage.removeItem('duo.push');
      if (session.mode === 'local') { API.clearLocal(); localStorage.removeItem('duo.prefs.l0'); localStorage.removeItem('duo.prefs.l1'); }
      else localStorage.removeItem('duo.prefs.r');
      API.clearSession(); localStorage.removeItem(PIN_KEY); localStorage.removeItem(BIO_KEY);
      session = null; state = null; confirmOut = false; view = 'landing'; render();
    }
  };

  // Animation de match : les deux cercles se rejoignent.
  // Bandeau animé en haut de l'écran : il n'interrompt pas les réponses et s'efface seul.
  function banner(title, text, onTap) {
    document.querySelectorAll('.overlay').forEach((x) => x.remove());
    const o = document.createElement('button'); o.className = 'overlay'; o.setAttribute('aria-label', title);
    o.innerHTML = `<span class="rings big" aria-hidden="true"><span></span><span></span></span>
      <span class="ovtext"><b>${esc(title)}</b><span class="dq">${esc(text)}</span></span>`;
    o.addEventListener('click', () => { o.remove(); onTap(); });
    document.body.appendChild(o);
    setTimeout(() => o.remove(), 4200);
  }
  function celebrate(qid, count) {
    const q = qmap[qid]; if (!q) return;
    banner(count > 1 ? count + ' nouveaux matchs' : "C'est un match", q.text, () => { view = 'matches'; render(); });
  }
  const b64url = (str) => { const pad = '='.repeat((4 - (str.length % 4)) % 4); return Uint8Array.from(atob((str + pad).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); };
  // Une seule invitation à la fois en haut des questions : installer, puis autoriser les notifications, puis la question du jour.
  function promoHTML(done) {
    const row = (title, text, act, label, attrs, skip) => `<div class="promo"><div><b>${title}</b><span>${text}</span></div>
      <div class="promo-act"><button class="btn" data-act="${act}" ${attrs || ''}>${label}</button><button class="promo-x" data-act="${skip}" aria-label="Plus tard">×</button></div></div>`;
    if (!standalone() && !localStorage.getItem('duo.noinstall')) return row("Installer l'appli", "Une icône sur ton écran d'accueil.", 'install', 'Installer', '', 'noinstall');
    if (session.mode === 'remote' && pushSupported() && localStorage.getItem('duo.push') !== '1' && !localStorage.getItem('duo.nopush') && Notification.permission !== 'denied') {
      return row('Notifications discrètes', 'Texte neutre, sans prénom ni détail, sans son.', 'pushon', 'Autoriser', '', 'nopush');
    }
    if (state.can_add && done >= SOFT_START && localStorage.getItem('duo.askday') !== todayKey()) {
      return row('Ta question du jour', "Glisse une proposition de ton cru, sans que l'autre sache qu'elle vient de toi.", 'tab', 'Proposer', 'data-v="addq"', 'skipday');
    }
    return '';
  }
  function notifHTML() {
    if (session.mode !== 'remote') return '';
    const on = localStorage.getItem('duo.push') === '1';
    let body;
    if (!pushSupported()) body = `<p class="small muted" style="margin-top:8px">${isIOS && !standalone() ? "Sur iPhone, les notifications ne fonctionnent qu'une fois l'appli installée sur l'écran d'accueil. Installe-la, puis reviens ici." : "Ce navigateur ne permet pas les notifications."}</p>`;
    else body = `<p class="small muted" style="margin-top:8px">${on ? 'Activées sur cet appareil.' : 'Pour être prévenu(e) sans ouvrir l\'appli.'} Elles restent discrètes : un texte neutre (« Tu as un nouveau message » ou « Du nouveau vous attend »), sans prénom, sans le contenu du message ni la proposition, et sans son. Pour les matchs, au plus une toutes les 6 heures.</p>
      <button class="btn ghost" data-act="${on ? 'pushoff' : 'pushon'}">${on ? 'Désactiver les notifications' : 'Activer les notifications'}</button>`;
    return `<div class="card"><h3>Notifications</h3>${body}</div>`;
  }
  const b64 = (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
  const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));

  function shellTabs() {
    const tmp = document.createElement('div'); tmp.innerHTML = shell(''); return tmp.querySelector('.tabs').outerHTML;
  }

  const forms = {
    async create(f) { const r = await API.remote.createCouple(f.name.value, DEFAULT_WELCOME, readConfig(f)); await enter({ mode: 'remote', token: r.token }, 'share'); },
    async createLocal(f) { await API.local.createCouple(f.name.value.trim(), DEFAULT_WELCOME, f.partner.value.trim(), readConfig(f)); await enter({ mode: 'local', token: 0 }); },
    async code(f) {
      const code = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const inv = await API.remote.getInvite(code);
      if (!inv) throw new Error('Code inconnu. Vérifie-le auprès de ta moitié.');
      invite = Object.assign({ code }, inv); view = 'invite'; render();
    },
    async join(f) {
      const cfg = readConfig(f); const r = await API.remote.joinCouple(invite.code, f.name.value);
      if (!sameConfig(cfg, invite.config)) { try { await API.remote.setConfig({ token: r.token }, cfg); } catch (e) {} }
      await enter({ mode: 'remote', token: r.token });
    },
    async config(f) {
      await api().setConfig(session, readConfig(f)); await refresh();
      setPrefs({ cfgAt: state.config && state.config.at }); current = null; view = view === 'config' ? 'settings' : view; render(); toast('Situation enregistrée : les questions s\'adaptent');
    },
    async msg(f) {
      const key = f.key.value; await api().postMessage(session, key, f.body.value.trim());
      api().notify(session, 'message', key);
      await refresh(); openThread = key; openMatch = key; const y = window.scrollY; viewMatches(); window.scrollTo(0, y);
    },
    async addcard(f) {
      await api().cardAdd(session, Number(f.level.value), f.text.value.trim()); await gameLoad(); viewMyCards(); toast('Carte glissée dans le paquet');
    },
    async restore(f) {
      const m = f.link.value.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      if (!m) throw new Error('Lien personnel non reconnu');
      try { await enter({ mode: 'remote', token: m[0] }); }
      catch (e) { API.clearSession(); session = null; throw new Error('Lien personnel inconnu'); }
    },
    async addq(f) { await api().addQuestion(session, f.text.value.trim(), f.cat.value); await refresh(); if (view === 'addq') view = 'deck'; render(); toast('Question ajoutée parmi les autres'); },
    async welcome(f) { await api().setWelcome(session, f.welcome.value); state.welcome = f.welcome.value; toast("Mot d'accueil enregistré"); },
    async pinreset(f) {
      const typed = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const s = API.session(); const st = await API.for(s).getState(s);
      if (typed !== st.code) throw new Error('Code couple incorrect');
      localStorage.removeItem(PIN_KEY); localStorage.removeItem(BIO_KEY); pin = null; toast('Code PIN retiré'); await start();
    }
  };

  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = actions[el.dataset.act]; if (!fn) return;
    Promise.resolve(fn(el)).catch((err) => toast(err.message || 'Une erreur est survenue'));
  });
  app.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]'); if (!el) return;
    if (el.dataset.change === 'voice') { localStorage.setItem('duo.voice', el.value); if (story && story.playing) playStep(); }
  });
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { if (view === 'story' && story && !story.playing) viewStory(); };
  app.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault();
    const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    forms[f.dataset.form](f).catch((err) => toast(err.message || 'Une erreur est survenue')).finally(() => { if (btn) btn.disabled = false; });
  });
  document.addEventListener('visibilitychange', sync);
  setInterval(sync, 25000);

  /* ---------- démarrage ---------- */
  async function start() {
    const params = new URLSearchParams(location.search);
    try {
      if (session) {
        await refresh(); history.replaceState(null, '', location.pathname); render(); announceNew(); return;
      }
      if (API.configured && params.get('k')) return await enter({ mode: 'remote', token: params.get('k') });
      if (API.configured && params.get('c')) {
        const code = params.get('c').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const inv = await API.remote.getInvite(code);
        if (inv) { invite = Object.assign({ code }, inv); view = 'invite'; }
        else toast('Ce lien d\'invitation n\'est plus valable');
      }
    } catch (e) {
      if (session && /inconnue/i.test(e.message)) { API.clearSession(); session = null; }
      else if (session) { app.innerHTML = `<main class="page center"><div class="empty"><h2>Connexion impossible</h2><p style="margin-top:10px">Vérifie ta connexion internet.</p></div><button class="btn" onclick="location.reload()">Réessayer</button></main>`; return; }
      else toast(e.message);
    }
    render();
  }

  if (session && localStorage.getItem(PIN_KEY)) { pin = { mode: 'unlock', buf: '', first: '' }; render(); }
  else start();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {}));
  }
})();
