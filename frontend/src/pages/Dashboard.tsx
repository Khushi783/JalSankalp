
import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import {
  MapContainer,
  Marker,
  TileLayer,
  Popup,
  Polyline,
  useMap
} from 'react-leaflet';

import { api, errorText, fileUrl } from '../services/api';
import type { Complaint } from '../types';

type TimelineEntry = {
  previous_status: string | null;
  new_status: string;
  remarks: string | null;
  created_at: string;
  changed_by_name: string | null;
  changed_by_role: string | null;
};

type WorkerLocation = {
  is_sharing: boolean;
  latitude: number | null;
  longitude: number | null;
  updated_at: string | null;
};

type DrivingRoute = {
  coordinates: [number, number][];
  distanceKm: number;
  durationMin: number;
};

const citizenIcon = L.divIcon({
  className: '',
  html: '<div style="background:#2563eb;width:22px;height:22px;border:3px solid white;border-radius:50%;box-shadow:0 1px 5px #555"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14]
});

const workerIcon = L.divIcon({
  className: '',
  html: '<div style="background:#16a34a;width:22px;height:22px;border:3px solid white;border-radius:50%;box-shadow:0 1px 5px #555"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14]
});

// Automatically fit map to the route
function FitMapToRoute({
  positions
}: {
  positions: [number, number][];
}) {
  const map = useMap();

  useEffect(() => {
    if (positions.length > 1) {
      map.fitBounds(L.latLngBounds(positions), {
        padding: [40, 40],
        maxZoom: 16
      });
    }
  }, [map, positions]);

  return null;
}

export default function Dashboard() {
  const [items, setItems] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [timelines, setTimelines] = useState<Record<number, TimelineEntry[]>>({});
  const [expanded, setExpanded] = useState<number[]>([]);
  const [workerLocations, setWorkerLocations] = useState<Record<number, WorkerLocation>>({});
  const [routes, setRoutes] = useState<Record<number, DrivingRoute>>({});

  // Avoid requesting a new road route too frequently
  const lastRouteFetch = useRef<Record<number, number>>({});

  useEffect(() => {
    api.get('/complaints')
      .then(r => setItems(r.data))
      .catch(e => setError(errorText(e)));
  }, []);

  const loadTimeline = async (id: number) => {
    try {
      const r = await api.get<TimelineEntry[]>(`/complaints/${id}/timeline`);
      setTimelines(prev => ({ ...prev, [id]: r.data }));
    } catch (e) {
      setError(errorText(e));
    }
  };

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

  // Fetch worker location every 5 seconds
  useEffect(() => {
    if (expanded.length === 0) return;

    let active = true;

    const fetchWorkerLocations = async () => {
      const results = await Promise.all(
        expanded.map(async id => {
          try {
            const response = await api.get<WorkerLocation>(
              `/complaints/${id}/worker-location`
            );

            return { id, location: response.data };
          } catch {
            return null;
          }
        })
      );

      if (!active) return;

      setWorkerLocations(prev => {
        const updated = { ...prev };

        results.forEach(result => {
          if (result) updated[result.id] = result.location;
        });

        return updated;
      });
    };

    void fetchWorkerLocations();

    const interval = window.setInterval(() => {
      void fetchWorkerLocations();
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [expanded]);

  // Calculate actual driving route using OSRM
  useEffect(() => {
    if (!items || expanded.length === 0) return;

    let active = true;

    const fetchDrivingRoutes = async () => {
      for (const id of expanded) {
        const complaint = items.find(c => c.id === id);
        const worker = workerLocations[id];

        if (
          !complaint ||
          !worker?.is_sharing ||
          worker.latitude == null ||
          worker.longitude == null ||
          complaint.latitude == null ||
          complaint.longitude == null
        ) {
          continue;
        }

        const now = Date.now();

        if (now - (lastRouteFetch.current[id] || 0) < 15000) {
          continue;
        }

        lastRouteFetch.current[id] = now;

        try {
          const url =
            `https://router.project-osrm.org/route/v1/driving/` +
            `${Number(worker.longitude)},${Number(worker.latitude)};` +
            `${Number(complaint.longitude)},${Number(complaint.latitude)}` +
            `?overview=full&geometries=geojson`;

          const response = await fetch(url);
          if (!response.ok) throw new Error('Route request failed');

          const data = await response.json();

          if (
            !active ||
            data.code !== 'Ok' ||
            !data.routes?.length
          ) {
            continue;
          }

          const roadRoute = data.routes[0];

          const coordinates: [number, number][] =
            roadRoute.geometry.coordinates.map(
              ([longitude, latitude]: [number, number]) => [
                latitude,
                longitude
              ]
            );

          setRoutes(prev => ({
            ...prev,
            [id]: {
              coordinates,
              distanceKm: roadRoute.distance / 1000,
              durationMin: roadRoute.duration / 60
            }
          }));
        } catch {
          // Keep the map and pins visible if routing is unavailable.
        }
      }
    };

    void fetchDrivingRoutes();

    return () => {
      active = false;
    };
  }, [items, expanded, workerLocations]);

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p>Loading…</p>;

  const count = (s: string) => items.filter(c => c.status === s).length;

  return (
    <>
      <h1>My complaints</h1>

      {message && <p>{message}</p>}

      <div className="stats">
        {[
          ['Total', items.length],
          ['Pending', count('Pending')],
          ['Resolved', count('Resolved')]
        ].map(([label, number]) => (
          <div className="panel" key={label}>
            <b>{number}</b>
            {label}
          </div>
        ))}
      </div>

      {!items.length && (
        <p>No complaints yet. Use “Report issue” to add one.</p>
      )}

      {items.map(c => {
        const workerLocation = workerLocations[c.id];
        const route = routes[c.id];

        const hasWorkerLocation =
          workerLocation?.is_sharing === true &&
          workerLocation.latitude !== null &&
          workerLocation.longitude !== null;

        const hasCitizenLocation =
          c.latitude != null &&
          c.longitude != null &&
          Number.isFinite(Number(c.latitude)) &&
          Number.isFinite(Number(c.longitude));

        const routePositions: [number, number][] =
          route?.coordinates?.length
            ? route.coordinates
            : hasWorkerLocation && hasCitizenLocation
              ? [
                  [Number(workerLocation.latitude), Number(workerLocation.longitude)],
                  [Number(c.latitude), Number(c.longitude)]
                ]
              : hasCitizenLocation
                ? [[Number(c.latitude), Number(c.longitude)]]
                : [];

        return (
          <details
            className="panel"
            key={c.id}
            onToggle={e => {
              const isOpen = (e.currentTarget as HTMLDetailsElement).open;

              setExpanded(prev =>
                isOpen
                  ? (prev.includes(c.id) ? prev : [...prev, c.id])
                  : prev.filter(id => id !== c.id)
              );

              if (isOpen && !timelines[c.id]) {
                void loadTimeline(c.id);
              }
            }}
          >
            <summary>
              #{c.id} {c.title}{' '}
              <span className="tag">{c.status}</span>
              <br />
              <small>
                {new Date(c.created_at).toLocaleDateString('en-IN')}, {c.address}
              </small>
            </summary>

            <p>{c.category}: {c.description}</p>

            {c.assigned_worker_name && (
              <p><b>Assigned worker:</b> {c.assigned_worker_name}</p>
            )}

            {'priority' in c && c.priority && (
              <p><b>Priority:</b> {c.priority}</p>
            )}

            {'deadline_at' in c && c.deadline_at && (
              <p>
                <b>Expected deadline:</b>{' '}
                {new Date(c.deadline_at).toLocaleDateString('en-IN')}
              </p>
            )}

            {c.user_completion_remarks && (
              <p><b>Verified worker remarks:</b> {c.user_completion_remarks}</p>
            )}

            <p>
              Coordinates: {Number(c.latitude).toFixed(5)}, {Number(c.longitude).toFixed(5)}
            </p>

            {expanded.includes(c.id) && hasCitizenLocation && (
              <>
                <h4>Worker Driving Route to Complaint</h4>

                <MapContainer
                  center={[Number(c.latitude), Number(c.longitude)]}
                  zoom={14}
                  scrollWheelZoom={false}
                  className="map complaint-detail-map"
                >
                  <TileLayer
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution="&copy; OpenStreetMap contributors"
                  />

                  <FitMapToRoute positions={routePositions} />

                  {/* Citizen complaint location */}
                  <Marker
                    position={[Number(c.latitude), Number(c.longitude)]}
                    icon={citizenIcon}
                  >
                    <Popup>Citizen Complaint Location</Popup>
                  </Marker>

                  {/* Worker live location */}
                  {hasWorkerLocation && (
                    <Marker
                      position={[
                        Number(workerLocation.latitude),
                        Number(workerLocation.longitude)
                      ]}
                      icon={workerIcon}
                    >
                      <Popup>Worker Live Location</Popup>
                    </Marker>
                  )}

                  {/* Actual road driving route */}
                  {route && (
                    <Polyline
                      positions={route.coordinates}
                      pathOptions={{
                        color: '#2563eb',
                        weight: 5,
                        opacity: 0.85
                      }}
                    />
                  )}
                </MapContainer>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '12px' }}>
                  <span>🔵 Citizen Complaint</span>
                  <span>🟢 Worker Location</span>
                  <span>🔷 Driving Route</span>
                </div>

                {hasWorkerLocation && route ? (
                  <div className="panel" style={{ marginTop: '12px', padding: '12px' }}>
                    <h4>Driving Distance & Estimated Time</h4>
                    <p>
                      <b>Distance:</b> {route.distanceKm.toFixed(2)} km
                    </p>
                    <p>
                      <b>Estimated driving time:</b>{' '}
                      {Math.ceil(route.durationMin)} minutes
                    </p>
                    <small>Route is calculated from worker location to complaint location.</small>
                  </div>
                ) : hasWorkerLocation ? (
                  <p>Calculating driving route and distance…</p>
                ) : (
                  <p>Waiting for worker to start live location sharing.</p>
                )}

                {workerLocation?.updated_at && (
                  <p>
                    <small>
                      Worker location last updated:{' '}
                      {new Date(workerLocation.updated_at).toLocaleTimeString('en-IN')}
                    </small>
                  </p>
                )}
              </>
            )}

            <p>
              <a
  href={
    workerLocations[c.id]?.is_sharing &&
    workerLocations[c.id]?.latitude != null &&
    workerLocations[c.id]?.longitude != null
      ? `https://www.google.com/maps/dir/?api=1&origin=${workerLocations[c.id].latitude},${workerLocations[c.id].longitude}&destination=${c.latitude},${c.longitude}&travelmode=driving`
      : `https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`
  }
  target="_blank"
  rel="noreferrer"
>
  View Exact Location ↗
</a>
            </p>

            {c.user_resolution_image && (
              <div>
                <b>Verified resolution proof:</b>
                <br />
                <img src={fileUrl(c.user_resolution_image)} alt="Verified resolution proof" />
              </div>
            )}

            {timelines[c.id] && (
              <section>
                <h4>Complaint timeline</h4>
                <ol>
                  {timelines[c.id].map((entry, index) => (
                    <li key={`${entry.created_at}-${index}`}>
                      <b>{entry.new_status}</b>
                      {' — '}
                      {new Date(entry.created_at).toLocaleString('en-IN')}
                      <br />
                      <small>
                        {entry.changed_by_name || 'System'}
                        {entry.remarks ? `: ${entry.remarks}` : ''}
                      </small>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {c.image && (
              <div>
                <img src={fileUrl(c.image)} alt={c.title} />
                <button type="button" onClick={() => deleteImage(c.id)}>
                  Delete Image
                </button>
              </div>
            )}
          </details>
        );
      })}
    </>
  );
}
