import { useEffect, type ReactNode } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { BookingRoom } from '../../api/rooms';
import ExplorePage from './ExplorePage';

type Origin = { latitude: number; longitude: number };
type MapProps = {
  rooms: BookingRoom[]; origin: Origin | null; loading?: boolean; status?: string;
  onChooseOrigin: (point: Origin) => void; onSelectRoom: (id: string) => void;
  userLocation?: Origin | null; locating?: boolean; onLocateUser?: () => void;
};

const mocks = vi.hoisted(() => ({
  searchRooms: vi.fn(),
  listRooms: vi.fn(),
  mapMounts: 0,
  mapUnmounts: 0,
}));

vi.mock('../../api/rooms', () => ({ searchRooms: mocks.searchRooms, listRooms: mocks.listRooms }));
vi.mock('../../layouts/AppLayout/AppLayout', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../components/Sidebar/Sidebar', () => ({ Icon: () => null }));

// Leaflet cannot lay out in jsdom; this stand-in records mount/unmount and exposes the props the page passes.
vi.mock('../../components/RoomMap/RoomMap', () => ({
  default: function FakeRoomMap({ rooms, origin, loading, status, onChooseOrigin, onSelectRoom, userLocation, locating, onLocateUser }: MapProps) {
    useEffect(() => {
      mocks.mapMounts += 1;
      return () => { mocks.mapUnmounts += 1; };
    }, []);
    return <div data-testid="room-map" aria-busy={loading}>
      {origin && <span data-testid="origin-marker">{origin.latitude},{origin.longitude}</span>}
      {userLocation && <span data-testid="user-dot">{userLocation.latitude},{userLocation.longitude}</span>}
      <button type="button" onClick={onLocateUser} disabled={locating}>Vị trí của tôi</button>
      {rooms.map((room) => <button key={room.id} type="button" data-testid="room-marker" onClick={() => onSelectRoom(room.id)}>{room.name}</button>)}
      {status && <span data-testid="map-status">{status}</span>}
      <button type="button" onClick={() => onChooseOrigin({ latitude: 21.01, longitude: 105.81 })}>pick-1</button>
      <button type="button" onClick={() => onChooseOrigin({ latitude: 21.05, longitude: 105.85 })}>pick-2</button>
    </div>;
  },
}));

function room(id: string): BookingRoom {
  return {
    id, name: `Phòng ${id}`, capacity: 8, description: '', openTime: '08:00', closeTime: '20:00',
    image: '', images: [], illustrativeImages: true, address: 'Hà Nội', amenities: [],
    providerId: `p-${id}`, providerName: `Cơ sở ${id}`, latitude: 21, longitude: 105.8, distanceKm: 1,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const results = (...ids: string[]) => ({ items: ids.map(room), total: ids.length });
const markerNames = () => screen.queryAllByTestId('room-marker').map((node) => node.textContent);
const cardTitles = () => screen.queryAllByRole('heading', { level: 3 }).map((node) => node.textContent);

function RoomRoute() {
  const location = useLocation();
  return <p data-testid="room-route">{location.pathname}{location.search}</p>;
}

function renderPage() {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/rooms']}><Routes>
    <Route path="/rooms" element={<ExplorePage />} />
    <Route path="/rooms/:id" element={<RoomRoute />} />
  </Routes></MemoryRouter>);
  return user;
}

async function firstSearch(user: ReturnType<typeof userEvent.setup>, ids: string[]) {
  mocks.searchRooms.mockResolvedValueOnce(results(...ids));
  await user.click(screen.getByRole('button', { name: 'Xem phòng trống' }));
  await waitFor(() => expect(markerNames()).toEqual(ids.map((id) => `Phòng ${id}`)));
}

// Browser Geolocation stand-in: each call is answered by the test with succeed() or fail().
const geo = vi.hoisted(() => ({ calls: [] as { success: PositionCallback; error?: PositionErrorCallback | null }[] }));
function installGeolocation() {
  geo.calls = [];
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition: (success: PositionCallback, error?: PositionErrorCallback | null) => { geo.calls.push({ success, error }); },
  } });
}
const succeed = (latitude: number, longitude: number) => act(() => {
  geo.calls.shift()!.success({ coords: { latitude, longitude } } as GeolocationPosition);
});
const fail = (code: number) => act(() => { geo.calls.shift()!.error?.({ code } as GeolocationPositionError); });

afterEach(() => { Reflect.deleteProperty(navigator, 'geolocation'); });

beforeEach(() => {
  mocks.searchRooms.mockReset();
  mocks.listRooms.mockReset().mockResolvedValue({ items: [], total: 0 });
  mocks.mapMounts = 0;
  mocks.mapUnmounts = 0;
});

describe('ExplorePage map search', () => {
  it('no longer shows the demo notice in the page header (the disclosure lives in the global footer)', () => {
    renderPage();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.queryByText(/Dữ liệu demo/)).not.toBeInTheDocument();
  });

  it('keeps the map mounted and auto-searches with the new origin, time range and capacity', async () => {
    const user = renderPage();
    await user.selectOptions(screen.getByLabelText(/Sức chứa tối thiểu/), '8');
    await firstSearch(user, ['a']);
    expect(mocks.mapMounts).toBe(1);

    const pending = deferred<ReturnType<typeof results>>();
    mocks.searchRooms.mockReturnValueOnce(pending.promise);
    await user.click(screen.getByRole('button', { name: 'pick-1' }));

    expect(mocks.searchRooms).toHaveBeenCalledTimes(2);
    const [query, signal] = mocks.searchRooms.mock.calls[1];
    expect(query).toMatchObject({ minCapacity: 8, latitude: 21.01, longitude: 105.81 });
    expect(query).not.toHaveProperty('radius');
    expect(query.startAt).toMatch(/T09:00:00\+07:00$/);
    expect(query.endAt).toMatch(/T10:00:00\+07:00$/);
    expect(signal).toBeInstanceOf(AbortSignal);

    // While loading: map stays, origin marker moves, old availability is hidden.
    expect(screen.getByTestId('room-map')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('origin-marker')).toHaveTextContent('21.01,105.81');
    expect(screen.getByTestId('map-status')).toHaveTextContent('Đang tìm phòng trống quanh vị trí đã chọn');
    expect(markerNames()).toEqual([]);
    expect(cardTitles()).toEqual([]);
    expect(screen.queryByText(/Bộ lọc đã thay đổi/)).not.toBeInTheDocument();

    await act(async () => pending.resolve(results('b', 'c')));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng b', 'Phòng c']));
    expect(cardTitles()).toEqual(['Phòng b', 'Phòng c']);
    expect(screen.getByTestId('room-map')).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByTestId('map-status')).not.toBeInTheDocument();
    expect(mocks.mapMounts).toBe(1);
    expect(mocks.mapUnmounts).toBe(0);
  });

  it('has no radius selector; each map click searches again around the new point', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    expect(screen.queryByLabelText(/Bán kính/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\b[135] km\b/)).not.toBeInTheDocument();
    mocks.searchRooms.mockResolvedValueOnce(results('b'));
    await user.click(screen.getByRole('button', { name: 'pick-1' }));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng b']));
    expect(screen.getByText(/Phòng xếp từ gần đến xa/)).toBeInTheDocument();

    mocks.searchRooms.mockResolvedValueOnce(results('c'));
    await user.click(screen.getByRole('button', { name: 'pick-2' }));

    await waitFor(() => expect(markerNames()).toEqual(['Phòng c']));
    expect(mocks.searchRooms.mock.calls[2][0]).toMatchObject({ latitude: 21.05, longitude: 105.85 });
    expect(mocks.searchRooms.mock.calls[2][0]).not.toHaveProperty('radius');
    expect(mocks.mapUnmounts).toBe(0);
  });

  it('ignores stale responses and aborts superseded requests', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);

    const slow = deferred<ReturnType<typeof results>>();
    const fast = deferred<ReturnType<typeof results>>();
    mocks.searchRooms.mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    await user.click(screen.getByRole('button', { name: 'pick-1' }));
    await user.click(screen.getByRole('button', { name: 'pick-2' }));

    const slowSignal: AbortSignal = mocks.searchRooms.mock.calls[1][1];
    expect(slowSignal.aborted).toBe(true);

    await act(async () => fast.resolve(results('new')));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng new']));

    await act(async () => slow.resolve(results('old')));
    expect(markerNames()).toEqual(['Phòng new']);
    expect(cardTitles()).toEqual(['Phòng new']);
    expect(screen.getByTestId('origin-marker')).toHaveTextContent('21.05,105.85');
  });

  it('ignores a late failure from a superseded request', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);

    const slow = deferred<ReturnType<typeof results>>();
    mocks.searchRooms.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(results('new'));
    await user.click(screen.getByRole('button', { name: 'pick-1' }));
    await user.click(screen.getByRole('button', { name: 'pick-2' }));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng new']));

    await act(async () => slow.reject(new DOMException('Aborted', 'AbortError')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(markerNames()).toEqual(['Phòng new']);
  });

  it('keeps the map mounted on API errors, hides old results and retries the same search', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);

    mocks.searchRooms.mockRejectedValueOnce(new ApiError(500, 'Máy chủ đang bận'));
    await user.click(screen.getByRole('button', { name: 'pick-1' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Máy chủ đang bận');
    expect(screen.getByTestId('room-map')).toBeInTheDocument();
    expect(screen.getByTestId('origin-marker')).toHaveTextContent('21.01,105.81');
    expect(markerNames()).toEqual([]);
    expect(cardTitles()).toEqual([]);

    mocks.searchRooms.mockResolvedValueOnce(results('b'));
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng b']));
    expect(mocks.searchRooms.mock.calls[2][0]).toMatchObject({ latitude: 21.01, longitude: 105.81 });
    expect(mocks.mapMounts).toBe(1);
    expect(mocks.mapUnmounts).toBe(0);
  });

  it('uses a generic message for non-API failures', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    mocks.searchRooms.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.click(screen.getByRole('button', { name: 'pick-1' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tìm phòng. Vui lòng thử lại.');
    expect(screen.getByTestId('room-map')).toBeInTheDocument();
  });

  it('hides outdated availability after a manual filter change but keeps the map', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);

    await user.selectOptions(screen.getByLabelText(/Thời lượng/), '120');

    expect(screen.getByTestId('room-map')).toBeInTheDocument();
    expect(markerNames()).toEqual([]);
    expect(cardTitles()).toEqual([]);
    expect(screen.getByText(/Bộ lọc đã thay đổi/)).toBeInTheDocument();
    expect(screen.getByTestId('map-status')).toHaveTextContent('Kết quả cũ đã được ẩn');
    expect(mocks.searchRooms).toHaveBeenCalledTimes(1);
    expect(mocks.mapUnmounts).toBe(0);
  });

  it('opens a room from a map marker with the searched time range (booking rules unchanged)', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    await user.click(screen.getByRole('button', { name: 'Phòng a' }));
    expect(screen.getByTestId('room-route').textContent).toMatch(/^\/rooms\/a\?date=\d{4}-\d{2}-\d{2}&startTime=09:00&duration=60$/);
  });
});

describe('ExplorePage customer location', () => {
  beforeEach(installGeolocation);

  it('shows the customer location from geolocation and keeps it when the search location is picked on the map', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    await user.selectOptions(screen.getByRole('combobox', { name: /Địa điểm/ }), 'near');
    await succeed(21.0285, 105.8521);
    expect(screen.getByTestId('user-dot')).toHaveTextContent('21.0285,105.8521');
    expect(screen.getByTestId('origin-marker')).toHaveTextContent('21.0285,105.8521');

    mocks.searchRooms.mockResolvedValueOnce(results('b'));
    await user.click(screen.getByRole('button', { name: 'pick-1' }));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng b']));
    expect(mocks.searchRooms.mock.calls.at(-1)?.[0]).toMatchObject({ latitude: 21.01, longitude: 105.81 });
    expect(screen.getByTestId('origin-marker')).toHaveTextContent('21.01,105.81');
    expect(screen.getByTestId('user-dot')).toHaveTextContent('21.0285,105.8521');
  });

  it('"Vị trí của tôi" asks the browser for the location without searching or moving the search location', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    const searches = mocks.searchRooms.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeDisabled();
    await succeed(21.03, 105.85);
    expect(screen.getByTestId('user-dot')).toHaveTextContent('21.03,105.85');
    expect(screen.queryByTestId('origin-marker')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeEnabled();
    expect(mocks.searchRooms).toHaveBeenCalledTimes(searches);
  });

  it('explains a denied permission, keeps the page usable and still allows choosing a location on the map', async () => {
    const user = renderPage();
    await firstSearch(user, ['a']);
    await user.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await fail(1);
    expect(screen.getByText(/Bạn đã chặn quyền truy cập vị trí/)).toBeInTheDocument();
    expect(screen.queryByTestId('user-dot')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeEnabled();

    mocks.searchRooms.mockResolvedValueOnce(results('c'));
    await user.click(screen.getByRole('button', { name: 'pick-2' }));
    await waitFor(() => expect(markerNames()).toEqual(['Phòng c']));
    expect(screen.queryByText(/Bạn đã chặn quyền truy cập vị trí/)).not.toBeInTheDocument();
  });

  it('uses a general message for other geolocation errors such as a timeout', async () => {
    const user = renderPage();
    await user.selectOptions(screen.getByRole('combobox', { name: /Địa điểm/ }), 'near');
    await fail(3);
    expect(screen.getByText(/Không lấy được vị trí/)).toBeInTheDocument();
  });
});
