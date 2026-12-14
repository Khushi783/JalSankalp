import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import shadow from 'leaflet/dist/images/marker-shadow.png';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import type { Point } from '../types';
const pin = L.icon({ iconUrl: icon, shadowUrl: shadow, iconAnchor: [12, 41] });

function Pin({ value, onChange }: { value: Point | null; onChange: (p: Point) => void }) {
  const set = (l: L.LatLng) => { const w = l.wrap(); onChange({ latitude: w.lat, longitude: w.lng }); };
  useMapEvents({ click: e => set(e.latlng) });
  return value && <Marker icon={pin} draggable position={[value.latitude, value.longitude]}
    eventHandlers={{ dragend: e => set(e.target.getLatLng()) }} />;
}
export default function MapPicker(props: { value: Point | null; onChange: (p: Point) => void }) {
  return <>
    <MapContainer center={[22.9, 79]} zoom={5} className="map">
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
      <Pin {...props} />
    </MapContainer>
    <p>{props.value ? `Selected: ${props.value.latitude.toFixed(5)}, ${props.value.longitude.toFixed(5)}` : 'Click the map to place your marker. Drag it to adjust.'}</p>
  </>;
}
