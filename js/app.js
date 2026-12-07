(function () {
  'use strict';
  const API = window.API, CATS = window.CATS, QDATA = window.QDATA, IDEAS = window.IDEAS;
  const NOTES = window.NOTES || {}, CAT_NOTES = window.CAT_NOTES || {};
  const PAIR = {}; (window.PAIRS || []).forEach((p) => { PAIR[p[0]] = p[1]; PAIR[p[1]] = p[0]; });
  const SOFT_START = 10; // les premières questions ne sont jamais intimes
  const CAT_KEYS = ['so', 'ma', 'pr', 'co', 'i1', 'i2', 'i3', 'i4'];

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
  let lastKind = 'i';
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

  function buildQuestions() {
    questions = [];
    Object.keys(QDATA).forEach((cat) => QDATA[cat].forEach((text, i) => {
      questions.push({ id: cat + String(i + 1).padStart(2, '0'), cat, text, kind: CATS[cat].kind, level: CATS[cat].level });
    }));
    // Une question personnelle ressemble à n'importe quelle autre : seul(e) son auteur(e) la reconnaît.
    (state.custom || []).forEach((c) => { const cat = CATS[c.cat] ? c.cat : 'so';
      questions.push({ id: 'x:' + c.id, cat, text: c.text, kind: CATS[cat].kind, level: CATS[cat].level, mine: !!c.mine }); });
    qmap = {}; questions.forEach((q) => { qmap[q.id] = q; });
  }

  async function refresh() {
    state = await api().getState(session);
    state.notes = state.notes || {};
    buildQuestions();
  }

  const answeredIn = (cat) => questions.filter((q) => q.cat === cat && state.answers[q.id] != null).length;
  function unlockedLevel() {
    if (prefs().mode !== 'progressif') return 4;
    let lvl = 1;
    while (lvl < 4 && answeredIn('i' + lvl) >= UNLOCK) lvl++;
    return lvl;
  }

  function pick() {
    const p = prefs(); const later = new Set(p.later); const max = unlockedLevel();
    let pool = questions.filter((q) => state.answers[q.id] == null && (q.kind === 'q' || q.level <= max));
    // Démarrage en douceur : rien d'intime avant d'avoir répondu à quelques questions du quotidien.
    if (Object.keys(state.answers).length < SOFT_START) { const soft = pool.filter((q) => q.kind === 'q'); if (soft.length) pool = soft; }
    const fresh = pool.filter((q) => !later.has(q.id));
    const src = fresh.length ? fresh : pool;
    if (!src.length) return null;
    let cands = src;
    if (p.mode === 'progressif') { // alterne quotidien / intime ; en mode libre, tirage entièrement aléatoire
      const want = lastKind === 'q' ? 'i' : 'q';
      cands = src.filter((q) => q.kind === want);
      if (!cands.length) cands = src;
    }
    const q = cands[Math.floor(Math.random() * cands.length)];
    lastKind = q.kind;
    return Object.assign({ fromLater: !fresh.length }, q);
  }

  const unseenCount = () => { const seen = new Set(prefs().seen); return state.matches.filter((m) => !seen.has(m.q)).length; };

  function helpFor(q) {
    let t = NOTES[q.id] || CAT_NOTES[q.cat] || '';
    const o = PAIR[q.id];
    if (o && qmap[o]) t += ` Cette proposition a son miroir : « ${qmap[o].text} ». Vous matchez si l'un a envie de l'une et l'autre de l'autre.`;
    return t;
  }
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
  const tagHTML = (q) => `<span class="tag ${q.kind === 'i' ? 'i' : ''}">${esc(CATS[q.cat].label)}</span>`;

  function explainHTML(creator, welcome) {
    return `
      <div class="card rose">
        <div class="letter">${esc(welcome || DEFAULT_WELCOME)}</div>
        ${creator ? `<div class="letter-sign">${esc(creator)}</div>` : ''}
      </div>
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
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>'
  };
  function shell(inner) {
    const n = unseenCount();
    const tab = (id, label) => `<button data-act="tab" data-v="${id}" class="${view === id ? 'on' : ''}" ${view === id ? 'aria-current="page"' : ''}>${ICONS[id]}${label}${id === 'matches' && n ? `<span class="badge">${n}</span>` : ''}</button>`;
    return `
      <header class="topbar"><div class="brand">Entre <i>nous</i></div>
        <div class="small muted">${esc(state.me.name)}${state.partner ? ' & ' + esc(state.partner.name) : ''}</div></header>
      <main class="page with-tabs">${inner}</main>
      <nav class="tabs" aria-label="Navigation"><div>${tab('deck', 'Questions')}${tab('matches', 'Matchs')}${tab('progress', 'Progression')}${tab('settings', 'Réglages')}</div></nav>`;
  }

  function installHTML(dismissible) {
    if (standalone() || (dismissible && localStorage.getItem('duo.noinstall'))) return '';
    return `<div class="card sage" style="margin-bottom:16px"><h3>Installer l'appli</h3>
      <p class="small" style="margin:6px 0 12px">Une icône sur ton écran d'accueil, en plein écran, comme une vraie appli.</p>
      <button class="btn" data-act="install">Installer sur ce téléphone</button>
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
  function viewLanding() {
    const cfg = API.configured;
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML('Entre <i style="color:var(--terra)">nous</i>', "Un espace à deux pour découvrir ce dont on a envie ensemble, du quotidien à l'intimité.")}
      ${explainHTML('', "Cette appli est une invitation à mieux se connaître, tout en douceur.\n\nChacun répond de son côté à des propositions. On ne découvre que celles qui nous font envie à tous les deux. Le reste demeure secret, pour toujours.")}
      <div class="stack">
        ${cfg ? `<button class="btn" data-act="go" data-v="create">Créer notre espace</button>
                 <button class="btn ghost" data-act="go" data-v="join">J'ai reçu un code</button>
                 <button class="btn quiet" data-act="go" data-v="restore">J'ai déjà un espace</button>` : `<p class="small muted center">La synchronisation entre deux téléphones n'est pas encore activée (voir le fichier README).</p>`}
        <button class="btn ${cfg ? 'quiet' : ''}" data-act="go" data-v="createLocal">Essayer sur cet appareil</button>
        ${standalone() ? '' : '<button class="btn quiet" data-act="install">Installer l\'appli sur ce téléphone</button>'}
        <p class="small muted center">Réservé aux adultes.</p>
      </div></main>`;
  }

  function viewCreate(local) {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML(local ? 'Essai sur cet appareil' : 'Créer notre espace', local ? 'Vous répondez à tour de rôle sur ce téléphone.' : 'Tu recevras un lien à envoyer à ta moitié.')}
      <form class="stack" data-form="${local ? 'createLocal' : 'create'}">
        <div><label for="n1">Ton prénom</label><input id="n1" name="name" type="text" maxlength="40" autocomplete="given-name" required></div>
        ${local ? `<div><label for="n2">Le prénom de ta moitié</label><input id="n2" name="partner" type="text" maxlength="40" required></div>` : ''}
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
      ${heroHTML(`${who} t'invite`, 'Prends une minute pour lire ceci avant de commencer.')}
      ${explainHTML(invite.creator, invite.welcome)}
      ${invite.full ? `<p class="center muted">Cet espace est déjà complet. Si tu l'avais déjà rejoint, utilise ton lien personnel.</p>
        <button class="btn ghost" data-act="go" data-v="landing">Retour à l'accueil</button>` : `
      <form class="stack" data-form="join">
        <div><label for="n1">Ton prénom</label><input id="n1" name="name" type="text" maxlength="40" autocomplete="given-name" required></div>
        <button class="btn" type="submit">Je me lance</button>
        <p class="small muted center">Rien ne presse : tu peux aussi revenir plus tard avec le même lien.</p>
      </form>`}</main>`;
  }

  /* ---------- écrans en session ---------- */
  function viewMode() {
    app.innerHTML = `<main class="page stack-lg">
      ${heroHTML('Quel rythme te convient ?', 'Tu pourras changer à tout moment dans les réglages.')}
      <div class="stack">
        <button class="card" style="text-align:left;width:100%" data-act="mode" data-v="progressif"><h3>Progressif</h3><p class="muted" style="margin:6px 0 0">Les questions intimes commencent tout en douceur. Les niveaux plus osés s'ouvrent au fil de tes réponses.</p></button>
        <button class="card" style="text-align:left;width:100%" data-act="mode" data-v="libre"><h3>Libre</h3><p class="muted" style="margin:6px 0 0">Toutes les questions sont mélangées dès le départ, du plus doux au plus osé.</p></button>
      </div></main>`;
  }

  const choicesHTML = (qid, sel, row) => `<div class="choices ${row ? 'row' : ''}">${[5, 4, 3, 2, 1].map((v) =>
    `<button class="choice v${v} ${sel === v ? 'on' : ''}" data-act="answer" data-q="${esc(qid)}" data-v="${v}" ${sel === v ? 'aria-pressed="true"' : ''}>${LABELS[v]}</button>`).join('')}</div>`;

  function viewDeck() {
    if (!current || state.answers[current.id] != null) current = pick();
    let inner;
    if (!current) {
      const max = unlockedLevel();
      inner = `<div class="empty"><h2>Tu as répondu à tout</h2><p style="margin-top:10px">${max < 4 ? '' : 'Bravo ! '}Tu peux ajouter vos propres questions dans les réglages, ou revoir tes réponses dans la progression.</p></div>
        <button class="btn" data-act="tab" data-v="matches">Voir nos matchs</button>`;
    } else {
      const q = current; const done = Object.keys(state.answers).length;
      inner = `${installHTML(true)}
        ${!state.partner ? `<div class="card sage small" style="margin-bottom:16px">Ta moitié n'a pas encore rejoint l'espace. Tu peux déjà répondre : les matchs apparaîtront ensuite. <button class="linkbtn" data-act="share">Renvoyer l'invitation</button></div>` : ''}
        ${state.can_add && done >= SOFT_START && localStorage.getItem('duo.askday') !== todayKey() ? `<div class="card rose" style="margin-bottom:16px"><h3>Ta question du jour</h3>
          <p class="small" style="margin:6px 0 12px">Chaque jour, tu peux glisser une proposition de ton cru parmi les questions. Ta moitié ne saura pas qu'elle vient de toi.</p>
          <button class="btn" data-act="tab" data-v="addq">Proposer une question</button><button class="btn quiet" data-act="skipday">Pas aujourd'hui</button></div>` : ''}
        <div class="card qcard">
          <div class="rowline"><div>${tagHTML(q)}${q.mine ? ' <span class="tag mine">Ta question</span>' : ''}${q.fromLater ? ' <span class="tag" style="background:var(--line);color:var(--soft)">Mise de côté</span>' : ''}</div>
            <button class="helpbtn" data-act="help" aria-label="Expliquer cette proposition" aria-expanded="false">?</button></div>
          <div><div class="prompt">Est-ce que ça te dirait ?</div><div class="qtext">${esc(q.text)}</div>
            <div id="help" class="helpbox" hidden>${esc(helpFor(q))}</div></div>
        </div>
        ${choicesHTML(q.id, null, false)}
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
    return pre + base;
  }

  function matchHTML(m, isNew) {
    const q = qmap[m.q]; if (!q) return '';
    return `<div class="card match">
      ${tagHTML(q)}${q.mine ? ' <span class="tag mine">Ta question</span>' : ''}${isNew ? '<span class="new-dot" title="Nouveau"></span><span class="small muted"> nouveau</span>' : ''}
      <div class="qtext">${esc(q.text)}</div>
      <div class="levels">
        <span class="chip v${m.mine}">Toi : ${LABELS[m.mine]}</span>
        <span class="chip v${m.theirs}">${esc(state.partner.name)} : ${LABELS[m.theirs]}</span>
      </div>
      ${m.tq && m.tq !== m.q && qmap[m.tq] ? `<p class="small muted" style="margin:8px 0 0">De son côté, ${esc(state.partner.name)} a répondu à : « ${esc(qmap[m.tq].text)} »</p>` : ''}
      ${m.note ? `<div class="mnote"><b>Un mot de ${esc(state.partner.name)}</b><br>${esc(m.note)}</div>` : ''}
      ${state.notes[m.q] ? `<p class="small muted" style="margin:8px 0 0">Ton mot : ${esc(state.notes[m.q])}</p>` : ''}
      <div class="idea"><b>Idée.</b> ${esc(ideaFor(m, q))}</div>
    </div>`;
  }

  function viewMatches() {
    const seen = new Set(prefs().seen);
    const list = state.matches.filter((m) => qmap[m.q]).sort((a, b) => (b.mine + b.theirs) - (a.mine + a.theirs));
    const strong = list.filter((m) => m.mine >= 4 && m.theirs >= 4);
    const explore = list.filter((m) => m.mine === 3 || m.theirs === 3);
    let inner = `<h1>Nos matchs</h1>`;
    if (!state.partner) inner += `<div class="empty">Les matchs apparaîtront dès que ta moitié aura rejoint l'espace et répondu.</div><button class="btn ghost" data-act="share">Envoyer l'invitation</button>`;
    else if (!list.length) inner += `<div class="empty">Pas encore de match. Continuez à répondre chacun de votre côté : ils se dévoileront ici.</div>`;
    else {
      if (strong.length) inner += `<div class="section-title"><h2>Envies partagées</h2><span>${strong.length}</span></div>` + strong.map((m) => matchHTML(m, !seen.has(m.q))).join('');
      if (explore.length) inner += `<div class="section-title"><h2>À explorer ensemble</h2><span>${explore.length}</span></div><p class="small muted">Au moins l'un de vous est curieux, sans être encore sûr.</p>` + explore.map((m) => matchHTML(m, !seen.has(m.q))).join('');
    }
    app.innerHTML = shell(inner);
    setPrefs({ seen: state.matches.map((m) => m.q) });
  }

  function viewProgress() {
    const total = questions.length;
    const done = questions.filter((q) => state.answers[q.id] != null).length;
    const max = unlockedLevel();
    const strong = state.matches.filter((m) => m.mine >= 4 && m.theirs >= 4).length;
    const bars = Object.keys(CATS).map((cat) => {
      const n = questions.filter((q) => q.cat === cat).length; if (!n) return '';
      const a = answeredIn(cat); const c = CATS[cat]; const locked = c.kind === 'i' && c.level > max;
      return `<div class="bar ${c.kind === 'i' ? 'i' : ''} ${locked ? 'locked' : ''}"><div class="row"><span>${esc(c.label)}${locked ? ' · verrouillé' : ''}</span><span>${a} / ${n}</span></div>
        <div class="track"><div class="fill" style="width:${Math.round(a / n * 100)}%"></div></div></div>`;
    }).join('');
    const next = max < 4 ? `<p class="small muted" style="margin-top:14px">Encore ${Math.max(0, UNLOCK - answeredIn('i' + max))} réponse(s) dans « ${CATS['i' + max].label} » pour ouvrir « ${CATS['i' + (max + 1)].label} ».</p>` : '';
    app.innerHTML = shell(`<h1>Progression</h1>
      <div class="duo" style="margin-top:18px">
        <div class="card"><div class="bignum">${done}</div><div class="small muted">réponses sur ${total}</div></div>
        <div class="card rose"><div class="bignum">${state.matches.length}</div><div class="small">matchs, dont ${strong} envie(s) partagée(s)</div></div>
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
          `<div class="rowline"><span class="chip v${v || 1}">${v ? LABELS[v] : 'Mise de côté'}</span><button class="linkbtn" data-act="edit" data-q="${esc(q.id)}">${v ? 'Modifier' : 'Répondre'}</button></div>`}</li>`;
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
        <div class="card"><h3>Rythme des questions</h3>
          <div class="seg" style="margin-top:12px" role="group" aria-label="Rythme">
            <button data-act="mode" data-v="progressif" class="${p.mode === 'progressif' ? 'on' : ''}">Progressif</button>
            <button data-act="mode" data-v="libre" class="${p.mode !== 'progressif' ? 'on' : ''}">Libre</button></div>
          <p class="small muted" style="margin:10px 0 0">${p.mode === 'progressif' ? "Les niveaux intimes s'ouvrent au fil de tes réponses." : 'Toutes les questions sont mélangées.'}</p></div>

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

        <div class="card"><h3>Code PIN</h3>
          <p class="small muted" style="margin-top:8px">${hasPin ? "Un code à 4 chiffres est demandé à l'ouverture sur cet appareil." : "Protège l'ouverture de l'appli sur cet appareil."}</p>
          <button class="btn ghost" data-act="pinset">${hasPin ? 'Changer le code' : 'Définir un code'}</button>
          ${hasPin ? '<button class="btn quiet" data-act="pinoff">Retirer le code</button>' : ''}</div>

        ${installHTML(false)}
        <button class="btn ghost" data-act="tab" data-v="explain">Revoir la page d'explication</button>
        <button class="btn danger" data-act="logout">${confirmOut ? 'Confirmer : quitter cet espace sur cet appareil' : (local ? "Terminer l'essai" : 'Se déconnecter de cet appareil')}</button>
      </div>`);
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
      ${heroHTML('Votre espace est prêt', 'Envoie ce lien à ta moitié. Elle y lira ton mot avant de commencer.')}
      <div class="codebox">${esc(fmtCode(state.code))}</div>
      <div class="stack"><button class="btn" data-act="share">Envoyer l'invitation</button>
      <button class="btn ghost" data-act="tab" data-v="deck">Commencer à répondre</button></div></main>`;
  }

  function viewPin() {
    const titles = { unlock: 'Entre ton code', set1: 'Choisis un code à 4 chiffres', set2: 'Confirme ton code' };
    app.innerHTML = `<main class="pin">
      <div class="brand">Entre <i>nous</i></div>
      <h2 style="margin-top:20px">${titles[pin.mode]}</h2>
      <div class="dots" aria-label="${pin.buf.length} chiffre(s) saisi(s)">${[0, 1, 2, 3].map((i) => `<span class="${i < pin.buf.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-act="key" data-v="${n}">${n}</button>`).join('')}
        <button class="blank" aria-hidden="true" tabindex="-1"></button><button data-act="key" data-v="0">0</button><button data-act="key" data-v="del" aria-label="Effacer">⌫</button></div>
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
    if (!prefs().mode) return viewMode();
    ({ deck: viewDeck, matches: viewMatches, progress: viewProgress, answers: viewAnswers, settings: viewSettings, explain: viewExplain, addq: viewAddq, share: viewShare }[view] || viewDeck)();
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
      view = el.dataset.v; editing = null; confirmOut = false; render();
      try { await refresh(); if (view !== 'deck') render(); } catch (e) {}
    },
    mode(el) { setPrefs({ mode: el.dataset.v }); current = null; render(); },
    async answer(el) {
      const qid = el.dataset.q, v = Number(el.dataset.v);
      const before = new Set(state.matches.map((m) => m.q));
      const noteEl = document.getElementById('note');
      const note = noteEl ? noteEl.value.trim() : (state.notes[qid] || '');
      state.answers[qid] = v;
      if (note) state.notes[qid] = note; else delete state.notes[qid];
      setPrefs({ later: prefs().later.filter((x) => x !== qid) });
      if (view === 'deck') current = null;
      editing = null; render();
      try {
        await api().setAnswer(session, qid, v, note);
        await refresh();
        if (state.matches.some((m) => m.q === qid) && !before.has(qid)) { toast('Nouveau match à découvrir'); }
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
      setPrefs({ later: l }); current = null; render();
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
      session.token = 1 - session.token; API.saveSession(session);
      await refresh(); view = 'deck'; current = null; render();
      toast('Au tour de ' + state.me.name);
    },
    async delq(el) {
      try { await api().deleteQuestion(session, el.dataset.id); await refresh(); render(); toast('Question supprimée'); } catch (e) { toast(e.message); }
    },
    pinset() { pin = { mode: 'set1', buf: '', first: '' }; render(); },
    pinoff() { localStorage.removeItem(PIN_KEY); render(); toast('Code retiré'); },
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
      if (session.mode === 'local') { API.clearLocal(); localStorage.removeItem('duo.prefs.l0'); localStorage.removeItem('duo.prefs.l1'); }
      else localStorage.removeItem('duo.prefs.r');
      API.clearSession(); localStorage.removeItem(PIN_KEY);
      session = null; state = null; confirmOut = false; view = 'landing'; render();
    }
  };

  function shellTabs() {
    const tmp = document.createElement('div'); tmp.innerHTML = shell(''); return tmp.querySelector('.tabs').outerHTML;
  }

  const forms = {
    async create(f) { const r = await API.remote.createCouple(f.name.value, DEFAULT_WELCOME); await enter({ mode: 'remote', token: r.token }, 'share'); },
    async createLocal(f) { await API.local.createCouple(f.name.value.trim(), DEFAULT_WELCOME, f.partner.value.trim()); await enter({ mode: 'local', token: 0 }); },
    async code(f) {
      const code = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const inv = await API.remote.getInvite(code);
      if (!inv) throw new Error('Code inconnu. Vérifie-le auprès de ta moitié.');
      invite = Object.assign({ code }, inv); view = 'invite'; render();
    },
    async join(f) { const r = await API.remote.joinCouple(invite.code, f.name.value); await enter({ mode: 'remote', token: r.token }); },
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
      localStorage.removeItem(PIN_KEY); pin = null; toast('Code PIN retiré'); await start();
    }
  };

  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = actions[el.dataset.act]; if (!fn) return;
    Promise.resolve(fn(el)).catch((err) => toast(err.message || 'Une erreur est survenue'));
  });
  app.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault();
    const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    forms[f.dataset.form](f).catch((err) => toast(err.message || 'Une erreur est survenue')).finally(() => { if (btn) btn.disabled = false; });
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !session || !state || pin) return;
    try { await refresh(); if (view === 'matches' || view === 'progress') render(); else if (view === 'deck') { const t = document.querySelector('.tabs'); if (t) t.outerHTML = shellTabs(); } } catch (e) {}
  });

  /* ---------- démarrage ---------- */
  async function start() {
    const params = new URLSearchParams(location.search);
    try {
      if (session) {
        await refresh(); history.replaceState(null, '', location.pathname); return render();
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
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
