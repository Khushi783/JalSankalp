import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';
import { api, errorText, fileUrl } from '../services/api';
import type { Complaint } from '../types';
type TimelineEntry = { previous_status: string | null; new_status: string; remarks: string | null; created_at: string; changed_by_name: string | null; changed_by_role: string | null };

export default function Dashboard() {
  const [items, setItems] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [timelines, setTimelines] = useState<Record<number, TimelineEntry[]>>({});
  const [expanded, setExpanded] = useState<number[]>([]);
  useEffect(() => { api.get('/complaints').then(r => setItems(r.data)).catch(e => setError(errorText(e))); }, []);
  const loadTimeline = async (id: number) => { try { const r = await api.get<TimelineEntry[]>(`/complaints/${id}/timeline`); setTimelines(prev => ({ ...prev, [id]: r.data })); } catch (e) { setError(errorText(e)); } };
  const deleteImage = async (id: number) => {
  if (!window.confirm('Are you sure you want to delete this image?')) {
    return;
  }

  try {
    await api.delete(`/complaints/${id}/image`);

    setItems(prev =>
      prev?.map(c => c.id === id ? { ...c, image: '' } : c) ?? null
    );

    setMessage('Image deleted successfully.');
    setError('');
  } catch (e) {
    setError(errorText(e));
  }
};
  if (error) return <p className="error">{error}</p>;
  if (!items) return <p>Loading…</p>;
  const count = (s: string) => items.filter(c => c.status === s).length;
  return <>
    <h1>My complaints</h1>
    {message && <p>{message}</p>}
    <div className="stats">
      {[['Total', items.length], ['Pending', count('Pending')], ['Resolved', count('Resolved')]].map(([l, n]) => <div className="panel" key={l}><b>{n}</b>{l}</div>)}
    </div>
    {!items.length && <p>No complaints yet. Use “Report issue” to add one.</p>}
    {items.map(c => <details className="panel" key={c.id} onToggle={e => { const isOpen = (e.currentTarget as HTMLDetailsElement).open; setExpanded(prev => isOpen ? (prev.includes(c.id) ? prev : [...prev, c.id]) : prev.filter(id => id !== c.id)); if (isOpen && !timelines[c.id]) void loadTimeline(c.id); }}>
      <summary>#{c.id} {c.title} <span className="tag">{c.status}</span><br /><small>{new Date(c.created_at).toLocaleDateString('en-IN')}, {c.address}</small></summary>
      <p>{c.category}: {c.description}</p>
      {c.assigned_worker_name && <p><b>Assigned worker:</b> {c.assigned_worker_name}</p>}
      {'priority' in c && c.priority && <p><b>Priority:</b> {c.priority}</p>}
      {'deadline_at' in c && c.deadline_at && <p><b>Expected deadline:</b> {new Date(c.deadline_at).toLocaleDateString('en-IN')}</p>}
      {c.user_completion_remarks && <p><b>Verified worker remarks:</b> {c.user_completion_remarks}</p>}
      <p>Coordinates: {Number(c.latitude).toFixed(5)}, {Number(c.longitude).toFixed(5)}</p>
      {expanded.includes(c.id) && <MapContainer center={[Number(c.latitude), Number(c.longitude)]} zoom={16} scrollWheelZoom={false} className="map complaint-detail-map"><TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" /><Marker position={[Number(c.latitude), Number(c.longitude)]} /></MapContainer>}
      <p><a href={`https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`} target="_blank" rel="noreferrer">Open exact complaint location ↗</a></p>
      {c.user_resolution_image && <div><b>Verified resolution proof:</b><br /><img src={fileUrl(c.user_resolution_image)} alt="Verified resolution proof" /></div>}
      {timelines[c.id] && <section><h4>Complaint timeline</h4><ol>{timelines[c.id].map((entry, index) => <li key={`${entry.created_at}-${index}`}><b>{entry.new_status}</b> — {new Date(entry.created_at).toLocaleString('en-IN')}<br /><small>{entry.changed_by_name || 'System'}{entry.remarks ? `: ${entry.remarks}` : ''}</small></li>)}</ol></section>}
     {c.image && (
  <div>
    <img src={fileUrl(c.image)} alt={c.title} />
    <button
      type="button"
      onClick={() => deleteImage(c.id)}
    >
      Delete Image
    </button>
  </div>
)}
    </details>)}
  </>;
}
