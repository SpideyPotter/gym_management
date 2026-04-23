import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../../components/shared/Layout';
import { useAuth } from '../../context/AuthContext';
import API from '../../utils/api';
import toast from 'react-hot-toast';

export default function MemberProfile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    gender: user?.gender || '',
    date_of_birth: user?.date_of_birth?.split('T')[0] || '',
    address: user?.address || '',
    emergency_contact: user?.emergency_contact || '',
  });
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [memLoading, setMemLoading] = useState(true);

  useEffect(() => {
    Promise.all([API.get('/memberships/my'), API.get('/plans'), API.get('/payments/my')])
      .then(([m, p, pay]) => {
        setMemberships(m.data.data);
        setPlans(p.data.data);
        setPayments(pay.data.data);
      })
      .catch(console.error)
      .finally(() => setMemLoading(false));
  }, []);

  const handleProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.put('/auth/profile', form);
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm) return toast.error('Passwords do not match');
    try {
      await API.put('/auth/password', {
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      });
      toast.success('Password changed!');
      setPwForm({ current_password: '', new_password: '', confirm: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    }
  };

  const s = (f) => setForm((p) => ({ ...p, ...f }));

  const handleLogout = () => {
    logout();
    toast.success('Logged out');
    navigate('/login');
  };

  const active = memberships.find((m) => m.status === 'active');

  return (
    <Layout>
      <div className="member-page-wrap">
        <h2 style={styles.title}>My Profile</h2>
        <div style={styles.grid}>
          <form onSubmit={handleProfile} style={styles.card}>
            <h3 style={styles.cardTitle}>Personal Information</h3>
            <div style={styles.avatar}>{user?.full_name?.[0]?.toUpperCase()}</div>
            <div style={styles.email}>{user?.email}</div>
            <div style={styles.fields}>
              <Field label="Full Name" value={form.full_name} onChange={(v) => s({ full_name: v })} type="text" />
              <Field label="Phone" value={form.phone} onChange={(v) => s({ phone: v })} type="tel" />
              <Field
                label="Date of Birth"
                value={form.date_of_birth}
                onChange={(v) => s({ date_of_birth: v })}
                type="date"
              />
              <div style={styles.field}>
                <label style={styles.label}>Gender</label>
                <select value={form.gender} onChange={(e) => s({ gender: e.target.value })} style={styles.input}>
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <Field label="Address" value={form.address} onChange={(v) => s({ address: v })} type="text" />
              <Field
                label="Emergency Contact"
                value={form.emergency_contact}
                onChange={(v) => s({ emergency_contact: v })}
                type="text"
              />
            </div>
            <button type="submit" style={styles.btn} disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Membership &amp; plans</h3>
            {memLoading ? (
              <p style={{ color: '#666', fontSize: 14 }}>Loading plan information…</p>
            ) : (
              <>
                {active ? (
                  <div style={m.activeCard}>
                    <div style={m.activeHeader}>
                      <div>
                        <div style={m.planName}>{active.plan_name}</div>
                        <div style={m.planDates}>
                          {new Date(active.start_date).toLocaleDateString()} —{' '}
                          {new Date(active.end_date).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={m.activeBadge}>Active</div>
                    </div>
                    <div style={m.progressSection}>
                      <div style={m.progressLabel}>
                        <span>Membership progress</span>
                        <span>
                          {Math.round(
                            ((new Date() - new Date(active.start_date)) /
                              (new Date(active.end_date) - new Date(active.start_date))) *
                              100
                          )}
                          % used
                        </span>
                      </div>
                      <div style={m.progressBar}>
                        <div
                          style={{
                            ...m.progressFill,
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((new Date() - new Date(active.start_date)) /
                                  (new Date(active.end_date) - new Date(active.start_date))) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                    {active.features && (
                      <div style={m.features}>
                        {JSON.parse(
                          typeof active.features === 'string' ? active.features : JSON.stringify(active.features)
                        ).map((f, i) => (
                          <div key={i} style={m.feature}>
                            ✓ {f}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={m.noMembership}>
                    <div style={m.noIcon}>🏋️</div>
                    <p>You don&apos;t have an active membership.</p>
                    <p style={{ color: '#999', fontSize: 13 }}>Contact the gym admin to get one assigned.</p>
                  </div>
                )}

                {!active && (
                  <>
                    <h4 style={m.subhead}>Available plans</h4>
                    <div style={m.plansGrid}>
                      {plans.map((p) => (
                        <div key={p.plan_id} style={m.planCard}>
                          <div style={m.planCardName}>{p.plan_name}</div>
                          <div style={m.planPrice}>
                            ₹{parseFloat(p.price).toLocaleString()}
                            <span style={m.planDuration}>
                              {' '}
                              / {p.duration_months} month{p.duration_months > 1 ? 's' : ''}
                            </span>
                          </div>
                          <div style={m.planFeatures}>
                            {JSON.parse(
                              typeof p.features === 'string' ? p.features : JSON.stringify(p.features || [])
                            ).map((f, i) => (
                              <div key={i} style={m.featureItem}>
                                ✓ {f}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Payment history</h3>
            {memLoading ? (
              <p style={{ color: '#666', fontSize: 14 }}>Loading…</p>
            ) : (
              <div style={m.payTable}>
                {payments.length === 0 ? (
                  <p style={{ color: '#aaa', padding: '12px 0' }}>No payments yet.</p>
                ) : (
                  payments.map((p) => (
                    <div key={p.payment_id} style={m.payRow}>
                      <div>
                        <div style={m.payPlan}>{p.plan_name}</div>
                        <div style={m.payDate}>{new Date(p.payment_date).toLocaleDateString()}</div>
                      </div>
                      <div style={m.payRight}>
                        <div style={m.payAmount}>₹{parseFloat(p.amount).toLocaleString()}</div>
                        <div style={m.payMethod}>{p.method}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <form onSubmit={handlePassword} style={styles.card}>
            <h3 style={styles.cardTitle}>Change Password</h3>
            <div style={styles.fields}>
              <Field
                label="Current Password"
                value={pwForm.current_password}
                onChange={(v) => setPwForm((p) => ({ ...p, current_password: v }))}
                type="password"
              />
              <Field
                label="New Password"
                value={pwForm.new_password}
                onChange={(v) => setPwForm((p) => ({ ...p, new_password: v }))}
                type="password"
              />
              <Field
                label="Confirm New"
                value={pwForm.confirm}
                onChange={(v) => setPwForm((p) => ({ ...p, confirm: v }))}
                type="password"
              />
            </div>
            <button type="submit" style={styles.btn}>
              Change Password
            </button>
          </form>

          <div style={{ ...styles.card, marginTop: 0 }}>
            <button type="button" onClick={handleLogout} style={styles.btnLogout}>
              Log out
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function Field({ label, value, onChange, type }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} style={styles.input} />
    </div>
  );
}

const styles = {
  title: { fontSize: '22px', fontWeight: '600', color: '#1a1a2e', marginBottom: '20px' },
  grid: { display: 'grid', gridTemplateColumns: '1fr', gap: '20px', alignItems: 'start' },
  card: { background: '#fff', borderRadius: '14px', padding: '28px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
  cardTitle: { fontSize: '16px', fontWeight: '600', color: '#1a1a2e', marginBottom: '16px' },
  avatar: {
    width: '60px',
    height: '60px',
    borderRadius: '50%',
    background: '#6c5ce7',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '24px',
    fontWeight: '700',
    marginBottom: '8px',
  },
  email: { fontSize: '13px', color: '#999', marginBottom: '16px' },
  fields: { display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px' },
  label: { fontSize: '13px', fontWeight: '500', color: '#444' },
  input: { padding: '9px 12px', border: '1px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', outline: 'none' },
  btn: { padding: '11px 24px', background: '#6c5ce7', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: 'pointer' },
  btnLogout: {
    width: '100%',
    padding: '12px',
    background: 'transparent',
    color: '#c0392b',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  },
};

const m = {
  subhead: { fontSize: '15px', fontWeight: '600', color: '#1a1a2e', margin: '20px 0 14px' },
  activeCard: { background: 'linear-gradient(135deg,#6c5ce7,#a29bfe)', borderRadius: '16px', padding: '24px', color: '#fff', marginBottom: '20px' },
  activeHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' },
  planName: { fontSize: '20px', fontWeight: '700' },
  planDates: { fontSize: '13px', opacity: 0.8, marginTop: '4px' },
  activeBadge: { background: 'rgba(255,255,255,0.25)', padding: '4px 12px', borderRadius: '12px', fontSize: '13px', fontWeight: '600' },
  progressSection: { marginBottom: '16px' },
  progressLabel: { display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px', opacity: 0.9 },
  progressBar: { height: '8px', background: 'rgba(255,255,255,0.3)', borderRadius: '4px', overflow: 'hidden' },
  progressFill: { height: '100%', background: '#fff', borderRadius: '4px', transition: 'width 0.5s' },
  features: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  feature: { background: 'rgba(255,255,255,0.2)', padding: '4px 10px', borderRadius: '20px', fontSize: '12px' },
  noMembership: {
    background: '#f7f8fc',
    borderRadius: '12px',
    padding: '28px',
    textAlign: 'center',
    color: '#333',
    marginBottom: '20px',
  },
  noIcon: { fontSize: '40px', marginBottom: '8px' },
  plansGrid: { display: 'grid', gridTemplateColumns: '1fr', gap: '12px' },
  planCard: { background: '#f7f8fc', borderRadius: '12px', padding: '16px', position: 'relative', border: '2px solid transparent' },
  planCardActive: { border: '2px solid #6c5ce7', background: '#fff' },
  currentTag: { position: 'absolute', top: '10px', right: '10px', background: '#6c5ce7', color: '#fff', fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '10px' },
  planCardName: { fontSize: '15px', fontWeight: '600', color: '#1a1a2e', marginBottom: '6px' },
  planPrice: { fontSize: '20px', fontWeight: '700', color: '#6c5ce7', marginBottom: '8px' },
  planDuration: { fontSize: '13px', color: '#999', fontWeight: '400' },
  planFeatures: { display: 'flex', flexDirection: 'column', gap: '4px' },
  featureItem: { fontSize: '12px', color: '#555' },
  payTable: { display: 'flex', flexDirection: 'column' },
  payRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f0f0f0' },
  payPlan: { fontSize: '14px', fontWeight: '500', color: '#1a1a2e' },
  payDate: { fontSize: '12px', color: '#999' },
  payRight: { textAlign: 'right' },
  payAmount: { fontSize: '15px', fontWeight: '600', color: '#00b894' },
  payMethod: { fontSize: '12px', color: '#999', textTransform: 'capitalize' },
};
