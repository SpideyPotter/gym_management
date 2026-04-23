import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name:'', email:'', phone:'', password:'', gender:'', date_of_birth:'' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await register(form);
      toast.success('Account created successfully!');
      if (['admin', 'super_admin'].includes(user.role)) navigate('/admin/dashboard');
      else if (user.role === 'trainer') navigate('/admin/classes');
      else if (user.role === 'user') navigate('/profile');
      else navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const s = (f) => setForm(p => ({ ...p, ...f }));

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logo}>💪</div>
        <h1 style={styles.title}>GymPro</h1>
        <p style={styles.subtitle}>Create your account</p>
        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.row}>
            <Field label="Full Name" type="text" value={form.full_name} onChange={v => s({full_name:v})} placeholder="John Doe" required />
            <Field label="Email" type="email" value={form.email} onChange={v => s({email:v})} placeholder="you@example.com" required />
          </div>
          <div style={styles.row}>
            <Field label="Phone" type="tel" value={form.phone} onChange={v => s({phone:v})} placeholder="+91 9999999999" />
            <Field label="Date of Birth" type="date" value={form.date_of_birth} onChange={v => s({date_of_birth:v})} />
          </div>
          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>Gender</label>
              <select value={form.gender} onChange={e => s({gender:e.target.value})} style={styles.input}>
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <Field label="Password" type="password" value={form.password} onChange={v => s({password:v})} placeholder="Min 8 characters" required />
          </div>
          <button type="submit" style={styles.btn} disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>
        <p style={styles.footer}>Already have an account? <Link to="/login" style={styles.link}>Sign in</Link></p>
      </div>
    </div>
  );
}

function Field({ label, type, value, onChange, placeholder, required }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} style={styles.input} required={required} />
    </div>
  );
}

const styles = {
  page:     { minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f5f5f5', padding:'20px' },
  card:     { background:'#fff', padding:'40px', borderRadius:'16px', width:'100%', maxWidth:'560px', boxShadow:'0 4px 24px rgba(0,0,0,0.08)' },
  logo:     { fontSize:'40px', textAlign:'center', marginBottom:'8px' },
  title:    { textAlign:'center', fontSize:'24px', fontWeight:'700', margin:'0 0 4px', color:'#1a1a1a' },
  subtitle: { textAlign:'center', color:'#666', marginBottom:'28px', fontSize:'14px' },
  form:     { display:'flex', flexDirection:'column', gap:'16px' },
  row:      { display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px' },
  field:    { display:'flex', flexDirection:'column', gap:'6px' },
  label:    { fontSize:'13px', fontWeight:'500', color:'#333' },
  input:    { padding:'10px 12px', border:'1px solid #ddd', borderRadius:'8px', fontSize:'14px', outline:'none' },
  btn:      { padding:'12px', background:'#6c5ce7', color:'#fff', border:'none', borderRadius:'8px', fontSize:'15px', fontWeight:'600', cursor:'pointer', marginTop:'4px' },
  footer:   { textAlign:'center', marginTop:'20px', fontSize:'14px', color:'#666' },
  link:     { color:'#6c5ce7', textDecoration:'none', fontWeight:'500' },
};
