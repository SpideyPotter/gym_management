(function () {
  const LS_BASE = 'gym_kiosk_base_url';
  const LS_GYM = 'gym_kiosk_gym_id';
  const LS_SECRET = 'gym_kiosk_console_secret';

  const $ = (id) => document.getElementById(id);

  let muscles = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];
  let lookupState = null;
  let selectedMuscle = null;
  let pulseTimer = null;

  function configured() {
    const base = localStorage.getItem(LS_BASE);
    const id = localStorage.getItem(LS_GYM);
    const sec = localStorage.getItem(LS_SECRET);
    return !!(base && id && sec);
  }

  function baseUrl() {
    return String(localStorage.getItem(LS_BASE) || '').replace(/\/$/, '');
  }

  function headers(includeJson) {
    const h = {
      'X-Gym-Id': String(localStorage.getItem(LS_GYM) || ''),
      'X-Console-Secret': String(localStorage.getItem(LS_SECRET) || ''),
    };
    if (includeJson) h['Content-Type'] = 'application/json';
    return h;
  }

  async function api(path, opts = {}) {
    const url = `${baseUrl()}/gym-console${path}`;
    const body = opts.body != null ? JSON.stringify(opts.body) : undefined;
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: headers(body != null),
      body,
    });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok) {
      const msg = data.message || res.statusText || 'Request failed';
      throw new Error(msg);
    }
    return data;
  }

  function showErr(msg) {
    const el = $('banner-err');
    el.textContent = msg || '';
    el.hidden = !msg;
    if (msg) $('banner-ok').hidden = true;
  }

  function showOk(msg) {
    const el = $('banner-ok');
    el.textContent = msg || '';
    el.hidden = !msg;
    if (msg) $('banner-err').hidden = true;
  }

  function clearBanners() {
    showErr('');
    showOk('');
  }

  function stopPulsePoll() {
    if (pulseTimer) {
      clearInterval(pulseTimer);
      pulseTimer = null;
    }
  }

  function startPulsePoll() {
    stopPulsePoll();
    refreshPulse();
    pulseTimer = setInterval(refreshPulse, 15000);
  }

  function renderPulse(payload) {
    const s = payload.status || {};
    const t = payload.traffic || {};
    $('pulse-live').textContent = String(s.live_count ?? '—');
    $('pulse-cap').textContent = `${s.gym_name || 'Gym'} · capacity ${s.capacity ?? '—'} (${s.capacity_pct ?? 0}% full)`;
    $('pulse-bar').style.width = `${Math.min(100, Number(s.capacity_pct) || 0)}%`;
    const d = Number(s.delta_vs_prev_hour);
    if (Number.isNaN(d)) {
      $('pulse-delta').textContent = '';
    } else if (d >= 0) {
      $('pulse-delta').textContent = `Check-ins this hour vs prior hour: +${d}`;
    } else {
      $('pulse-delta').textContent = `Check-ins this hour vs prior hour: ${d}`;
    }
    const mc = s.muscle_counts || {};
    const bits = Object.keys(mc)
      .filter((k) => mc[k] > 0)
      .map((k) => `<span><strong>${k}</strong> ${mc[k]}</span>`);
    $('pulse-muscles').innerHTML =
      bits.length > 0 ? bits.join(' · ') : '<span>No training-focus tags checked in right now</span>';

    const hourly = t.hourly_today || [];
    const ch = typeof t.current_hour === 'number' ? t.current_hour : new Date().getHours();
    const maxVal = Math.max(1, ...hourly.map((n) => Number(n) || 0));
    const spark = $('pulse-spark');
    spark.innerHTML = '';
    for (let i = 0; i < 24; i++) {
      const v = Number(hourly[i]) || 0;
      const pct = Math.round((v / maxVal) * 100);
      const div = document.createElement('div');
      div.className = 'bar' + (i === ch ? ' on' : i > ch ? ' dim' : '');
      div.style.height = `${Math.max(8, pct)}%`;
      div.title = `${i}:00 — ${v} check-ins`;
      spark.appendChild(div);
    }
    const peaks = (t.peak_hours || []).map((h) => `${h}:00`).join(', ');
    $('pulse-peak').textContent = peaks ? `Peak hours (estimate): ${peaks}` : '';

    const u = s.updated_at ? new Date(s.updated_at).toLocaleString() : '';
    $('pulse-updated').textContent = u
      ? `Floor row updated ${u} · headcount blends sensor + open check-ins`
      : 'Live from database (attendance + gym_presence)';
  }

  async function refreshPulse() {
    try {
      const data = await api('/pulse', { method: 'GET' });
      if (data.success && data.data) renderPulse(data.data);
    } catch (e) {
      $('pulse-updated').textContent = 'Could not load GymPulse: ' + (e.message || 'error');
    }
  }

  function showSetup() {
    stopPulsePoll();
    $('panel-setup').hidden = false;
    $('panel-main').hidden = true;
    $('btn-settings').hidden = true;
    $('setup-base').value = localStorage.getItem(LS_BASE) || 'http://localhost:5001';
    $('setup-gym-id').value = localStorage.getItem(LS_GYM) || '1';
    $('setup-secret').value = localStorage.getItem(LS_SECRET) || '';
  }

  function showMain() {
    $('panel-setup').hidden = true;
    $('panel-main').hidden = false;
    $('btn-settings').hidden = false;
    resetMemberUi();
    startPulsePoll();
  }

  function resetMemberUi() {
    lookupState = null;
    selectedMuscle = null;
    $('email').value = '';
    $('totp').value = '';
    $('member-card').hidden = true;
    $('totp-wrap').hidden = true;
    $('totp-hint').hidden = true;
    $('btn-checkin').disabled = true;
    renderChips();
    clearBanners();
  }

  function renderChips() {
    const wrap = $('muscle-chips');
    wrap.innerHTML = '';
    muscles.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (selectedMuscle === m ? ' on' : '');
      b.textContent = m;
      b.addEventListener('click', () => {
        selectedMuscle = m;
        renderChips();
        updateCheckinEnabled();
      });
      wrap.appendChild(b);
    });
  }

  function updateCheckinEnabled() {
    if (!lookupState || !lookupState.found) {
      $('btn-checkin').disabled = true;
      return;
    }
    if (!lookupState.totp_required) {
      $('btn-checkin').disabled = true;
      return;
    }
    const totpOk = String($('totp').value).replace(/\s/g, '').length >= 6;
    $('btn-checkin').disabled = !(totpOk && !!selectedMuscle);
  }

  async function loadMuscles(silentFail) {
    try {
      const data = await api('/focus-options');
      if (data.success && data.data && Array.isArray(data.data.muscles)) {
        muscles = data.data.muscles;
      }
    } catch (e) {
      if (!silentFail) throw e;
    }
    renderChips();
  }

  $('btn-setup-save').addEventListener('click', async () => {
    clearBanners();
    const base = $('setup-base').value.trim().replace(/\/$/, '');
    const gymId = $('setup-gym-id').value.trim();
    const secret = $('setup-secret').value;
    if (!base || !gymId || !secret) {
      showErr('Fill in all fields.');
      return;
    }
    localStorage.setItem(LS_BASE, base);
    localStorage.setItem(LS_GYM, gymId);
    localStorage.setItem(LS_SECRET, secret);
    try {
      await api('/focus-options');
      showOk('Connected.');
      await loadMuscles(true);
      setTimeout(() => {
        showMain();
        clearBanners();
      }, 500);
    } catch (e) {
      localStorage.removeItem(LS_BASE);
      localStorage.removeItem(LS_GYM);
      localStorage.removeItem(LS_SECRET);
      showErr(e.message || 'Could not reach console API.');
    }
  });

  $('btn-settings').addEventListener('click', () => {
    showSetup();
  });

  $('btn-lookup').addEventListener('click', async () => {
    clearBanners();
    const email = $('email').value.trim().toLowerCase();
    if (!email) {
      showErr('Enter an email address.');
      return;
    }
    $('btn-lookup').disabled = true;
    try {
      const data = await api('/lookup', { method: 'POST', body: { email } });
      const d = data.data || {};
      if (!data.success || !d.found) {
        lookupState = null;
        $('member-card').hidden = true;
        showErr(d.message || 'Member not found for this gym.');
        return;
      }
      lookupState = d;
      $('greet-line').textContent = `Hi, ${d.greeting_name || d.full_name || 'member'} — ${d.gym_name || 'Gym'}`;
      $('member-card').hidden = false;
      if (d.totp_required) {
        $('totp-wrap').hidden = false;
        $('totp-hint').hidden = true;
      } else {
        $('totp-wrap').hidden = true;
        $('totp-hint').hidden = false;
      }
      $('totp').value = '';
      selectedMuscle = null;
      renderChips();
      updateCheckinEnabled();
    } catch (e) {
      showErr(e.message || 'Lookup failed.');
    } finally {
      $('btn-lookup').disabled = false;
    }
  });

  $('totp').addEventListener('input', updateCheckinEnabled);

  $('btn-checkin').addEventListener('click', async () => {
    clearBanners();
    const email = $('email').value.trim().toLowerCase();
    const totp = String($('totp').value).replace(/\s/g, '');
    if (!lookupState || !lookupState.found) return;
    if (!selectedMuscle) {
      showErr('Pick a muscle group.');
      return;
    }
    $('btn-checkin').disabled = true;
    try {
      const data = await api('/checkin', {
        method: 'POST',
        body: {
          email,
          totp,
          training_focus: selectedMuscle,
        },
      });
      showOk(data.message || 'Checked in.');
      refreshPulse();
      setTimeout(resetMemberUi, 2200);
    } catch (e) {
      showErr(e.message || 'Check-in failed.');
    } finally {
      updateCheckinEnabled();
    }
  });

  $('btn-reset').addEventListener('click', () => {
    resetMemberUi();
  });

  $('email').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-lookup').click();
  });

  if (configured()) {
    loadMuscles()
      .then(() => showMain())
      .catch(() => showSetup());
  } else {
    showSetup();
  }
})();
