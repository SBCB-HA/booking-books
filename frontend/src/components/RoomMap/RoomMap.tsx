import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { BookingRoom } from '../../api/rooms';
import { googleMapsDirectionsUrl } from '../../data/map-directions';
import 'leaflet/dist/leaflet.css';
import './RoomMap.css';

type Origin = { latitude: number; longitude: number };

function MapControls({ points, origin, onChooseOrigin }: {
  points: [number, number][]; origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
}) {
  const map = useMap();
  useMapEvents({ click: (event) => onChooseOrigin({ latitude: event.latlng.lat, longitude: event.latlng.lng }) });
  useEffect(() => {
    const all = [...points, ...(origin ? [[origin.latitude, origin.longitude] as [number, number]] : [])];
    if (all.length) map.fitBounds(all, { padding: [28, 28], maxZoom: 14 });
  }, [map, points, origin]);
  return null;
}

export default function RoomMap({ rooms, origin, onChooseOrigin, onSelectRoom }: {
  rooms: BookingRoom[]; origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
  onSelectRoom: (id: string) => void;
}) {
  const locations = useMemo(() => {
    const places = new Map<string, { latitude: number; longitude: number; name: string; rooms: BookingRoom[] }>();
    for (const room of rooms) {
      if (room.latitude == null || room.longitude == null) continue;
      const key = room.providerId || `${room.latitude}:${room.longitude}`;
      const place = places.get(key) || { latitude: room.latitude, longitude: room.longitude,
        name: room.providerName || room.address, rooms: [] };
      place.rooms.push(room);
      places.set(key, place);
    }
    return [...places.entries()];
  }, [rooms]);
  const points = useMemo(() => locations.map(([, place]): [number, number] => [place.latitude, place.longitude]), [locations]);

  return <div className="room-map">
    <MapContainer center={[21.0285, 105.8342]} zoom={12} scrollWheelZoom={false} className="room-map-canvas">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <MapControls points={points} origin={origin} onChooseOrigin={onChooseOrigin} />
      {origin && <CircleMarker center={[origin.latitude, origin.longitude]} radius={8} pathOptions={{ color: '#2360ad', fillColor: '#2360ad', fillOpacity: 1 }}><Popup>Vị trí tìm kiếm</Popup></CircleMarker>}
      {locations.map(([key, place]) => <CircleMarker key={key}
        center={[place.latitude, place.longitude]} radius={12}
        pathOptions={{ color: '#23634f', fillColor: '#62a88f', fillOpacity: .9 }}>
        <Popup><strong>{place.name}</strong><p>{place.rooms.length} phòng còn trống</p>
          {place.rooms.map((room) => <button className="room-map-room" key={room.id} type="button" onClick={() => onSelectRoom(room.id)}>{room.name} · Xem phòng</button>)}
          <a className="room-map-directions" href={googleMapsDirectionsUrl(place.latitude, place.longitude)} target="_blank" rel="noopener noreferrer">Chỉ đường bằng Google Maps ↗</a>
        </Popup>
      </CircleMarker>)}
    </MapContainer>
    <p className="room-map-note">Nhấp lên bản đồ để chọn vị trí tìm kiếm thủ công. Khoảng cách là đường chim bay. Địa điểm mẫu tại Hà Nội dùng tọa độ minh họa.</p>
  </div>;
}
