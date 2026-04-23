import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';

export default function AdminDashboard() {
  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.get('/admin/dashboard')
      .then(r => setData(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Layout><p style={{color:'#666'}}>Loading dashboard...</p></Layout>;
  if (!data) return <Layout><p style={{color:'red'}}>Failed to load dashboard</p></Layout>;

  const { stats, recent_members, plan_distribution, revenue_chart } = data;

  return (
    <Layout>
      <h2 style={styles.title}>Admin Dashboard</h2>

      <div style={styles.statsGrid}>
        <StatCard icon="👥" label="Total Members"      value={stats.total_members}      color="#6c5ce7" />
        <StatCard icon="💳" label="Active Memberships" value={stats.active_memberships}  color="#00b894" />
        <StatCard icon="💰" label="Revenue (This Month)" value={`₹${stats.monthly_revenue?.toLocaleString()}`} color="#fdcb6e" />
        <StatCard icon="✅" label="Check-ins Today"    value={stats.today_checkins}      color="#0984e3" />
        <StatCard icon="🏋️" label="Upcoming Classes"   value={stats.upcoming_classes}    color="#e17055" />
        <StatCard icon="⚠️" label="Expiring Soon (7d)" value={stats.expiring_soon}       color="#d63031" />
      </div>

      <div style={styles.twoCol}>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Revenue (Last 6 months)</h3>
          <div style={styles.chartWrap}>
            {revenue_chart.map((r, i) => {
              const max = Math.max(...revenue_chart.map(x => parseFloat(x.revenue)));
              const pct = max ? (parseFloat(r.revenue) / max) * 100 : 0;
              return (
                <div key={i} style={styles.chartCol}>
                  <div style={styles.chartBarWrap}>
                    <div style={{ ...styles.chartBar, height:`${pct}%` }} title={`₹${parseFloat(r.revenue).toLocaleString()}`} />
                  </div>
                  <div style={styles.chartLabel}>{r.month}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Plan Distribution</h3>
          {plan_distribution.length === 0 ? <p style={{color:'#aaa', fontSize:'13px'}}>No active memberships</p> : plan_distribution.map((p, i) => {
            const total = plan_distribution.reduce((a, b) => a + b.count, 0);
            const pct   = Math.round((p.count / total) * 100);
            const colors = ['#6c5ce7','#00b894','#fdcb6e','#e17055','#0984e3'];
            return (
              <div key={i} style={styles.planRow}>
                <div style={styles.planRowLabel}>{p.plan_name}</div>
                <div style={styles.planBarWrap}>
                  <div style={{ ...styles.planBar, width:`${pct}%`, background: colors[i % colors.length] }} />
                </div>
                <div style={styles.planCount}>{p.count}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={styles.card}>
        <h3 style={styles.cardTitle}>Recent Members</h3>
        <table style={styles.table}>
          <thead>
            <tr>{['Name','Email','Plan','Joined'].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {recent_members.map(m => (
              <tr key={m.user_id} style={styles.tr}>
                <td style={styles.td}>{m.full_name}</td>
                <td style={styles.td}>{m.email}</td>
                <td style={styles.td}>{m.plan_name || <span style={{color:'#aaa'}}>None</span>}</td>
                <td style={styles.td}>{new Date(m.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{ ...styles.statCard, borderLeft:`4px solid ${color}` }}>
      <div style={styles.statTop}>
        <span style={styles.statIcon}>{icon}</span>
        <span style={{ ...styles.statValue, color }}>{value}</span>
      </div>
      <div style={styles.statLabel}>{label}</div>
    </div>
  );
}

const styles = {
  title:       { fontSize:'22px', fontWeight:'600', color:'#1a1a2e', marginBottom:'24px' },
  statsGrid:   { display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'16px', marginBottom:'24px' },
  statCard:    { background:'#fff', borderRadius:'12px', padding:'18px 20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)' },
  statTop:     { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'6px' },
  statIcon:    { fontSize:'22px' },
  statValue:   { fontSize:'26px', fontWeight:'700' },
  statLabel:   { fontSize:'13px', color:'#666' },
  twoCol:      { display:'grid', gridTemplateColumns:'1fr 1fr', gap:'20px', marginBottom:'20px' },
  card:        { background:'#fff', borderRadius:'12px', padding:'20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', marginBottom:'0' },
  cardTitle:   { fontSize:'15px', fontWeight:'600', color:'#1a1a2e', marginBottom:'16px' },
  chartWrap:   { display:'flex', gap:'8px', alignItems:'flex-end', height:'140px' },
  chartCol:    { flex:1, display:'flex', flexDirection:'column', alignItems:'center', height:'100%' },
  chartBarWrap:{ flex:1, display:'flex', alignItems:'flex-end', width:'100%' },
  chartBar:    { width:'100%', background:'#6c5ce7', borderRadius:'4px 4px 0 0', minHeight:'4px', transition:'height 0.3s' },
  chartLabel:  { fontSize:'11px', color:'#999', marginTop:'6px' },
  planRow:     { display:'flex', alignItems:'center', gap:'10px', marginBottom:'10px' },
  planRowLabel:{ fontSize:'12px', color:'#555', width:'130px', flexShrink:0, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' },
  planBarWrap: { flex:1, height:'10px', background:'#f0f0f0', borderRadius:'5px', overflow:'hidden' },
  planBar:     { height:'100%', borderRadius:'5px', transition:'width 0.5s' },
  planCount:   { fontSize:'12px', color:'#555', width:'24px', textAlign:'right' },
  table:       { width:'100%', borderCollapse:'collapse' },
  th:          { textAlign:'left', padding:'8px 12px', fontSize:'12px', color:'#999', fontWeight:'600', borderBottom:'1px solid #f0f0f0', background:'#fafafa' },
  td:          { padding:'10px 12px', fontSize:'13px', color:'#333', borderBottom:'1px solid #f0f0f0' },
  tr:          {},
};
