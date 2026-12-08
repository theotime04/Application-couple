/* Accès aux données : Supabase (deux téléphones) ou essai local (un seul appareil). */

/* Profil de test : ouvrir le site avec ?profil=a puis, dans un autre onglet, ?profil=b
   donne deux sessions indépendantes dans le même navigateur (le stockage local est cloisonné par onglet). */
(function () {
  let ns = null;
  try {
    const m = location.search.match(/[?&]profil=([a-z0-9]{1,12})/i);
    ns = m ? m[1].toLowerCase() : sessionStorage.getItem('duo.ns');
    if (m) sessionStorage.setItem('duo.ns', ns);
  } catch (e) {}
  if (!ns) return;
  const P = Storage.prototype; const get = P.getItem, set = P.setItem, del = P.removeItem;
  const key = (st, k) => (st === window.localStorage ? 'profil:' + ns + ':' + k : k);
  P.getItem = function (k) { return get.call(this, key(this, k)); };
  P.setItem = function (k, v) { return set.call(this, key(this, k), v); };
  P.removeItem = function (k) { return del.call(this, key(this, k)); };
  window.DUO_PROFIL = ns;
})();
(function () {
  const cfg = window.APP_CONFIG || {};
  const SESSION_KEY = 'duo.session';
  const LOCAL_KEY = 'duo.local';

  const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  async function rpc(fn, args) {
    const res = await fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.SUPABASE_KEY,
        Authorization: 'Bearer ' + cfg.SUPABASE_KEY
      },
      body: JSON.stringify(args || {})
    });
    if (!res.ok) {
      let msg = 'Erreur de connexion';
      try { msg = (await res.json()).message || msg; } catch (e) {}
      throw new Error(msg);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  const fnUrl = (name) => cfg.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/' + (name || 'notify');
  const remote = {
    createCouple: (name, welcome, config) => rpc('create_couple', { p_name: name, p_welcome: welcome, p_config: config || null }),
    setConfig: (s, config) => rpc('set_config', { p_token: s.token, p_config: config }),
    getInvite: (code) => rpc('get_invite', { p_code: code }),
    joinCouple: (code, name) => rpc('join_couple', { p_code: code, p_name: name }),
    getState: (s) => rpc('get_state', { p_token: s.token }),
    setAnswer: (s, q, v, note) => rpc('set_answer', { p_token: s.token, p_qid: q, p_value: v, p_note: note || null }),
    addQuestion: (s, text, cat) => rpc('add_question', { p_token: s.token, p_text: text, p_cat: cat }),
    deleteQuestion: (s, id) => rpc('delete_question', { p_token: s.token, p_id: id }),
    setWelcome: (s, text) => rpc('set_welcome', { p_token: s.token, p_text: text }),
    setMatchFlag: (s, key, flag, on) => rpc('set_match_flag', { p_token: s.token, p_key: key, p_flag: flag, p_on: on }),
    postMessage: (s, key, body) => rpc('post_message', { p_token: s.token, p_key: key, p_body: body }),
    deleteMe: (s) => rpc('delete_me', { p_token: s.token }),
    savePushSub: (s, sub) => rpc('save_push_sub', { p_token: s.token, p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth }),
    deletePushSub: (s, endpoint) => rpc('delete_push_sub', { p_token: s.token, p_endpoint: endpoint }),
    // Fonction Edge « notify » : clé publique d'abonnement, puis demandes d'envoi au partenaire.
    async pushKey() { const r = await fetch(fnUrl(), { headers: { apikey: cfg.SUPABASE_KEY } }); const j = await r.json(); if (!j.publicKey) throw new Error('Notifications indisponibles'); return j.publicKey; },
    // Voix réaliste d'une étape d'histoire : renvoie l'adresse du fichier audio, ou null (voix du téléphone).
    gameGet: (s) => rpc('game_get', { p_token: s.token }),
    gameSet: (s, st) => rpc('game_set', { p_token: s.token, p_state: st }),
    cardAdd: (s, level, text) => rpc('game_card_add', { p_token: s.token, p_level: level, p_text: text }),
    cardDel: (s, id) => rpc('game_card_del', { p_token: s.token, p_id: id }),
    async voice(s, text) {
      try {
        const r = await fetch(fnUrl('voice'), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_KEY }, body: JSON.stringify({ token: s.token, text }) });
        const j = await r.json(); return j.url ? { url: j.url } : { error: j.error || 'server' };
      } catch (e) { return { error: 'network' }; }
    },
    notify(s, kind, key) {
      return fetch(fnUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_KEY }, body: JSON.stringify({ token: s.token, kind, key }) }).catch(() => {});
    }
  };

  /* Essai local : les deux partenaires partagent le même appareil. */
  const db = () => { const d = readJSON(LOCAL_KEY, null); if (d && !d.notes) d.notes = [{}, {}]; if (d && !d.meta) d.meta = {}; return d; };
  const metaOf = (d, key) => (d.meta[key] = d.meta[key] || { done_at: null, pins: [false, false], msgs: [] });
  const today = () => new Date().toDateString();
  const pairOf = (q) => { const p = (window.PAIRS || []).find((x) => x[0] === q || x[1] === q); return p ? (p[0] === q ? p[1] : p[0]) : q; };
  const local = {
    async createCouple(name, welcome, partnerName, config) {
      writeJSON(LOCAL_KEY, { names: [name, partnerName || 'Partenaire'], answers: [{}, {}], notes: [{}, {}], custom: [], welcome,
        config: config ? Object.assign({}, config, { by: name, at: new Date().toISOString() }) : null });
      return { code: 'ESSAI', token: 0 };
    },
    async getState(s) {
      const d = db(); const me = s.token; const other = 1 - me;
      const matches = [];
      Object.keys(d.answers[me]).forEach((q) => {
        const tq = pairOf(q); const a = d.answers[me][q], b = d.answers[other][tq];
        if (q.startsWith('c_') ? (a === b && (a === 1 || a === 2)) : (a >= 3 && b >= 3)) {
          const key = me === 0 ? q : tq; const mm = d.meta[key] || { done_at: null, pins: [false, false], msgs: [] };
          matches.push({ q, mine: a, tq, theirs: b, note: d.notes[other][tq] || null, key, done_at: mm.done_at,
            pin_mine: mm.pins[me], pin_theirs: mm.pins[other], msgs: mm.msgs.map((x) => ({ mine: x.a === me, body: x.body, at: x.at })) });
        }
      });
      return {
        me: { name: d.names[me], role: me + 1 },
        partner: { name: d.names[other] },
        code: 'ESSAI', welcome: d.welcome, config: d.config || null,
        answers: Object.assign({}, d.answers[me]),
        notes: Object.assign({}, d.notes[me]),
        matches,
        custom: d.custom.map((c) => ({ id: c.id, text: c.text, cat: c.cat || 'so', mine: c.author === me })),
        can_add: !d.custom.some((c) => c.author === me && c.day === today())
      };
    },
    async setAnswer(s, q, v, note) {
      const d = db();
      if (v == null) { delete d.answers[s.token][q]; delete d.notes[s.token][q]; }
      else { d.answers[s.token][q] = v; if (note) d.notes[s.token][q] = note; else delete d.notes[s.token][q]; }
      writeJSON(LOCAL_KEY, d);
    },
    async addQuestion(s, text, cat) {
      const d = db(); const id = 'l' + Date.now();
      if (d.custom.some((c) => c.author === s.token && c.day === today())) throw new Error('Tu as déjà proposé ta question du jour. Reviens demain !');
      d.custom.push({ id, text, cat, author: s.token, day: today() }); writeJSON(LOCAL_KEY, d); return id;
    },
    async deleteQuestion(s, id) {
      const d = db();
      d.custom = d.custom.filter((c) => c.id !== id);
      d.answers.forEach((a) => delete a['x:' + id]); d.notes.forEach((a) => delete a['x:' + id]);
      writeJSON(LOCAL_KEY, d);
    },
    async setWelcome(s, text) { const d = db(); d.welcome = text; writeJSON(LOCAL_KEY, d); },
    async setMatchFlag(s, key, flag, on) {
      const d = db(); const mm = metaOf(d, key);
      if (flag === 'done') mm.done_at = on ? new Date().toISOString() : null; else mm.pins[s.token] = on;
      writeJSON(LOCAL_KEY, d);
    },
    async postMessage(s, key, body) { const d = db(); metaOf(d, key).msgs.push({ a: s.token, body, at: new Date().toISOString() }); writeJSON(LOCAL_KEY, d); },
    async deleteMe() { localStorage.removeItem(LOCAL_KEY); },
    notify() { return Promise.resolve(); },
    async gameGet(s) { const g = readJSON('duo.game', {}); const cards = readJSON('duo.gamecards', []);
      return { role: s.token + 1, state: g, cards: cards.map((c) => ({ id: c.id, level: c.level, text: c.text, mine: c.author === s.token })) }; },
    async gameSet(s, st) { writeJSON('duo.game', st); },
    async cardAdd(s, level, text) { const cards = readJSON('duo.gamecards', []); cards.push({ id: 'g' + Date.now(), level, text, author: s.token }); writeJSON('duo.gamecards', cards); },
    async cardDel(s, id) { writeJSON('duo.gamecards', readJSON('duo.gamecards', []).filter((c) => c.id !== id)); },
    async setConfig(s, config) { const d = db(); d.config = Object.assign({}, config, { by: d.names[s.token], at: new Date().toISOString() }); writeJSON(LOCAL_KEY, d); }
  };

  window.API = {
    configured: !!(cfg.SUPABASE_URL && cfg.SUPABASE_KEY),
    remote, local,
    session: () => readJSON(SESSION_KEY, null),
    saveSession: (s) => writeJSON(SESSION_KEY, s),
    clearSession() { localStorage.removeItem(SESSION_KEY); },
    clearLocal() { localStorage.removeItem(LOCAL_KEY); },
    for: (s) => (s.mode === 'local' ? local : remote),
    readJSON, writeJSON
  };
})();
