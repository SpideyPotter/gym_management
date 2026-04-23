import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

export default function Login() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [form, setForm]       = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back, ${user.full_name}!`);
      if (['admin', 'super_admin'].includes(user.role)) {
        navigate('/admin/dashboard');
      } else if (user.role === 'trainer') {
        navigate('/admin/classes');
      } else if (user.role === 'user') {
        navigate('/profile');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logo}>💪</div>
        <h1 style={styles.title}>GymPro</h1>
        <p style={styles.subtitle}>Sign in to your account</p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <input
              type="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              style={styles.input}
              required
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })}
              style={styles.input}
              required
            />
          </div>
          <button type="submit" style={styles.btn} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p style={styles.footer}>
          Don't have an account? <Link to="/register" style={styles.link}>Register</Link>
        </p>
        <p style={styles.hint}>Admin login: admin@gym.com / Admin@123</p>
      </div>
    </div>
  );
}

const styles = {
  page:     { minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f5f5f5' },
  card:     { background:'#fff', padding:'40px', borderRadius:'16px', width:'100%', maxWidth:'400px', boxShadow:'0 4px 24px rgba(0,0,0,0.08)' },
  logo:     { fontSize:'40px', textAlign:'center', marginBottom:'8px' },
  title:    { textAlign:'center', fontSize:'24px', fontWeight:'700', margin:'0 0 4px', color:'#1a1a1a' },
  subtitle: { textAlign:'center', color:'#666', marginBottom:'28px', fontSize:'14px' },
  form:     { display:'flex', flexDirection:'column', gap:'16px' },
  field:    { display:'flex', flexDirection:'column', gap:'6px' },
  label:    { fontSize:'14px', fontWeight:'500', color:'#333' },
  input:    { padding:'10px 14px', border:'1px solid #ddd', borderRadius:'8px', fontSize:'15px', outline:'none' },
  btn:      { padding:'12px', background:'#6c5ce7', color:'#fff', border:'none', borderRadius:'8px', fontSize:'15px', fontWeight:'600', cursor:'pointer', marginTop:'4px' },
  footer:   { textAlign:'center', marginTop:'20px', fontSize:'14px', color:'#666' },
  link:     { color:'#6c5ce7', textDecoration:'none', fontWeight:'500' },
  hint:     { textAlign:'center', marginTop:'8px', fontSize:'12px', color:'#999' },
};
