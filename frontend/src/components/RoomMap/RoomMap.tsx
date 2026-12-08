import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { latLng, type LeafletMouseEvent } from 'leaflet';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { directionsTarget, type BookingRoom } from '../../api/rooms';
import { googleMapsDirectionsUrl } from '../../data/map-directions';
import { DEMO_SHORT_NOTICE } from '../../data/demo-notice';
import { isMapBackgroundClick } from './map-click';
import 'leaflet/dist/leaflet.css';
import './RoomMap.css';

type Origin = { latitude: number; longitude: number };

function MapControls({ points, origin, onChooseOrigin }: {
  points: [number, number][]; origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
}) {
  const map = useMap();
  const onChooseOriginRef = useRef(onChooseOrigin);
  const openPopups = useRef(0);
  const clickClosesPopup = useRef(false);
  const fitted = useRef(false);

  useLayoutEffect(() => { onChooseOriginRef.current = onChooseOrigin; }, [onChooseOrigin]);

  // Stable handlers: react-leaflet re-binds the listeners whenever this object changes, which would
  // move them behind the popup's own "preclick → close" listener and break the popup guard below.
  const handlers = useMemo(() => ({
    popupopen: () => { openPopups.current += 1; },
    popupclose: () => { openPopups.current = Math.max(0, openPopups.current - 1); },
    // Leaflet closes an open popup on "preclick", before "click" fires. Remember whether this click
    // was only meant to dismiss a popup so it does not also move the search origin.
    preclick: () => { clickClosesPopup.current = openPopups.current > 0; },
    click: (event: LeafletMouseEvent) => {
      const dismissedPopup = clickClosesPopup.current;
      clickClosesPopup.current = false;
      if (dismissedPopup || !isMapBackgroundClick(event.originalEvent?.target)) return;
      onChooseOriginRef.current({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    },
  }), []);
  useMapEvents(handlers);

  // Frame the results once. Later updates (new origin, new search results) keep the user's viewport.
  useEffect(() => {
    if (fitted.current) return;
    const all = [...points, ...(origin ? [[origin.latitude, origin.longitude] as [number, number]] : [])];
    if (!all.length) return;
    map.fitBounds(all, { padding: [28, 28], maxZoom: 14 });
    fitted.current = true;
  }, [map, points, origin]);

  // An origin set outside the visible area (e.g. from geolocation) is panned into view without zooming.
  useEffect(() => {
    if (!origin || !fitted.current) return;
    const point = latLng(origin.latitude, origin.longitude);
    if (!map.getBounds().contains(point)) map.panTo(point);
  }, [map, origin]);

  return null;
}

export default function RoomMap({ rooms, origin, onChooseOrigin, onSelectRoom, loading = false, status }: {
  rooms: BookingRoom[]; origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
  onSelectRoom: (id: string) => void;
  loading?: boolean;
  status?: string;
}) {
  const locations = useMemo(() => {
    const places = new Map<string, { latitude: number; longitude: number; name: string; providerName?: string; address: string; rooms: BookingRoom[] }>();
    for (const room of rooms) {
      if (room.latitude == null || room.longitude == null) continue;
      const key = room.providerId || `${room.latitude}:${room.longitude}`;
      const place = places.get(key) || { latitude: room.latitude, longitude: room.longitude,
        name: room.providerName || room.address, providerName: room.providerName, address: room.address, rooms: [] };
      place.rooms.push(room);
      places.set(key, place);
    }
    return [...places.entries()];
  }, [rooms]);
  const points = useMemo(() => locations.map(([, place]): [number, number] => [place.latitude, place.longitude]), [locations]);

  return <div className="room-map" aria-busy={loading}>
    <div className="room-map-frame">
      <MapContainer center={[21.0285, 105.8342]} zoom={12} scrollWheelZoom={false} className="room-map-canvas">
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapControls points={points} origin={origin} onChooseOrigin={onChooseOrigin} />
        {origin && <CircleMarker center={[origin.latitude, origin.longitude]} radius={8} bubblingMouseEvents={false}
          pathOptions={{ color: '#2360ad', fillColor: '#2360ad', fillOpacity: 1 }}><Popup>Vị trí tìm kiếm</Popup></CircleMarker>}
        {locations.map(([key, place]) => <CircleMarker key={key}
          center={[place.latitude, place.longitude]} radius={12} bubblingMouseEvents={false}
          pathOptions={{ color: '#23634f', fillColor: '#62a88f', fillOpacity: .9 }}>
          <Popup><strong className="room-map-place">{place.name}</strong>
            {place.address && place.address !== place.name && <p className="room-map-address">{place.address}</p>}
            <p className="room-map-count">{place.rooms.length} phòng còn trống</p>
            {place.rooms.map((room) => <button className="room-map-room" key={room.id} type="button" onClick={() => onSelectRoom(room.id)}>{room.name} · Xem phòng</button>)}
            <p className="room-map-demo">{DEMO_SHORT_NOTICE}</p>
            <a className="room-map-directions" href={googleMapsDirectionsUrl(directionsTarget(place) ?? place)} target="_blank" rel="noopener noreferrer">Chỉ đường bằng Google Maps ↗</a>
          </Popup>
        </CircleMarker>)}
      </MapContainer>
      {status && <p className="room-map-status" role="status">{status}</p>}
    </div>
    <p className="room-map-note">Nhấp lên bản đồ để chọn vị trí tìm kiếm thủ công. Khoảng cách là đường chim bay. Địa điểm demo là cơ sở có thật ở Hà Nội; phòng, giá và lịch trống là mô phỏng.</p>
  </div>;
}
