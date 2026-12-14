import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Report from './pages/Report';

export default function App() {
  useLocation();
  const go = useNavigate();
  const user = !!localStorage.getItem('token');
  const guard = (page: JSX.Element) => user ? page : <Navigate to="/login" />;
  return <>
    <nav><strong>JalSankalp</strong>
      {user ? <><Link to="/">Dashboard</Link><Link to="/report">Report issue</Link>
        <button onClick={() => { localStorage.removeItem('token'); go('/login'); }}>Log out</button></>
        : <><Link to="/login">Log in</Link><Link to="/register">Register</Link></>}
    </nav>
    <main><Routes>
      <Route path="/" element={guard(<Dashboard />)} />
      <Route path="/report" element={guard(<Report />)} />
      <Route path="/login" element={<Auth key="login" />} />
      <Route path="/register" element={<Auth key="register" register />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes></main>
  </>;
}
