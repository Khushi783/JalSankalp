import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import MapPicker from '../components/MapPicker';
import { api, errorText } from '../services/api';
import type { Point } from '../types';
const EXTRA = [['full_name','Full name'],['phone','Phone (10 digits)'],['confirm_password','Confirm password'],['address','Address'],['city','City'],['district','District'],['state','State'],['pincode','PIN code']];

export default function Auth({ register }: { register?: boolean }) {
  const [point, setPoint] = useState<Point | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (register) { await api.post('/auth/register', { ...data, ...point }); go('/login'); }
      else { const r = await api.post('/auth/login', data); localStorage.setItem('token', r.data.token); go('/'); }
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  const field = ([name, label]: string[]) => <label key={name}>{label}
    <input name={name} type={name.includes('password') ? 'password' : name === 'email' ? 'email' : 'text'} required /></label>;
  return <form className="panel" onSubmit={submit}>
    <h1>{register ? 'Create your account' : 'Log in to JalSankalp'}</h1>
    {[['email','Email'],['password','Password']].map(field)}
    {register && <>{EXTRA.map(field)}<MapPicker value={point} onChange={setPoint} /></>}
    {error && <p className="error">{error}</p>}
    <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Register' : 'Log in'}</button>
    <p>{register ? <Link to="/login">I already have an account</Link> : <Link to="/register">Create an account</Link>}</p>
  </form>;
}
