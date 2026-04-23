import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

export default function AdminMembers() {
  const [members, setMembers]   = useState([]);
  const [total, setTotal]       = useState(0);
  const [search, setSearch]     = useState('');
  const [loading, setLoading]   = useState(true);
  const [page, setPage]         = useState(1);

  const fetchMembers = () => {
    setLoading(true);
    const params = new URLSearchParams({ page, limit: 15, ...(search && { search }) });
    API.get(`/members?${params}`)
      .then(r => { setMembers(r.data.data); setTotal(r.data.total); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchMembers(); }, [page, search]);

  const handleToggle = async (id, current) => {
    try {
      await API.patch(`/members/${id}/toggle`);
      toast.success(current ? 'Member deactivated' : 'Member activated');
      fetchMembers();
    } catch { toast.error('Failed'); }
  };

  return (
    <Layout>
      <div style={styles.header}>
        <h2 style={styles.title}>Members <span style={styles.count}>{total}</span></h2>
        <input
          type="search" placeholder="Search by name, email, phone..."
          value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
          style={styles.search}
        />
      </div>

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>{['Name','Email','Phone','Plan','Expiry','Status','Actions'].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} style={styles.empty}>Loading...</td></tr>
            ) : members.length === 0 ? (
              <tr><td colSpan={7} style={styles.empty}>No members found</td></tr>
            ) : members.map(m => (
              <tr key={m.user_id} style={styles.tr}>
                <td style={styles.td}>
                  <div style={styles.name}>{m.full_name}</div>
                </td>
                <td style={styles.td}>{m.email}</td>
                <td style={styles.td}>{m.phone || '—'}</td>
                <td style={styles.td}>{m.plan_name || <span style={{color:'#aaa'}}>None</span>}</td>
                <td style={styles.td}>
                  {m.end_date ? (
                    <span style={{ color: new Date(m.end_date) < new Date() ? '#e17055' : '#00b894', fontSize:'13px' }}>
                      {new Date(m.end_date).toLocaleDateString()}
                    </span>
                  ) : '—'}
                </td>
                <td style={styles.td}>
                  <span style={{ ...styles.badge, ...(m.is_active ? styles.active : styles.inactive) }}>
                    {m.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td style={styles.td}>
                  <button onClick={() => handleToggle(m.user_id, m.is_active)}
                    style={{ ...styles.actionBtn, color: m.is_active ? '#e17055' : '#00b894', borderColor: m.is_active ? '#e17055' : '#00b894' }}>
                    {m.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={styles.pagination}>
        <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page===1} style={styles.pageBtn}>← Prev</button>
        <span style={styles.pageInfo}>Page {page} · {total} total</span>
        <button onClick={() => setPage(p => p+1)} disabled={page*15 >= total} style={styles.pageBtn}>Next →</button>
      </div>
    </Layout>
  );
}

const styles = {
  header:     { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px' },
  title:      { fontSize:'22px', fontWeight:'600', color:'#1a1a2e', display:'flex', alignItems:'center', gap:'8px' },
  count:      { background:'#eee', borderRadius:'12px', padding:'2px 10px', fontSize:'14px', color:'#666' },
  search:     { padding:'9px 16px', border:'1px solid #e0e0e0', borderRadius:'8px', width:'280px', fontSize:'14px', outline:'none' },
  tableWrap:  { background:'#fff', borderRadius:'12px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', overflow:'hidden', marginBottom:'16px' },
  table:      { width:'100%', borderCollapse:'collapse' },
  th:         { textAlign:'left', padding:'10px 16px', fontSize:'12px', color:'#999', fontWeight:'600', background:'#fafafa', borderBottom:'1px solid #f0f0f0' },
  td:         { padding:'12px 16px', fontSize:'13px', color:'#333', borderBottom:'1px solid #f8f8f8' },
  tr:         {},
  empty:      { textAlign:'center', padding:'40px', color:'#aaa', fontSize:'14px' },
  name:       { fontWeight:'500', color:'#1a1a2e' },
  badge:      { fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'12px' },
  active:     { background:'#e8f5e9', color:'#2e7d32' },
  inactive:   { background:'#fce4ec', color:'#c62828' },
  actionBtn:  { fontSize:'12px', padding:'4px 10px', borderRadius:'6px', background:'none', border:'1px solid', cursor:'pointer' },
  pagination: { display:'flex', justifyContent:'center', alignItems:'center', gap:'16px' },
  pageBtn:    { padding:'7px 16px', borderRadius:'8px', border:'1px solid #ddd', background:'#fff', cursor:'pointer', fontSize:'13px' },
  pageInfo:   { fontSize:'13px', color:'#666' },
};
