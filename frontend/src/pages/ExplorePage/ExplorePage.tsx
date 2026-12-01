import { Link , useNavigate } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import { useEffect, useState } from 'react';
import { listRooms } from '../../api/rooms';
import type { BookingRoom } from '../../api/rooms';
import { BOOKING_PRICE_TIERS } from '../../data/booking-pricing';
import type { RoomCardData } from '../../data/rooms';
import './ExplorePage.css';


function RoomCard({ room, onView }: {
  room: RoomCardData;
  onView?: (id: string) => void;
}) {
  return <article className="room-card">
    <div className="room-card-image"><img src={room.image} alt={`Không gian ${room.name}`} loading="lazy" /></div>
    <div className="room-card-body">
      <h3>{room.name}</h3>
      <p className="room-card-address"><Icon name="pin" size={15} />{room.address}</p>
      <p className="room-card-capacity"><Icon name="users" size={16} />Tối đa {room.capacity} người</p>
      <div className="room-card-amenities">{room.amenities.map(item => <span key={item}>{item}</span>)}</div>
      <div className="room-card-bottom">
        <p><span>Từ </span><strong>{new Intl.NumberFormat('vi-VN').format(BOOKING_PRICE_TIERS[0].amount)} ₫</strong><span> / lượt</span></p>
        <button type="button" onClick={() => onView?.(room.id)} disabled={!onView}>Xem phòng</button>
      </div>
    </div>
  </article>;
}


export default function ExplorePage() {
  const navigate = useNavigate();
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
      <div><p className="explore-eyebrow">KHÔNG GIAN HỌP THEO GIỜ</p><h1>Tìm phòng họp phù hợp</h1>
        <p className="explore-subtitle">Chọn một không gian vừa vặn — cho những cuộc gặp thật hiệu quả.</p></div>
      <Link className="explore-bookings-link" to="/bookings"><Icon name="calendar" size={16} />Lịch đặt của tôi</Link>
    </header>
    <section className="explore-filters" aria-label="Tìm phòng họp">
      <div className="explore-search"><Icon name="search" size={19} /><input type="search" aria-label="Tìm tên phòng" placeholder="Tìm theo tên phòng" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} /></div>
      <div className="explore-capacity"><Icon name="sliders" size={17} /><select aria-label="Sức chứa tối thiểu" value={capacity} onChange={(event) => { setCapacity(event.target.value); setPage(1); }}><option value="">Mọi sức chứa</option><option value="4">Từ 4 người</option><option value="8">Từ 8 người</option><option value="12">Từ 12 người</option></select><Icon name="chevron" size={16} /></div>
    </section>
    <section aria-labelledby="featured-rooms-title">
      <div className="explore-section-heading"><div><h2 id="featured-rooms-title">Phòng họp nổi bật</h2><p>{loading ? 'Đang tải phòng…' : `${total} không gian dành cho bạn`}</p></div><span className="explore-preview-label">Ảnh minh họa khi chưa có ảnh phòng</span></div>
      {error && <div className="explore-feedback" role="alert">{error} <button type="button" onClick={() => setRetry((value) => value + 1)}>Thử lại</button></div>}
      {loading && <p role="status">Đang tải danh sách phòng…</p>}
      {!loading && !error && rooms.length === 0 && <p role="status">Chưa có phòng phù hợp. Bạn có thể đổi bộ lọc hoặc thêm phòng từ backend.</p>}
      <div className="explore-grid">{rooms.map(room => (
  <RoomCard
    key={room.id}
    room={room}
    onView={(id) => navigate(`/rooms/${id}`)}
  />
))}</div>
      {!loading && !error && total > 12 && <nav className="explore-pagination" aria-label="Phân trang phòng">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
        <span>Trang {page} / {Math.ceil(total / 12)}</span>
        <button type="button" disabled={page * 12 >= total} onClick={() => setPage(page + 1)}>Trang sau</button>
      </nav>}
    </section>
  </main></AppLayout>;
}
