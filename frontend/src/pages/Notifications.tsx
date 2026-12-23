import { useEffect, useState } from 'react';
import { api, errorText } from '../services/api';

type Notice = { notification_id: number; complaint_id: number | null; title: string; message: string; notification_type: string; is_read: number | boolean; created_at: string };
export default function Notifications() {
  const [items, setItems] = useState<Notice[]>([]);
  const [error, setError] = useState('');
  const load = async () => { try { const r = await api.get('/notifications'); setItems(r.data); setError(''); } catch (e) { setError(errorText(e)); } };
  useEffect(() => { load(); }, []);
  const markRead = async (id: number) => { try { await api.put(`/notifications/${id}/read`); await load(); } catch (e) { setError(errorText(e)); } };
  const markAll = async () => { try { await api.put('/notifications/read-all'); await load(); } catch (e) { setError(errorText(e)); } };
  return <section><div className="page-heading"><h1>Notifications</h1><button onClick={markAll}>Mark all as read</button></div>
    {error && <p className="error">{error}</p>}
    {items.map(n => <article className="panel" key={n.notification_id}>
      <div className="notification-heading"><h3>{n.title}</h3>{!n.is_read && <span className="tag">New</span>}</div>
      <p>{n.message}</p><small>{new Date(n.created_at).toLocaleString('en-IN')}{n.complaint_id ? ` · Complaint #${n.complaint_id}` : ''}</small>
      {!n.is_read && <p><button onClick={() => markRead(n.notification_id)}>Mark as read</button></p>}
    </article>)}
    {!items.length && !error && <p>No notifications yet.</p>}
  </section>;
}
