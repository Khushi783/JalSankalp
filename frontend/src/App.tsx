
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';

import Auth from './pages/Auth';
import ForgotPassword from './pages/ForgotPassword';
import Dashboard from './pages/Dashboard';
import Report from './pages/Report';
import Profile from './pages/Profile';
import AdminDashboard from './pages/AdminDashboard';
import WorkerDashboard from './pages/WorkerDashboard';
import Notifications from './pages/Notifications';
import { api } from './services/api';

export default function App() {
  const go = useNavigate();
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const user = !!localStorage.getItem('token');

  useEffect(() => {
    if (!user) {
      setRole('');
      setLoading(false);
      return;
    }

    api.get('/auth/profile')
      .then(r => setRole(r.data.role))
      .catch(() => setRole(''))
      .finally(() => setLoading(false));
  }, [user]);

  const logout = () => {
    localStorage.removeItem('token');
    setRole('');
    go('/login');
  };

  if (user && loading) return <p>Loading account...</p>;

  const home =
    role === 'admin' ? <AdminDashboard /> :
    role === 'worker' ? <WorkerDashboard /> :
    <Dashboard />;

  return <>
    <nav>
      <strong>JalSankalp</strong>

      {user ? <>
        <Link to="/">Dashboard</Link>
        {role === 'user' && <Link to="/report">Report issue</Link>}
        <Link to="/notifications">Notifications</Link>
        <Link to="/profile">My Profile</Link>
        <button onClick={logout}>Log out</button>
      </> : <>
        <Link to="/login">Log in</Link>
        <Link to="/register">Register</Link>
      </>}
    </nav>

    <main>
      <Routes>
        <Route path="/" element={user ? home : <Navigate to="/login" />} />
        <Route path="/report" element={
          user && role === 'user' ? <Report /> : <Navigate to="/" />
        } />
        <Route path="/notifications" element={user ? <Notifications /> : <Navigate to="/login" />} />
        <Route path="/profile" element={
          user ? <Profile /> : <Navigate to="/login" />
        } />
        <Route path="/login" element={<Auth key="login" />} />
        <Route path="/register" element={<Auth key="register" register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </main>
  </>;
}
