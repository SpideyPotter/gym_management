import { useState, useEffect } from 'react';
import Layout from '../../components/shared/Layout';
import API from '../../utils/api';
import toast from 'react-hot-toast';

const CLASS_TYPES = ['all','yoga','cardio','strength','zumba','crossfit','other'];
const TYPE_COLORS = { yoga:'#a29bfe', cardio:'#fd79a8', strength:'#e17055', zumba:'#fdcb6e', crossfit:'#00cec9', other:'#74b9ff' };

export default function MemberClasses() {
  const [classes, setClasses]   = useState([]);
  const [filter, setFilter]     = useState('all');
  const [loading, setLoading]   = useState(true);
  const [booking, setBooking]   = useState(null);

  const fetchClasses = () => {
    const params = filter !== 'all' ? `?type=${filter}` : '';
    API.get(`/classes${params}`)
      .then(r => setClasses(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchClasses(); }, [filter]);

  const handleBook = async (class_id) => {
    setBooking(class_id);
    try {
      await API.post('/bookings', { class_id });
      toast.success('Class booked successfully!');
      fetchClasses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Booking failed');
    } finally {
      setBooking(null);
    }
  };

  return (
    <Layout>
      <div className="member-page-wrap">
      <div style={styles.header}>
        <h2 style={styles.title}>Available Classes</h2>
        <div style={styles.filters}>
          {CLASS_TYPES.map(t => (
            <button key={t} onClick={() => setFilter(t)}
              style={{ ...styles.filterBtn, ...(filter === t ? styles.filterActive : {}) }}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? <p style={{color:'#666'}}>Loading classes...</p> : (
        <div style={styles.grid}>
          {classes.length === 0 && <p style={{color:'#aaa'}}>No classes scheduled.</p>}
          {classes.map(cls => (
            <div key={cls.class_id} style={styles.card}>
              <div style={{ ...styles.typeTag, background: TYPE_COLORS[cls.type] || '#74b9ff' }}>{cls.type}</div>
              <h3 style={styles.className}>{cls.class_name}</h3>
              <div style={styles.meta}>
                <Row icon="👤" text={cls.trainer_name} />
                <Row icon="🕐" text={new Date(cls.schedule_time).toLocaleString()} />
                <Row icon="⏱️" text={`${cls.duration_mins} mins`} />
                <Row icon="📍" text={cls.room || 'Main floor'} />
              </div>
              <div style={styles.capacityRow}>
                <div style={styles.capacityBar}>
                  <div style={{ ...styles.capacityFill, width: `${(cls.current_enrolled / cls.max_capacity) * 100}%`, background: cls.current_enrolled >= cls.max_capacity ? '#ff7675' : '#6c5ce7' }} />
                </div>
                <span style={styles.capacityText}>{cls.current_enrolled}/{cls.max_capacity}</span>
              </div>
              <button
                onClick={() => handleBook(cls.class_id)}
                disabled={cls.current_enrolled >= cls.max_capacity || booking === cls.class_id}
                style={{ ...styles.bookBtn, ...(cls.current_enrolled >= cls.max_capacity ? styles.bookBtnFull : {}) }}>
                {booking === cls.class_id ? 'Booking...' : cls.current_enrolled >= cls.max_capacity ? 'Class Full' : 'Book Now'}
              </button>
            </div>
          ))}
        </div>
      )}
      </div>
    </Layout>
  );
}

function Row({ icon, text }) {
  return <div style={{ display:'flex', gap:'6px', alignItems:'center', fontSize:'13px', color:'#555' }}><span>{icon}</span>{text}</div>;
}

const styles = {
  header:       { marginBottom:'24px' },
  title:        { fontSize:'22px', fontWeight:'600', color:'#1a1a2e', marginBottom:'14px' },
  filters:      { display:'flex', gap:'8px', flexWrap:'wrap' },
  filterBtn:    { padding:'6px 14px', borderRadius:'20px', border:'1px solid #ddd', background:'#fff', cursor:'pointer', fontSize:'13px', color:'#555' },
  filterActive: { background:'#6c5ce7', color:'#fff', border:'1px solid #6c5ce7' },
  grid:         { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:'16px' },
  card:         { background:'#fff', borderRadius:'14px', padding:'20px', boxShadow:'0 2px 8px rgba(0,0,0,0.06)' },
  typeTag:      { display:'inline-block', color:'#fff', fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'12px', marginBottom:'10px', textTransform:'capitalize' },
  className:    { fontSize:'16px', fontWeight:'600', color:'#1a1a2e', marginBottom:'12px' },
  meta:         { display:'flex', flexDirection:'column', gap:'6px', marginBottom:'14px' },
  capacityRow:  { display:'flex', alignItems:'center', gap:'8px', marginBottom:'14px' },
  capacityBar:  { flex:1, height:'6px', background:'#eee', borderRadius:'3px', overflow:'hidden' },
  capacityFill: { height:'100%', borderRadius:'3px', transition:'width 0.3s' },
  capacityText: { fontSize:'12px', color:'#666', whiteSpace:'nowrap' },
  bookBtn:      { width:'100%', padding:'10px', background:'#6c5ce7', color:'#fff', border:'none', borderRadius:'8px', fontSize:'14px', fontWeight:'600', cursor:'pointer' },
  bookBtnFull:  { background:'#ddd', color:'#999', cursor:'not-allowed' },
};
