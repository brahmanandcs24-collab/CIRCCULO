import React, { useCallback, useEffect, useState } from 'react';
import { api, errMsg, getToken, setAuthFailHandler, setToken } from './api';
import { Categories, Dashboard, Listings, Reports, Transactions, Users } from './pages';

const PAGES = { dashboard: 'Dashboard', users: 'Users', listings: 'Listings', reports: 'Reports', transactions: 'Transactions', categories: 'Categories' } as const;
type Page = keyof typeof PAGES;

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.user.role !== 'admin') { setErr('This account is not an administrator.'); return; }
      setToken(data.token);
      onDone();
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <form className="card login" onSubmit={submit}>
      <h1>CIRCULO</h1>
      <p style={{ textAlign: 'center', color: 'var(--muted)', marginTop: -10 }}>Admin sign in</p>
      {err && <div className="msg err">{err}</div>}
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
      <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [page, setPage] = useState<Page>('dashboard');
  const logout = useCallback(() => { setToken(null); setAuthed(false); }, []);
  useEffect(() => setAuthFailHandler(logout), [logout]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  const View = { dashboard: Dashboard, users: Users, listings: Listings, reports: Reports, transactions: Transactions, categories: Categories }[page];

  return (
    <div className="layout">
      <aside className="side">
        <div className="brand">CIRCULO</div>
        <nav className="nav">
          {(Object.keys(PAGES) as Page[]).map((k) => <button key={k} className={page === k ? 'on' : ''} onClick={() => setPage(k)}>{PAGES[k]}</button>)}
        </nav>
        <button className="btn out out-btn" style={{ marginTop: 'auto' }} onClick={logout}>Log out</button>
      </aside>
      <main className="main"><View key={page} /></main>
    </div>
  );
}
