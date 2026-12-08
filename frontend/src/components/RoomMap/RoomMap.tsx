import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { latLng, type LeafletMouseEvent } from 'leaflet';
import { CircleMarker, MapContainer, Pane, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { directionsTarget, type BookingRoom } from '../../api/rooms';
import { googleMapsDirectionsUrl } from '../../data/map-directions';
import { DEMO_NOTICE } from '../../data/demo-notice';
import { isMapBackgroundClick } from './map-click';
import 'leaflet/dist/leaflet.css';
import './RoomMap.css';

type Origin = { latitude: number; longitude: number };

// The map uses exactly two marker colours: blue for the customer, green for venues.
export const USER_LOCATION_COLOR = '#1a73e8';
export const VENUE_STROKE_COLOR = '#23634f';
export const VENUE_FILL_COLOR = '#62a88f';
const USER_DOT = { color: '#ffffff', weight: 3, fillColor: USER_LOCATION_COLOR, fillOpacity: 1 };
const USER_HALO = { stroke: false, fillColor: USER_LOCATION_COLOR, fillOpacity: 0.18 };
const VENUE_MARKER = { color: VENUE_STROKE_COLOR, fillColor: VENUE_FILL_COLOR, fillOpacity: .9 };
const MIN_LOCATE_ZOOM = 15;
// Own pane above the venue markers (overlay pane = 400), so redrawn venues never cover the blue dot.
const USER_PANE = 'roomly-user-location';

function MapControls({ points, origin, onChooseOrigin, userLocation, centerRequest }: {
  points: [number, number][]; origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
  userLocation: Origin | null; centerRequest: number;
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

  // "Vị trí của tôi": centre on the customer once their position is known. A request made before the
  // position arrives is served as soon as it does. Only the viewport moves; the search is unchanged.
  const servedCenterRequest = useRef(0);
  useEffect(() => {
    if (!userLocation || centerRequest <= servedCenterRequest.current) return;
    servedCenterRequest.current = centerRequest;
    map.setView([userLocation.latitude, userLocation.longitude], Math.max(map.getZoom(), MIN_LOCATE_ZOOM));
  }, [map, userLocation, centerRequest]);

  return null;
}

function LocateIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="4" fill="currentColor" />
    <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}

export default function RoomMap({ rooms, origin, onChooseOrigin, onSelectRoom, loading = false, status,
  userLocation = null, locating = false, onLocateUser }: {
  rooms: BookingRoom[];
  /** Search location (geolocation or a map click). Used for framing only; it has no marker of its own. */
  origin: Origin | null;
  onChooseOrigin: (point: Origin) => void;
  onSelectRoom: (id: string) => void;
  loading?: boolean;
  status?: string;
  /** The customer's actual position from the Geolocation API, drawn as the blue dot. */
  userLocation?: Origin | null;
  locating?: boolean;
  /** Asks the page for the customer's position (no room search). */
  onLocateUser?: () => void;
}) {
  const [centerRequest, setCenterRequest] = useState(0);
  function locateMe() {
    setCenterRequest((value) => value + 1);
    if (!userLocation) onLocateUser?.();
  }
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
        <MapControls points={points} origin={origin} onChooseOrigin={onChooseOrigin}
          userLocation={userLocation} centerRequest={centerRequest} />
        {locations.map(([key, place]) => <CircleMarker key={key}
          center={[place.latitude, place.longitude]} radius={12} bubblingMouseEvents={false}
          pathOptions={VENUE_MARKER}>
          <Popup><strong className="room-map-place">{place.name}</strong>
            {place.address && place.address !== place.name && <p className="room-map-address">{place.address}</p>}
            <p className="room-map-count">{place.rooms.length} phòng còn trống</p>
            {place.rooms.map((room) => <button className="room-map-room" key={room.id} type="button" onClick={() => onSelectRoom(room.id)}>{room.name} · Xem phòng</button>)}
            <p className="room-map-demo">{DEMO_NOTICE}</p>
            <a className="room-map-directions" href={googleMapsDirectionsUrl(directionsTarget(place) ?? place)} target="_blank" rel="noopener noreferrer">Chỉ đường bằng Google Maps ↗</a>
          </Popup>
        </CircleMarker>)}
        <Pane name={USER_PANE} style={{ zIndex: 450 }}>
          {userLocation && <>
            {/* Soft halo, then the white-ringed blue dot on top. */}
            <CircleMarker center={[userLocation.latitude, userLocation.longitude]} radius={18} interactive={false}
              pane={USER_PANE} pathOptions={USER_HALO} />
            <CircleMarker center={[userLocation.latitude, userLocation.longitude]} radius={7} bubblingMouseEvents={false}
              pane={USER_PANE} pathOptions={USER_DOT}><Tooltip direction="top" offset={[0, -8]}>Vị trí của bạn</Tooltip></CircleMarker>
          </>}
        </Pane>
      </MapContainer>
      {status && <p className="room-map-status" role="status">{status}</p>}
      {onLocateUser && <button type="button" className="room-map-locate" onClick={locateMe} disabled={locating}
        aria-label="Vị trí của tôi" title="Vị trí của tôi"><LocateIcon /></button>}
      <ul className="room-map-legend" aria-label="Chú thích bản đồ">
        <li><span className="room-map-legend-dot room-map-legend-user" aria-hidden="true" />Vị trí của bạn</li>
        <li><span className="room-map-legend-dot room-map-legend-venue" aria-hidden="true" />Địa điểm</li>
      </ul>
    </div>
    <p className="room-map-note">Nhấp lên bản đồ để chọn vị trí tìm kiếm thủ công. Khoảng cách là đường chim bay.</p>
  </div>;
}
