import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { LeafletMouseEvent } from 'leaflet';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNKNOWN_ADDRESS, type BookingRoom } from '../../api/rooms';
import RoomMap from './RoomMap';
import { isMapBackgroundClick } from './map-click';

type Handlers = Record<string, (event?: unknown) => void>;

const leaflet = vi.hoisted(() => ({
  handlers: [] as Handlers[],
  map: {
    fitBounds: vi.fn(),
    panTo: vi.fn(),
    getBounds: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => null,
  useMap: () => leaflet.map,
  useMapEvents: (handlers: Handlers) => { leaflet.handlers.push(handlers); return leaflet.map; },
  CircleMarker: ({ children, center, bubblingMouseEvents }: {
    children: ReactNode; center: [number, number]; bubblingMouseEvents?: boolean;
  }) => <div data-testid="marker" data-center={center.join(',')} data-bubbling={String(bubblingMouseEvents)}>{children}</div>,
  Popup: ({ children }: { children: ReactNode }) => <div className="leaflet-popup">{children}</div>,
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
});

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

  it('stops marker clicks from bubbling to the map', () => {
    renderMap({ origin: { latitude: 21, longitude: 105 } });
    const markers = screen.getAllByTestId('marker');
    expect(markers).toHaveLength(2);
    for (const marker of markers) expect(marker).toHaveAttribute('data-bubbling', 'false');
  });

  it('shows a marker at the selected origin', () => {
    renderMap({ rooms: [], origin: { latitude: 21.011, longitude: 105.822 } });
    expect(screen.getByTestId('marker')).toHaveAttribute('data-center', '21.011,105.822');
    expect(screen.getByText('Vị trí tìm kiếm')).toBeInTheDocument();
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
