import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';

import Login       from './pages/auth/Login';
import Register    from './pages/auth/Register';

import MemberDashboard  from './pages/member/Dashboard';
import MemberClasses    from './pages/member/Classes';
import MemberBookings   from './pages/member/Bookings';
import MemberProfile    from './pages/member/Profile';

import AdminDashboard   from './pages/admin/Dashboard';
import AdminMembers     from './pages/admin/Members';
import AdminClasses     from './pages/admin/Classes';
import AdminPayments    from './pages/admin/Payments';
import AdminStaff       from './pages/admin/Staff';
import AdminEquipment   from './pages/admin/Equipment';
import AdminGyms        from './pages/admin/Gyms';

/** Default landing path after login / when a route rejects the user's role */
function roleHome(user) {
  if (!user) return '/login';
  if (['admin', 'super_admin'].includes(user.role)) return '/admin/dashboard';
  if (user.role === 'trainer') return '/admin/classes';
  if (user.role === 'user') return '/profile';
  return '/dashboard';
}

const ProtectedRoute = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role))
    return <Navigate to={roleHome(user)} replace />;
  return children;
};

const RootRedirect = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={roleHome(user)} replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/"        element={<RootRedirect />} />
          <Route path="/login"   element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Member routes */}
          <Route path="/dashboard"   element={<ProtectedRoute roles={['member']}><MemberDashboard /></ProtectedRoute>} />
          <Route path="/classes"     element={<ProtectedRoute roles={['member']}><MemberClasses /></ProtectedRoute>} />
          <Route path="/bookings"    element={<ProtectedRoute roles={['member']}><MemberBookings /></ProtectedRoute>} />
          <Route
            path="/membership"
            element={<ProtectedRoute roles={['member']}><Navigate to="/profile" replace /></ProtectedRoute>}
          />
          <Route path="/profile"     element={<ProtectedRoute><MemberProfile /></ProtectedRoute>} />

          {/* Admin routes */}
          <Route path="/admin/dashboard" element={<ProtectedRoute roles={['admin','super_admin']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/members"   element={<ProtectedRoute roles={['admin','super_admin']}><AdminMembers /></ProtectedRoute>} />
          <Route path="/admin/gyms"      element={<ProtectedRoute roles={['admin','super_admin']}><AdminGyms /></ProtectedRoute>} />
          <Route path="/admin/classes"   element={<ProtectedRoute roles={['admin','super_admin','trainer']}><AdminClasses /></ProtectedRoute>} />
          <Route path="/admin/payments"  element={<ProtectedRoute roles={['admin','super_admin']}><AdminPayments /></ProtectedRoute>} />
          <Route path="/admin/staff"     element={<ProtectedRoute roles={['admin','super_admin']}><AdminStaff /></ProtectedRoute>} />
          <Route path="/admin/equipment" element={<ProtectedRoute roles={['admin','super_admin']}><AdminEquipment /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
