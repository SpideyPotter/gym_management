import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

const STATUS_COLORS = { operational:'#00b894', in_use:'#0984e3', faulty:'#e17055', maintenance:'#fdcb6e', retired:'#b2bec3' };
const EMPTY = { name:'', category:'other', purchase_date:'', quantity:1, location_room:'' };

export default function AdminEquipment() {
  const [equipment, setEquipment] = useState([]);
  const [form, setForm]           = useState(EMPTY);
  const [showForm, setShowForm]   = useState(false);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);

  const fetchEquipment = () => {
    API.get('/admin/equipment').then(r => setEquipment(r.data.data)).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { fetchEquipment(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post('/admin/equipment', form);
      toast.success('Equipment added!');
      setForm(EMPTY);
      setShowForm(false);
      fetchEquipment();
    } catch (err) {
      toast.error('Failed to add equipment');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await API.patch(`/admin/equipment/${id}/status`, { status });
      toast.success('Status updated');
      fetchEquipment();
    } catch { toast.error('Failed'); }
  };

  const grouped = equipment.reduce((acc, e) => {
    acc[e.category] = acc[e.category] || [];
    acc[e.category].push(e);
    return acc;
  }, {});

  const s = f => setForm(p => ({ ...p, ...f }));

  return (
    <Layout>
      <div style={styles.header}>
        <h2 style={styles.title}>Equipment</h2>
        <button onClick={() => setShowForm(!showForm)} style={styles.addBtn}>{showForm ? '✕ Close' : '+ Add Equipment'}</button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} style={styles.formCard}>
          <h3 style={styles.formTitle}>Add Equipment</h3>
          <div style={styles.formGrid}>
            <div style={styles.field}>
              <label style={styles.label}>Name</label>
              <input type="text" value={form.name} onChange={e => s({name:e.target.value})} style={styles.input} required />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Category</label>
              <select value={form.category} onChange={e => s({category:e.target.value})} style={styles.input}>
                {['cardio','strength','flexibility','free_weights','other'].map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Quantity</label>
              <input type="number" value={form.quantity} onChange={e => s({quantity:e.target.value})} style={styles.input} min="1" />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Room / Location</label>
              <input type="text" value={form.location_room} onChange={e => s({location_room:e.target.value})} style={styles.input} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Purchase Date</label>
              <input type="date" value={form.purchase_date} onChange={e => s({purchase_date:e.target.value})} style={styles.input} />
            </div>
          </div>
          <button type="submit" style={styles.saveBtn} disabled={saving}>{saving ? 'Adding...' : 'Add Equipment'}</button>
        </form>
      )}

      {loading ? <p style={{color:'#666'}}>Loading...</p> : Object.entries(grouped).map(([cat, items]) => (
        <div key={cat} style={styles.section}>
          <h3 style={styles.catTitle}>{cat.replace('_',' ').toUpperCase()} <span style={styles.catCount}>{items.length}</span></h3>
          <div style={styles.grid}>
            {items.map(eq => (
              <div key={eq.equipment_id} style={styles.card}>
                <div style={styles.cardTop}>
                  <div style={styles.eqName}>{eq.name}</div>
                  <span style={{ ...styles.statusBadge, background: STATUS_COLORS[eq.status] || '#ccc' }}>{eq.status}</span>
                </div>
                <div style={styles.eqMeta}>
                  <div>📦 Qty: {eq.quantity}</div>
                  {eq.location_room && <div>📍 {eq.location_room}</div>}
                  {eq.last_serviced && <div>🔧 Serviced: {new Date(eq.last_serviced).toLocaleDateString()}</div>}
                </div>
                <div style={styles.statusRow}>
                  <label style={styles.label}>Update status:</label>
                  <select
                    value={eq.status}
                    onChange={e => handleStatusChange(eq.equipment_id, e.target.value)}
                    style={styles.statusSelect}>
                    {Object.keys(STATUS_COLORS).map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Layout>
  );
}

const styles = {
  header:      { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px' },
  title:       { fontSize:'22px', fontWeight:'600', color:'#1a1a2e' },
  addBtn:      { padding:'9px 18px', background:'#6c5ce7', color:'#fff', border:'none', borderRadius:'8px', cursor:'pointer', fontSize:'14px', fontWeight:'500' },
  formCard:    { background:'#fff', borderRadius:'12px', padding:'24px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', marginBottom:'20px' },
  formTitle:   { fontSize:'15px', fontWeight:'600', marginBottom:'16px', color:'#1a1a2e' },
  formGrid:    { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:'14px', marginBottom:'16px' },
  field:       { display:'flex', flexDirection:'column', gap:'5px' },
  label:       { fontSize:'12px', fontWeight:'500', color:'#555' },
  input:       { padding:'8px 12px', border:'1px solid #e0e0e0', borderRadius:'7px', fontSize:'13px', outline:'none' },
  saveBtn:     { padding:'10px 24px', background:'#00b894', color:'#fff', border:'none', borderRadius:'8px', cursor:'pointer', fontSize:'14px', fontWeight:'500' },
  section:     { marginBottom:'24px' },
  catTitle:    { fontSize:'13px', fontWeight:'700', color:'#999', letterSpacing:'0.06em', marginBottom:'12px', display:'flex', alignItems:'center', gap:'8px' },
  catCount:    { background:'#eee', borderRadius:'10px', padding:'1px 8px', fontSize:'12px', color:'#666' },
  grid:        { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(240px,1fr))', gap:'14px' },
  card:        { background:'#fff', borderRadius:'12px', padding:'16px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)' },
  cardTop:     { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'10px' },
  eqName:      { fontSize:'14px', fontWeight:'600', color:'#1a1a2e' },
  statusBadge: { color:'#fff', fontSize:'10px', fontWeight:'600', padding:'2px 8px', borderRadius:'10px', textTransform:'capitalize', flexShrink:0 },
  eqMeta:      { display:'flex', flexDirection:'column', gap:'4px', fontSize:'12px', color:'#666', marginBottom:'12px' },
  statusRow:   { display:'flex', alignItems:'center', gap:'8px' },
  statusSelect:{ flex:1, padding:'5px 8px', border:'1px solid #e0e0e0', borderRadius:'6px', fontSize:'12px', outline:'none' },
};
