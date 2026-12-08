import { Link, useNavigate } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { listRooms, searchRooms } from '../../api/rooms';
import type { BookingRoom } from '../../api/rooms';
import { ApiError } from '../../api/client';
import { todayVietnam } from '../../data/management-validation';
import { BOOKING_DURATION_OPTIONS, BOOKING_PRICE_TIERS, calculateBookingAmount } from '../../data/booking-pricing';
import type { RoomCardData } from '../../data/rooms';
import { DEMO_NOTICE } from '../../data/demo-notice';
import './ExplorePage.css';

const RoomMap = lazy(() => import('../../components/RoomMap/RoomMap'));
const TIME_OPTIONS = Array.from({ length: 96 }, (_, index) =>
  `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`);

function endTimeFor(startTime: string, durationMinutes: number) {
  const [hours, minutes] = startTime.split(':').map(Number);
  const endMinutes = hours * 60 + minutes + durationMinutes;
  if (!Number.isFinite(endMinutes) || endMinutes >= 24 * 60) return null;
  return `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
}

type Origin = { latitude: number; longitude: number };

const LOCATION_DENIED = 'Bạn đã chặn quyền truy cập vị trí. Hãy cho phép trong cài đặt trình duyệt, hoặc nhấp lên bản đồ để chọn vị trí tìm kiếm.';
const LOCATION_FAILED = 'Không lấy được vị trí. Chọn “Mọi địa điểm” để tìm theo giờ hoặc chọn điểm trên bản đồ.';
const LOCATION_UNSUPPORTED = 'Trình duyệt không hỗ trợ lấy vị trí. Bạn có thể chọn điểm trên bản đồ.';

/** One Browser Geolocation request; reports a friendly message on failure (denied, timeout, unavailable). */
function requestPosition(onPosition: (point: Origin) => void, onError: (message: string) => void) {
  if (!navigator.geolocation) { onError(LOCATION_UNSUPPORTED); return; }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => onPosition({ latitude: coords.latitude, longitude: coords.longitude }),
    (error) => onError(error?.code === 1 ? LOCATION_DENIED : LOCATION_FAILED),
    { timeout: 10_000, maximumAge: 60_000 },
  );
}

type SearchParams = {
  date: string; startTime: string; durationMinutes: number; capacity: string;
  locationMode: 'all' | 'near'; origin: Origin | null; radius: number;
};

function searchKeyFor(params: SearchParams) {
  return JSON.stringify([params.date, params.startTime, params.durationMinutes, params.capacity,
    params.locationMode, params.origin, params.radius]);
}

function RoomCard({ room, onView, selectedMinutes }: {
  room: RoomCardData;
  onView?: (id: string) => void;
  selectedMinutes?: number;
}) {
  return <article className="room-card">
    <div className="room-card-image"><img src={room.image} alt={`Không gian ${room.name}`} loading="lazy" /></div>
    <div className="room-card-body">
      <h3>{room.name}</h3>
      <p className="room-card-address"><Icon name="pin" size={15} />{room.address}</p>
      {'distanceKm' in room && typeof room.distanceKm === 'number' && <p className="room-card-distance">Cách vị trí tìm kiếm {room.distanceKm.toFixed(1)} km (đường chim bay)</p>}
      <p className="room-card-capacity"><Icon name="users" size={16} />Tối đa {room.capacity} người</p>
      <div className="room-card-amenities">{room.amenities.map(item => <span key={item}>{item}</span>)}</div>
      <div className="room-card-bottom">
        <p><span>{selectedMinutes ? 'Giá khung giờ ' : 'Từ '}</span><strong>{new Intl.NumberFormat('vi-VN').format(selectedMinutes ? calculateBookingAmount(selectedMinutes) : BOOKING_PRICE_TIERS[0].amount)} ₫</strong><span> / lượt</span></p>
        <button type="button" onClick={() => onView?.(room.id)} disabled={!onView}>Xem phòng</button>
      </div>
    </div>
  </article>;
}


export default function ExplorePage() {
  const navigate = useNavigate();
  const [date, setDate] = useState(() => new Date(Date.parse(`${todayVietnam()}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [locationMode, setLocationMode] = useState<'all' | 'near'>('all');
  const [radius, setRadius] = useState(3);
  // Search location: from geolocation or a map click. Changing it re-runs the search.
  const [origin, setOrigin] = useState<Origin | null>(null);
  // The customer's real position (blue dot). Only geolocation sets it; map clicks never move it.
  const [userLocation, setUserLocation] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [locationError, setLocationError] = useState('');
  // Key of the availability search currently in flight (null when idle).
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const searchSeq = useRef(0);
  const searchAbort = useRef<AbortController | null>(null);
  const [searched, setSearched] = useState<{ key: string; rooms: BookingRoom[]; error: string } | null>(null);
  const [q, setQ] = useState('');
  const [capacity, setCapacity] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const requestKey = JSON.stringify([q, capacity, page, retry]);
  const [result, setResult] = useState<{
    key: string;
    rooms: BookingRoom[];
    total: number;
    error: string;
  } | null>(null);
  const loading = result?.key !== requestKey;
  const rooms = !loading && result ? result.rooms : [];
  const total = !loading && result ? result.total : 0;
  const error = !loading && result ? result.error : '';
  const searchParams: SearchParams = { date, startTime, durationMinutes, capacity, locationMode, origin, radius };
  const searchKey = searchKeyFor(searchParams);
  const searching = pendingKey !== null;
  // Search mode starts with the first availability search and keeps the map mounted from then on.
  const inSearchMode = searched !== null || searching;
  const searchPending = pendingKey === searchKey;
  // Results are only "current" when they match every filter and no newer request for them is in flight.
  const searchCurrent = searched?.key === searchKey && !searchPending;
  const endTime = endTimeFor(startTime, durationMinutes);
  const selectedMinutes = durationMinutes;
  const displayRooms = inSearchMode ? (searchCurrent && searched ? searched.rooms.filter((room) => room.name.toLocaleLowerCase('vi').includes(q.trim().toLocaleLowerCase('vi'))) : []) : rooms;
  const displayError = inSearchMode ? (searchCurrent && searched ? searched.error : '') : error;
  const displayLoading = inSearchMode ? searchPending : loading;
  const mapStatus = searchPending
    ? (locationMode === 'near' && origin ? 'Đang tìm phòng trống quanh vị trí đã chọn…' : 'Đang tìm phòng trống…')
    : !searchCurrent ? 'Kết quả cũ đã được ẩn. Nhấn “Xem phòng trống” để cập nhật.'
      : displayError ? 'Không tải được phòng trống cho vị trí này.' : undefined;

  function findNearby() {
    setLocationMode('near');
    if (!navigator.geolocation) { setLocationError(LOCATION_UNSUPPORTED); return; }
    setLocating(true); setLocationError('');
    requestPosition(
      (point) => { setUserLocation(point); setOrigin(point); setLocating(false); },
      (message) => { setLocationError(message); setLocating(false); },
    );
  }

  // Map "Vị trí của tôi" button: shows and centres the blue dot without changing the search or calling the API.
  function locateUser() {
    if (!navigator.geolocation) { setLocationError(LOCATION_UNSUPPORTED); return; }
    setLocatingUser(true);
    requestPosition(
      (point) => { setUserLocation(point); setLocationError(''); setLocatingUser(false); },
      (message) => { setLocationError(message); setLocatingUser(false); },
    );
  }

  async function runSearch(params: SearchParams) {
    const key = searchKeyFor(params);
    // Any newer search (or validation failure) supersedes the one in flight.
    searchAbort.current?.abort();
    searchAbort.current = null;
    const seq = ++searchSeq.current;
    const end = endTimeFor(params.startTime, params.durationMinutes);
    const startAt = `${params.date}T${params.startTime}:00+07:00`;
    const endAt = `${params.date}T${end}:00+07:00`;
    if (!end || Date.parse(startAt) <= Date.now()) {
      setPendingKey(null);
      setSearched({ key, rooms: [], error: 'Chọn khung giờ ở tương lai và kết thúc trong cùng ngày.' });
      return;
    }
    if (params.locationMode === 'near' && !params.origin) {
      setPendingKey(null);
      setSearched({ key, rooms: [], error: 'Chưa có vị trí. Cho phép truy cập vị trí hoặc chọn “Mọi địa điểm”.' });
      return;
    }
    const controller = new AbortController();
    searchAbort.current = controller;
    setPendingKey(key);
    try {
      const response = await searchRooms({ startAt, endAt, minCapacity: params.capacity ? Number(params.capacity) : undefined,
        ...(params.locationMode === 'near' && params.origin ? { ...params.origin, radius: params.radius } : {}) }, controller.signal);
      if (seq !== searchSeq.current) return;
      setSearched({ key, rooms: response.items, error: '' });
    } catch (cause) {
      if (seq !== searchSeq.current) return;
      setSearched({ key, rooms: [], error: cause instanceof ApiError ? cause.message : 'Không thể tìm phòng. Vui lòng thử lại.' });
    } finally {
      if (seq === searchSeq.current) { setPendingKey(null); searchAbort.current = null; }
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(searchParams);
  }

  function chooseOriginOnMap(point: Origin) {
    setOrigin(point);
    setLocationMode('near');
    setLocationError('');
    void runSearch({ ...searchParams, locationMode: 'near', origin: point });
  }

  function retryLoad() {
    if (inSearchMode) void runSearch(searchParams);
    else setRetry((value) => value + 1);
  }

  useEffect(() => {
    const seq = searchSeq;
    const abort = searchAbort;
    return () => { seq.current += 1; abort.current?.abort(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      listRooms({ q, minCapacity: capacity, page }, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) {
            setResult({ key: requestKey, rooms: data.items, total: data.total, error: '' });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResult({ key: requestKey, rooms: [], total: 0, error: 'Không thể tải danh sách phòng. Vui lòng thử lại.' });
          }
        });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, capacity, page, requestKey]);

  return <AppLayout><main className="explore-page">
    <header className="explore-heading">
      <div><p className="explore-eyebrow">PHÒNG TRỐNG THEO LỊCH</p><h1>Tìm phòng theo giờ</h1>
        <p className="explore-subtitle">Chọn thời gian và địa điểm để xem phòng có thể đặt ngay.</p>
        <p className="explore-demo" role="note">{DEMO_NOTICE}</p></div>
      <Link className="explore-bookings-link" to="/bookings"><Icon name="calendar" size={16} />Lịch đặt của tôi</Link>
    </header>
    <form className="discovery-form" onSubmit={submitSearch} aria-label="Tìm phòng còn trống">
      <div className="discovery-primary-fields">
        <label className="discovery-field"><span><Icon name="calendar" size={16} />Ngày họp</span><input type="date" value={date} min={todayVietnam()} onChange={(event) => setDate(event.target.value)} required /></label>
        <label className="discovery-field"><span><Icon name="pin" size={16} />Địa điểm</span><select value={locationMode} onChange={(event) => { if (event.target.value === 'near') findNearby(); else { setLocationMode('all'); setOrigin(null); setLocationError(''); } }}><option value="all">Mọi địa điểm</option><option value="near">Gần vị trí của tôi</option></select></label>
        <label className="discovery-field"><span><Icon name="clock" size={16} />Bắt đầu lúc</span><select value={startTime} onChange={(event) => setStartTime(event.target.value)}>{TIME_OPTIONS.map((time) => <option key={time} value={time}>{time}</option>)}</select></label>
        <label className="discovery-field"><span><Icon name="clock" size={16} />Thời lượng</span><select value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))}>{BOOKING_DURATION_OPTIONS.map((option) => <option key={option.minutes} value={option.minutes}>{option.label}</option>)}</select></label>
      </div>
      <div className="discovery-secondary-fields">
        <label className="discovery-field"><span>Tên phòng</span><div className="discovery-search-input"><Icon name="search" size={17} /><input type="search" placeholder="Ví dụ: Bamboo Room" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} /></div></label>
        <label className="discovery-field"><span><Icon name="sliders" size={16} />Sức chứa tối thiểu</span><select value={capacity} onChange={(event) => { setCapacity(event.target.value); setPage(1); }}><option value="">Mọi sức chứa</option><option value="4">Từ 4 người</option><option value="8">Từ 8 người</option><option value="12">Từ 12 người</option></select></label>
      </div>
      <div className="discovery-actions">
        <div className="discovery-summary"><strong>{endTime ? `${startTime} – ${endTime}` : 'Khung giờ không hợp lệ'}</strong><span>Giờ Việt Nam · Kết quả cập nhật theo lịch đặt hiện tại</span></div>
        {locationMode === 'near' && <div className="discovery-radius"><label htmlFor="discovery-radius">Bán kính</label><select id="discovery-radius" value={radius} onChange={(event) => setRadius(Number(event.target.value))}><option value="1">1 km</option><option value="3">3 km</option><option value="5">5 km</option></select><button type="button" onClick={findNearby} disabled={locating}>{locating ? 'Đang lấy vị trí…' : 'Lấy lại vị trí'}</button></div>}
        <button type="submit" className="discovery-submit" disabled={searching || locating}>{searching ? 'Đang tìm…' : 'Xem phòng trống'}</button>
      </div>
      {locationMode === 'near' && origin && <p className="discovery-status">Đã chọn vị trí tìm kiếm · <button type="button" onClick={() => { setOrigin(null); setLocationMode('all'); }}>Bỏ vị trí</button></p>}
      {locationError && <p className="discovery-status" role="status">{locationError}</p>}
    </form>
    <section aria-labelledby="featured-rooms-title">
      <div className="explore-section-heading"><div><h2 id="featured-rooms-title">{inSearchMode ? 'Kết quả tìm phòng' : 'Phòng họp nổi bật'}</h2><p>{displayLoading ? 'Đang tải phòng…' : `${inSearchMode ? displayRooms.length : total} không gian dành cho bạn`}</p></div><span className="explore-preview-label">Ảnh minh họa khi chưa có ảnh phòng</span></div>
      {inSearchMode && !searchCurrent && !searchPending && <p role="status">Bộ lọc đã thay đổi. Nhấn “Xem phòng trống” để cập nhật kết quả.</p>}
      {displayError && <div className="explore-feedback" role="alert">{displayError} <button type="button" onClick={retryLoad} disabled={searching}>Thử lại</button></div>}
      {displayLoading && <p role="status">Đang tải danh sách phòng…</p>}
      {(!inSearchMode || searchCurrent) && !displayLoading && !displayError && displayRooms.length === 0 && <p role="status">Chưa có phòng phù hợp. Hãy đổi khung giờ, sức chứa hoặc bán kính.</p>}
      {inSearchMode && <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}><RoomMap rooms={displayRooms} origin={origin} loading={searchPending} status={mapStatus}
        userLocation={userLocation} locating={locatingUser} onLocateUser={locateUser}
        onChooseOrigin={chooseOriginOnMap}
        onSelectRoom={(id) => navigate(`/rooms/${id}?date=${date}&startTime=${startTime}&duration=${selectedMinutes}`)} /></Suspense>}
      <div className="explore-grid">{displayRooms.map(room => (
  <RoomCard
    key={room.id}
    room={room}
    selectedMinutes={searchCurrent && !displayError ? selectedMinutes : undefined}
    onView={(id) => navigate(searchCurrent ? `/rooms/${id}?date=${date}&startTime=${startTime}&duration=${selectedMinutes}` : `/rooms/${id}`)}
  />
))}</div>
      {!inSearchMode && !loading && !error && total > 12 && <nav className="explore-pagination" aria-label="Phân trang phòng">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
        <span>Trang {page} / {Math.ceil(total / 12)}</span>
        <button type="button" disabled={page * 12 >= total} onClick={() => setPage(page + 1)}>Trang sau</button>
      </nav>}
    </section>
  </main></AppLayout>;
}
