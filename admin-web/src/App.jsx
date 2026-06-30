import { useState, useEffect, useCallback } from 'react';
import { getCurrentUser, logout } from './cloudbase';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Orgs from './pages/Orgs';
import Classes from './pages/Classes';
import Teachers from './pages/Teachers';
import Students from './pages/Students';
import Assignments from './pages/Assignments';
import VocalReview from './pages/VocalReview';

const ROUTES = {
  '#/': Dashboard,
  '#/orgs': Orgs,
  '#/classes': Classes,
  '#/teachers': Teachers,
  '#/students': Students,
  '#/assignments': Assignments,
  '#/vocal-review': VocalReview,
};

function getHashPath() {
  return window.location.hash || '#/';
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [path, setPath] = useState(getHashPath);

  useEffect(() => {
    getCurrentUser().then(u => setUser(u || null));
  }, []);

  useEffect(() => {
    const onHashChange = () => setPath(getHashPath());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleLogin = useCallback((u) => {
    setUser(u);
    window.location.hash = '#/';
    setPath('#/');
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setUser(null);
    window.location.hash = '#/login';
    setPath('#/login');
  }, []);

  if (user === undefined) return null;

  if (!user) return <Login onLogin={handleLogin} />;

  const Page = ROUTES[path] || Dashboard;

  return (
    <AdminLayout user={user} onLogout={handleLogout}>
      <Page />
    </AdminLayout>
  );
}
