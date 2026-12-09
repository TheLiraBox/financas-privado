/* Finance Book · ponte com o Supabase.
   Oferece ao app as mesmas peças que ele usava antes (banco ao vivo, leitura com IA, fotos),
   agora no projeto Supabase de vocês. Nada de senhas ou chaves secretas aqui. */
(() => {
  const C = window.FB_CONFIG || {};
  const configured = !!(C.supabaseUrl && C.supabaseKey && window.supabase);
  const sb = configured ? window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'fb.auth' }
  }) : null;

  let session = null, ready = false, sessRes;
  const sessP = new Promise(r => (sessRes = r));
  const listeners = [];
  const FB = window.FB = {
    sb, configured,
    get session() { return session },
    get ready() { return ready },
    onAuth(f) { listeners.push(f); if (ready) f(session) },
    async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error },
    async reset(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' }); if (error) throw error },
    async newPassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error },
    async signOut() {
      try { await Promise.race([sb.auth.signOut({ scope: 'local' }), new Promise(r => setTimeout(r, 2500))]) } catch (e) {}
      try { for (const k of Object.keys(localStorage)) if (k.startsWith('fb.auth') || k.startsWith('fb.img.') || /^sb-.*-auth-token/.test(k)) localStorage.removeItem(k) } catch (e) {}
      try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('fb.auth')) sessionStorage.removeItem(k) } catch (e) {}
      location.replace('/?saiu=' + Date.now());
    },
    recovery: false,
  };
  const fire = () => listeners.forEach(f => { try { f(session) } catch (e) {} });
  if (sb) {
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'PASSWORD_RECOVERY') FB.recovery = true;
      session = s || null; ready = true; if (s) { sessRes(s); loadCouple() } fire();
    });
    sb.auth.getSession().then(({ data }) => { session = data.session; ready = true; if (session) { sessRes(session); loadCouple() } fire() });
  } else { ready = true; setTimeout(fire) }

  /* ---------- fotos (pasta privada "fotos") ---------- */
  const urls = new Map();
  let rT; const rerender = () => { clearTimeout(rT); rT = setTimeout(() => { try { if (typeof render === 'function') render() } catch (e) {} }, 60) };
  async function download(id) {
    const { data, error } = await sb.storage.from('fotos').download(id);
    if (error) throw error; return data;
  }
  FB.photo = id => {
    if (!sb || !session || !/^[\w.-]{4,80}$/.test(id)) return '';
    const u = urls.get(id); if (u) return u === 1 ? '' : u;
    urls.set(id, 1);
    download(id).then(b => { urls.set(id, URL.createObjectURL(b)); rerender() }).catch(() => {});
    return '';
  };
  const blank = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  FB.src = id => FB.photo(id) || blank;
  const toDataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b) });
  const setVar = (k, u) => document.documentElement.style.setProperty('--' + k, `url("${u}")`);
  for (const k of ['casal-onb', 'casal-cz']) { try { const u = localStorage.getItem('fb.img.' + k); if (u) setVar(k, u) } catch (e) {} }
  let coupleOnce = false;
  async function loadCouple() {
    if (coupleOnce) return; coupleOnce = true;
    for (const k of ['casal-onb', 'casal-cz']) {
      try { const b = await download(k + '.jpg'), u = await toDataURL(b); setVar(k, u); try { localStorage.setItem('fb.img.' + k, u) } catch (e) {} } catch (e) {}
    }
  }

  /* ---------- banco ao vivo (tabelas tx e cfg) ---------- */
  function makeDb() {
    const rows = { tx: new Map(), cfg: new Map() }, loaded = { tx: false, cfg: false }, subs = { tx: [], cfg: [] }, errs = { tx: [], cfg: [] };
    const emit = t => subs[t].forEach(f => f());
    async function load(t) {
      const all = new Map(); let from = 0;
      for (;;) {
        const { data, error } = await sb.from(t).select('id,data').order('id').range(from, from + 999);
        if (error) { errs[t].forEach(f => f(error)); return }
        for (const r of data) all.set(r.id, r.data);
        if (data.length < 1000) break; from += 1000;
      }
      rows[t] = all; loaded[t] = true; emit(t);
    }
    const apply = (t, p) => {
      if (p.eventType === 'DELETE') rows[t].delete(p.old?.id); else if (p.new?.id) rows[t].set(p.new.id, p.new.data);
      if (loaded[t]) emit(t);
    };
    sb.channel('fb-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tx' }, p => apply('tx', p))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cfg' }, p => apply('cfg', p))
      .subscribe(st => { if (st === 'SUBSCRIBED') { load('tx'); load('cfg') } });
    load('tx'); load('cfg');
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { load('tx'); load('cfg') } });
    const split = path => { const [t, id] = String(path).split('/'); if (!(t in rows) || !id) throw new Error('caminho'); return [t, id] };
    return {
      collection(t) {
        return {
          onSnapshot(cb, err) {
            const f = () => cb({ docs: [...rows[t]].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } });
            subs[t].push(f); if (err) errs[t].push(err); if (loaded[t]) f();
            return () => { subs[t] = subs[t].filter(x => x !== f) };
          }
        };
      },
      doc(path) {
        const [t, id] = split(path);
        return {
          async set(d) {
            const data = JSON.parse(JSON.stringify(d));
            const { error } = await sb.from(t).upsert({ id, data, updated_at: new Date().toISOString() });
            if (error) throw error; rows[t].set(id, data);
          },
          async delete() { const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error; rows[t].delete(id) },
          onSnapshot(cb) {
            const f = () => { const d = rows[t].get(id); cb({ exists: !!d, data: () => d, metadata: { fromCache: false } }) };
            subs[t].push(f); if (loaded[t]) f();
            return () => { subs[t] = subs[t].filter(x => x !== f) };
          }
        };
      }
    };
  }

  /* ---------- leitura com IA (função "ler" no Supabase) ---------- */
  const b64 = b => toDataURL(b).then(u => String(u).split(',')[1]);
  const sample = {
    async limits() { return { images: true } },
    async json(prompt, opt = {}) {
      const images = [];
      for (const im of (opt.images || []).slice(0, 3)) images.push({ media_type: im.type === 'image/png' ? 'image/png' : 'image/jpeg', data: await b64(im) });
      const { data, error } = await sb.functions.invoke('ler', { body: { prompt, images, tier: opt.modelTier === 'quick' ? 'quick' : 'default' } });
      if (error) {
        const st = error.context?.status;
        throw { code: st === 429 ? 'rate_limited' : st === 401 || st === 403 ? 'not_granted' : 'failed', status: st };
      }
      return data?.json ?? null;
    }
  };

  const assets = {
    async upload(blob) {
      const id = 'p-' + crypto.randomUUID() + '.jpg';
      const { error } = await sb.storage.from('fotos').upload(id, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error; urls.set(id, URL.createObjectURL(blob)); return { id };
    },
    async delete(id) { await sb.storage.from('fotos').remove([id]) }
  };

  let dbInst = null;
  window.claude = {
    async use(name) {
      if (!sb) return null;
      if (name === 'db') { await sessP; return dbInst || (dbInst = makeDb()) }
      if (!session) return null;
      if (name === 'sample') return sample;
      if (name === 'assets') return assets;
      return null;
    }
  };
})();
