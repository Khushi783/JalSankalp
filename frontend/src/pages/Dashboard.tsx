import { useEffect, useState } from 'react';
import { api, errorText, fileUrl } from '../services/api';
import type { Complaint } from '../types';

export default function Dashboard() {
  const [items, setItems] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => { api.get('/complaints').then(r => setItems(r.data)).catch(e => setError(errorText(e))); }, []);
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
    {items.map(c => <details className="panel" key={c.id}>
      <summary>#{c.id} {c.title} <span className="tag">{c.status}</span><br /><small>{new Date(c.created_at).toLocaleDateString('en-IN')}, {c.address}</small></summary>
      <p>{c.category}: {c.description}</p>
      <p>Coordinates: {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}</p>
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
