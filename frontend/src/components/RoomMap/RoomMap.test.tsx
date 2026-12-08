import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { LeafletMouseEvent } from 'leaflet';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNKNOWN_ADDRESS, type BookingRoom } from '../../api/rooms';
import RoomMap, { USER_LOCATION_COLOR, VENUE_FILL_COLOR, VENUE_STROKE_COLOR } from './RoomMap';
import { isMapBackgroundClick } from './map-click';

type Handlers = Record<string, (event?: unknown) => void>;

const leaflet = vi.hoisted(() => ({
  handlers: [] as Handlers[],
  map: {
    fitBounds: vi.fn(),
    panTo: vi.fn(),
    getBounds: vi.fn(),
    setView: vi.fn(),
    getZoom: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => null,
  useMap: () => leaflet.map,
  useMapEvents: (handlers: Handlers) => { leaflet.handlers.push(handlers); return leaflet.map; },
  CircleMarker: ({ children, center, bubblingMouseEvents, interactive, radius, pathOptions }: {
    children?: ReactNode; center: [number, number]; bubblingMouseEvents?: boolean; interactive?: boolean; radius?: number;
    pathOptions?: { color?: string; fillColor?: string; stroke?: boolean };
  }) => <div data-testid="marker" data-center={center.join(',')} data-bubbling={String(bubblingMouseEvents)}
    data-interactive={String(interactive ?? true)} data-radius={radius}
    data-color={pathOptions?.stroke === false ? 'none' : pathOptions?.color} data-fill={pathOptions?.fillColor}>{children}</div>,
  Popup: ({ children }: { children: ReactNode }) => <div className="leaflet-popup">{children}</div>,
  Tooltip: ({ children }: { children: ReactNode }) => <div role="tooltip">{children}</div>,
  Pane: ({ children, name }: { children: ReactNode; name: string }) => <div data-pane={name}>{children}</div>,
}));

function room(id: string, latitude: number, longitude: number, providerId = id): BookingRoom {
  return {
    id, name: `Phòng ${id}`, capacity: 6, description: '', openTime: '08:00', closeTime: '20:00',
    image: '', images: [], illustrativeImages: true, address: `${providerId} Tràng Tiền, Hà Nội`, amenities: [],
    providerId, providerName: `Cơ sở ${providerId}`, latitude, longitude, distanceKm: 1,
  };
}

const currentHandlers = () => leaflet.handlers[leaflet.handlers.length - 1];

function mapClick(lat: number, lng: number, target: EventTarget = document.createElement('div')) {
  currentHandlers().preclick?.();
  currentHandlers().click({ latlng: { lat, lng }, originalEvent: { target } } as unknown as LeafletMouseEvent);
}

function renderMap(props: Partial<Parameters<typeof RoomMap>[0]> = {}) {
  const onChooseOrigin = vi.fn();
  const onSelectRoom = vi.fn();
  const view = render(<RoomMap rooms={[room('a', 21.03, 105.85)]} origin={null}
    onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} {...props} />);
  return { ...view, onChooseOrigin, onSelectRoom };
}

beforeEach(() => {
  leaflet.handlers = [];
  leaflet.map.fitBounds.mockReset();
  leaflet.map.panTo.mockReset();
  leaflet.map.getBounds.mockReset().mockReturnValue({ contains: () => true });
  leaflet.map.setView.mockReset();
  leaflet.map.getZoom.mockReset().mockReturnValue(12);
});

const markersAt = (center: string) => screen.getAllByTestId('marker').filter((marker) => marker.dataset.center === center);

describe('RoomMap', () => {
  it('chooses a new origin when the map background is clicked', () => {
    const { onChooseOrigin } = renderMap();
    mapClick(21.01, 105.8);
    expect(onChooseOrigin).toHaveBeenCalledWith({ latitude: 21.01, longitude: 105.8 });
  });

  it('ignores clicks on markers, popups and controls', () => {
    const { onChooseOrigin } = renderMap();
    for (const className of ['leaflet-interactive', 'leaflet-popup', 'leaflet-control', 'leaflet-marker-icon']) {
      const parent = document.createElement('div');
      parent.className = className;
      const child = document.createElement('span');
      parent.appendChild(child);
      mapClick(21.01, 105.8, child);
    }
    expect(onChooseOrigin).not.toHaveBeenCalled();
  });

  it('treats a click that only closes an open popup as dismissal, not as a new origin', () => {
    const { onChooseOrigin } = renderMap();
    currentHandlers().popupopen();
    // Leaflet order: preclick (popup still open) → popup closes → click.
    currentHandlers().preclick();
    currentHandlers().popupclose();
    currentHandlers().click({ latlng: { lat: 21, lng: 105 }, originalEvent: { target: document.body } } as unknown as LeafletMouseEvent);
    expect(onChooseOrigin).not.toHaveBeenCalled();

    mapClick(21.02, 105.81);
    expect(onChooseOrigin).toHaveBeenCalledWith({ latitude: 21.02, longitude: 105.81 });
  });

  it('keeps map event handlers stable across re-renders so listener order is preserved', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap();
    rerender(<RoomMap rooms={[room('b', 21.04, 105.86)]} origin={{ latitude: 21, longitude: 105 }}
      onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    expect(new Set(leaflet.handlers).size).toBe(1);
  });

  it('uses the latest onChooseOrigin callback after re-render', () => {
    const { rerender, onSelectRoom } = renderMap();
    const next = vi.fn();
    rerender(<RoomMap rooms={[]} origin={null} onChooseOrigin={next} onSelectRoom={onSelectRoom} />);
    mapClick(21.05, 105.9);
    expect(next).toHaveBeenCalledWith({ latitude: 21.05, longitude: 105.9 });
  });

  it('stops clicks on venue markers and the blue dot from bubbling to the map; the halo is not clickable', () => {
    renderMap({ origin: { latitude: 21, longitude: 105 }, userLocation: { latitude: 21.02, longitude: 105.84 } });
    const [venue] = markersAt('21.03,105.85');
    const [halo, dot] = markersAt('21.02,105.84');
    expect(venue).toHaveAttribute('data-bubbling', 'false');
    expect(dot).toHaveAttribute('data-bubbling', 'false');
    expect(halo).toHaveAttribute('data-interactive', 'false');
  });

  it('does not draw a marker for the manually selected search location', () => {
    renderMap({ rooms: [], origin: { latitude: 21.011, longitude: 105.822 } });
    expect(screen.queryByTestId('marker')).not.toBeInTheDocument();
    expect(screen.queryByText('Vị trí tìm kiếm')).not.toBeInTheDocument();
  });

  it('shows the customer as a blue dot with a white border, a subtle blue halo and a "Vị trí của bạn" tooltip', () => {
    renderMap({ rooms: [], userLocation: { latitude: 21.0285, longitude: 105.8521 } });
    const [halo, dot] = markersAt('21.0285,105.8521');
    expect(dot).toHaveAttribute('data-color', '#ffffff');
    expect(dot).toHaveAttribute('data-fill', USER_LOCATION_COLOR);
    expect(halo).toHaveAttribute('data-color', 'none');
    expect(halo).toHaveAttribute('data-fill', USER_LOCATION_COLOR);
    expect(Number(halo.dataset.radius)).toBeGreaterThan(Number(dot.dataset.radius));
    expect(within(dot).getByRole('tooltip')).toHaveTextContent('Vị trí của bạn');
    expect(dot.closest('[data-pane]')).toHaveAttribute('data-pane', 'roomly-user-location');
  });

  it('keeps the blue dot at the customer location when the search location changes', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap({ userLocation: { latitude: 21.02, longitude: 105.84 } });
    mapClick(21.06, 105.8);
    expect(onChooseOrigin).toHaveBeenCalledWith({ latitude: 21.06, longitude: 105.8 });
    rerender(<RoomMap rooms={[room('a', 21.03, 105.85)]} origin={{ latitude: 21.06, longitude: 105.8 }}
      userLocation={{ latitude: 21.02, longitude: 105.84 }} onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    expect(markersAt('21.02,105.84')).toHaveLength(2);
    expect(screen.queryAllByTestId('marker').some((marker) => marker.dataset.center === '21.06,105.8')).toBe(false);
  });

  it('keeps every venue marker green and uses only blue and green on the map', () => {
    renderMap({ rooms: [room('a', 21.03, 105.85, 'p1'), room('b', 21.01, 105.82, 'p2')],
      origin: { latitude: 21.05, longitude: 105.8 }, userLocation: { latitude: 21.02, longitude: 105.84 } });
    for (const venue of [...markersAt('21.03,105.85'), ...markersAt('21.01,105.82')]) {
      expect(venue).toHaveAttribute('data-color', VENUE_STROKE_COLOR);
      expect(venue).toHaveAttribute('data-fill', VENUE_FILL_COLOR);
    }
    const fills = new Set(screen.getAllByTestId('marker').map((marker) => marker.dataset.fill));
    expect([...fills].sort()).toEqual([USER_LOCATION_COLOR, VENUE_FILL_COLOR].sort());
  });

  it('shows a compact legend with only "Vị trí của bạn" and "Địa điểm"', () => {
    renderMap();
    const legend = screen.getByRole('list', { name: 'Chú thích bản đồ' });
    expect(within(legend).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Vị trí của bạn', 'Địa điểm']);
  });

  it('centres on the known customer location with "Vị trí của tôi" without changing the search', () => {
    const onLocateUser = vi.fn();
    const { onChooseOrigin } = renderMap({ userLocation: { latitude: 21.02, longitude: 105.84 }, onLocateUser });
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([21.02, 105.84], 15);
    expect(onLocateUser).not.toHaveBeenCalled();
    expect(onChooseOrigin).not.toHaveBeenCalled();
  });

  it('asks for the location first and centres once it arrives; keeps a closer zoom', () => {
    const onLocateUser = vi.fn();
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap({ onLocateUser });
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(onLocateUser).toHaveBeenCalledTimes(1);
    expect(leaflet.map.setView).not.toHaveBeenCalled();
    leaflet.map.getZoom.mockReturnValue(17);
    const props = { rooms: [room('a', 21.03, 105.85)], origin: null, onChooseOrigin, onSelectRoom, onLocateUser };
    rerender(<RoomMap {...props} userLocation={{ latitude: 21.02, longitude: 105.84 }} />);
    expect(leaflet.map.setView).toHaveBeenCalledWith([21.02, 105.84], 17);
    rerender(<RoomMap {...props} userLocation={{ latitude: 21.021, longitude: 105.841 }} />);
    expect(leaflet.map.setView).toHaveBeenCalledTimes(1);
  });

  it('disables the locate button while locating and hides it when locating is not available', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap({ onLocateUser: vi.fn(), locating: true });
    expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeDisabled();
    rerender(<RoomMap rooms={[]} origin={null} onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    expect(screen.queryByRole('button', { name: 'Vị trí của tôi' })).not.toBeInTheDocument();
  });

  it('opens the room from a popup without changing the search origin', () => {
    const { onChooseOrigin, onSelectRoom } = renderMap();
    fireEvent.click(screen.getByRole('button', { name: /Phòng a · Xem phòng/ }));
    expect(onSelectRoom).toHaveBeenCalledWith('a');
    expect(onChooseOrigin).not.toHaveBeenCalled();
  });

  it('frames results once and preserves the viewport on later updates', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap();
    expect(leaflet.map.fitBounds).toHaveBeenCalledTimes(1);

    rerender(<RoomMap rooms={[room('b', 21.04, 105.86), room('c', 21.05, 105.87)]} origin={{ latitude: 21.02, longitude: 105.84 }}
      onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    rerender(<RoomMap rooms={[]} origin={{ latitude: 21.03, longitude: 105.83 }} loading
      onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);

    expect(leaflet.map.fitBounds).toHaveBeenCalledTimes(1);
    expect(leaflet.map.panTo).not.toHaveBeenCalled();
  });

  it('waits for the first data before framing', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap({ rooms: [] });
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
    rerender(<RoomMap rooms={[room('a', 21.03, 105.85)]} origin={null} onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    expect(leaflet.map.fitBounds).toHaveBeenCalledTimes(1);
  });

  it('pans (without re-zooming) when a new origin is outside the visible area', () => {
    const { rerender, onChooseOrigin, onSelectRoom } = renderMap();
    leaflet.map.getBounds.mockReturnValue({ contains: () => false });
    rerender(<RoomMap rooms={[room('a', 21.03, 105.85)]} origin={{ latitude: 10.77, longitude: 106.7 }}
      onChooseOrigin={onChooseOrigin} onSelectRoom={onSelectRoom} />);
    expect(leaflet.map.panTo).toHaveBeenCalledTimes(1);
    expect(leaflet.map.fitBounds).toHaveBeenCalledTimes(1);
  });

  it('groups rooms by provider and shows name, address, available rooms and a directions link', () => {
    renderMap({ rooms: [room('a', 21.02445, 105.8554, 'p1'), room('b', 21.02445, 105.8554, 'p1'), room('c', 21.0147, 105.8579, 'p2')] });
    const markers = screen.getAllByTestId('marker');
    expect(markers).toHaveLength(2);
    const first = within(markers[0]);
    expect(first.getByText('Cơ sở p1')).toBeInTheDocument();
    expect(first.getByText('p1 Tràng Tiền, Hà Nội')).toBeInTheDocument();
    expect(first.getByText('2 phòng còn trống')).toBeInTheDocument();
    expect(first.getAllByRole('button').map((button) => button.textContent)).toEqual(['Phòng a · Xem phòng', 'Phòng b · Xem phòng']);
    const link = first.getByRole('link', { name: /Chỉ đường bằng Google Maps/ });
    expect(new URL(link.getAttribute('href') ?? '').searchParams.get('destination')).toBe('Cơ sở p1, p1 Tràng Tiền, Hà Nội');
    expect(link.getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
    expect(first.getByText('Dữ liệu demo – Không hỗ trợ đặt chỗ thực tế')).toBeInTheDocument();
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('falls back to the marker coordinates when the address is unknown', () => {
    renderMap({ rooms: [{ ...room('a', 21.020219, 105.85549), address: UNKNOWN_ADDRESS }] });
    const link = screen.getByRole('link', { name: /Chỉ đường bằng Google Maps/ });
    expect(new URL(link.getAttribute('href') ?? '').searchParams.get('destination')).toBe('21.020219,105.85549');
  });

  it('skips rooms without coordinates', () => {
    renderMap({ rooms: [{ ...room('a', 21, 105), latitude: null, longitude: null }] });
    expect(screen.queryByTestId('marker')).not.toBeInTheDocument();
  });

  it('renders the status overlay and busy state', () => {
    renderMap({ loading: true, status: 'Đang tìm phòng trống…' });
    expect(screen.getByRole('status')).toHaveTextContent('Đang tìm phòng trống…');
    expect(screen.getByTestId('leaflet-map').closest('.room-map')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('isMapBackgroundClick', () => {
  it('accepts plain map targets and missing targets', () => {
    expect(isMapBackgroundClick(document.createElement('div'))).toBe(true);
    expect(isMapBackgroundClick(null)).toBe(true);
  });

  it('rejects targets inside interactive Leaflet layers', () => {
    const popup = document.createElement('div');
    popup.className = 'leaflet-popup';
    const button = document.createElement('button');
    popup.appendChild(button);
    expect(isMapBackgroundClick(button)).toBe(false);
  });
});
