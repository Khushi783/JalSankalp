
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';

import { api, errorText, fileUrl } from '../services/api';


// Use an inline map pin so the marker remains visible with Vite asset bundling.
const complaintMarker = L.divIcon({
  className: 'jalsankalp-map-pin',
  html: '<div style="width:28px;height:28px;background:#0f766e;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 7px rgba(0,0,0,.35)"></div>',
  iconSize: [32, 38],
  iconAnchor: [16, 34],
  popupAnchor: [0, -30]
});

function ResizeMap() {
  const map = useMap();
  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(timer);
  }, [map]);
  return null;
}

type Assignment = {
  id: number;
  title: string;
  description: string;
  category: string;
  address: string;
  status: string;
  citizen_name: string;
  citizen_phone: string;
  citizen_email: string;
  priority?: string;
  deadline_days?: number | null;
  deadline_at?: string | null;
  resolution_image?: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  completion_remarks?: string | null;
  rejection_remarks?: string | null;
  department_name?: string | null;
};

export default function WorkerDashboard() {
  const [items, setItems] = useState<Assignment[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [sharing, setSharing] = useState<number[]>([]);
  const [uploading, setUploading] = useState<number | null>(null);
  const [distances, setDistances] = useState<Record<number, number>>({});
  const [visibleLocationId, setVisibleLocationId] = useState<number | null>(null);
  const [resolvedLocations, setResolvedLocations] = useState<Record<number, { latitude: number; longitude: number }>>({});
  const [locationLoadingId, setLocationLoadingId] = useState<number | null>(null);
  const [locationErrors, setLocationErrors] = useState<Record<number, string>>({});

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

  const openComplaintLocation = async (task: Assignment) => {
    setVisibleLocationId(prev => prev === task.id ? null : task.id);
    setLocationErrors(prev => ({ ...prev, [task.id]: '' }));
    if (visibleLocationId === task.id) return;

    const savedLat = Number(task.latitude);
    const savedLng = Number(task.longitude);
    const hasSavedCoordinates = task.latitude !== null && task.latitude !== '' && task.longitude !== null && task.longitude !== '' &&
      Number.isFinite(savedLat) && Number.isFinite(savedLng) && Math.abs(savedLat) <= 90 && Math.abs(savedLng) <= 180 && !(savedLat === 0 && savedLng === 0);

    // Resolve the human-readable complaint address first. Coordinates are only a fallback
    // for addresses that the geocoder cannot resolve.
    if (!task.address?.trim()) {
      if (hasSavedCoordinates) {
        setResolvedLocations(prev => ({ ...prev, [task.id]: { latitude: savedLat, longitude: savedLng } }));
      } else {
        setLocationErrors(prev => ({ ...prev, [task.id]: 'Complaint address and map location are not available.' }));
      }
      return;
    }

    setLocationLoadingId(task.id);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(task.address)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Address lookup is temporarily unavailable.');
      const results = await response.json() as Array<{ lat: string; lon: string }>;
      if (results.length && Number.isFinite(Number(results[0].lat)) && Number.isFinite(Number(results[0].lon))) {
        setResolvedLocations(prev => ({ ...prev, [task.id]: { latitude: Number(results[0].lat), longitude: Number(results[0].lon) } }));
      } else if (hasSavedCoordinates) {
        setResolvedLocations(prev => ({ ...prev, [task.id]: { latitude: savedLat, longitude: savedLng } }));
        setLocationErrors(prev => ({ ...prev, [task.id]: 'Address could not be matched exactly; showing the complaint pin saved when it was submitted.' }));
      } else {
        throw new Error('Could not find this address on the map. Please check the complaint address.');
      }
    } catch (e) {
      if (hasSavedCoordinates) {
        setResolvedLocations(prev => ({ ...prev, [task.id]: { latitude: savedLat, longitude: savedLng } }));
        setLocationErrors(prev => ({ ...prev, [task.id]: 'Address lookup failed; showing the complaint pin saved when it was submitted.' }));
      } else {
        setLocationErrors(prev => ({ ...prev, [task.id]: e instanceof Error ? e.message : 'Unable to locate this address.' }));
      }
    } finally {
      setLocationLoadingId(null);
    }
  };

  const remainingDays = (deadline: string | null | undefined) => {
    if (!deadline) return null;
    return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
  };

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
        const task = items.find(item => item.id === id);
        
if (task && task.latitude != null && task.longitude != null) {
  const taskLat = Number(task.latitude);
  const taskLon = Number(task.longitude);

  if (Number.isFinite(taskLat) && Number.isFinite(taskLon)) {
    const rad = (value: number) => value * Math.PI / 180;
    const dLat = rad(taskLat - position.coords.latitude);
    const dLon = rad(taskLon - position.coords.longitude);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(position.coords.latitude)) *
      Math.cos(rad(taskLat)) *
      Math.sin(dLon / 2) ** 2;

    setDistances(prev => ({
      ...prev,
      [id]: 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    }));
  }
}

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

          <p><b>Department:</b> {c.department_name || 'Not mapped'}</p>
          <p><b>Category:</b> {c.category}</p>
          <p>{c.description}</p>
          <p><b>Citizen:</b> {c.citizen_name}</p>
          <p><b>Phone:</b> {c.citizen_phone}</p>
          <p><b>Email:</b> {c.citizen_email}</p>
          <p><b>Location:</b> {c.address}</p>
          <p><b>Status:</b> {c.status}</p>

          {c.status === 'Assigned' && (
            <button onClick={() => updateStatus(c.id, 'In Progress')}>
              Start Work
            </button>
          )}

          {['Assigned', 'In Progress'].includes(c.status) && (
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
            <p>GPS location sharing is active.{distances[c.id] !== undefined ? ` Approx. ${distances[c.id].toFixed(1)} km from the complaint location.` : ''}</p>
          )}

          {c.priority && <p><b>Priority:</b> {c.priority}</p>}
          {c.deadline_at && <p className={remainingDays(c.deadline_at)! < 0 ? 'error' : ''}><b>Deadline:</b> {new Date(c.deadline_at).toLocaleString('en-IN')} ({c.deadline_days} days) · {remainingDays(c.deadline_at)! < 0 ? `Overdue by ${Math.abs(remainingDays(c.deadline_at)!)} day(s)` : `${remainingDays(c.deadline_at)} day(s) remaining`}</p>}
          {c.status === 'Pending Verification' && <p><b>Proof submitted:</b> Waiting for admin verification.</p>}
          <div className="location-actions">
            <button type="button" onClick={() => void openComplaintLocation(c)} disabled={locationLoadingId === c.id}>
              {visibleLocationId === c.id ? 'Hide Complaint Location' : locationLoadingId === c.id ? 'Finding address...' : 'View Location on Map'}
            </button>
          </div>
          {visibleLocationId === c.id && (
            <>
              <div className="worker-map-wrap">
                {resolvedLocations[c.id] ? (
                  <MapContainer key={`complaint-location-${c.id}-${resolvedLocations[c.id].latitude}-${resolvedLocations[c.id].longitude}`} center={[resolvedLocations[c.id].latitude, resolvedLocations[c.id].longitude]} zoom={16} scrollWheelZoom={true} className="map worker-map">
                    <ResizeMap />
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
                    <Marker position={[resolvedLocations[c.id].latitude, resolvedLocations[c.id].longitude]} icon={complaintMarker}>
                      <Popup>
                        <strong>Complaint #{c.id}</strong><br />
                        {c.address || 'Complaint address not available'}
                      </Popup>
                    </Marker>
                  </MapContainer>
                ) : <p>{locationLoadingId === c.id ? 'Finding this address on the map...' : locationErrors[c.id] || 'Map location is not available.'}</p>}
              </div>
              <p><b>📍 Complaint address:</b> {c.address || 'Address not available'}</p>
              {locationErrors[c.id] && <p className="error">{locationErrors[c.id]}</p>}
              <p>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(c.address || `${c.latitude},${c.longitude}`)}`} target="_blank" rel="noreferrer">Navigate to this address in Google Maps ↗</a>
                {resolvedLocations[c.id] && <> {' · '}<a href={`https://www.openstreetmap.org/?mlat=${resolvedLocations[c.id].latitude}&mlon=${resolvedLocations[c.id].longitude}#map=17/${resolvedLocations[c.id].latitude}/${resolvedLocations[c.id].longitude}`} target="_blank" rel="noreferrer">Open pinned address in OpenStreetMap ↗</a></>}
              </p>
            </>
          )}
          {c.completion_remarks && <p><b>Submitted remarks:</b> {c.completion_remarks}</p>}
          {c.rejection_remarks && <p className="error"><b>Previous rejection:</b> {c.rejection_remarks}</p>}
          {c.resolution_image && <p><a href={fileUrl(c.resolution_image)} target="_blank" rel="noreferrer">View uploaded resolution proof</a></p>}
          {c.status === 'In Progress' && (
            <form onSubmit={async e => {
              e.preventDefault();
              const form = e.currentTarget;
              const file = (form.elements.namedItem('proof') as HTMLInputElement).files?.[0];
              if (!file) { setError('Select a proof photo first.'); return; }
              const remarks = (form.elements.namedItem('remarks') as HTMLTextAreaElement).value.trim();
              if (!remarks) { setError('Enter completion remarks.'); return; }
              const data = new FormData(); data.append('image', file); data.append('remarks', remarks);
              try {
                setUploading(c.id); setError('');
                const response = await api.post(`/worker/complaints/${c.id}/resolution-proof`, data, );
                if (watchers.current[c.id] !== undefined) await stopTracking(c.id);
                setMessage(response.data.message); form.reset(); await load();
              } catch (err) { setError(errorText(err)); }
              finally { setUploading(null); }
            }} className="panel">
              <label>Upload resolution proof photo (JPG, PNG or WEBP)
                <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required />
              </label>
              <label>Completion remarks<textarea name="remarks" rows={3} maxLength={1000} required placeholder="Describe the work completed and any observations" /></label>
              <button disabled={uploading === c.id}>{uploading === c.id ? 'Uploading...' : 'Submit for Admin Verification'}</button>
            </form>
          )}
        </div>
      ))}

      {!items.length && <p>No complaints assigned yet.</p>}
    </div>
  );
}
