/* Accès aux données : Supabase (deux téléphones) ou essai local (un seul appareil). */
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

  const remote = {
    createCouple: (name, welcome) => rpc('create_couple', { p_name: name, p_welcome: welcome }),
    getInvite: (code) => rpc('get_invite', { p_code: code }),
    joinCouple: (code, name) => rpc('join_couple', { p_code: code, p_name: name }),
    getState: (s) => rpc('get_state', { p_token: s.token }),
    setAnswer: (s, q, v) => rpc('set_answer', { p_token: s.token, p_qid: q, p_value: v }),
    addQuestion: (s, text, kind) => rpc('add_question', { p_token: s.token, p_text: text, p_kind: kind }),
    deleteQuestion: (s, id) => rpc('delete_question', { p_token: s.token, p_id: id }),
    setWelcome: (s, text) => rpc('set_welcome', { p_token: s.token, p_text: text })
  };

  /* Essai local : les deux partenaires partagent le même appareil. */
  const db = () => readJSON(LOCAL_KEY, null);
  const local = {
    async createCouple(name, welcome, partnerName) {
      writeJSON(LOCAL_KEY, { names: [name, partnerName || 'Partenaire'], answers: [{}, {}], custom: [], welcome });
      return { code: 'ESSAI', token: 0 };
    },
    async getState(s) {
      const d = db(); const me = s.token; const other = 1 - me;
      const matches = [];
      Object.keys(d.answers[me]).forEach((q) => {
        const a = d.answers[me][q], b = d.answers[other][q];
        if (a >= 3 && b >= 3) matches.push({ q, mine: a, theirs: b });
      });
      return {
        me: { name: d.names[me], role: me + 1 },
        partner: { name: d.names[other] },
        code: 'ESSAI', welcome: d.welcome,
        answers: Object.assign({}, d.answers[me]),
        matches,
        custom: d.custom.map((c) => ({ id: c.id, text: c.text, kind: c.kind, mine: c.author === me }))
      };
    },
    async setAnswer(s, q, v) {
      const d = db();
      if (v == null) delete d.answers[s.token][q]; else d.answers[s.token][q] = v;
      writeJSON(LOCAL_KEY, d);
    },
    async addQuestion(s, text, kind) {
      const d = db(); const id = 'l' + Date.now();
      d.custom.push({ id, text, kind, author: s.token }); writeJSON(LOCAL_KEY, d); return id;
    },
    async deleteQuestion(s, id) {
      const d = db();
      d.custom = d.custom.filter((c) => c.id !== id);
      d.answers.forEach((a) => delete a['x:' + id]);
      writeJSON(LOCAL_KEY, d);
    },
    async setWelcome(s, text) { const d = db(); d.welcome = text; writeJSON(LOCAL_KEY, d); }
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
