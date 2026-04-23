import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';

export default function AdminPayments() {
  const [payments, setPayments] = useState([]);
  const [total, setTotal]       = useState(0);
  const [revenue, setRevenue]   = useState(0);
  const [loading, setLoading]   = useState(true);
  const [filters, setFilters]   = useState({ status:'', method:'', from:'', to:'' });
  const [page, setPage]         = useState(1);

  const fetchPayments = () => {
    setLoading(true);
    const params = new URLSearchParams({ page, limit:15, ...Object.fromEntries(Object.entries(filters).filter(([,v])=>v)) });
    API.get(`/payments?${params}`)
      .then(r => { setPayments(r.data.data); setTotal(r.data.total); setRevenue(r.data.revenue); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchPayments(); }, [page, filters]);

  const sf = f => setFilters(p => ({ ...p, ...f }));

  return (
    <Layout>
      <h2 style={styles.title}>Payments</h2>
      <div style={styles.summaryRow}>
        <div style={styles.summaryCard}><div style={styles.sumVal}>₹{parseFloat(revenue||0).toLocaleString()}</div><div style={styles.sumLabel}>Total Revenue (filtered)</div></div>
        <div style={styles.summaryCard}><div style={styles.sumVal}>{total}</div><div style={styles.sumLabel}>Total Transactions</div></div>
      </div>
      <div style={styles.filtersRow}>
        <select value={filters.status} onChange={e => sf({status:e.target.value})} style={styles.select}>
          <option value="">All Status</option>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <select value={filters.method} onChange={e => sf({method:e.target.value})} style={styles.select}>
          <option value="">All Methods</option>
          {['cash','card','upi','net_banking','wallet'].map(m => <option key={m}>{m}</option>)}
        </select>
        <input type="date" value={filters.from} onChange={e => sf({from:e.target.value})} style={styles.select} />
        <input type="date" value={filters.to}   onChange={e => sf({to:e.target.value})}   style={styles.select} />
      </div>
      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead><tr>{['Member','Plan','Amount','Method','Date','Status'].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6} style={styles.empty}>Loading...</td></tr>
            : payments.map(p => (
              <tr key={p.payment_id}>
                <td style={styles.td}><div style={{fontWeight:'500'}}>{p.full_name}</div><div style={{fontSize:'12px',color:'#999'}}>{p.email}</div></td>
                <td style={styles.td}>{p.plan_name}</td>
                <td style={styles.td}><span style={{fontWeight:'600', color:'#00b894'}}>₹{parseFloat(p.amount).toLocaleString()}</span></td>
                <td style={styles.td}><span style={{textTransform:'capitalize'}}>{p.method}</span></td>
                <td style={styles.td}>{new Date(p.payment_date).toLocaleDateString()}</td>
                <td style={styles.td}><span style={{...styles.badge, ...(p.status==='completed'?styles.green:p.status==='failed'?styles.red:styles.yellow)}}>{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={styles.pagination}>
        <button onClick={() => setPage(p=>Math.max(1,p-1))} disabled={page===1} style={styles.pageBtn}>← Prev</button>
        <span style={{fontSize:'13px',color:'#666'}}>Page {page}</span>
        <button onClick={() => setPage(p=>p+1)} disabled={page*15>=total} style={styles.pageBtn}>Next →</button>
      </div>
    </Layout>
  );
}

const styles = {
  title:       { fontSize:'22px', fontWeight:'600', color:'#1a1a2e', marginBottom:'20px' },
  summaryRow:  { display:'flex', gap:'16px', marginBottom:'20px' },
  summaryCard: { background:'#fff', borderRadius:'12px', padding:'16px 20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', minWidth:'160px' },
  sumVal:      { fontSize:'24px', fontWeight:'700', color:'#6c5ce7' },
  sumLabel:    { fontSize:'12px', color:'#999', marginTop:'4px' },
  filtersRow:  { display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap' },
  select:      { padding:'8px 12px', border:'1px solid #e0e0e0', borderRadius:'8px', fontSize:'13px', outline:'none', background:'#fff' },
  tableWrap:   { background:'#fff', borderRadius:'12px', overflow:'hidden', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', marginBottom:'16px' },
  table:       { width:'100%', borderCollapse:'collapse' },
  th:          { padding:'10px 16px', textAlign:'left', fontSize:'12px', color:'#999', fontWeight:'600', background:'#fafafa', borderBottom:'1px solid #f0f0f0' },
  td:          { padding:'12px 16px', fontSize:'13px', color:'#333', borderBottom:'1px solid #f8f8f8' },
  empty:       { textAlign:'center', padding:'40px', color:'#aaa' },
  badge:       { fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'12px' },
  green:       { background:'#e8f5e9', color:'#2e7d32' },
  red:         { background:'#fce4ec', color:'#c62828' },
  yellow:      { background:'#fff8e1', color:'#f57f17' },
  pagination:  { display:'flex', justifyContent:'center', alignItems:'center', gap:'16px' },
  pageBtn:     { padding:'7px 16px', borderRadius:'8px', border:'1px solid #ddd', background:'#fff', cursor:'pointer', fontSize:'13px' },
};
