import useRequestState from '../../hooks/useRequestState';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon, type IconName } from '../../components/Sidebar/Sidebar';
import { ApiError } from '../../api/client';
import { getCurrentUser, isStaff, type CurrentUser } from '../../api/auth';
import { getRoom } from '../../api/rooms';
import { listStaffBookings, updateStaffBooking, staffErrorMessage } from '../../api/staff';
import type { BookingStatus, MyBooking } from '../../api/bookings';
import './StaffDashboardPage.css';

const labels: Record<BookingStatus, string> = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy' };
const money = new Intl.NumberFormat('vi-VN');
const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const metrics: { label: string; status: BookingStatus | ''; icon: IconName; hint: string }[] = [
  { label: 'Tổng booking', status: '', icon: 'calendar', hint: 'Tất cả lịch đặt' },
  { label: 'Chờ xác nhận', status: 'PENDING', icon: 'clock', hint: 'Cần được xử lý' },
  { label: 'Đã xác nhận', status: 'CONFIRMED', icon: 'shield', hint: 'Lịch đặt đã duyệt' },
  { label: 'Đã hủy', status: 'CANCELLED', icon: 'calendar', hint: 'Lịch đặt đã hủy' },
];

export default function StaffDashboardPage({ view = 'overview' }: { view?: 'overview' | 'bookings' }) {
  const [authRetry, setAuthRetry] = useState(0);
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [sort, setSort] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [user, setUser] = useRequestState<CurrentUser | null>(authRetry, null);
  const [checking, setChecking] = useRequestState(authRetry, true);
  const [authError, setAuthError] = useRequestState(authRetry, '');
  const requestKey = JSON.stringify([user?.id, authRetry, page, status, sort, refresh]);
  const statsKey = JSON.stringify([user?.id, authRetry, view, refresh]);
  const [bookings, setBookings] = useRequestState<MyBooking[]>(requestKey, []);
  const [names, setNames] = useRequestState<Record<string, string>>(requestKey, {});
  const [counts, setCounts] = useRequestState<(number | null)[]>(statsKey, [null, null, null, null]);
  const [statsError, setStatsError] = useRequestState(statsKey, false);
  const [loading, setLoading] = useRequestState(requestKey, true);
  const [error, setError] = useRequestState(requestKey, '');
  const [notice, setNotice] = useState('');
  const [total, setTotal] = useRequestState(requestKey, 0);
  const [selected, setSelected] = useState<MyBooking | null>(null);
  const [action, setAction] = useState<'confirm' | 'reject' | 'detail'>('detail');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const pageSize = 10;

  useEffect(() => {
    const controller = new AbortController();
    getCurrentUser(controller.signal).then((actor) => {
      if (controller.signal.aborted) return;
      if (!isStaff(actor.role)) { setAuthError('Trang này chỉ dành cho STAFF và ADMIN.'); return; }
      setUser(actor);
    }).catch((cause) => {
      if (!controller.signal.aborted) setAuthError(cause instanceof ApiError && cause.status === 401 ? 'Bạn cần đăng nhập bằng tài khoản STAFF hoặc ADMIN.' : 'Không thể kiểm tra quyền truy cập. Vui lòng thử lại.');
    }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [authRetry, setAuthError, setChecking, setUser]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    const [sortBy, sortOrder] = sort.split(':') as ['createdAt' | 'startAt', 'asc' | 'desc'];
    listStaffBookings({ page, pageSize, status, sortBy, sortOrder }, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      if (data.total > 0 && data.items.length === 0 && page > 1) { setPage(Math.max(1, Math.ceil(data.total / pageSize))); return; }
      setBookings(data.items); setTotal(data.total);
      void Promise.allSettled([...new Set(data.items.map((booking) => booking.roomId))].map(async (id) => [id, (await getRoom(id, controller.signal)).name] as const)).then((results) => {
        if (controller.signal.aborted) return;
        const roomNames: Record<string, string> = {};
        for (const result of results) if (result.status === 'fulfilled') roomNames[result.value[0]] = result.value[1];
        setNames(roomNames);
      });
    }).catch((cause) => {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) { setUser(null); setAuthError(staffErrorMessage(cause)); }
      else setError('Không thể tải danh sách booking. Vui lòng thử lại.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user, page, status, sort, refresh, setBookings, setTotal, setNames, setError, setUser, setAuthError, setLoading]);

  useEffect(() => {
    if (!user || view !== 'overview') return;
    const controller = new AbortController();
    void Promise.allSettled(metrics.map((metric) => listStaffBookings({ page: 1, pageSize: 1, status: metric.status }, controller.signal))).then((results) => {
      if (controller.signal.aborted) return;
      setCounts(results.map((result) => result.status === 'fulfilled' ? result.value.total : null));
      setStatsError(results.some((result) => result.status === 'rejected'));
    });
    return () => controller.abort();
  }, [user, view, refresh, setCounts, setStatsError]);

  function openBooking(booking: MyBooking, nextAction: 'confirm' | 'reject' | 'detail') {
    setSelected(booking); setAction(nextAction); setReason(''); setActionError('');
  }
  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || action === 'detail' || inFlight.current) return;
    if (action === 'reject' && (!reason.trim() || reason.trim().length > 1000)) { setActionError('Vui lòng nhập lý do từ chối từ 1 đến 1.000 ký tự.'); return; }
    inFlight.current = true; setSaving(true); setActionError('');
    try {
      await updateStaffBooking(selected.id, action, reason);
      setNotice(action === 'confirm' ? 'Đã xác nhận booking.' : 'Đã từ chối booking.');
      setSelected(null); setRefresh((value) => value + 1);
    } catch (cause) {
      setActionError(staffErrorMessage(cause));
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) { setSelected(null); setUser(null); setAuthError(staffErrorMessage(cause)); }
      else setRefresh((value) => value + 1);
    } finally { inFlight.current = false; setSaving(false); }
  }

  if (checking || !user) return <AppLayout><main className="staff-access"><Icon name="shield" size={36} /><h1>{checking ? 'Đang kiểm tra quyền truy cập…' : 'Khu vực quản lý'}</h1><p role={checking ? 'status' : 'alert'}>{authError || 'Vui lòng chờ trong giây lát.'}</p>{!checking && <><Link className="staff-primary" to="/login">Đăng nhập</Link><button type="button" onClick={() => setAuthRetry((value) => value + 1)}>Thử lại</button><Link to="/rooms">Về khám phá phòng</Link></>}</main></AppLayout>;

  return <AppLayout><main className="staff-page">
    <header className="staff-heading"><div><p className="staff-eyebrow">ROOMLY · KHÔNG GIAN QUẢN LÝ</p><h1>{view === 'overview' ? 'Tổng quan' : 'Quản lý booking'}</h1><p>Xin chào {user.name}, cùng chuẩn bị cho những cuộc hẹn sắp tới.</p></div><div className="staff-today"><Icon name="calendar" /><span>{dateFormat.format(new Date())}<small>Giờ Việt Nam · {user.role}</small></span></div></header>
    {view === 'overview' && <><section className="staff-metrics" aria-label="Thống kê booking">{metrics.map((metric, index) => <button type="button" key={metric.label} className="staff-metric" data-kind={metric.status || 'ALL'} onClick={() => { setStatus(metric.status); setPage(1); }}><span className="staff-metric-top">{metric.label}<span><Icon name={metric.icon} size={19} /></span></span><strong>{counts[index] === null ? '—' : money.format(counts[index]!)}</strong><small>{metric.hint}</small></button>)}</section>{statsError && <p className="staff-warning" role="status">Một số thống kê chưa tải được. Bấm Làm mới để thử lại.</p>}</>}
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    <section className="staff-bookings" aria-labelledby="staff-bookings-title">
      <div className="staff-section-heading"><div><h2 id="staff-bookings-title">{status ? labels[status] : 'Danh sách booking'}</h2><p>{loading ? 'Đang tải dữ liệu…' : error ? 'Chưa tải được dữ liệu' : `${total} lịch đặt · Cập nhật từ hệ thống`}</p></div><button type="button" className="staff-secondary" disabled={loading} onClick={() => { setNotice(''); setRefresh((value) => value + 1); }}>Làm mới</button></div>
      <div className="staff-filters"><label htmlFor="staff-status">Trạng thái<select id="staff-status" value={status} onChange={(event) => { setStatus(event.target.value as BookingStatus | ''); setPage(1); }}><option value="">Tất cả trạng thái</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label htmlFor="staff-sort">Sắp xếp<select id="staff-sort" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="createdAt:desc">Đặt gần đây nhất</option><option value="startAt:asc">Ngày sử dụng tăng dần</option><option value="startAt:desc">Ngày sử dụng giảm dần</option></select></label></div>
      {loading ? <p className="staff-table-state" role="status">Đang tải booking…</p> : error ? <p className="staff-table-state" role="alert">{error}</p> : bookings.length === 0 ? <div className="staff-table-state"><Icon name="calendar" size={28} /><p>Chưa có booking với bộ lọc này.</p></div> : <div className="staff-table-scroll"><table><caption className="staff-sr-only">Danh sách booking cho nhân viên quản lý</caption><thead><tr><th>Khách hàng / phòng</th><th>Thời gian sử dụng</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.id}><td><strong>{booking.contactName}</strong><span>{names[booking.roomId] || `Phòng ${booking.roomId.slice(0, 8)}`}</span></td><td><strong>{dateFormat.format(new Date(booking.startAt))}</strong><span>{timeFormat.format(new Date(booking.startAt))} – {timeFormat.format(new Date(booking.endAt))}</span><small>{booking.guests} người</small></td><td className="staff-amount">{money.format(booking.totalAmount)} ₫</td><td><span className="staff-status" data-status={booking.status}>{labels[booking.status]}</span></td><td><div className="staff-row-actions"><button type="button" onClick={() => openBooking(booking, 'detail')}>Chi tiết</button>{booking.status === 'PENDING' && <><button type="button" className="staff-approve" onClick={() => openBooking(booking, 'confirm')}>Xác nhận</button><button type="button" className="staff-reject" onClick={() => openBooking(booking, 'reject')}>Từ chối</button></>}</div></td></tr>)}</tbody></table></div>}
      {!loading && !error && total > pageSize && <nav className="staff-pagination" aria-label="Phân trang booking"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.ceil(total / pageSize)}</span><button type="button" disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    </section>
    <div className="staff-footer-note"><Icon name="shield" size={17} /><p>Booking chờ xác nhận đã giữ phòng. Kiểm tra thông tin trước khi duyệt hoặc từ chối.</p><Link to="/cancellation-policy">Chính sách hủy</Link></div>
    {selected && <BookingDialog booking={selected} roomName={names[selected.roomId]} action={action} reason={reason} setReason={setReason} error={actionError} saving={saving} onSubmit={submitAction} onClose={() => { if (!saving) setSelected(null); }} />}
  </main></AppLayout>;
}

function BookingDialog({ booking, roomName, action, reason, setReason, error, saving, onSubmit, onClose }: { booking: MyBooking; roomName?: string; action: 'confirm' | 'reject' | 'detail'; reason: string; setReason: (value: string) => void; error: string; saving: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={dialog} className="staff-dialog" onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }} aria-labelledby="staff-dialog-title"><form onSubmit={onSubmit}><header><h2 id="staff-dialog-title">{action === 'detail' ? 'Chi tiết booking' : action === 'confirm' ? 'Xác nhận booking' : 'Từ chối booking'}</h2><button type="button" aria-label="Đóng chi tiết booking" disabled={saving} onClick={onClose}>×</button></header><dl><div><dt>Phòng</dt><dd>{roomName || booking.roomId}</dd></div><div><dt>Khách hàng</dt><dd>{booking.contactName} · {booking.contactPhone}</dd></div><div><dt>Thời gian (UTC+7)</dt><dd>{dateFormat.format(new Date(booking.startAt))} · {timeFormat.format(new Date(booking.startAt))} – {timeFormat.format(new Date(booking.endAt))}</dd></div><div><dt>Số người</dt><dd>{booking.guests}</dd></div><div><dt>Tổng tiền</dt><dd>{money.format(booking.totalAmount)} ₫</dd></div><div><dt>Trạng thái</dt><dd>{labels[booking.status]}</dd></div>{booking.note && <div><dt>Ghi chú</dt><dd>{booking.note}</dd></div>}{booking.statusReason && <div><dt>Lý do</dt><dd>{booking.statusReason}</dd></div>}{booking.status === 'CANCELLED' && <div><dt>Phí hủy</dt><dd>{money.format(booking.cancellationFee)} ₫</dd></div>}</dl>{action === 'reject' && <label className="staff-reason" htmlFor="staff-reason">Lý do từ chối<textarea id="staff-reason" value={reason} maxLength={1000} disabled={saving} onChange={(event) => setReason(event.target.value)} placeholder="Nhập lý do để khách hàng biết" /></label>}{action === 'confirm' && <p className="staff-dialog-help">Booking sẽ chuyển sang trạng thái Đã xác nhận.</p>}{error && <p className="staff-action-error" role="alert">{error}</p>}<footer><button className="staff-secondary" type="button" disabled={saving} onClick={onClose}>{action === 'detail' ? 'Đóng' : 'Quay lại'}</button>{action !== 'detail' && <button className={action === 'reject' ? 'staff-danger' : 'staff-primary'} type="submit" disabled={saving}>{saving ? 'Đang xử lý…' : action === 'confirm' ? 'Xác nhận booking' : 'Từ chối booking'}</button>}</footer></form></dialog>;
}
