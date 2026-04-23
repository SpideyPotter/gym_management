import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

export default function MemberBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [tab, setTab]           = useState('upcoming');

  const fetchBookings = () => {
    API.get('/bookings/my')
      .then(r => setBookings(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchBookings(); }, []);

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this booking?')) return;
    try {
      await API.patch(`/bookings/${id}/cancel`);
      toast.success('Booking cancelled');
      fetchBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel');
    }
  };

  const now = new Date();
  const filtered = bookings.filter(b => {
    const dt = new Date(b.schedule_time);
    if (tab === 'upcoming')  return dt > now && b.status === 'confirmed';
    if (tab === 'past')      return dt <= now || b.status !== 'confirmed';
    return true;
  });

  return (
    <Layout>
      <div className="member-page-wrap">
      <h2 style={styles.title}>My Bookings</h2>
      <div style={styles.tabs}>
        {['upcoming','past','all'].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ ...styles.tab, ...(tab===t ? styles.tabActive : {}) }}>
            {t.charAt(0).toUpperCase()+t.slice(1)}
          </button>
        ))}
      </div>

      {loading ? <p style={{color:'#666'}}>Loading...</p> : (
        <div style={styles.list}>
          {filtered.length === 0 && <p style={{color:'#aaa', padding:'20px 0'}}>No bookings found.</p>}
          {filtered.map(b => (
            <div key={b.booking_id} style={styles.card}>
              <div style={styles.cardLeft}>
                <div style={styles.dateBox}>
                  <div style={styles.dateDay}>{new Date(b.schedule_time).getDate()}</div>
                  <div style={styles.dateMon}>{new Date(b.schedule_time).toLocaleString('default',{month:'short'})}</div>
                </div>
                <div style={styles.info}>
                  <div style={styles.name}>{b.class_name}</div>
                  <div style={styles.meta}>
                    {new Date(b.schedule_time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
                    &nbsp;·&nbsp;{b.duration_mins} mins&nbsp;·&nbsp;{b.trainer_name}
                  </div>
                  {b.room && <div style={styles.room}>📍 {b.room}</div>}
                </div>
              </div>
              <div style={styles.cardRight}>
                <span style={{ ...styles.badge, ...(b.status==='confirmed' ? styles.confirmed : b.status==='cancelled' ? styles.cancelled : styles.waitlisted) }}>
                  {b.status}
                </span>
                {b.status === 'confirmed' && new Date(b.schedule_time) > now && (
                  <button onClick={() => handleCancel(b.booking_id)} style={styles.cancelBtn}>Cancel</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </Layout>
  );
}

const styles = {
  title:      { fontSize:'22px', fontWeight:'600', color:'#1a1a2e', marginBottom:'16px' },
  tabs:       { display:'flex', gap:'8px', marginBottom:'20px' },
  tab:        { padding:'7px 18px', borderRadius:'20px', border:'1px solid #ddd', background:'#fff', cursor:'pointer', fontSize:'13px', color:'#555' },
  tabActive:  { background:'#6c5ce7', color:'#fff', border:'1px solid #6c5ce7' },
  list:       { display:'flex', flexDirection:'column', gap:'12px' },
  card:       { background:'#fff', borderRadius:'12px', padding:'16px 20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)', display:'flex', justifyContent:'space-between', alignItems:'center' },
  cardLeft:   { display:'flex', gap:'16px', alignItems:'center' },
  dateBox:    { textAlign:'center', background:'#f0edff', borderRadius:'8px', padding:'8px 12px', minWidth:'48px' },
  dateDay:    { fontSize:'20px', fontWeight:'700', color:'#6c5ce7', lineHeight:1 },
  dateMon:    { fontSize:'11px', color:'#6c5ce7', textTransform:'uppercase' },
  info:       {},
  name:       { fontSize:'15px', fontWeight:'600', color:'#1a1a2e' },
  meta:       { fontSize:'13px', color:'#666', marginTop:'3px' },
  room:       { fontSize:'12px', color:'#999', marginTop:'2px' },
  cardRight:  { display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'8px' },
  badge:      { fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'12px' },
  confirmed:  { background:'#e8f5e9', color:'#2e7d32' },
  cancelled:  { background:'#fce4ec', color:'#c62828' },
  waitlisted: { background:'#fff3e0', color:'#e65100' },
  cancelBtn:  { fontSize:'12px', color:'#e17055', background:'none', border:'1px solid #e17055', borderRadius:'6px', padding:'4px 10px', cursor:'pointer' },
};
