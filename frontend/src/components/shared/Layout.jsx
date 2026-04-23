import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

const memberNav = [
  { to:'/dashboard',  icon:'🏠', label:'Dashboard' },
  { to:'/classes',    icon:'🏋️', label:'Classes' },
  { to:'/bookings',   icon:'📅', label:'Bookings' },
  { to:'/profile',    icon:'👤', label:'Profile' },
];

const adminNav = [
  { to:'/admin/dashboard', icon:'📊', label:'Dashboard' },
  { to:'/admin/members',   icon:'👥', label:'Members' },
  { to:'/admin/gyms',      icon:'🖥️', label:'Gyms & kiosks' },
  { to:'/admin/staff',     icon:'🧑‍💼', label:'Staff' },
  { to:'/admin/classes',   icon:'🏋️', label:'Classes' },
  { to:'/admin/payments',  icon:'💰', label:'Payments' },
  { to:'/admin/equipment', icon:'🔧', label:'Equipment' },
];

const trainerNav = [
  { to:'/admin/classes',   icon:'🏋️', label:'Classes' },
  { to:'/admin/equipment', icon:'🔧', label:'Equipment' },
  { to:'/profile',         icon:'👤', label:'Profile' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = ['admin','super_admin'].includes(user?.role);
  const isTrainer = user?.role === 'trainer';
  const isMember = user?.role === 'member';
  const nav = isAdmin ? adminNav : isTrainer ? trainerNav : memberNav;

  const handleLogout = () => {
    logout();
    toast.success('Logged out');
    navigate('/login');
  };

  if (isMember) {
    return (
      <div className="member-app-shell">
        <main className="member-app-main">{children}</main>
        <nav className="member-bottom-nav" aria-label="Main">
          {memberNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'gp-nav-active' : undefined)}
              end={item.to === '/dashboard'}
            >
              <span className="gp-nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div style={styles.shell}>
      <aside style={styles.sidebar}>
        <div style={styles.brand}>
          <span style={styles.brandIcon}>💪</span>
          <span style={styles.brandName}>GymPro</span>
        </div>
        <div style={styles.roleTag}>
          {isAdmin ? '⚙️ Admin Panel' : isTrainer ? '🏋️ Trainer' : '🏅 Member'}
        </div>
        <nav style={styles.nav}>
          {nav.map(item => (
            <NavLink key={item.to} to={item.to} style={({ isActive }) => ({
              ...styles.navItem,
              ...(isActive ? styles.navActive : {}),
            })}>
              <span style={styles.navIcon}>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div style={styles.userBlock}>
          <div style={styles.avatar}>{user?.full_name?.[0]?.toUpperCase()}</div>
          <div style={styles.userInfo}>
            <div style={styles.userName}>{user?.full_name}</div>
            <div style={styles.userRole}>{user?.role}</div>
          </div>
          <button onClick={handleLogout} style={styles.logoutBtn} title="Logout">⏻</button>
        </div>
      </aside>
      <main style={styles.main}>{children}</main>
    </div>
  );
}

const styles = {
  shell:      { display:'flex', minHeight:'100vh', background:'#f7f8fc' },
  sidebar:    { width:'240px', background:'#1e1e2e', display:'flex', flexDirection:'column', position:'sticky', top:0, height:'100vh', flexShrink:0 },
  brand:      { display:'flex', alignItems:'center', gap:'10px', padding:'24px 20px 8px' },
  brandIcon:  { fontSize:'24px' },
  brandName:  { fontSize:'20px', fontWeight:'700', color:'#fff' },
  roleTag:    { fontSize:'11px', color:'#8888aa', padding:'0 20px 16px', letterSpacing:'0.04em' },
  nav:        { flex:1, padding:'8px 12px', display:'flex', flexDirection:'column', gap:'2px' },
  navItem:    { display:'flex', alignItems:'center', gap:'10px', padding:'10px 12px', borderRadius:'8px', color:'#aaa', textDecoration:'none', fontSize:'14px', transition:'all 0.15s' },
  navActive:  { background:'#6c5ce7', color:'#fff' },
  navIcon:    { fontSize:'16px', width:'20px', textAlign:'center' },
  userBlock:  { display:'flex', alignItems:'center', gap:'8px', padding:'16px', borderTop:'1px solid #2e2e40' },
  avatar:     { width:'32px', height:'32px', borderRadius:'50%', background:'#6c5ce7', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:'700', fontSize:'13px', flexShrink:0 },
  userInfo:   { flex:1, overflow:'hidden' },
  userName:   { fontSize:'13px', fontWeight:'500', color:'#fff', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' },
  userRole:   { fontSize:'11px', color:'#666' },
  logoutBtn:  { background:'none', border:'none', color:'#666', cursor:'pointer', fontSize:'18px', padding:'4px', lineHeight:1 },
  main:       { flex:1, padding:'32px', overflow:'auto' },
};
