import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

const EMPTY = { full_name:'', email:'', phone:'', specialization:'', salary:'', shift_timing:'', password:'' };

export default function AdminStaff() {
  const [staff, setStaff]     = useState([]);
  const [form, setForm]       = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  const fetchStaff = () => {
    API.get('/admin/staff').then(r => setStaff(r.data.data)).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { fetchStaff(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post('/admin/staff', form);
      toast.success('Staff member added!');
      setForm(EMPTY);
      setShowForm(false);
      fetchStaff();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add staff');
    } finally {
      setSaving(false);
    }
  };

  const s = f => setForm(p => ({ ...p, ...f }));

  return (
    <Layout>
      <div style={styles.header}>
        <h2 style={styles.title}>Staff & Trainers</h2>
        <button onClick={() => setShowForm(!showForm)} style={styles.addBtn}>
          {showForm ? '✕ Close' : '+ Add Staff'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} style={styles.formCard}>
          <h3 style={styles.formTitle}>Add New Staff Member</h3>
          <div style={styles.formGrid}>
            <Field label="Full Name"      value={form.full_name}      onChange={v => s({full_name:v})}      type="text" required />
            <Field label="Email"          value={form.email}          onChange={v => s({email:v})}          type="email" required />
            <Field label="Phone"          value={form.phone}          onChange={v => s({phone:v})}          type="tel" />
            <Field label="Specialization" value={form.specialization} onChange={v => s({specialization:v})} type="text" />
            <Field label="Salary (₹)"     value={form.salary}         onChange={v => s({salary:v})}         type="number" />
            <Field label="Shift Timing"   value={form.shift_timing}   onChange={v => s({shift_timing:v})}   type="text" placeholder="e.g. 6AM–2PM" />
            <Field label="Initial Password" value={form.password}     onChange={v => s({password:v})}       type="password" placeholder="Default: Trainer@123" />
          </div>
          <button type="submit" style={styles.saveBtn} disabled={saving}>{saving ? 'Adding...' : 'Add Staff Member'}</button>
        </form>
      )}

      <div style={styles.grid}>
        {loading ? <p style={{color:'#666'}}>Loading...</p> : staff.length === 0 ? <p style={{color:'#aaa'}}>No staff added yet.</p> : staff.map(s => (
          <div key={s.staff_id} style={styles.card}>
            <div style={styles.avatar}>{s.full_name?.[0]?.toUpperCase()}</div>
            <div style={styles.name}>{s.full_name}</div>
            <div style={styles.email}>{s.email}</div>
            {s.specialization && <div style={styles.spec}>{s.specialization}</div>}
            <div style={styles.metaRow}>
              {s.shift_timing && <span style={styles.chip}>⏰ {s.shift_timing}</span>}
              {s.rating > 0 && <span style={styles.chip}>⭐ {parseFloat(s.rating).toFixed(1)}</span>}
              {s.salary && <span style={styles.chip}>₹{parseFloat(s.salary).toLocaleString()}/mo</span>}
            </div>
            <div style={{ ...styles.statusDot, background: s.is_active ? '#00b894' : '#ddd' }}>
              {s.is_active ? 'Active' : 'Inactive'}
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
}

function Field({ label, value, onChange, type, required, placeholder }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} style={styles.input} required={required} placeholder={placeholder} />
    </div>
  );
}

const styles = {
  header:    { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px' },
  title:     { fontSize:'22px', fontWeight:'600', color:'#1a1a2e' },
  addBtn:    { padding:'9px 18px', background:'#6c5ce7', color:'#fff', border:'none', borderRadius:'8px', cursor:'pointer', fontSize:'14px', fontWeight:'500' },
  formCard:  { background:'#fff', borderRadius:'12px', padding:'24px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', marginBottom:'20px' },
  formTitle: { fontSize:'15px', fontWeight:'600', marginBottom:'16px', color:'#1a1a2e' },
  formGrid:  { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:'14px', marginBottom:'16px' },
  field:     { display:'flex', flexDirection:'column', gap:'5px' },
  label:     { fontSize:'12px', fontWeight:'500', color:'#555' },
  input:     { padding:'8px 12px', border:'1px solid #e0e0e0', borderRadius:'7px', fontSize:'13px', outline:'none' },
  saveBtn:   { padding:'10px 24px', background:'#00b894', color:'#fff', border:'none', borderRadius:'8px', cursor:'pointer', fontSize:'14px', fontWeight:'500' },
  grid:      { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))', gap:'16px' },
  card:      { background:'#fff', borderRadius:'14px', padding:'20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', textAlign:'center' },
  avatar:    { width:'52px', height:'52px', borderRadius:'50%', background:'#6c5ce7', color:'#fff', fontSize:'20px', fontWeight:'700', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 10px' },
  name:      { fontSize:'15px', fontWeight:'600', color:'#1a1a2e' },
  email:     { fontSize:'12px', color:'#999', marginBottom:'6px' },
  spec:      { fontSize:'12px', background:'#f0edff', color:'#6c5ce7', padding:'3px 10px', borderRadius:'12px', display:'inline-block', marginBottom:'8px' },
  metaRow:   { display:'flex', gap:'6px', justifyContent:'center', flexWrap:'wrap', marginBottom:'10px' },
  chip:      { fontSize:'11px', background:'#f5f5f5', color:'#555', padding:'3px 8px', borderRadius:'10px' },
  statusDot: { display:'inline-block', color:'#fff', fontSize:'11px', fontWeight:'600', padding:'3px 12px', borderRadius:'12px' },
};
