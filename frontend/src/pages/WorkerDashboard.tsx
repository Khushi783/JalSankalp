
import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../services/api';

type Assignment = {
  id: number;
  title: string;
  description: string;
  category: string;
  address: string;
  status: string;
  citizen_name: string;
  citizen_phone: string;
};

export default function WorkerDashboard() {
  const [items, setItems] = useState<Assignment[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [sharing, setSharing] = useState<number[]>([]);

  // Store active GPS watchers for each complaint.
  const watchers = useRef<Record<number, number>>({});
  const lastSent = useRef<Record<number, number>>({});

  const load = async () => {
    try {
      const response = await api.get('/worker/assignments');
      setItems(response.data);
    } catch (e) {
      setError(errorText(e));
    }
  };

  useEffect(() => {
    load();

    return () => {
      Object.values(watchers.current).forEach(id => {
        navigator.geolocation.clearWatch(id);
      });
    };
  }, []);

  const stopTracking = async (id: number) => {
    if (watchers.current[id] !== undefined) {
      navigator.geolocation.clearWatch(watchers.current[id]);
      delete watchers.current[id];
    }

    delete lastSent.current[id];
    setSharing(prev => prev.filter(item => item !== id));

    try {
      await api.delete(`/worker/complaints/${id}/location`);
      setMessage(`Location sharing stopped for complaint #${id}.`);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };

  const startTracking = (id: number) => {
    if (!navigator.geolocation) {
      setError('GPS location is not supported by this browser.');
      return;
    }

    if (watchers.current[id] !== undefined) return;

    setError('');
    setMessage('Please allow location permission in your browser.');

    const watchId = navigator.geolocation.watchPosition(
      async position => {
        const now = Date.now();

        // Send the first location immediately, then every 10 seconds.
        if (now - (lastSent.current[id] || 0) < 10000) return;

        lastSent.current[id] = now;

        try {
          await api.post(`/worker/complaints/${id}/location`, {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });

          setSharing(prev =>
            prev.includes(id) ? prev : [...prev, id]
          );

          setMessage(`Live location sharing is active for complaint #${id}.`);
          setError('');
        } catch (e) {
          setError(errorText(e));
        }
      },
      err => {
        navigator.geolocation.clearWatch(watchers.current[id]);
        delete watchers.current[id];
        delete lastSent.current[id];
        setSharing(prev => prev.filter(item => item !== id));
        setError(`Location error: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000
      }
    );

    watchers.current[id] = watchId;
  };

  const updateStatus = async (id: number, status: string) => {
    try {
      if (status === 'Resolved' && watchers.current[id] !== undefined) {
        await stopTracking(id);
      }

      await api.put(`/worker/complaints/${id}/status`, { status });

      setMessage(`Complaint #${id} updated to ${status}.`);
      setError('');
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div>
      <h1>Worker Dashboard</h1>
      <p>My Assigned Complaints: {items.length}</p>

      {error && <p className="error">{error}</p>}
      {message && <p>{message}</p>}

      {items.map(c => (
        <div className="panel" key={c.id}>
          <h3>#{c.id} - {c.title}</h3>

          <p><b>Category:</b> {c.category}</p>
          <p>{c.description}</p>
          <p><b>Citizen:</b> {c.citizen_name}</p>
          <p><b>Phone:</b> {c.citizen_phone}</p>
          <p><b>Location:</b> {c.address}</p>
          <p><b>Status:</b> {c.status}</p>

          {c.status === 'Assigned' && (
            <button onClick={() => updateStatus(c.id, 'In Progress')}>
              Start Work
            </button>
          )}

          {c.status !== 'Resolved' && (
            <>
              {sharing.includes(c.id) ? (
                <button onClick={() => stopTracking(c.id)}>
                  Stop Location Sharing
                </button>
              ) : (
                <button onClick={() => startTracking(c.id)}>
                  Start Location Sharing
                </button>
              )}
            </>
          )}

          {sharing.includes(c.id) && (
            <p>GPS location sharing is active.</p>
          )}

          {c.status === 'In Progress' && (
            <button onClick={() => updateStatus(c.id, 'Resolved')}>
              Mark Resolved
            </button>
          )}
        </div>
      ))}

      {!items.length && <p>No complaints assigned yet.</p>}
    </div>
  );
}
