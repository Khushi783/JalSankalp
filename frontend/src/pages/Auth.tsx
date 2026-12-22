
import { FormEvent, useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import MapPicker from '../components/MapPicker';
import { api, errorText } from '../services/api';
import type { Point } from '../types';

const EXTRA = [
  ['full_name', 'Full name'],
  ['phone', 'Phone (10 digits)'],
  ['confirm_password', 'Confirm password'],
  ['address', 'Address'],
  ['city', 'City'],
  ['district', 'District'],
  ['state', 'State'],
  ['pincode', 'PIN code']
];

export default function Auth({ register }: { register?: boolean }) {
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedRole, setSelectedRole] = useState('user');

  const go = useNavigate();

  // Receive automatically detected address from MapPicker
  const handleAddressChange = useCallback((value: string) => {
    setAddress(value);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');

    const data = Object.fromEntries(
      new FormData(e.currentTarget)
    );

    try {
      if (register) {
        if (!point) {
          setError('Please select your location on the map.');
          return;
        }

        await api.post('/auth/register', {
          ...data,
          address,
          latitude: point.latitude,
          longitude: point.longitude
        });

        go('/login');
      } else {
        const r = await api.post('/auth/login', data);

        localStorage.setItem('token', r.data.token);

        const profile = await api.get('/auth/profile');

        if (profile.data.role !== selectedRole) {
          localStorage.removeItem('token');

          setError(
            `This account is not registered as ${selectedRole}. Please select the correct login type.`
          );

          return;
        }

        go('/');
      }
    } catch (err) {
      localStorage.removeItem('token');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const field = ([name, label]: string[]) => (
    <label key={name}>
      {label}

      <input
        name={name}
        type={
          name.includes('password')
            ? 'password'
            : name === 'email'
            ? 'email'
            : 'text'
        }
        value={name === 'address' ? address : undefined}
        onChange={
          name === 'address'
            ? e => setAddress(e.target.value)
            : undefined
        }
        required
      />
    </label>
  );

  return (
    <form className="panel" onSubmit={submit}>
      <h1>
        {register ? 'Create your account' : 'Log in to JalSankalp'}
      </h1>

      <label>
        {register ? 'Create account as' : 'Login as'}

        <select
          value={selectedRole}
          onChange={e => setSelectedRole(e.target.value)}
        >
          <option value="user">User</option>
          <option value="admin">Admin</option>
          <option value="worker">Worker</option>
        </select>
      </label>

      {[['email', 'Email'], ['password', 'Password']].map(field)}

      {register && (
        <>
          {EXTRA.map(field)}

         <MapPicker
  value={point}
  onChange={setPoint}
  address={address}
  onAddressChange={handleAddressChange}
/>
        </>
      )}

      {error && <p className="error">{error}</p>}

      <button disabled={busy}>
        {busy
          ? 'Please wait…'
          : register
          ? 'Register'
          : 'Log in'}
      </button>

      <p>
        {register ? (
          <Link to="/login">I already have an account</Link>
        ) : (
          <Link to="/register">Create an account</Link>
        )}
      </p>
    </form>
  );
}
