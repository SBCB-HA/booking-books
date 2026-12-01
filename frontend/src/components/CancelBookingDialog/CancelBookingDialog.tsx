import useRequestState from '../../hooks/useRequestState';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import ManagementDialog from '../ManagementDialog/ManagementDialog';
import { ApiError } from '../../api/client';
import { getCancellationPreview, cancelMyBooking, cancellationErrorMessage, type CancellationPreview, type MyBooking } from '../../api/bookings';
import './CancelBookingDialog.css';
const money = new Intl.NumberFormat('vi-VN');
const dateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export default function CancelBookingDialog({ booking, roomName, onClose, onCancelled, onAccessError, onRefresh }: {
  booking: MyBooking; roomName?: string; onClose: () => void; onCancelled: (booking: MyBooking) => void;
  onAccessError: (status: number) => void; onRefresh: () => void;
}) {
  const [retry, setRetry] = useState(0);
  const requestKey = JSON.stringify([booking.id, retry]);
  const [preview, setPreview] = useRequestState<CancellationPreview | null>(requestKey, null);
  const [loading, setLoading] = useRequestState(requestKey, true), [saving, setSaving] = useState(false);
  const [reason, setReason] = useState(''), [error, setError] = useRequestState(requestKey, ''), [notice, setNotice] = useRequestState(requestKey, '');
  const inFlight = useRef(false);
  // Các callback của cha có thể đổi khi danh sách được tải lại; chỉ tải quote theo booking/retry.
  const accessError = useRef(onAccessError);
  useEffect(() => { accessError.current = onAccessError; }, [onAccessError]);
  useEffect(() => {
    const controller = new AbortController();
    getCancellationPreview(booking.id, controller.signal).then((quote) => { if (!controller.signal.aborted) setPreview(quote); })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && [401, 403].includes(cause.status)) accessError.current(cause.status);
        else setError(cancellationErrorMessage(cause));
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [booking.id, retry, setError, setLoading, setPreview]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !preview?.canCancel || loading) return;
    if (reason.trim().length > 1000) { setError('Lý do không được vượt quá 1.000 ký tự.'); return; }
    inFlight.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const latest = await getCancellationPreview(booking.id);
      setPreview(latest);
      if (!latest.canCancel) { setNotice('Booking hiện không thể hủy. Trạng thái hoặc thời gian sử dụng có thể đã thay đổi.'); onRefresh(); return; }
      if (latest.cancellationFee !== preview.cancellationFee || latest.totalAmount !== preview.totalAmount) {
        setNotice('Phí hủy đã thay đổi. Vui lòng xem số tiền mới bên dưới và xác nhận lại nếu bạn đồng ý.');
        return;
      }
      const result = await cancelMyBooking(booking.id, reason);
      onCancelled(result);
    } catch (cause) {
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) { onAccessError(cause.status); return; }
      setPreview(null); setError(cancellationErrorMessage(cause)); onRefresh();
    } finally { inFlight.current = false; setSaving(false); }
  }
  return <ManagementDialog className="cancel-booking-dialog" title="Hủy đặt phòng" busy={saving} onClose={onClose}>
    <div className="cancel-booking-summary"><strong>{roomName || 'Phòng đã đặt'}</strong><p>{dateTime.format(new Date(booking.startAt))} – {dateTime.format(new Date(booking.endAt))}</p><small>Giờ Việt Nam (UTC+7)</small></div>
    {loading && <p className="cancel-booking-loading" role="status">Đang kiểm tra điều kiện và phí hủy…</p>}
    {notice && <p className="cancel-booking-notice" role="status">{notice}</p>}
    {error && <div className="cancel-booking-error" role="alert"><p>{error}</p><button type="button" disabled={saving} onClick={() => setRetry((value) => value + 1)}>Kiểm tra lại</button></div>}
    {!loading && preview && <>
      {!preview.canCancel ? <p className="cancel-booking-notice">Booking hiện không thể hủy: có thể đã đến giờ sử dụng hoặc đã chuyển trạng thái. Bạn có thể đóng hộp thoại và làm mới danh sách.</p> : <div className="cancel-booking-fee" data-free={preview.cancellationFee === 0}>
        <div><span>Tổng tiền khi đặt</span><strong>{money.format(preview.totalAmount)} ₫</strong></div>
        <div><span>Phí hủy dự kiến</span><strong>{money.format(preview.cancellationFee)} ₫</strong></div>
        <p>{preview.cancellationFee === 0 ? 'Bạn được hủy miễn phí tại thời điểm kiểm tra.' : 'Booking đã xác nhận và còn dưới 24 giờ trước giờ sử dụng: phí hủy 50% tổng tiền.'}</p>
        <small>Kiểm tra lúc {dateTime.format(new Date(preview.calculatedAt))}. Phí cuối cùng được tính tại thời điểm xác nhận hủy.</small>
      </div>}
    </>}
    <form onSubmit={submit} noValidate>
      {preview?.canCancel && <div className="cancel-booking-reason"><label htmlFor="customer-cancel-reason">Lý do hủy (không bắt buộc)</label><textarea id="customer-cancel-reason" value={reason} maxLength={1000} disabled={saving} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="Ví dụ: Thay đổi kế hoạch" /></div>}
      <p className="cancel-booking-policy"><Link to="/cancellation-policy">Xem chính sách hủy phòng</Link></p>
      <footer><button type="button" className="staff-secondary" disabled={saving} onClick={onClose}>Giữ lịch đặt</button><button type="submit" className="staff-danger" disabled={loading || saving || !preview?.canCancel}>{saving ? 'Đang xử lý…' : 'Xác nhận hủy'}</button></footer>
    </form>
  </ManagementDialog>;
}
