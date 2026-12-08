import useRequestState from '../../hooks/useRequestState';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import { directionsTarget, getRoom, getRoomAvailability, type BookingRoom } from '../../api/rooms';
import RoomAvailability from '../../components/RoomAvailability/RoomAvailability';
import useRoomAvailability from '../../hooks/useRoomAvailability';
import { availabilityProblem } from '../../data/room-availability';
import { todayVietnam } from '../../data/management-validation';
import { googleMapsDirectionsUrl } from '../../data/map-directions';
import { DEMO_VENUE_NOTICE } from '../../data/demo-notice';
import { ApiError } from '../../api/client';
import { createBooking, bookingErrorMessage, type BookingResult } from '../../api/bookings';
import { validateBooking } from '../../data/booking-validation';
import { BOOKING_PRICE_TIERS, BOOKING_DURATION_OPTIONS, calculateBookingAmount } from '../../data/booking-pricing';
import './RoomDetailPage.css';

function RoomGallery({ images, illustrative }: { images: string[]; illustrative: boolean }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function moveImage(direction: number) {
    setActiveIndex((index) => (index + direction + images.length) % images.length);
  }

  return (
    <section
      className="room-gallery"
      aria-label="Bộ ảnh không gian"
      aria-roledescription="carousel"
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          moveImage(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div
        className="room-detail-image room-gallery-main"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          const deltaX = touch.clientX - start.x;
          const deltaY = touch.clientY - start.y;
          if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
            moveImage(deltaX < 0 ? 1 : -1);
          }
        }}
        onTouchCancel={() => { touchStart.current = null; }}
      >
        <img src={images[activeIndex]} alt={`${illustrative ? 'Ảnh minh họa' : 'Ảnh phòng'} ${activeIndex + 1}`} draggable={false} />
        <button className="room-gallery-arrow room-gallery-previous" type="button" onClick={() => moveImage(-1)} aria-label="Ảnh trước">
          <Icon name="chevron" size={22} />
        </button>
        <button className="room-gallery-arrow room-gallery-next" type="button" onClick={() => moveImage(1)} aria-label="Ảnh tiếp theo">
          <Icon name="chevron" size={22} />
        </button>
        {illustrative && <span className="room-gallery-demo">Ảnh minh họa</span>}
        <span className="room-gallery-count" aria-live="polite" aria-atomic="true">{activeIndex + 1} / {images.length}</span>
      </div>
      <div className="room-gallery-thumbnails" aria-label="Chọn ảnh">
        {images.map((image, index) => (
          <button
            key={image}
            type="button"
            className="room-gallery-thumbnail"
            aria-label={`Xem ảnh ${index + 1}`}
            aria-pressed={index === activeIndex}
            onClick={() => setActiveIndex(index)}
          >
            <img src={image} alt="" loading="lazy" draggable={false} />
          </button>
        ))}
      </div>
    </section>
  );
}

export default function RoomDetailPage() {
  const { roomId } = useParams();
  const [retry, setRetry] = useState(0);
  const requestKey = JSON.stringify([roomId, retry]);
  const validRoomId = Boolean(roomId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId));
  const [room, setRoom] = useRequestState<BookingRoom | null>(requestKey, null);
  const [loading, setLoading] = useRequestState(requestKey, true);
  const [error, setError] = useRequestState(requestKey, '');
  useEffect(() => {
    const controller = new AbortController();
    if (!roomId || !validRoomId) return () => controller.abort();
    getRoom(roomId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setRoom(data); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof ApiError && cause.status === 404 ? 'Phòng không tồn tại hoặc đã ngừng hoạt động.' : 'Không thể tải thông tin phòng. Vui lòng thử lại.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [roomId, retry, validRoomId, setRoom, setError, setLoading]);
  if (!validRoomId) return <AppLayout><main className="room-detail-not-found"><h1>Đường dẫn phòng không hợp lệ</h1><p>Hãy chọn phòng từ danh sách.</p><Link to="/rooms">Về danh sách phòng</Link></main></AppLayout>;
  if (loading || !room) return <AppLayout><main className="room-detail-not-found">
    <h1>{loading ? 'Đang tải phòng…' : 'Không thể hiển thị phòng'}</h1>
    <p role={loading ? 'status' : 'alert'}>{error || 'Vui lòng chờ trong giây lát.'}</p>
    {!loading && <button type="button" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>}
    <p><Link to="/rooms">Về danh sách phòng</Link></p>
  </main></AppLayout>;
  return <RoomBookingPage key={room.id} room={room} />;
}

function RoomBookingPage({ room }: { room: BookingRoom }) {
  const [searchParams] = useSearchParams();
  const suggestedDate = searchParams.get('date');
  const suggestedTime = searchParams.get('startTime');
  const suggestedDuration = Number(searchParams.get('duration'));
  const [bookingDate, setBookingDate] = useState(() => suggestedDate && /^\d{4}-\d{2}-\d{2}$/.test(suggestedDate) ? suggestedDate : todayVietnam());
  const [startTime, setStartTime] = useState(() => suggestedTime && /^([01]\d|2[0-3]):(00|15|30|45)$/.test(suggestedTime) ? suggestedTime : '');
  const [durationMinutes, setDurationMinutes] = useState(() => BOOKING_DURATION_OPTIONS.some((option) => option.minutes === suggestedDuration) ? suggestedDuration : 60);
  const [guests, setGuests] = useState('1');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const inFlight = useRef(false);
  const [availabilityVersion, setAvailabilityVersion] = useState(0);
  const availability = useRoomAvailability(room.id, bookingDate, availabilityVersion);
  const selectedProblem = startTime && availability.data ? availabilityProblem(availability.data, bookingDate, startTime, durationMinutes) : null;
  const effectiveRoom = availability.data ? { ...room, openTime: availability.data.openTime.slice(0, 5), closeTime: availability.data.closeTime.slice(0, 5) } : room;
  function changeDate(value: string) { setBookingDate(value); setStartTime(''); setError(''); }
  function selectTime(value: string) { setStartTime(value); setError(''); }

  async function handleBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || booking) return;
    setError(''); setNeedsLogin(false);
    const draft = { date: bookingDate, time: startTime, durationMinutes, guests, contactName, contactPhone, note };
    const validationError = validateBooking(draft, effectiveRoom);
    if (validationError) { setError(validationError); return; }
    if (availability.status !== 'ready') { setError('Vui lòng tải lịch phòng trước khi đặt.'); return; }
    inFlight.current = true; setSubmitting(true);
    let bookingSent = false;
    try {
      const latest = await getRoomAvailability(room.id, bookingDate);
      const currentProblem = validateBooking(draft, { ...room, openTime: latest.openTime.slice(0, 5), closeTime: latest.closeTime.slice(0, 5) }) || availabilityProblem(latest, bookingDate, startTime, durationMinutes);
      if (currentProblem) { setError(currentProblem); setAvailabilityVersion((value) => value + 1); return; }
      bookingSent = true;
      const result = await createBooking({
        roomId: room.id, startAt: `${bookingDate}T${startTime}:00+07:00`,
        durationMinutes, guests: Number(guests), contactName: contactName.trim(),
        contactPhone: contactPhone.trim(), ...(note.trim() ? { note: note.trim() } : {}),
      });
      setBooking(result);
      setAvailabilityVersion((value) => value + 1);
    } catch (cause) {
      setError(bookingSent ? bookingErrorMessage(cause) : 'Không thể kiểm tra lịch phòng mới nhất. Vui lòng làm mới lịch rồi thử lại.');
      setNeedsLogin(bookingSent && cause instanceof ApiError && cause.status === 401);
      setAvailabilityVersion((value) => value + 1);
    } finally { inFlight.current = false; setSubmitting(false); }
  }

  const directions = directionsTarget(room);
  const formattedPrice = new Intl.NumberFormat('vi-VN').format(BOOKING_PRICE_TIERS[0].amount);
  const totalAmount = calculateBookingAmount(durationMinutes);
  const formattedTotal = new Intl.NumberFormat('vi-VN').format(totalAmount);

  return (
    <AppLayout>
      <main className="room-detail-page">
        <nav className="room-detail-breadcrumb" aria-label="Đường dẫn trang">
          <Link to="/rooms">← Tất cả phòng họp</Link>
        </nav>

        <div className="room-detail-grid">
          <div className="room-detail-content">
            <RoomGallery key={room.id} images={room.images} illustrative={room.illustrativeImages} />
            <header className="room-detail-heading">
              <h1>{room.name}</h1>
              {room.providerName && <p className="room-detail-provider">{room.providerName}</p>}
              <p className="room-detail-address"><Icon name="pin" size={18} />{room.address}</p>
              {directions && <a className="room-detail-directions"
                href={googleMapsDirectionsUrl(directions)} target="_blank" rel="noopener noreferrer">
                Chỉ đường bằng Google Maps ↗
              </a>}
              <p className="room-detail-demo" role="note">{DEMO_VENUE_NOTICE}</p>
            </header>

            <div className="room-detail-facts">
              <span><Icon name="users" size={18} />Tối đa {room.capacity} người</span>
              <span><Icon name="clock" size={18} />{room.openTime} – {room.closeTime}</span>
            </div>



            <section className="room-detail-section">
              <h2>Về không gian này</h2>
              <p>{room.description}</p>
            </section>

            <section className="room-detail-section">
              <h2>Tiện ích</h2>
              {room.amenities.length === 0 && <p>Thông tin tiện ích đang được cập nhật.</p>}
              <div className="room-detail-amenities">
                {room.amenities.map((amenity) => <span key={amenity}>{amenity}</span>)}
              </div>
            </section>

          </div>

          <aside className="room-detail-booking" aria-labelledby="room-booking-title">
            <div className="room-detail-booking-header">
              <div><p>Giá đặt phòng (mô phỏng)</p><div className="room-detail-price"><strong>{formattedTotal} ₫</strong><span>/ lượt</span></div></div>
            </div>
            <details className="room-detail-pricing-details"><summary>Xem bảng giá mô phỏng · từ {formattedPrice} ₫</summary>
              <div className="room-detail-tiers" aria-label="Bảng giá theo thời lượng">
                {BOOKING_PRICE_TIERS.map((tier) => <div key={tier.maxMinutes} className="room-detail-tier" data-selected={totalAmount === tier.amount}><span>{tier.label}</span><strong>{new Intl.NumberFormat('vi-VN').format(tier.amount)} ₫</strong></div>)}
              </div>
            </details>
            <h2 id="room-booking-title" className="room-detail-visually-hidden">Đặt không gian này</h2>
            <form onSubmit={handleBooking} noValidate>
            <fieldset className="room-detail-form-fields" disabled={submitting || Boolean(booking)}>
            <div className="room-detail-fields">
              <RoomAvailability date={bookingDate} startTime={startTime} durationMinutes={durationMinutes}
              availability={availability} disabled={submitting || Boolean(booking)}
              onDateChange={changeDate} onSelectTime={selectTime}
              onRefresh={() => { setError(''); setAvailabilityVersion((value) => value + 1); }} />
              <div className="room-detail-field room-detail-field-full">
                <label htmlFor="booking-duration">Thời lượng</label>
                <select id="booking-duration" name="durationMinutes" value={durationMinutes}
                  onChange={(event) => setDurationMinutes(Number(event.target.value))}>
                  {BOOKING_DURATION_OPTIONS.map((option) => (
                    <option key={option.minutes} value={option.minutes}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="room-detail-field">
                <label htmlFor="booking-guests">Số người</label>
                <input id="booking-guests" name="guests" type="number" min={1} max={room.capacity} step={1}
                  value={guests} onChange={(event) => setGuests(event.target.value)} />
              </div>
              <div className="room-detail-field">
                <label htmlFor="booking-name">Tên người liên hệ</label>
                <input id="booking-name" name="contactName" type="text" autoComplete="name" maxLength={100}
                  value={contactName} onChange={(event) => setContactName(event.target.value)}
                  placeholder="Nguyễn Văn An" />
              </div>
              <div className="room-detail-field">
                <label htmlFor="booking-phone">Số điện thoại</label>
                <input id="booking-phone" name="contactPhone" type="tel" autoComplete="tel"
                  value={contactPhone} onChange={(event) => setContactPhone(event.target.value)}
                  placeholder="0901234567" />
              </div>
              <div className="room-detail-field room-detail-field-full">
                <label htmlFor="booking-note">Ghi chú (không bắt buộc)</label>
                <input id="booking-note" name="note" type="text" maxLength={1000}
                  value={note} onChange={(event) => setNote(event.target.value)}
                  placeholder="Ví dụ: Cần máy chiếu" />
              </div>
            </div>

            <div className="room-detail-total" aria-live="polite" aria-atomic="true">
              <span>{startTime ? `${startTime} – ${String(Math.floor((Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3)) + durationMinutes) / 60)).padStart(2, '0')}:${String((Number(startTime.slice(3)) + durationMinutes) % 60).padStart(2, '0')}` : 'Chưa chọn giờ'}<small>{durationMinutes} phút · UTC+7</small></span>
              <strong>{formattedTotal} ₫</strong>
            </div>
            </fieldset>
            {!booking && selectedProblem && <p className="room-detail-error" role="status">{selectedProblem}</p>}
            {error && error !== selectedProblem && <p className="room-detail-error" role="alert">{error} {needsLogin && <Link to="/login">Đăng nhập</Link>}</p>}
            <button className="room-detail-book-button" type="submit" disabled={submitting || Boolean(booking) || availability.status !== 'ready' || Boolean(selectedProblem)}>{submitting ? 'Đang gửi…' : booking ? 'Đã đặt phòng' : 'Đặt phòng'}</button>
            </form>
            {booking && <div className="room-detail-success" role="status">
              <strong>Đặt phòng thành công · {booking.status === 'PENDING' ? 'Chờ xác nhận' : booking.status}</strong>
              <p>Tổng tiền: {new Intl.NumberFormat('vi-VN').format(booking.totalAmount)} ₫</p>
              <p>Giá trên là kết quả do hệ thống xác nhận.</p>
              <p><Link to="/bookings">Xem lịch đặt của tôi</Link></p>
              <button type="button" onClick={() => { setBooking(null); setBookingDate(''); setStartTime(''); }}>Đặt lịch khác</button>
            </div>}
            <p className="room-detail-cancel-summary">Đặt phòng đã xác nhận: hủy khi còn dưới 24 giờ trước giờ thuê chịu phí 50%.</p>
            <Link className="room-detail-policy-link" to="/cancellation-policy"><Icon name="shield" size={15} />Xem chính sách hủy phòng</Link>
          </aside>
        </div>
      </main>
    </AppLayout>
  );
}
