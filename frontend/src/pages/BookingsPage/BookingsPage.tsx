import useRequestState from '../../hooks/useRequestState';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import CancelBookingDialog from '../../components/CancelBookingDialog/CancelBookingDialog';
import { ApiError } from '../../api/client';
import { listMyBookings, type MyBooking, type BookingStatus } from '../../api/bookings';
import { getRoom } from '../../api/rooms';
import { DEMO_BOOKING_NOTICE } from '../../data/demo-notice';
import './BookingsPage.css';

const statuses: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy',
};
const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const pageSize = 10;

function BookingCard({ booking, roomName, onCancel }: { booking: MyBooking; roomName?: string; onCancel: (booking: MyBooking) => void }) {
  const start = new Date(booking.startAt);
  const end = new Date(booking.endAt);
  return <article className="booking-card" aria-label={`Booking ${roomName || 'phòng'} ngày ${date.format(start)}`}>
    <header className="booking-card-header">
      <div><p className="booking-card-label">KHÔNG GIAN CỦA BẠN</p><h2>{roomName || 'Phòng đã đặt'}</h2></div>
      <span className="booking-status" data-status={booking.status}>{statuses[booking.status] || booking.status}</span>
    </header>
    {!roomName && <p className="booking-id">Mã phòng: {booking.roomId}</p>}
    <div className="booking-card-facts">
      <p><Icon name="calendar" /><span><small>Ngày sử dụng</small><strong>{date.format(start)}</strong></span></p>
      <p><Icon name="clock" /><span><small>Giờ Việt Nam (UTC+7)</small><strong>{time.format(start)} – {time.format(end)}{date.format(start) !== date.format(end) ? ` (${date.format(end)})` : ''}</strong></span></p>
      <p><Icon name="users" /><span><small>Số người</small><strong>{booking.guests} người</strong></span></p>
    </div>
    <div className="booking-contact"><span>Liên hệ: {booking.contactName} · {booking.contactPhone}</span>{booking.note && <p>Ghi chú: {booking.note}</p>}</div>
    {booking.statusReason && <p className="booking-reason">Lý do: {booking.statusReason}</p>}
    <footer className="booking-card-footer">
      <div><small>Tổng tiền khi đặt</small><strong>{money.format(booking.totalAmount)} ₫</strong>
        {booking.status === 'CANCELLED' && <span>Phí hủy: {money.format(booking.cancellationFee)} ₫</span>}
      </div>
      <div className="booking-card-actions">
        {roomName && <Link to={`/rooms/${booking.roomId}`}>Xem phòng</Link>}
        {(booking.status === 'PENDING' || booking.status === 'CONFIRMED') && <button type="button" className="booking-cancel-button" onClick={() => onCancel(booking)}>Hủy đặt phòng</button>}
      </div>
    </footer>
  </article>;
}

export default function BookingsPage() {
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [sort, setSort] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const requestKey = JSON.stringify([status, sort, page, refresh]);
  const [bookings, setBookings] = useRequestState<MyBooking[]>(requestKey, []);
  const [roomNames, setRoomNames] = useRequestState<Record<string, string>>(requestKey, {});
  const [total, setTotal] = useRequestState(requestKey, 0);
  const [loading, setLoading] = useRequestState(requestKey, true);
  const [error, setError] = useRequestState(requestKey, '');
  const [authStatus, setAuthStatus] = useRequestState<number | null>(requestKey, null);
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const [sortBy, sortOrder] = sort.split(':') as ['createdAt' | 'startAt' | 'totalAmount', 'asc' | 'desc'];
    listMyBookings({ page, pageSize, status, sortBy, sortOrder }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.total > 0 && data.items.length === 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(data.total / pageSize))); return;
        }
        setBookings(data.items); setTotal(data.total);
        // Phòng ngừng hoạt động có thể trả 404; booking lịch sử vẫn phải hiển thị.
        const ids = [...new Set(data.items.map((booking) => booking.roomId))];
        void Promise.allSettled(ids.map(async (id) => [id, (await getRoom(id, controller.signal)).name] as const))
          .then((results) => {
            if (controller.signal.aborted) return;
            const names: Record<string, string> = {};
            for (const result of results) if (result.status === 'fulfilled') names[result.value[0]] = result.value[1];
            setRoomNames(names);
          });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) {
          setAuthStatus(401); setError('Bạn cần đăng nhập để xem lịch đặt của mình.');
        } else if (cause instanceof ApiError && cause.status === 403) {
          setAuthStatus(403); setError('Lịch đặt cá nhân dành cho tài khoản CUSTOMER. Vui lòng đăng nhập bằng tài khoản khách hàng.');
        } else setError('Không thể tải lịch đặt. Vui lòng thử lại.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [status, sort, page, refresh, setBookings, setTotal, setRoomNames, setError, setAuthStatus, setLoading]);

  return <AppLayout><main className="bookings-page">
    <header className="bookings-heading"><div><p className="bookings-eyebrow">NHỮNG CUỘC HẸN CỦA BẠN</p><h1>Lịch đặt của tôi</h1><p>Theo dõi thời gian, chi phí và trạng thái đặt phòng.</p><p className="bookings-demo" role="note">{DEMO_BOOKING_NOTICE}</p></div><Link className="bookings-primary" to="/rooms">Khám phá phòng</Link></header>
    <section className="bookings-toolbar" aria-label="Lọc lịch đặt">
      <label>Trạng thái<select value={status} onChange={(event) => { setStatus(event.target.value as BookingStatus | ''); setPage(1); }}><option value="">Tất cả trạng thái</option>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Sắp xếp<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="createdAt:desc">Đặt gần đây nhất</option><option value="startAt:asc">Ngày sử dụng tăng dần</option><option value="startAt:desc">Ngày sử dụng giảm dần</option><option value="totalAmount:desc">Tổng tiền cao nhất</option></select></label>
      <button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Làm mới</button>
    </section>
    {notice && <p className="bookings-notice" role="status">{notice}</p>}
    <p className="bookings-count" aria-live="polite">{loading ? 'Đang tải lịch đặt…' : error ? '' : `${total} booking${status ? ` · ${statuses[status]}` : ''}`}</p>
    {loading && <div className="bookings-state" role="status">Đang lấy dữ liệu từ hệ thống…</div>}
    {!loading && error && <div className="bookings-state" role="alert"><Icon name="calendar" size={32} /><h2>{authStatus ? 'Đăng nhập để tiếp tục' : 'Chưa tải được lịch đặt'}</h2><p>{error}</p>{authStatus ? <Link className="bookings-primary" to="/login">Đăng nhập</Link> : <button type="button" onClick={() => setRefresh((value) => value + 1)}>Thử lại</button>}</div>}
    {!loading && !error && bookings.length === 0 && <div className="bookings-state"><Icon name="calendar" size={32} /><h2>{status ? 'Chưa có booking với trạng thái này' : 'Bạn chưa có lịch đặt nào'}</h2><p>{status ? 'Chọn trạng thái khác để xem thêm lịch đặt.' : 'Chọn một không gian phù hợp cho cuộc hẹn tiếp theo.'}</p><Link className="bookings-primary" to="/rooms">Khám phá phòng</Link></div>}
    {!loading && !error && <div className="bookings-list">{bookings.map((booking) => <BookingCard key={booking.id} booking={booking} roomName={roomNames[booking.roomId]} onCancel={setCancelling} />)}</div>}
    {!loading && !error && total > pageSize && <nav className="bookings-pagination" aria-label="Phân trang lịch đặt"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.ceil(total / pageSize)}</span><button type="button" disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    <p className="bookings-policy">Thời gian hiển thị theo giờ Việt Nam. <Link to="/cancellation-policy">Xem chính sách hủy phòng</Link></p>
    {cancelling && <CancelBookingDialog key={cancelling.id} booking={cancelling} roomName={roomNames[cancelling.roomId]}
      onClose={() => setCancelling(null)}
      onRefresh={() => setRefresh((value) => value + 1)}
      onAccessError={(code) => { setCancelling(null); setBookings([]); setRoomNames({}); setAuthStatus(code); setError(code === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Tài khoản không có quyền thực hiện thao tác này.'); }}
      onCancelled={(result) => { setCancelling(null); setNotice(`Đã hủy đặt phòng. Phí hủy được ghi nhận: ${money.format(result.cancellationFee)} ₫.`); setRefresh((value) => value + 1); }} />}
  </main></AppLayout>;
}
