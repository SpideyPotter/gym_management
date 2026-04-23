import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

const EMPTY_FORM = { class_name:'', trainer_id:'', schedule_time:'', duration_mins:60, max_capacity:20, room:'', type:'other', description:'' };

export default function AdminClasses() {
  const [classes, setClasses] = useState([]);
  const [staff, setStaff]     = useState([]);
  const [form, setForm]       = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  const fetchClasses = () => {
    API.get('/classes').then(r => setClasses(r.data.data)).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchClasses();
    API.get('/admin/staff').then(r => setStaff(r.data.data)).catch(console.error);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post('/classes', form);
      toast.success('Class created!');
      setForm(EMPTY_FORM);
      setShowForm(false);
      fetchClasses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create class');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Cancel this class?')) return;
    try {
      await API.delete(`/classes/${id}`);
      toast.success('Class cancelled');
      fetchClasses();
    } catch { toast.error('Failed'); }
  };

  const s = f => setForm(p => ({ ...p, ...f }));

  return (
    <Layout>
      <div style={styles.header}>
        <h2 style={styles.title}>Classes</h2>
        <button onClick={() => setShowForm(!showForm)} style={styles.addBtn}>
          {showForm ? '✕ Close' : '+ New Class'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} style={styles.formCard}>
          <h3 style={styles.formTitle}>Create New Class</h3>
          <div style={styles.formGrid}>
            <Field label="Class Name"    value={form.class_name}    onChange={v => s({class_name:v})}    type="text" required />
            <div style={styles.field}>
              <label style={styles.label}>Trainer</label>
              <select value={form.trainer_id} onChange={e => s({trainer_id:e.target.value})} style={styles.input} required>
                <option value="">Select trainer</option>
                {staff.map(t => <option key={t.staff_id} value={t.staff_id}>{t.full_name}</option>)}
              </select>
            </div>
            <Field label="Schedule"     value={form.schedule_time} onChange={v => s({schedule_time:v})} type="datetime-local" required />
            <Field label="Duration (mins)" value={form.duration_mins} onChange={v => s({duration_mins:v})} type="number" />
            <Field label="Max Capacity" value={form.max_capacity}  onChange={v => s({max_capacity:v})}  type="number" />
            <Field label="Room"         value={form.room}          onChange={v => s({room:v})}          type="text" />
            <div style={styles.field}>
              <label style={styles.label}>Type</label>
              <select value={form.type} onChange={e => s({type:e.target.value})} style={styles.input}>
                {['yoga','cardio','strength','zumba','crossfit','other'].map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" style={styles.saveBtn} disabled={saving}>{saving ? 'Creating...' : 'Create Class'}</button>
        </form>
      )}

      <div style={styles.grid}>
        {loading ? <p style={{color:'#666'}}>Loading...</p> : classes.length === 0 ? <p style={{color:'#aaa'}}>No upcoming classes.</p> : classes.map(cls => (
          <div key={cls.class_id} style={styles.card}>
            <div style={styles.cardTop}>
              <span style={styles.typeTag}>{cls.type}</span>
              <button onClick={() => handleDelete(cls.class_id)} style={styles.delBtn}>✕</button>
            </div>
            <div style={styles.className}>{cls.class_name}</div>
            <div style={styles.meta}>
              <div>👤 {cls.trainer_name}</div>
              <div>🕐 {new Date(cls.schedule_time).toLocaleString()}</div>
              <div>⏱️ {cls.duration_mins} mins · 📍 {cls.room || 'Main floor'}</div>
            </div>
            <div style={styles.capacity}>
              <div style={styles.capBar}><div style={{ ...styles.capFill, width:`${(cls.current_enrolled/cls.max_capacity)*100}%` }} /></div>
              <span style={styles.capText}>{cls.current_enrolled}/{cls.max_capacity} enrolled</span>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
}

function Field({ label, value, onChange, type, required }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} style={styles.input} required={required} />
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
  grid:      { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(260px,1fr))', gap:'16px' },
  card:      { background:'#fff', borderRadius:'12px', padding:'18px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)' },
  cardTop:   { display:'flex', justifyContent:'space-between', marginBottom:'8px' },
  typeTag:   { background:'#f0edff', color:'#6c5ce7', fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'10px', textTransform:'capitalize' },
  delBtn:    { background:'none', border:'none', color:'#ccc', cursor:'pointer', fontSize:'16px' },
  className: { fontSize:'16px', fontWeight:'600', color:'#1a1a2e', marginBottom:'10px' },
  meta:      { display:'flex', flexDirection:'column', gap:'5px', fontSize:'12px', color:'#666', marginBottom:'12px' },
  capacity:  { display:'flex', alignItems:'center', gap:'8px' },
  capBar:    { flex:1, height:'6px', background:'#eee', borderRadius:'3px', overflow:'hidden' },
  capFill:   { height:'100%', background:'#6c5ce7', borderRadius:'3px' },
  capText:   { fontSize:'11px', color:'#999', whiteSpace:'nowrap' },
};
