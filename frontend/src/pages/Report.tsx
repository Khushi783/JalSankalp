import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MapPicker from '../components/MapPicker';
import { api, errorText } from '../services/api';
import type { Point } from '../types';
const CATEGORIES = ['Water Leakage','Water Pollution','Water Shortage','Pipeline Damage','Water Wastage','Drainage Issues','Other'];

export default function Report() {
  const [point, setPoint] = useState<Point | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!point) return setError('Click the map to set the location.');
    setBusy(true); setError('');
    const data = new FormData(e.currentTarget);
    data.set('latitude', String(point.latitude)); data.set('longitude', String(point.longitude));
    try { await api.post('/complaints', data); go('/'); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <form className="panel" onSubmit={submit}>
    <h1>Report a water issue</h1>
    <label>Title<input name="title" maxLength={150} required /></label>
    <label>Category<select name="category">{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
    <label>Description<textarea name="description" rows={4} required /></label>
    <label>Photo (optional, up to 5 MB)<input type="file" name="image" accept="image/jpeg,image/png,image/webp" /></label>
    <label>Address<input name="address" maxLength={255} required /></label>
    <MapPicker value={point} onChange={setPoint} />
    {error && <p className="error">{error}</p>}
    <button disabled={busy}>{busy ? 'Submitting…' : 'Submit complaint'}</button>
  </form>;
}
