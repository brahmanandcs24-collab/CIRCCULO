import React, { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from './api';

/* ---------- helpers ---------- */
const money = (n?: number) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`;
const date = (s?: string) => (s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const TONE: Record<string, string> = {
  active: 'green', completed: 'green', resolved: 'green', accepted: 'blue', pending: 'amber', open: 'amber', under_review: 'amber',
  suspended: 'red', removed: 'red', rejected: 'red', cancelled: '', disputed: 'red', overdue: 'red', dismissed: '', sold: '',
};
const Tag = ({ s }: { s: string }) => <span className={`tag ${TONE[s] ?? ''}`}>{s.replace('_', ' ')}</span>;

/** Generic paged list loader with error / refresh handling. */
function useList<T>(path: string, params: Record<string, string | number | undefined>) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const key = JSON.stringify(params);
  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const { data } = await api.get(path, { params: JSON.parse(key) });
      setItems(data.items); setTotal(data.total ?? data.items.length);
    } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  }, [path, key]);
  useEffect(() => { load(); }, [load]);
  return { items, total, loading, err, reload: load };
}

function Pager({ page, total, size, set }: { page: number; total: number; size: number; set: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="pager">
      <span>{total} total</span>
      <div className="row">
        <button className="btn out sm" disabled={page <= 1} onClick={() => set(page - 1)}>Prev</button>
        <span>Page {page} / {pages}</span>
        <button className="btn out sm" disabled={page >= pages} onClick={() => set(page + 1)}>Next</button>
      </div>
    </div>
  );
}

const Status = ({ loading, err, empty, retry }: { loading: boolean; err: string; empty: boolean; retry: () => void }) => {
  if (loading) return <div className="empty">Loading…</div>;
  if (err) return <div className="empty"><div className="msg err">{err}</div><button className="btn out" onClick={retry}>Retry</button></div>;
  if (empty) return <div className="empty">Nothing to show.</div>;
  return null;
};

/** Modal asking for a text input (reason / note). */
function Prompt({ title, label, required, confirm, onClose, onSubmit }: { title: string; label: string; required?: boolean; confirm: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const [v, setV] = useState('');
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <textarea rows={3} placeholder={label} value={v} onChange={(e) => setV(e.target.value)} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn out" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={!!required && v.trim().length < 3} onClick={() => onSubmit(v.trim())}>{confirm}</button>
        </div>
      </div>
    </div>
  );
}

/** Runs an API action, shows a banner with the result and reloads. */
function useAct(reload: () => void) {
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg({ kind: 'ok', text: ok }); reload(); } catch (e) { setMsg({ kind: 'err', text: errMsg(e) }); }
  };
  const banner = msg && <div className={`msg ${msg.kind}`}>{msg.text}</div>;
  return { act, banner };
}

/* ---------- Dashboard ---------- */
interface Stats { users: number; suspended: number; products: number; activeProducts: number; openReports: number; rentals: number; purchases: number; activeRentals: number; disputes: number; completedValue: number }
export function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/admin/stats').then((r) => setS(r.data.stats)).catch((e) => setErr(errMsg(e))); }, []);
  const cards: [string, string | number][] = s ? [
    ['Users', s.users], ['Suspended', s.suspended], ['Listings', s.products], ['Active listings', s.activeProducts], ['Open reports', s.openReports],
    ['Rental bookings', s.rentals], ['Active rentals', s.activeRentals], ['Disputes', s.disputes], ['Purchase requests', s.purchases], ['Completed value', money(s.completedValue)],
  ] : [];
  return (
    <>
      <h1>Platform overview</h1>
      {err && <div className="msg err">{err}</div>}
      {!s && !err && <div className="empty">Loading…</div>}
      <div className="cards">{cards.map(([l, v]) => <div key={l} className="card stat"><span>{l}</span><b>{v}</b></div>)}</div>
    </>
  );
}

/* ---------- Users ---------- */
interface U { _id: string; name: string; email: string; role: string; city?: string; status: string; isVerified: boolean; createdAt: string; suspensionReason?: string }
export function Users() {
  const [q, setQ] = useState(''); const [role, setRole] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const list = useList<U>('/admin/users', { q: q || undefined, role: role || undefined, status: status || undefined, page, limit: 15 });
  const { act, banner } = useAct(list.reload);
  const [suspend, setSuspend] = useState<U | null>(null);
  return (
    <>
      <h1>Users</h1>{banner}
      <div className="toolbar">
        <input placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All roles</option><option value="customer">Customer</option><option value="owner">Owner</option><option value="admin">Admin</option></select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
      </div>
      <div className="panel">
        <Status loading={list.loading} err={list.err} empty={!list.items.length} retry={list.reload} />
        {!list.loading && !list.err && list.items.length > 0 && (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>City</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{list.items.map((u) => (
              <tr key={u._id}>
                <td><b>{u.name}</b> {u.isVerified && <span title="Verified">✅</span>}</td><td>{u.email}</td><td>{u.role}</td><td>{u.city ?? '—'}</td><td>{date(u.createdAt)}</td>
                <td><Tag s={u.status} />{u.suspensionReason && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{u.suspensionReason}</div>}</td>
                <td>{u.role !== 'admin' && (
                  <div className="row">
                    <button className="btn out sm" onClick={() => act(() => api.post(`/admin/users/${u._id}/verify`, { isVerified: !u.isVerified }), u.isVerified ? 'Verification removed' : 'User verified')}>{u.isVerified ? 'Unverify' : 'Verify'}</button>
                    {u.status === 'active'
                      ? <button className="btn red sm" onClick={() => setSuspend(u)}>Suspend</button>
                      : <button className="btn sm" onClick={() => act(() => api.post(`/admin/users/${u._id}/reinstate`), 'User reinstated')}>Reinstate</button>}
                  </div>
                )}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <Pager page={page} total={list.total} size={15} set={setPage} />
      {suspend && <Prompt title={`Suspend ${suspend.name}?`} label="Reason (shown internally)" required confirm="Suspend" onClose={() => setSuspend(null)}
        onSubmit={(reason) => { const u = suspend; setSuspend(null); act(() => api.post(`/admin/users/${u._id}/suspend`, { reason }), 'User suspended and their listings put under review'); }} />}
    </>
  );
}

/* ---------- Listings ---------- */
interface P { _id: string; title: string; images: string[]; status: string; isFeatured: boolean; listingType: string; rentPricePerDay?: number; salePrice?: number; owner?: { name: string; email: string }; category?: { name: string }; createdAt: string }
export function Listings() {
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const list = useList<P>('/admin/products', { q: q || undefined, status: status || undefined, page, limit: 15 });
  const { act, banner } = useAct(list.reload);
  return (
    <>
      <h1>Listings</h1>{banner}
      <div className="toolbar">
        <input placeholder="Search title" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Any status</option><option value="active">Active</option><option value="under_review">Under review</option><option value="sold">Sold</option><option value="removed">Removed</option></select>
      </div>
      <div className="panel">
        <Status loading={list.loading} err={list.err} empty={!list.items.length} retry={list.reload} />
        {!list.loading && !list.err && list.items.length > 0 && (
          <table>
            <thead><tr><th></th><th>Title</th><th>Owner</th><th>Category</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{list.items.map((p) => (
              <tr key={p._id}>
                <td><img className="thumb" src={p.images[0]} alt="" /></td>
                <td><b>{p.title}</b>{p.isFeatured && <span className="tag green" style={{ marginLeft: 6 }}>featured</span>}</td>
                <td>{p.owner?.name}<div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.owner?.email}</div></td>
                <td>{p.category?.name}</td>
                <td>{p.listingType !== 'buy' && <div>{money(p.rentPricePerDay)}/day</div>}{p.listingType !== 'rent' && <div>{money(p.salePrice)}</div>}</td>
                <td><Tag s={p.status} /></td>
                <td><div className="row">
                  {p.status !== 'active' && p.status !== 'sold' && <button className="btn sm" onClick={() => act(() => api.patch(`/admin/products/${p._id}/status`, { status: 'active' }), 'Listing approved')}>Approve</button>}
                  {p.status === 'active' && <button className="btn out sm" onClick={() => act(() => api.patch(`/admin/products/${p._id}/status`, { status: 'under_review' }), 'Listing flagged for review')}>Flag</button>}
                  {p.status !== 'removed' && <button className="btn red sm" onClick={() => { if (confirm(`Remove "${p.title}"?`)) act(() => api.patch(`/admin/products/${p._id}/status`, { status: 'removed' }), 'Listing removed'); }}>Remove</button>}
                  {p.status === 'active' && <button className="btn out sm" onClick={() => act(() => api.patch(`/admin/products/${p._id}/featured`, { isFeatured: !p.isFeatured }), p.isFeatured ? 'Unfeatured' : 'Featured')}>{p.isFeatured ? 'Unfeature' : 'Feature'}</button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <Pager page={page} total={list.total} size={15} set={setPage} />
    </>
  );
}

/* ---------- Reports ---------- */
interface R { _id: string; reason: string; details?: string; status: string; targetType: string; adminNote?: string; createdAt: string; reporter?: { name: string; email: string }; targetProduct?: { _id: string; title: string; status: string }; targetUser?: { name: string; email: string } }
export function Reports() {
  const [status, setStatus] = useState('open'); const [page, setPage] = useState(1);
  const list = useList<R>('/admin/reports', { status, page, limit: 15 });
  const { act, banner } = useAct(list.reload);
  const [resolve, setResolve] = useState<{ r: R; action: string } | null>(null);
  const quick = (r: R, action: string) => (action === 'dismiss' ? act(() => api.post(`/admin/reports/${r._id}/resolve`, { action }), 'Report dismissed') : setResolve({ r, action }));
  const LABEL: Record<string, string> = { remove_listing: 'Remove listing', flag_listing: 'Flag listing', suspend_user: 'Suspend user', resolve: 'Mark resolved' };
  return (
    <>
      <h1>Reports</h1>{banner}
      <div className="toolbar">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All</option></select>
      </div>
      <div className="panel">
        <Status loading={list.loading} err={list.err} empty={!list.items.length} retry={list.reload} />
        {!list.loading && !list.err && list.items.length > 0 && (
          <table>
            <thead><tr><th>Date</th><th>Target</th><th>Reason</th><th>Reporter</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{list.items.map((r) => (
              <tr key={r._id}>
                <td>{date(r.createdAt)}</td>
                <td><span className="tag">{r.targetType}</span> <b>{r.targetProduct?.title ?? r.targetUser?.name}</b>{r.targetProduct && <div><Tag s={r.targetProduct.status} /></div>}</td>
                <td>{r.reason.replace('_', ' ')}{r.details && <div style={{ fontSize: 12, color: 'var(--muted)', maxWidth: 260 }}>{r.details}</div>}</td>
                <td>{r.reporter?.name}</td>
                <td><Tag s={r.status} />{r.adminNote && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{r.adminNote}</div>}</td>
                <td>{r.status === 'open' && <div className="row">
                  {r.targetType === 'product' && <><button className="btn red sm" onClick={() => quick(r, 'remove_listing')}>Remove listing</button><button className="btn out sm" onClick={() => quick(r, 'flag_listing')}>Flag</button></>}
                  <button className="btn red sm" onClick={() => quick(r, 'suspend_user')}>Suspend user</button>
                  <button className="btn out sm" onClick={() => quick(r, 'dismiss')}>Dismiss</button>
                </div>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <Pager page={page} total={list.total} size={15} set={setPage} />
      {resolve && <Prompt title={LABEL[resolve.action]} label="Note for the record (optional)" confirm="Confirm" onClose={() => setResolve(null)}
        onSubmit={(note) => { const x = resolve; setResolve(null); act(() => api.post(`/admin/reports/${x.r._id}/resolve`, { action: x.action, note: note || undefined }), `${LABEL[x.action]} done`); }} />}
    </>
  );
}

/* ---------- Transactions ---------- */
interface T { _id: string; status: string; createdAt: string; productSnapshot?: { title: string }; customer?: { name: string }; buyer?: { name: string }; owner?: { name: string }; days?: number; rentTotal?: number; price?: number; startDate?: string; endDate?: string }
export function Transactions() {
  const [type, setType] = useState<'rental' | 'purchase'>('rental'); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const list = useList<T>('/admin/transactions', { type, status: status || undefined, page, limit: 15 });
  const { act, banner } = useAct(list.reload);
  const [dispute, setDispute] = useState<T | null>(null);
  return (
    <>
      <h1>Transactions</h1>{banner}
      <div className="toolbar">
        <select value={type} onChange={(e) => { setType(e.target.value as 'rental' | 'purchase'); setStatus(''); setPage(1); }}><option value="rental">Rentals</option><option value="purchase">Purchases</option></select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Any status</option>
          {(type === 'rental' ? ['pending', 'accepted', 'active', 'return_requested', 'completed', 'rejected', 'cancelled', 'overdue', 'disputed', 'resolved'] : ['pending', 'accepted', 'completed', 'rejected', 'cancelled']).map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
      </div>
      <div className="panel">
        <Status loading={list.loading} err={list.err} empty={!list.items.length} retry={list.reload} />
        {!list.loading && !list.err && list.items.length > 0 && (
          <table>
            <thead><tr><th>Date</th><th>Item</th><th>{type === 'rental' ? 'Renter' : 'Buyer'}</th><th>Owner</th><th>{type === 'rental' ? 'Period' : ''}</th><th>Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>{list.items.map((t) => (
              <tr key={t._id}>
                <td>{date(t.createdAt)}</td><td><b>{t.productSnapshot?.title}</b></td><td>{(t.customer ?? t.buyer)?.name}</td><td>{t.owner?.name}</td>
                <td>{type === 'rental' ? `${date(t.startDate)} – ${date(t.endDate)}` : ''}</td><td>{money(type === 'rental' ? t.rentTotal : t.price)}</td><td><Tag s={t.status} /></td>
                <td>{t.status === 'disputed' && <button className="btn sm" onClick={() => setDispute(t)}>Resolve dispute</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <Pager page={page} total={list.total} size={15} set={setPage} />
      {dispute && <Prompt title="Resolve dispute" label="Decision (sent to both parties)" required confirm="Resolve" onClose={() => setDispute(null)}
        onSubmit={(resolution) => { const d = dispute; setDispute(null); act(() => api.post(`/admin/rentals/${d._id}/resolve-dispute`, { resolution }), 'Dispute resolved'); }} />}
    </>
  );
}

/* ---------- Categories ---------- */
interface C { _id: string; name: string; slug: string; icon: string; isActive: boolean }
export function Categories() {
  const [cats, setCats] = useState<C[]>([]); const [err, setErr] = useState(''); const [loading, setLoading] = useState(true);
  const [name, setName] = useState(''); const [icon, setIcon] = useState('cube-outline');
  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { setCats((await api.get('/categories', { params: { all: 'true' } })).data.categories); } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const { act, banner } = useAct(load);
  return (
    <>
      <h1>Categories</h1>{banner}{err && <div className="msg err">{err}</div>}
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/categories', { name, icon }), 'Category added').then(() => setName('')); }}>
        <input placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        <input placeholder="Ionicons name" value={icon} onChange={(e) => setIcon(e.target.value)} />
        <button className="btn">Add category</button>
      </form>
      <div className="panel">
        {loading ? <div className="empty">Loading…</div> : (
          <table>
            <thead><tr><th>Name</th><th>Slug</th><th>Icon</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{cats.map((c) => (
              <tr key={c._id}>
                <td><b>{c.name}</b></td><td>{c.slug}</td><td>{c.icon}</td><td><Tag s={c.isActive ? 'active' : 'suspended'} /></td>
                <td><div className="row">
                  <button className="btn out sm" onClick={() => act(() => api.patch(`/categories/${c._id}`, { isActive: !c.isActive }), c.isActive ? 'Category hidden' : 'Category shown')}>{c.isActive ? 'Deactivate' : 'Activate'}</button>
                  <button className="btn out sm" onClick={() => { const n = prompt('Rename category', c.name); if (n && n.trim().length >= 2) act(() => api.patch(`/categories/${c._id}`, { name: n.trim() }), 'Category renamed'); }}>Rename</button>
                  <button className="btn red sm" onClick={() => { if (confirm(`Delete "${c.name}"?`)) act(() => api.delete(`/categories/${c._id}`), 'Category deleted'); }}>Delete</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
