import { useState, useEffect, useCallback, useMemo } from 'react';
import Layout from '../../components/shared/Layout';
import { useAuth } from '../../context/AuthContext';
import API from '../../utils/api';
import toast from 'react-hot-toast';

const MUSCLES = [
  { name: 'Chest', icon: '◈' },
  { name: 'Back', icon: '◉' },
  { name: 'Legs', icon: '▲' },
  { name: 'Shoulders', icon: '◆' },
  { name: 'Arms', icon: '◇' },
  { name: 'Core', icon: '○' },
];

const HOUR_LABELS = ['6am', '9am', '12pm', '3pm', '6pm', '9pm'];

function weekLabel(d) {
  return d.toLocaleDateString(undefined, { weekday: 'long' });
}

function computeStreak(dates) {
  const set = new Set(
    dates.map((d) => {
      const x = new Date(d);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    })
  );
  let streak = 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 120; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (set.has(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

/** Last 7 calendar days ending today — streak UI */
function streakDots(attendanceRows) {
  const set = new Set(
    attendanceRows.map((a) => {
      const x = new Date(a.check_in_time);
      return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
    })
  );
  const letter = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const done = set.has(key);
    const isToday = i === 0;
    let cls = 'gp-miss';
    if (isToday) cls = 'gp-today';
    else if (done) cls = 'gp-done';
    days.push({ label: letter[d.getDay()], cls });
  }
  return days;
}

const TOTP_PERIOD = 30;

/** Demo 6-digit “TOTP” — time-step + user bind (replace with real server TOTP later). */
function makeLockerCode(timeStep, userId) {
  const str = `locker|${userId ?? 0}|${timeStep}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h >>>= 0;
  return String(100000 + (h % 900000));
}

function LockerAccessCard() {
  const { user } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  const uid = user?.user_id ?? 0;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const tStep = Math.floor(now / 1000 / TOTP_PERIOD);
  const code = useMemo(() => makeLockerCode(tStep, uid), [tStep, uid]);
  const secInPeriod = Math.floor(now / 1000) % TOTP_PERIOD;
  const secLeft = TOTP_PERIOD - secInPeriod;
  const remFrac = secLeft / TOTP_PERIOD;
  const r = 44;
  const c = 2 * Math.PI * r;

  return (
    <div className="gp-card gp-locker-card">
      <div className="gp-card-title">Locker access</div>
      <p className="gp-locker-hint">Show this code at the locker room reader. It refreshes every 30 seconds.</p>
      <div className="gp-locker-row">
        <div className="gp-locker-timer" aria-hidden>
          <svg width="100" height="100" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-border-tertiary)" strokeWidth="8" />
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#534ab7"
              strokeWidth="8"
              strokeLinecap="round"
              transform="rotate(-90 50 50)"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - remFrac)}
            />
            <text x="50" y="56" textAnchor="middle" className="gp-locker-sec" fontSize="20" fontWeight="600" fill="var(--color-text-primary)">
              {secLeft}
            </text>
            <text x="50" y="70" textAnchor="middle" fontSize="9" fill="var(--color-text-tertiary)">
              sec
            </text>
          </svg>
        </div>
        <div className="gp-locker-code" aria-label="Locker access code">
          {code.split('').map((d, i) => (
            <span key={i} className="gp-locker-digit">
              {d}
            </span>
          ))}
        </div>
      </div>
      <p className="gp-locker-sub">Code refreshes in {secLeft} s</p>
    </div>
  );
}

export default function MemberDashboard() {
  const [tab, setTab] = useState('dashboard');
  const [status, setStatus] = useState(null);
  const [traffic, setTraffic] = useState(null);
  const [trends, setTrends] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMuscle, setSelectedMuscle] = useState(null);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [futureHours, setFutureHours] = useState(0);

  const refreshAttendance = useCallback(() => {
    API.get('/attendance/my')
      .then((res) => {
        const rows = res.data.data || [];
        setAttendance(rows);
        const today = new Date().toDateString();
        const open = rows.find((r) => !r.check_out_time);
        const todayIn = rows.find((r) => new Date(r.check_in_time).toDateString() === today);
        setCheckedInToday(!!todayIn);
      })
      .catch(console.error);
  }, []);

  const refreshStatus = useCallback(() => {
    API.get('/gym/status')
      .then((res) => setStatus(res.data.data))
      .catch(console.error);
  }, []);

  useEffect(() => {
    refreshAttendance();
    refreshStatus();
    API.get('/gym/traffic')
      .then((res) => setTraffic(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
    const id = setInterval(refreshStatus, 30000);
    return () => clearInterval(id);
  }, [refreshAttendance, refreshStatus]);

  useEffect(() => {
    if (tab !== 'trends') return;
    if (trends) return;
    API.get('/gym/trends')
      .then((res) => setTrends(res.data.data))
      .catch(console.error);
  }, [tab, trends]);

  const streak = useMemo(() => computeStreak(attendance.map((a) => a.check_in_time)), [attendance]);
  const dots = useMemo(() => streakDots(attendance), [attendance]);
  const openSession = attendance.find((r) => !r.check_out_time);

  const muscleCounts = status?.muscle_counts || {};
  const maxMuscle = Math.max(1, ...MUSCLES.map((m) => muscleCounts[m.name] || 0));

  const hourly = traffic?.hourly_today || Array(24).fill(0);
  const rawH = traffic?.raw_checkins_by_hour || hourly;
  const currentHour = traffic?.current_hour ?? new Date().getHours();
  const displayHourly = hourly.map((v, h) => (h < currentHour ? rawH[h] ?? 0 : v));
  const maxBar = Math.max(1, ...displayHourly);

  const hourBars = displayHourly.map((v, h) => {
    const pct = Math.round((v / maxBar) * 100);
    let cls = 'gp-h-bar gp-future';
    if (h < currentHour) cls = 'gp-h-bar gp-past';
    else if (h === currentHour) cls = 'gp-h-bar gp-current';
    if (traffic?.peak_hours?.includes(h) && h > currentHour) cls = 'gp-h-bar gp-future gp-peak-hour';
    return <div key={h} className={cls} style={{ height: `${pct}%` }} title={`${h}:00 — ~${v}`} />;
  });

  const handleCheckin = async () => {
    if (!selectedMuscle) return;
    setCheckinBusy(true);
    try {
      await API.post('/checkin', {
        training_focus: selectedMuscle.name,
        method: 'manual',
      });
      toast.success(`Checked in — ${selectedMuscle.name} focus`);
      setCheckedInToday(true);
      refreshAttendance();
      refreshStatus();
      setTab('dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Check-in failed');
    } finally {
      setCheckinBusy(false);
    }
  };

  const predictFuture = () => {
    const h = hourly;
    const targetHour = Math.min(23, currentHour + futureHours);
    const predicted = h[targetHour] ?? 10;
    const level = predicted > 20 ? 'Busy' : predicted > 12 ? 'Moderate' : 'Quiet';
    const color = predicted > 20 ? '#a32d2d' : predicted > 12 ? '#854f0b' : '#3b6d11';
    const bg = predicted > 20 ? '#fcebeb' : predicted > 12 ? '#faeeda' : '#eaf3de';
    const label =
      futureHours === 0 ? 'Right now' : `In ${futureHours} hour${futureHours > 1 ? 's' : ''}`;
    return { predicted, level, color, bg, label };
  };

  const fp = predictFuture();

  const alertMsg = status
    ? status.live_count <= 15
      ? `Looks good — only ${status.live_count} people right now. Low wait for equipment.`
      : status.live_count <= 28
        ? `Moderate traffic (${status.live_count} people). Equipment may have short waits at peak stations.`
        : `Busy gym (${status.live_count} people). Consider off-peak times for shorter waits.`
    : 'Loading gym traffic…';

  if (loading && !status) {
    return (
      <Layout>
        <div className="gp-app">
          <p style={{ padding: 24, color: 'var(--color-text-secondary)' }}>Loading GymPulse…</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="gp-app">
        <header style={{ padding: '16px 16px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 500 }}>GymPulse</div>
            <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {status?.gym_name || 'Your gym'} · {weekLabel(new Date())}
            </div>
          </div>
          <div className="gp-device-pill">
            <span className="gp-device-dot" />
            {status?.device_online !== false ? 'ESP32 online' : 'Device idle'}
          </div>
        </header>

        <div className="gp-tab-bar">
          <button type="button" className={`gp-tab-btn ${tab === 'dashboard' ? 'gp-active' : ''}`} onClick={() => setTab('dashboard')}>
            Dashboard
          </button>
          <button type="button" className={`gp-tab-btn ${tab === 'checkin' ? 'gp-active' : ''}`} onClick={() => setTab('checkin')}>
            Check In
          </button>
          <button type="button" className={`gp-tab-btn ${tab === 'trends' ? 'gp-active' : ''}`} onClick={() => setTab('trends')}>
            Trends
          </button>
        </div>

        {/* DASHBOARD */}
        <div className={`gp-section ${tab === 'dashboard' ? 'gp-visible' : ''}`}>
          <div style={{ padding: '16px 0 10px' }}>
            <div className="gp-live-label">
              <span className="gp-live-dot" />
              Live — updated just now
            </div>
            <div className="gp-people-live">{status?.live_count ?? '—'}</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
              people in gym right now{' '}
              {(status?.delta_vs_prev_hour ?? 0) >= 0 ? (
                <span className="gp-metric-up">▲ {Math.abs(status?.delta_vs_prev_hour ?? 0)} vs last hour</span>
              ) : (
                <span className="gp-metric-down">▼ {Math.abs(status?.delta_vs_prev_hour ?? 0)} vs last hour</span>
              )}
            </div>
          </div>

          <div className="gp-card" style={{ marginTop: 4 }}>
            <div className="gp-card-title">Today&apos;s hourly traffic</div>
            <div className="gp-hour-bars">{hourBars}</div>
            <div className="gp-hour-labels">
              {HOUR_LABELS.map((lab, i) => (
                <span key={lab}>{lab}</span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
              <span>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 1, background: '#534ab7', marginRight: 4 }} />
                <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Now</span>
              </span>
              <span>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 1, background: '#d85a30', marginRight: 4 }} />
                <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Peak hours</span>
              </span>
              <span>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 1, background: '#cecbf6', marginRight: 4 }} />
                <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Forecast</span>
              </span>
            </div>
          </div>

          <div className="gp-card">
            <div className="gp-card-title">What muscles are being hit now</div>
            <div className="gp-muscle-grid">
              {MUSCLES.map((m) => {
                const c = muscleCounts[m.name] ?? 0;
                let cls = 'gp-muscle-chip gp-cool';
                if (c >= 6) cls = 'gp-muscle-chip gp-hot';
                else if (c >= 3) cls = 'gp-muscle-chip gp-warm';
                return (
                  <div key={m.name} className={cls}>
                    <span className="gp-muscle-count">{c}</span>
                    {m.name}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="gp-card">
            <div className="gp-card-title">Your streak</div>
            <div style={{ fontSize: 28, fontWeight: 500, marginBottom: 8 }}>
              🔥 {streak} day{streak !== 1 ? 's' : ''}
            </div>
            <div className="gp-streak-row">
              {dots.map((d, i) => (
                <div key={i} className={`gp-streak-dot ${d.cls}`}>
                  {d.label}
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 8 }}>
              {openSession
                ? "You're checked in — tap Check In after selecting focus if you haven't yet today."
                : 'Come in today to keep your streak alive.'}
            </div>
          </div>

          <div className="gp-metric-grid">
            <div className="gp-metric-card">
              <div className="gp-metric-label">Capacity</div>
              <div className="gp-metric-value">{status?.capacity_pct ?? 0}%</div>
              <div className="gp-metric-sub">Max {status?.capacity ?? 60} people</div>
            </div>
            <div className="gp-metric-card">
              <div className="gp-metric-label">Check-ins (you)</div>
              <div className="gp-metric-value" style={{ fontSize: 22 }}>
                {attendance.filter((a) => new Date(a.check_in_time).getMonth() === new Date().getMonth()).length}
              </div>
              <div className="gp-metric-sub">this month</div>
            </div>
          </div>

          <LockerAccessCard />
        </div>

        {/* CHECK IN */}
        <div className={`gp-section ${tab === 'checkin' ? 'gp-visible' : ''}`}>
          <div className="gp-section-head">Check in</div>
          <div className="gp-section-sub">Select your muscle focus for today&apos;s session.</div>

          <div className="gp-alert-box">{checkedInToday ? "You're checked in today. You can still browse traffic below." : alertMsg}</div>

          <div className="gp-card">
            <div className="gp-card-title">What are you training?</div>
            <div className="gp-muscle-grid">
              {MUSCLES.map((m) => (
                <button
                  key={m.name}
                  type="button"
                  className={`gp-muscle-chip gp-cool ${selectedMuscle?.name === m.name ? 'gp-selected' : ''}`}
                  onClick={() => setSelectedMuscle(m)}
                >
                  <span className="gp-muscle-count">{m.icon}</span>
                  {m.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="gp-checkin-btn"
              disabled={!selectedMuscle || checkinBusy || checkedInToday}
              onClick={handleCheckin}
            >
              {checkedInToday
                ? 'Already checked in today'
                : selectedMuscle
                  ? `Check in — ${selectedMuscle.name} day`
                  : 'Select a muscle group to check in'}
            </button>
          </div>

          {selectedMuscle && (
            <div className="gp-card">
              <div className="gp-card-title">Traffic for your session window</div>
              <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 10 }}>
                Right now — {status?.live_count ?? '—'} people in gym
              </div>
              <div className="gp-bar-wrap">
                <div className="gp-bar-label">
                  <span>{selectedMuscle.name} focus (in gym)</span>
                  <span>{muscleCounts[selectedMuscle.name] ?? 0} people</span>
                </div>
                <div className="gp-bar-track">
                  <div
                    className="gp-bar-fill"
                    style={{
                      width: `${Math.min(100, ((muscleCounts[selectedMuscle.name] ?? 0) / 10) * 100)}%`,
                      background: '#534ab7',
                    }}
                  />
                </div>
              </div>
              <div className="gp-suggest-box">
                Tip: quieter windows often align with mid-afternoon weekdays — watch Trends for patterns.
              </div>
            </div>
          )}

          <div className="gp-card">
            <div className="gp-card-title">Planning to go in next hour?</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 10 }}>
              See predicted traffic at your target time (from recent averages).
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[1, 2, 3, 0].map((h) => (
                <button key={h} type="button" className="gp-peak-chip" onClick={() => setFutureHours(h)}>
                  {h === 0 ? 'Now' : `In ${h} hour${h > 1 ? 's' : ''}`}
                </button>
              ))}
            </div>
            <div
              style={{
                marginTop: 12,
                background: fp.bg,
                borderRadius: 'var(--border-radius-md)',
                padding: 12,
                fontSize: 13,
                color: fp.color,
              }}
            >
              <strong>{fp.label}</strong> — ~{fp.predicted} people predicted. <strong>{fp.level}</strong>.
            </div>
          </div>
        </div>

        {/* TRENDS */}
        <div className={`gp-section ${tab === 'trends' ? 'gp-visible' : ''}`}>
          <div className="gp-section-head">Trends</div>
          <div className="gp-section-sub">Weekly patterns for your gym.</div>

          {!trends ? (
            <p style={{ color: 'var(--color-text-secondary)', padding: 16 }}>Loading trends…</p>
          ) : (
            <>
              <div className="gp-card">
                <div className="gp-card-title">Busiest days this week</div>
                {trends.busiest_days?.map(({ label, value }) => {
                  const max = Math.max(1, ...trends.busiest_days.map((d) => d.value));
                  const w = Math.round((value / max) * 100);
                  const fill = value > 40 ? '#d85a30' : value > 25 ? '#534ab7' : '#9fe1cb';
                  return (
                    <div key={label} className="gp-bar-wrap">
                      <div className="gp-bar-label">
                        <span>{label}</span>
                        <span>~{value} avg</span>
                      </div>
                      <div className="gp-bar-track">
                        <div className="gp-bar-fill" style={{ width: `${w}%`, background: fill }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="gp-card">
                <div className="gp-card-title">Most popular muscle groups this week</div>
                {(trends.muscle_week || []).length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Check in with a muscle focus to populate this chart.</p>
                ) : (
                  (trends.muscle_week || []).map((row) => (
                    <div key={row.muscle} className="gp-trend-row">
                      <div>
                        <div className="gp-trend-muscle">{row.muscle}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="gp-trend-pct">{row.c} check-ins</div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="gp-card">
                <div className="gp-card-title">Your gym habits</div>
                <div className="gp-metric-grid" style={{ marginBottom: 0 }}>
                  <div className="gp-metric-card">
                    <div className="gp-metric-label">Avg session</div>
                    <div className="gp-metric-value" style={{ fontSize: 22 }}>
                      {trends.member?.avg_session_min ?? '—'} min
                    </div>
                  </div>
                  <div className="gp-metric-card">
                    <div className="gp-metric-label">Fav muscle</div>
                    <div className="gp-metric-value" style={{ fontSize: 22 }}>
                      {trends.member?.fav_muscle || '—'}
                    </div>
                  </div>
                  <div className="gp-metric-card">
                    <div className="gp-metric-label">Sessions/week</div>
                    <div className="gp-metric-value" style={{ fontSize: 22 }}>
                      {trends.member?.sessions_this_week ?? 0}
                    </div>
                  </div>
                  <div className="gp-metric-card">
                    <div className="gp-metric-label">Check-ins</div>
                    <div className="gp-metric-value" style={{ fontSize: 22 }}>
                      {trends.member?.checkins_this_month ?? 0}
                    </div>
                    <div className="gp-metric-sub">this month</div>
                  </div>
                </div>
              </div>

              <div className="gp-card">
                <div className="gp-card-title">Member activity</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                  ~{trends.member?.active_visitors_approx ?? 0} members checked in during the last 7 days (all members:{' '}
                  {trends.member?.member_count ?? '—'}).
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
