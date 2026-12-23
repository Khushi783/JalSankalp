
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import shadow from 'leaflet/dist/images/marker-shadow.png';

import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents
} from 'react-leaflet';

import type { Point } from '../types';

const pin = L.icon({
  iconUrl: icon,
  shadowUrl: shadow,
  iconAnchor: [12, 41]
});

function Recenter({ value }: { value: Point | null }) {
  const map = useMap();

  useEffect(() => {
    if (value) {
      map.flyTo([value.latitude, value.longitude], 15);
    }
  }, [value?.latitude, value?.longitude, map]);

  return null;
}

function Pin({
  value,
  onChange
}: {
  value: Point | null;
  onChange: (p: Point) => void;
}) {
  const set = (location: L.LatLng) => {
    const wrapped = location.wrap();

    onChange({
      latitude: wrapped.lat,
      longitude: wrapped.lng
    });
  };

  useMapEvents({
    click: event => set(event.latlng)
  });

  return value ? (
    <Marker
      icon={pin}
      draggable
      position={[value.latitude, value.longitude]}
      eventHandlers={{
        dragend: event => set(event.target.getLatLng())
      }}
    />
  ) : null;
}

export default function MapPicker(props: {
  value: Point | null;
  onChange: (p: Point) => void;
  address: string;
  onAddressChange?: (address: string) => void;
}) {
  const [detectedAddress, setDetectedAddress] = useState('');
  const [suggestions, setSuggestions] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);

  const lastReverseAddress = useRef('');

  // Typed address -> find coordinates and place pin
  useEffect(() => {
    const query = (props.address || '').trim();

    if (query.length < 5 || query === lastReverseAddress.current) {
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        setSearching(true);

        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&q=${encodeURIComponent(query)}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error('Location search failed');
        }

        const results = await response.json();

        if (results.length > 0) {
          setSuggestions(results);
        } else {
          setSuggestions([]);
          setDetectedAddress('Location not found. Try a more complete address.');
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setDetectedAddress('Unable to find this location.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 1500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [props.address, props.onChange]);

  // Selected or moved pin -> detect address
  useEffect(() => {
    if (!props.value) {
      setDetectedAddress('');
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        setLoading(true);

        const { latitude, longitude } = props.value!;

        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error('Address lookup failed');
        }

        const data = await response.json();
        const result = data.display_name || 'Address not found';

        lastReverseAddress.current = result;
        setSuggestions([]);
        setDetectedAddress(result);
        props.onAddressChange?.(result);
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setDetectedAddress('Unable to detect address.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 1500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    props.value?.latitude,
    props.value?.longitude,
    props.onAddressChange
  ]);

  const chooseSuggestion = (item: { display_name: string; lat: string; lon: string }) => {
    lastReverseAddress.current = item.display_name;
    setSuggestions([]);
    setDetectedAddress(item.display_name);
    props.onAddressChange?.(item.display_name);
    props.onChange({ latitude: Number(item.lat), longitude: Number(item.lon) });
  };

  return (
    <div>
      <h3>Select Your Location</h3>

      <p>
        Type your address above to find it on the map,
        or click the map to place a pin.
        You can also drag the pin to adjust it.
      </p>

      <MapContainer
        center={
          props.value
            ? [props.value.latitude, props.value.longitude]
            : [22.9, 79]
        }
        zoom={props.value ? 15 : 5}
        className="map"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />

        <Recenter value={props.value} />
        <Pin value={props.value} onChange={props.onChange} />
      </MapContainer>

      {searching && <p>Searching for matching locations...</p>}
      {suggestions.length > 0 && <div className="location-suggestions" role="listbox">{suggestions.map((item, index) => <button type="button" className="location-suggestion" key={`${item.lat}-${item.lon}-${index}`} onClick={() => chooseSuggestion(item)}>{item.display_name}</button>)}</div>}
      {loading && <p>Detecting selected location...</p>}

      {props.value && (
        <p>
          <b>Coordinates:</b><br />
          Latitude: {props.value.latitude.toFixed(5)}<br />
          Longitude: {props.value.longitude.toFixed(5)}
        </p>
      )}

      {detectedAddress && (
        <div className="panel">
          <b>Location result:</b>
          <p>{detectedAddress}</p>
        </div>
      )}
    </div>
  );
}
