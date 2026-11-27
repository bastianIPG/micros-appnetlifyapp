(() => {
  'use strict';

  // ---------- Utilidades ----------
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const pad = (n) => String(n).padStart(2, '0');
  const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const shortName = (n) => n.replace(/ \(.*\)/, '');
  const DAY_LABEL = { laboral: 'Lunes a viernes', sabado: 'Sábado', domingo: 'Domingo y festivos' };
  const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const BUFFER_MIN = 2;      // minutos de margen para estar en el paradero antes
  const WALK_FACTOR = 1.3;   // las calles no son línea recta
  const STORE = 'microDichato.settings.v2';

  function fmtDist(m) {
    return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  }
  function rel(ms) {
    const m = Math.floor(ms / 60000);
    if (m <= 0) return 'ahora';
    if (m < 60) return `en ${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    return `en ${h} h${r ? ` ${r} min` : ''}`;
  }
  function countdown(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return h ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
  }

  // ---------- Ajustes ----------
  const settings = { travelMin: 75, walkKmh: 4.5, dayOverride: 'auto', myStop: null, fixedStop: null, adjust: {} };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* ignore */ }
  const saveSettings = () => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (e) { /* ignore */ } };

  const state = {
    dirManual: null,
    position: null,     // {lat, lng, acc, source: 'gps'|'manual'}
    paradero: null,     // paradero elegido (más cercano o fijado)
    geoStatus: 'idle',
    showPicker: false,
    scheduleDay: null,
    view: 'next',
    lastMinute: -1
  };

  // ---------- Geometría de la ruta ----------
  const R = 6371000;
  const rad = (x) => (x * Math.PI) / 180;
  function haversine(a, b) {
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const CUM = [0];
  for (let i = 1; i < RUTA.length; i++) CUM.push(CUM[i - 1] + haversine(RUTA[i - 1], RUTA[i]));
  const ROUTE_LEN = CUM[CUM.length - 1];

  // Proyecta un punto sobre el recorrido: distancia a la ruta y km recorridos desde Dichato.
  function project(pt) {
    let best = null;
    for (let i = 0; i < RUTA.length - 1; i++) {
      const a = RUTA[i], b = RUTA[i + 1];
      const ky = (R * Math.PI) / 180, kx = Math.cos(rad(a.lat)) * ky;
      const bx = (b.lng - a.lng) * kx, by = (b.lat - a.lat) * ky;
      const px = (pt.lng - a.lng) * kx, py = (pt.lat - a.lat) * ky;
      const len2 = bx * bx + by * by;
      const t = Math.max(0, Math.min(1, len2 ? (px * bx + py * by) / len2 : 0));
      const d = Math.hypot(px - t * bx, py - t * by);
      if (!best || d < best.dist) best = { dist: d, along: CUM[i] + t * (CUM[i + 1] - CUM[i]) };
    }
    return best;
  }

  // ---------- Paraderos ----------
  let PARADEROS = [];
  function buildParaderos() {
    PARADEROS = RUTA.map((p, i) => ({ ...p, along: CUM[i], idx: i }))
      .filter((p) => p.parada)
      .map((p) => ({ key: `s${p.idx}`, nombre: shortName(p.nombre), lat: p.lat, lng: p.lng, along: p.along }));
    if (settings.myStop) {
      PARADEROS.push({ key: 'mine', nombre: 'Mi paradero', lat: settings.myStop.lat, lng: settings.myStop.lng, along: project(settings.myStop).along, mine: true });
    }
  }
  function chooseParadero() {
    if (!state.position) { state.paradero = null; return; }
    const fixed = settings.fixedStop && PARADEROS.find((p) => p.key === settings.fixedStop);
    if (fixed) { state.paradero = fixed; return; }
    if (settings.fixedStop) { settings.fixedStop = null; saveSettings(); }
    state.paradero = PARADEROS.reduce((m, p) => (haversine(state.position, p) < haversine(state.position, m) ? p : m));
  }
  function refreshParaderos() {
    buildParaderos();
    chooseParadero();
    renderAll();
    updateMap();
  }

  // ---------- Días y horarios ----------
  function baseDayType(d) {
    if (FESTIVOS[ymd(d)]) return 'domingo';
    const w = d.getDay();
    return w === 0 ? 'domingo' : w === 6 ? 'sabado' : 'laboral';
  }
  function dayType(d, isToday) {
    return isToday && settings.dayOverride !== 'auto' ? settings.dayOverride : baseDayType(d);
  }
  function currentDir() {
    if (state.dirManual) return state.dirManual;
    if (state.paradero) return state.paradero.along / ROUTE_LEN < 0.5 ? 'dichato-concepcion' : 'concepcion-dichato';
    return 'dichato-concepcion';
  }

  // Tiempo de viaje desde el inicio hasta el paradero y caminata hasta él.
  function getContext(dir) {
    const par = state.paradero;
    if (!par) return { mode: 'none', offsetMin: 0, walkMin: 0 };
    const speed = (settings.walkKmh * 1000) / 60; // m/min
    const walkDist = haversine(state.position, par) * WALK_FACTOR;
    const walkMin = walkDist < 40 ? 0 : Math.ceil(walkDist / speed);
    const fromOrigin = dir === 'dichato-concepcion' ? par.along : ROUTE_LEN - par.along;
    const key = `${dir}|${par.key}`;
    const adj = settings.adjust[key] || 0;
    const baseOffset = Math.round((fromOrigin / ROUTE_LEN) * settings.travelMin);
    const offsetMin = Math.max(0, baseOffset + adj);
    const base = { par, walkDist, walkMin, offsetMin, key };
    if (fromOrigin > ROUTE_LEN - 800) return { ...base, mode: 'destination', offsetMin: 0 };
    if (walkDist > 6000) return { ...base, mode: 'far' };
    return { ...base, mode: fromOrigin < 800 ? 'terminal' : 'stop' };
  }

  function upcoming(dir, now, ctx, count) {
    const res = [];
    const walk = ctx.mode === 'terminal' || ctx.mode === 'stop';
    for (let off = 0; off < 4 && res.length < count; off++) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + off);
      const type = dayType(d, off === 0);
      for (const t of HORARIOS[dir][type]) {
        const [h, m] = t.split(':').map(Number);
        const dep = new Date(d);
        dep.setHours(h, m, 0, 0);
        const pass = new Date(dep.getTime() + ctx.offsetMin * 60000);
        if (pass.getTime() < now.getTime() - 30000) continue;
        const leaveAt = walk ? new Date(pass.getTime() - (ctx.walkMin + BUFFER_MIN) * 60000) : null;
        res.push({ t, dep, pass, leaveAt, off, type });
        if (res.length >= count) break;
      }
    }
    return res;
  }

  // ---------- Render ----------
  function renderHeader(now) {
    $('#clock').textContent = `${hhmm(now)}:${pad(now.getSeconds())}`;
    $('#today').textContent = `${WEEKDAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`;
    const fest = FESTIVOS[ymd(now)];
    $('#dayBadge').textContent = fest && settings.dayOverride === 'auto' ? `Festivo · ${fest}` : DAY_LABEL[dayType(now, true)];
  }

  function renderDirButtons() {
    const dir = currentDir();
    document.body.dataset.dir = dir;
    $$('.dir-btn').forEach((b) => {
      const on = b.dataset.dir === dir;
      b.classList.toggle('active', on);
      b.innerHTML = HORARIOS[b.dataset.dir].corto + (on && !state.dirManual && state.paradero ? ' <em>auto</em>' : '');
    });
  }

  function pickerHTML() {
    const gps = state.position && state.position.source === 'gps';
    return `<div class="picker">
      <p class="muted small">¿Dónde estás?</p>
      <div class="chips">
        <button class="chip gps" data-action="gps">📍 Usar GPS</button>
        ${PARADEROS.filter((p) => !p.mine).map((p) => `<button class="chip" data-stop="${p.key}">${p.nombre}</button>`).join('')}
      </div>
      <div class="chips">
        ${gps ? '<button class="chip outline" data-action="save-here">🚏 Guardar este lugar como mi paradero</button>' : ''}
        ${settings.myStop ? '<button class="chip outline" data-action="remove-mine">✕ Quitar mi paradero</button>' : ''}
      </div>
      <p class="muted small hint">Tip: en la pestaña <b>Mapa</b> puedes tocar cualquier punto para marcar tu paradero exacto.</p>
    </div>`;
  }

  function renderLocation() {
    const el = $('#locCard');
    const dir = currentDir();
    const ctx = getContext(dir);
    const info = HORARIOS[dir];

    if (!state.position) {
      let msg;
      if (state.geoStatus === 'asking') msg = '<span class="spinner"></span> Buscando tu ubicación…';
      else if (state.geoStatus === 'denied') msg = 'No diste permiso de ubicación. Actívalo en el navegador o elige tu sector:';
      else if (state.geoStatus === 'unavailable') msg = 'No pudimos obtener tu ubicación. Elige tu sector:';
      else msg = 'Activa tu ubicación para encontrar tu paradero más cercano.';
      el.innerHTML = `<div class="loc-row"><div class="loc-icon">📍</div><div class="loc-text"><p>${msg}</p></div></div>
        ${state.geoStatus === 'asking' ? '' : pickerHTML()}`;
      return;
    }

    const par = ctx.par;
    const src = state.position.source === 'gps'
      ? `GPS${state.position.acc ? ` ±${Math.round(state.position.acc)} m` : ''}`
      : 'Manual';
    const kicker = settings.fixedStop ? 'Tu paradero (fijado)' : 'Paradero más cercano';
    const walkTxt = ctx.walkMin === 0 ? 'Estás en el paradero'
      : ctx.mode === 'far' ? `A ${fmtDist(ctx.walkDist / WALK_FACTOR)} de ti`
      : `${fmtDist(ctx.walkDist)} · ~${ctx.walkMin} min caminando`;

    let travel = '';
    if (ctx.mode === 'stop') {
      travel = `<div class="travel-row">
          <div>
            <p class="small">La micro tarda desde <b>${info.origenCorto}</b> hasta aquí</p>
            <p class="muted tiny">Ajústalo si sabes el tiempo real</p>
          </div>
          <div class="stepper">
            <button data-action="adj" data-delta="-1" aria-label="Menos">−</button>
            <b>${ctx.offsetMin} min</b>
            <button data-action="adj" data-delta="1" aria-label="Más">+</button>
          </div>
        </div>`;
    } else if (ctx.mode === 'terminal') {
      travel = `<p class="muted small note">Aquí parte la micro: ${info.origen}.</p>`;
    } else if (ctx.mode === 'far') {
      travel = `<p class="muted small note">Estás lejos de los paraderos. Abajo verás la hora de salida y cuándo pasa por ${par.nombre}.</p>`;
    } else if (ctx.mode === 'destination') {
      travel = `<p class="muted small note">${par.nombre} es el final de este recorrido. <button class="link" data-action="swap">Ver la vuelta</button></p>`;
    }

    const links = [
      settings.fixedStop ? '<button class="link small" data-action="unfix">Usar el paradero más cercano</button>' : '',
      state.dirManual ? '<button class="link small" data-action="auto">Dirección automática</button>' : ''
    ].filter(Boolean).join(' · ');

    el.innerHTML = `<div class="loc-row">
        <div class="loc-icon">🚏</div>
        <div class="loc-text">
          <p class="kicker">${kicker} <span class="tag">${src}</span></p>
          <p class="loc-title">${par.nombre}</p>
          <p class="muted small">${walkTxt}</p>
        </div>
        <button class="icon-btn" data-action="picker" title="Cambiar ubicación">✎</button>
      </div>
      ${travel}
      ${links ? `<p class="links">${links}</p>` : ''}
      ${state.showPicker ? pickerHTML() : ''}`;
  }

  function renderNext(now) {
    const dir = currentDir();
    const info = HORARIOS[dir];
    const ctx = getContext(dir);
    const list = upcoming(dir, now, ctx, 10);
    const hero = $('#hero');
    const walk = ctx.mode === 'terminal' || ctx.mode === 'stop';
    const atStop = ctx.mode === 'stop' || ctx.mode === 'far';

    if (!list.length) {
      hero.innerHTML = '<p>No hay salidas próximas.</p>';
      $('#upcoming').innerHTML = '';
      return;
    }

    let idx = 0;
    if (walk) {
      const i = list.findIndex((b) => b.leaveAt - now >= 0);
      idx = i === -1 ? 0 : i;
    }
    const bus = list[idx];
    const missed = idx > 0 ? list[0] : null;
    const dayTag = bus.off === 0 ? 'Hoy' : bus.off === 1 ? `Mañana · ${DAY_LABEL[bus.type]}` : `${WEEKDAYS[bus.dep.getDay()]} · ${DAY_LABEL[bus.type]}`;
    const depMs = bus.dep - now;

    const stopLine = atStop
      ? `<div class="stop-line">🚏 Pasa por <b>${ctx.par.nombre}</b> a las <b>~${hhmm(bus.pass)}</b> <span class="muted">· ${rel(bus.pass - now)}</span></div>`
      : '';

    let leave = '';
    if (walk) {
      const ms = bus.leaveAt - now;
      const mins = Math.floor(ms / 60000);
      const cls = mins <= 2 ? 'urgent' : mins <= 10 ? 'warn' : 'ok';
      const main = mins <= 0 ? '¡Sal ahora!' : `Sal a las ${hhmm(bus.leaveAt)}`;
      const walkPart = ctx.walkMin ? `${ctx.walkMin} min caminando + ${BUFFER_MIN} de margen` : `${BUFFER_MIN} min de margen`;
      leave = `<div class="leave ${cls}">
          <span class="leave-main">🚶 ${main}${mins > 0 ? ` <small>${rel(ms)}</small>` : ''}</span>
          <span class="leave-sub">Para estar en ${ctx.par.nombre} a las ${hhmm(bus.pass)} · ${walkPart}</span>
        </div>`;
    } else if (ctx.mode === 'none') {
      leave = '<div class="leave neutral"><span class="leave-sub">Con tu ubicación te digo tu paradero y a qué hora salir.</span></div>';
    }

    hero.innerHTML = `
      <div class="hero-top">
        <span class="hero-label">Sale de ${info.origenCorto}</span>
        <span class="pill">${dayTag}</span>
      </div>
      <div class="hero-main">
        <div class="hero-time">${bus.t}</div>
        <div class="hero-count">
          ${depMs > 0 ? `<span>${countdown(depMs)}</span><small>para que salga</small>` : `<span class="went">En camino</span><small>salió hace ${Math.max(1, Math.floor(-depMs / 60000))} min</small>`}
        </div>
      </div>
      ${stopLine}
      ${leave}
      ${missed ? `<p class="missed">La de ${missed.t} pasa por ${ctx.par.nombre} a las ~${hhmm(missed.pass)}, pero no alcanzarías a llegar caminando.</p>` : ''}
    `;

    const rest = list.slice(idx + 1, idx + 7);
    $('#upcoming').innerHTML = rest.map((b) => `<li>
        <div class="u-time">${b.t}</div>
        <div class="u-info">
          ${atStop ? `<span class="u-stop">🚏 ~${hhmm(b.pass)} en ${ctx.par.nombre}</span>` : `<span>sale de ${info.origenCorto}</span>`}
          ${walk ? `<small class="muted">sal a las ${hhmm(b.leaveAt)}</small>` : ''}
        </div>
        ${b.off ? `<span class="tag">${b.off === 1 ? 'mañana' : WEEKDAYS[b.dep.getDay()]}</span>` : `<span class="u-rel">${rel((atStop ? b.pass : b.dep) - now)}</span>`}
      </li>`).join('');
  }

  function renderSchedule(now) {
    const todayType = dayType(now, true);
    const day = state.scheduleDay || todayType;
    $$('#dayTabs button').forEach((b) => b.classList.toggle('active', b.dataset.day === day));
    const nowStr = hhmm(now);

    $('#scheduleGrid').innerHTML = Object.entries(HORARIOS).map(([key, info]) => {
      const times = info[day];
      const nextIdx = day === todayType ? times.findIndex((t) => t >= nowStr) : -1;
      return `<div class="col col-${key}">
        <div class="col-head"><b>Desde ${info.origenCorto}</b><small>${info.origen.split(',')[0]}</small></div>
        <ul>${times.map((t, i) => {
          const cls = day !== todayType ? '' : i < nextIdx || nextIdx === -1 ? 'past' : i === nextIdx ? 'next' : '';
          return `<li class="${cls}">${t}</li>`;
        }).join('')}</ul>
      </div>`;
    }).join('');
    $('#vigencia').textContent = `Horarios vigentes desde el ${VIGENCIA}. ${day === todayType ? 'Resaltada la próxima salida de hoy.' : ''}`;
  }

  // ---------- Mapa ----------
  let map = null, stopsLayer = null, userLayer = null;
  function initMap() {
    if (map) { setTimeout(() => map.invalidateSize(), 50); updateMap(); return; }
    if (typeof L === 'undefined') {
      $('#map').innerHTML = '<p class="muted center pad">El mapa necesita conexión a internet.</p>';
      return;
    }
    map = L.map('map').fitBounds(RUTA.map((p) => [p.lat, p.lng]), { padding: [20, 20] });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    L.polyline(RUTA.map((p) => [p.lat, p.lng]), { color: '#4ade80', weight: 5, opacity: 0.85 }).addTo(map);
    stopsLayer = L.layerGroup().addTo(map);
    userLayer = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      L.popup().setLatLng(e.latlng).setContent(mapButton('🚏 Marcar aquí mi paradero', () => {
        settings.myStop = { lat, lng };
        settings.fixedStop = 'mine';
      })).openOn(map);
    });
    setTimeout(() => map.invalidateSize(), 50);
    updateMap();
  }
  function mapButton(label, apply) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'map-btn';
    b.textContent = label;
    L.DomEvent.on(b, 'click', (ev) => {
      L.DomEvent.stop(ev);
      apply();
      saveSettings();
      map.closePopup();
      buildParaderos();
      if (!state.position) {
        const p = PARADEROS.find((x) => x.key === settings.fixedStop);
        if (p) state.position = { lat: p.lat, lng: p.lng, acc: 0, source: 'manual' };
      }
      chooseParadero();
      renderAll();
      updateMap();
    });
    return b;
  }
  function updateMap() {
    if (!map) return;
    stopsLayer.clearLayers();
    userLayer.clearLayers();
    PARADEROS.forEach((p, i) => {
      const sel = state.paradero && state.paradero.key === p.key;
      const terminal = p.key === PARADEROS[0].key || (!p.mine && p.along > ROUTE_LEN - 100);
      const color = p.mine ? '#3b82f6' : terminal ? (i === 0 ? '#4ade80' : '#fb923c') : '#e8f0ec';
      L.circleMarker([p.lat, p.lng], {
        radius: sel ? 11 : terminal || p.mine ? 8 : 6,
        color: sel ? '#facc15' : '#0b1210', weight: sel ? 4 : 2, fillColor: color, fillOpacity: 1
      }).addTo(stopsLayer).bindPopup(() => {
        const div = document.createElement('div');
        div.innerHTML = `<b>${p.nombre}</b><br>`;
        if (sel) div.insertAdjacentHTML('beforeend', '<small>Tu paradero actual</small>');
        else div.appendChild(mapButton('Usar este paradero', () => { settings.fixedStop = p.key; }));
        return div;
      });
    });
    if (state.position) {
      const ll = [state.position.lat, state.position.lng];
      if (state.position.acc) L.circle(ll, { radius: state.position.acc, color: '#3b82f6', weight: 1, fillOpacity: 0.1 }).addTo(userLayer);
      if (state.paradero) L.polyline([ll, [state.paradero.lat, state.paradero.lng]], { color: '#facc15', weight: 3, dashArray: '6 8' }).addTo(userLayer);
      L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#3b82f6', fillOpacity: 1 }).addTo(userLayer).bindPopup('Estás aquí');
    }
  }

  // ---------- Ubicación ----------
  let watchId = null;
  function setPosition(pos) {
    state.position = pos;
    chooseParadero();
    renderAll();
    updateMap();
  }
  function startGeo() {
    if (!('geolocation' in navigator)) { state.geoStatus = 'unavailable'; renderAll(); return; }
    state.geoStatus = 'asking';
    state.showPicker = false;
    if (state.position && state.position.source === 'manual') { state.position = null; state.paradero = null; }
    renderAll();
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = navigator.geolocation.watchPosition(
      (p) => {
        state.geoStatus = 'ok';
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, source: 'gps' });
      },
      (err) => {
        if (state.position) return;
        state.geoStatus = err.code === 1 ? 'denied' : 'unavailable';
        renderAll();
      },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 }
    );
  }
  function setManual(key) {
    if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    const p = PARADEROS.find((x) => x.key === key);
    state.showPicker = false;
    setPosition({ lat: p.lat, lng: p.lng, acc: 0, source: 'manual' });
  }

  // ---------- Eventos ----------
  function renderAll() {
    const now = new Date();
    renderHeader(now);
    renderDirButtons();
    renderLocation();
    renderNext(now);
    if (state.view === 'schedule') renderSchedule(now);
  }

  $$('.dir-btn').forEach((b) => b.addEventListener('click', () => { state.dirManual = b.dataset.dir; renderAll(); }));

  $('#locCard').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const a = t.dataset.action;
    if (t.dataset.stop !== undefined) setManual(t.dataset.stop);
    else if (a === 'gps') startGeo();
    else if (a === 'picker') { state.showPicker = !state.showPicker; renderLocation(); }
    else if (a === 'auto') { state.dirManual = null; renderAll(); }
    else if (a === 'unfix') { settings.fixedStop = null; saveSettings(); refreshParaderos(); }
    else if (a === 'swap') {
      state.dirManual = currentDir() === 'dichato-concepcion' ? 'concepcion-dichato' : 'dichato-concepcion';
      renderAll();
    } else if (a === 'adj') {
      const ctx = getContext(currentDir());
      const cur = settings.adjust[ctx.key] || 0;
      const next = cur + Number(t.dataset.delta);
      if (ctx.offsetMin + Number(t.dataset.delta) < 0) return;
      if (next === 0) delete settings.adjust[ctx.key]; else settings.adjust[ctx.key] = next;
      saveSettings();
      renderAll();
    } else if (a === 'save-here') {
      settings.myStop = { lat: state.position.lat, lng: state.position.lng };
      settings.fixedStop = 'mine';
      state.showPicker = false;
      saveSettings();
      refreshParaderos();
    } else if (a === 'remove-mine') {
      settings.myStop = null;
      if (settings.fixedStop === 'mine') settings.fixedStop = null;
      Object.keys(settings.adjust).forEach((k) => { if (k.endsWith('|mine')) delete settings.adjust[k]; });
      saveSettings();
      refreshParaderos();
    }
  });

  $$('.bottom-nav button').forEach((b) => b.addEventListener('click', () => {
    state.view = b.dataset.view;
    $$('.bottom-nav button').forEach((x) => x.classList.toggle('active', x === b));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${state.view}`));
    if (state.view === 'schedule') { state.scheduleDay = null; renderSchedule(new Date()); }
    if (state.view === 'map') initMap();
    window.scrollTo({ top: 0 });
  }));

  $('#dayTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    state.scheduleDay = b.dataset.day;
    renderSchedule(new Date());
  });

  const travel = $('#travelMin'), walkIn = $('#walkKmh'), dayOv = $('#dayOverride');
  function syncSettingsUI() {
    travel.value = settings.travelMin;
    walkIn.value = settings.walkKmh;
    dayOv.value = settings.dayOverride;
    $('#travelVal').textContent = `${settings.travelMin} min`;
    $('#walkVal').textContent = `${String(settings.walkKmh).replace('.', ',')} km/h`;
  }
  travel.addEventListener('input', () => { settings.travelMin = Number(travel.value); saveSettings(); syncSettingsUI(); renderAll(); });
  walkIn.addEventListener('input', () => { settings.walkKmh = Number(walkIn.value); saveSettings(); syncSettingsUI(); renderAll(); });
  dayOv.addEventListener('change', () => { settings.dayOverride = dayOv.value; saveSettings(); renderAll(); });

  // ---------- Inicio ----------
  buildParaderos();
  syncSettingsUI();
  renderAll();
  startGeo();

  setInterval(() => {
    const now = new Date();
    renderHeader(now);
    renderNext(now);
    if (now.getMinutes() !== state.lastMinute) {
      state.lastMinute = now.getMinutes();
      renderLocation();
      if (state.view === 'schedule') renderSchedule(now);
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderAll(); });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
