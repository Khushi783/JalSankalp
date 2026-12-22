
import { FormEvent, useEffect, useState } from 'react';
import { api, errorText } from '../services/api';

interface ProfileData {
  id: number;
  role: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
}

export default function Profile() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await api.get('/auth/profile');
        setProfile(response.data);
      } catch (err) {
        setError(errorText(err));
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!profile) return;

    setProfile({
      ...profile,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!profile) return;

    setSaving(true);
    setMessage('');
    setError('');

    try {
      const response = await api.put('/auth/profile', {
        full_name: profile.full_name,
        phone: profile.phone,
        address: profile.address,
        city: profile.city,
        district: profile.district,
        state: profile.state,
        pincode: profile.pincode
      });

      setProfile(response.data.user);
      setMessage('Profile updated successfully!');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading profile...</p>;

  if (!profile) {
    return <p className="error">{error || 'Profile not found.'}</p>;
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h1>My Profile</h1>
      <p>View and update your personal information.</p>

      <label>
        Full Name
        <input
          name="full_name"
          value={profile.full_name || ''}
          onChange={handleChange}
          required
        />
      </label>

      <label>
        Email Address
        <input
          value={profile.email || ''}
          disabled
        />
      </label>

      <label>
        Phone Number
        <input
          name="phone"
          value={profile.phone || ''}
          onChange={handleChange}
        />
      </label>

      <label>
        Address
        <input
          name="address"
          value={profile.address || ''}
          onChange={handleChange}
        />
      </label>

      <label>
        City
        <input
          name="city"
          value={profile.city || ''}
          onChange={handleChange}
        />
      </label>

      <label>
        District
        <input
          name="district"
          value={profile.district || ''}
          onChange={handleChange}
        />
      </label>

      <label>
        State
        <input
          name="state"
          value={profile.state || ''}
          onChange={handleChange}
        />
      </label>

      <label>
        Pincode
        <input
          name="pincode"
          value={profile.pincode || ''}
          onChange={handleChange}
        />
      </label>

      {message && <p>{message}</p>}
      {error && <p className="error">{error}</p>}

      <button type="submit" disabled={saving}>
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}
