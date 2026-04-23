import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

export default function AdminGyms() {
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newGym, setNewGym] = useState({ name: '', address: '', timezone: 'UTC' });
  const [secretModal, setSecretModal] = useState(null);

  const load = () => {
    setLoading(true);
    API.get('/admin/gyms')
      .then((r) => setGyms(r.data.data || []))
      .catch(() => toast.error('Could not load gyms'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newGym.name.trim()) {
      toast.error('Gym name is required');
      return;
    }
    setSaving(true);
    try {
      await API.post('/admin/gyms', {
        name: newGym.name.trim(),
        address: newGym.address.trim() || undefined,
        timezone: newGym.timezone.trim() || 'UTC',
      });
      toast.success('Gym created');
      setNewGym({ name: '', address: '', timezone: 'UTC' });
      setShowAdd(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create gym');
    } finally {
      setSaving(false);
    }
  };

  const provisionKiosk = async (gymId) => {
    if (!window.confirm('Generate a new kiosk API key? Any Raspberry Pi using the old key must be updated.')) return;
    try {
      const { data } = await API.post(`/admin/gyms/${gymId}/console-key`);
      const secret = data.data?.console_secret;
      if (!secret) {
        toast.error('No secret returned');
        return;
      }
      setSecretModal({ gymId, secret });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate key');
    }
  };

  const copySecret = () => {
    if (!secretModal) return;
    navigator.clipboard.writeText(secretModal.secret).then(
      () => toast.success('Copied to clipboard'),
      () => toast.error('Copy failed — select and copy manually')
    );
  };

  return (
    <Layout>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Gyms &amp; check-in kiosks</h2>
          <p style={styles.sub}>
            A kiosk is the screen at the gym (Raspberry Pi). Each gym gets one API secret. Install the static
            app from <code style={styles.code}>raspberry-pi/kiosk</code>, open it in a browser, and paste the
            secret on first setup.
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd(!showAdd)} style={styles.addBtn}>
          {showAdd ? '✕ Close' : '+ Add gym'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} style={styles.formCard}>
          <h3 style={styles.formTitle}>New gym location</h3>
          <div style={styles.formGrid}>
            <label style={styles.field}>
              <span style={styles.label}>Name</span>
              <input
                style={styles.input}
                value={newGym.name}
                onChange={(e) => setNewGym((p) => ({ ...p, name: e.target.value }))}
                placeholder="Iron Arena — Downtown"
                required
              />
            </label>
            <label style={styles.field}>
              <span style={styles.label}>Address (optional)</span>
              <input
                style={styles.input}
                value={newGym.address}
                onChange={(e) => setNewGym((p) => ({ ...p, address: e.target.value }))}
                placeholder="123 Main St"
              />
            </label>
            <label style={styles.field}>
              <span style={styles.label}>Timezone</span>
              <input
                style={styles.input}
                value={newGym.timezone}
                onChange={(e) => setNewGym((p) => ({ ...p, timezone: e.target.value }))}
                placeholder="UTC"
              />
            </label>
          </div>
          <button type="submit" style={styles.saveBtn} disabled={saving}>
            {saving ? 'Saving…' : 'Create gym'}
          </button>
        </form>
      )}

      {loading ? (
        <p style={{ color: '#666' }}>Loading…</p>
      ) : gyms.length === 0 ? (
        <p style={{ color: '#888' }}>No gyms yet. Create one, then generate a kiosk key.</p>
      ) : (
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>ID</th>
                <th style={styles.th}>Name</th>
                <th style={styles.th}>Slug</th>
                <th style={styles.th}>Kiosk</th>
                <th style={styles.th} />
              </tr>
            </thead>
            <tbody>
              {gyms.map((g) => (
                <tr key={g.gym_id}>
                  <td style={styles.td}>{g.gym_id}</td>
                  <td style={styles.td}>{g.name}</td>
                  <td style={styles.tdMuted}>{g.slug}</td>
                  <td style={styles.td}>
                    {g.console_configured ? (
                      <span style={styles.pillOk}>Key set</span>
                    ) : (
                      <span style={styles.pillWarn}>No key</span>
                    )}
                  </td>
                  <td style={styles.tdRight}>
                    <button type="button" style={styles.keyBtn} onClick={() => provisionKiosk(g.gym_id)}>
                      {g.console_configured ? 'Rotate kiosk key' : 'Generate kiosk key'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {secretModal && (
        <div style={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="kiosk-secret-title">
          <div style={styles.modal}>
            <h3 id="kiosk-secret-title" style={styles.modalTitle}>
              Kiosk secret (gym #{secretModal.gymId})
            </h3>
            <p style={styles.modalWarn}>
              Copy it now — it will not be shown again. Paste into the kiosk setup screen (API base + Gym ID +
              this secret).
            </p>
            <textarea readOnly style={styles.ta} value={secretModal.secret} rows={3} onFocus={(e) => e.target.select()} />
            <div style={styles.modalActions}>
              <button type="button" style={styles.copyBtn} onClick={copySecret}>
                Copy secret
              </button>
              <button type="button" style={styles.doneBtn} onClick={() => setSecretModal(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

const styles = {
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, marginBottom: 20 },
  title: { fontSize: 22, fontWeight: 600, color: '#1a1a2e', margin: '0 0 8px' },
  sub: { fontSize: 13, color: '#666', margin: 0, maxWidth: 640, lineHeight: 1.5 },
  code: { fontSize: 12, background: '#eee', padding: '2px 6px', borderRadius: 4 },
  addBtn: { padding: '9px 18px', background: '#6c5ce7', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 500, flexShrink: 0 },
  formCard: { background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', marginBottom: 20 },
  formTitle: { fontSize: 15, fontWeight: 600, marginBottom: 16, color: '#1a1a2e' },
  formGrid: { display: 'flex', flexDirection: 'column', gap: 14 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12, fontWeight: 500, color: '#555' },
  input: { padding: '10px 12px', border: '1px solid #ddd', borderRadius: 8, fontSize: 14 },
  saveBtn: { marginTop: 16, padding: '10px 20px', background: '#00b894', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 },
  tableWrap: { background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { textAlign: 'left', padding: '12px 16px', background: '#f4f5f9', color: '#555', fontWeight: 600, borderBottom: '1px solid #e8e8ef' },
  td: { padding: '14px 16px', borderBottom: '1px solid #eee', verticalAlign: 'middle' },
  tdMuted: { padding: '14px 16px', borderBottom: '1px solid #eee', color: '#888', fontFamily: 'monospace', fontSize: 13 },
  tdRight: { padding: '10px 16px', borderBottom: '1px solid #eee', textAlign: 'right' },
  pillOk: { fontSize: 12, background: '#e8f8f0', color: '#0a7', padding: '4px 10px', borderRadius: 999 },
  pillWarn: { fontSize: 12, background: '#fff5e6', color: '#b60', padding: '4px 10px', borderRadius: 999 },
  keyBtn: { padding: '8px 14px', background: '#1e1e2e', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 },
  modal: { background: '#fff', borderRadius: 14, padding: 24, maxWidth: 480, width: '100%', boxShadow: '0 12px 40px rgba(0,0,0,0.2)' },
  modalTitle: { margin: '0 0 8px', fontSize: 18, color: '#1a1a2e' },
  modalWarn: { fontSize: 13, color: '#c0392b', margin: '0 0 12px', lineHeight: 1.45 },
  ta: { width: '100%', fontFamily: 'monospace', fontSize: 13, padding: 10, borderRadius: 8, border: '1px solid #ccc', resize: 'vertical' },
  modalActions: { display: 'flex', gap: 10, marginTop: 16, justifyContent: 'flex-end' },
  copyBtn: { padding: '10px 16px', background: '#6c5ce7', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 },
  doneBtn: { padding: '10px 16px', background: '#eee', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 500 },
};
