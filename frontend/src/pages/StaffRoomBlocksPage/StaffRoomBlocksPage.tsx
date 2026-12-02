import useRequestState from '../../hooks/useRequestState';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import StaffOnly from '../../components/StaffOnly/StaffOnly';
import ManagementDialog from '../../components/ManagementDialog/ManagementDialog';
import { Icon } from '../../components/Sidebar/Sidebar';
import { ApiError } from '../../api/client';
import { getRoomsForBlocks, managementError, type ManagedRoom } from '../../api/room-management';
import { listRoomBlocks, createRoomBlock, removeRoomBlock, roomBlockError, type RoomBlock } from '../../api/room-blocks';
import { todayVietnam, validateBlockDraft, blockPayload, type BlockDraft } from '../../data/management-validation';
import './StaffRoomBlocksPage.css';
const dateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export default function StaffRoomBlocksPage() { return <StaffOnly><BlocksContent /></StaffOnly>; }
function BlocksContent() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const [params, setParams] = useSearchParams(); const roomId = params.get('roomId') || '';
  const [roomPage, setRoomPage] = useState(1), [roomRetry, setRoomRetry] = useState(0);
  const roomRequestKey = JSON.stringify([roomPage, roomRetry]);
  const [page, setPage] = useState(1), [refresh, setRefresh] = useState(0);
  const requestKey = JSON.stringify([roomId, page, refresh]);
  const [rooms, setRooms] = useState<ManagedRoom[]>([]), [roomTotal, setRoomTotal] = useState(0), [roomLoading, setRoomLoading] = useRequestState(roomRequestKey, true), [roomError, setRoomError] = useRequestState(roomRequestKey, '');
  const [blocks, setBlocks] = useRequestState<RoomBlock[]>(requestKey, []), [total, setTotal] = useRequestState(requestKey, 0), [loading, setLoading] = useRequestState(requestKey, true), [error, setError] = useRequestState(requestKey, ''), [notice, setNotice] = useState(''), [denied, setDenied] = useState('');
  const [creatingFor, setCreatingFor] = useState<string | null>(null), [removing, setRemoving] = useState<RoomBlock | null>(null), [deleting, setDeleting] = useState(false), [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    getRoomsForBlocks(roomPage, controller.signal).then((data) => { if (!controller.signal.aborted) { setRooms((old) => [...new Map([...(roomPage === 1 ? [] : old), ...data.items].map((room) => [room.id, room])).values()]); setRoomTotal(data.total); } })
      .catch(() => { if (!controller.signal.aborted) setRoomError('Không thể tải danh sách phòng.'); }).finally(() => { if (!controller.signal.aborted) setRoomLoading(false); });
    return () => controller.abort();
  }, [roomPage, roomRetry, setRoomError, setRoomLoading]);
  useEffect(() => {
    const controller = new AbortController();
    if (!roomId) return () => controller.abort();
    listRoomBlocks(roomId, page, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      if (data.total > 0 && !data.items.length && page > 1) { setPage(Math.max(1, Math.ceil(data.total / 10))); return; }
      setBlocks(data.items); setTotal(data.total);
    }).catch((cause) => { if (controller.signal.aborted) return; if (cause instanceof ApiError && [401, 403].includes(cause.status)) setDenied(managementError(cause)); else setError(managementError(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [roomId, page, refresh, setBlocks, setTotal, setError, setLoading]);
  function checkDenied(cause: unknown) { if (cause instanceof ApiError && [401, 403].includes(cause.status)) setDenied(managementError(cause)); }
  async function handleRemove() {
    if (!removing || deleting) return;
    setDeleting(true); setDeleteError('');
    try { await removeRoomBlock(removing); setRemoving(null); setNotice('Đã gỡ khoảng khóa. Các lịch khóa khác vẫn được giữ nguyên.'); setRefresh((value) => value + 1); }
    catch (cause) { checkDenied(cause); setDeleteError(managementError(cause)); }
    finally { setDeleting(false); }
  }
  if (denied) return <main className="staff-access"><h1>Không thể tiếp tục</h1><p role="alert">{denied}</p><Link to="/login" className="staff-primary">Đăng nhập lại</Link></main>;
  const selectedRoom = rooms.find((room) => room.id === roomId);
  const selectedName = selectedRoom?.name || 'Phòng đã chọn';
  const canCreate = selectedRoom?.isActive === true;
  return <main className="staff-page blocks-page"><header className="staff-heading"><div><p className="staff-eyebrow">ROOMLY · QUẢN LÝ LỊCH PHÒNG</p><h1>Khóa lịch phòng</h1><p>Chủ động dành thời gian cho bảo trì, vệ sinh hoặc tạm đóng cửa.</p></div><button type="button" className="staff-primary" disabled={!canCreate} onClick={() => setCreatingFor(roomId)}>Tạo khoảng khóa</button></header>
    <div className="blocks-warning"><Icon name="shield" size={21} /><div><strong>Không khóa đè lên booking đang giữ lịch</strong><p>Phải từ chối hoặc hủy booking chờ xác nhận/đã xác nhận giao giờ trước khi tạo khóa. Kiểm tra <Link to="/staff/bookings">danh sách booking</Link> trước khi khóa phòng. Hệ thống không tự hủy booking; các khoảng khóa có thể chồng nhau.</p></div></div>
    <section className="blocks-selector" aria-label="Chọn phòng quản lý"><div><label htmlFor="blocked-room">Phòng cần quản lý</label><select id="blocked-room" value={roomId} onChange={(event) => { setParams(event.target.value ? { roomId: event.target.value } : {}); setPage(1); setNotice(''); }}><option value="">Chọn phòng</option>{roomId && !rooms.some((room) => room.id === roomId) && <option value={roomId}>Phòng #{roomId}</option>}{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}{!room.isActive ? ' · Ngừng hoạt động' : ''}</option>)}</select>{roomLoading && <small role="status">Đang tải phòng…</small>}{roomError && <p role="alert">{roomError} <button type="button" onClick={() => setRoomRetry((value) => value + 1)}>Thử lại</button></p>}{!roomLoading && !roomError && !rooms.length && <small>Chưa có phòng. <Link to="/staff/rooms">Thêm phòng</Link></small>}{!roomLoading && rooms.length < roomTotal && <button type="button" className="staff-secondary" onClick={() => setRoomPage(roomPage + 1)}>Tải thêm phòng</button>}</div><button type="button" className="staff-secondary" disabled={!roomId || loading} onClick={() => setRefresh((value) => value + 1)}>Làm mới lịch khóa</button></section>
    {selectedRoom && !selectedRoom.isActive && <p className="staff-warning" role="status">Phòng đã ngừng hoạt động. Bạn vẫn có thể xem và gỡ lịch khóa cũ; không thể tạo khoảng khóa mới.</p>}
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    <section className="blocks-list-section" aria-labelledby="blocks-list-title"><header><div><h2 id="blocks-list-title">{roomId ? selectedName : 'Lịch khóa phòng'}</h2><p>{roomId ? `${total} khoảng khóa · Bao gồm lịch sử · Giờ Việt Nam (UTC+7)` : 'Chọn một phòng để xem các khoảng khóa.'}</p></div></header>
      {!roomId ? <div className="staff-table-state"><Icon name="calendar" size={30} /><p>Chưa chọn phòng.</p></div> : loading ? <p className="staff-table-state" role="status">Đang tải lịch khóa…</p> : error ? <p className="staff-table-state" role="alert">{error}</p> : !blocks.length ? <div className="staff-table-state"><Icon name="clock" size={30} /><p>Phòng chưa có khoảng khóa nào.</p></div> : <div className="blocks-list">{blocks.map((block) => { const state = Date.parse(block.endAt) <= now ? 'ended' : Date.parse(block.startAt) > now ? 'future' : 'active'; return <article className="block-card" key={block.id}><span className="block-card-icon"><Icon name="calendar" size={23} /></span><div className="block-card-info"><span className="block-status" data-state={state}>{state === 'ended' ? 'Đã kết thúc' : state === 'future' ? 'Sắp khóa' : 'Đang khóa'}</span><h3>{dateTime.format(new Date(block.startAt))} – {dateTime.format(new Date(block.endAt))}</h3><p>{block.reason || 'Không có lý do kèm theo.'}</p><small>Mã khóa: {block.id}</small></div><button type="button" className="block-remove" onClick={() => { setRemoving(block); setDeleteError(''); }}>Gỡ khoảng khóa</button></article>; })}</div>}
      {!loading && !error && total > 10 && <nav className="staff-pagination" aria-label="Phân trang lịch khóa"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.ceil(total / 10)}</span><button type="button" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    </section>
    {creatingFor && <BlockForm roomId={creatingFor} roomName={selectedName} onDenied={checkDenied} onClose={() => setCreatingFor(null)} onSaved={() => { setCreatingFor(null); setNotice('Đã tạo khoảng khóa phòng.'); setPage(1); setRefresh((value) => value + 1); }} />}
    {removing && <ManagementDialog title="Gỡ khoảng khóa phòng" busy={deleting} onClose={() => setRemoving(null)}><p className="management-dialog-copy">Gỡ khoảng khóa từ <strong>{dateTime.format(new Date(removing.startAt))}</strong> đến <strong>{dateTime.format(new Date(removing.endAt))}</strong>?</p><p className="management-small">Khoảng khóa này sẽ bị xóa khỏi lịch. Việc gỡ không thay đổi booking và các khoảng khóa khác.</p>{deleteError && <p className="staff-action-error" role="alert">{deleteError}</p>}<footer><button type="button" className="staff-secondary" disabled={deleting} onClick={() => setRemoving(null)}>Quay lại</button><button type="button" className="staff-danger" disabled={deleting} onClick={handleRemove}>{deleting ? 'Đang xử lý…' : 'Gỡ khoảng khóa'}</button></footer></ManagementDialog>}
  </main>;
}
function BlockForm({ roomId, roomName, onClose, onSaved, onDenied }: { roomId: string; roomName: string; onClose: () => void; onSaved: () => void; onDenied: (error: unknown) => void }) {
  const [draft, setDraft] = useState<BlockDraft>({ startDate: todayVietnam(), startTime: '09:00', endDate: todayVietnam(), endTime: '10:00', reason: '' });
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  function change(field: keyof BlockDraft, value: string) { setDraft((old) => ({ ...old, [field]: value })); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving) return;
    const validation = validateBlockDraft(draft); if (validation) { setError(validation); return; }
    setSaving(true); setError('');
    try { await createRoomBlock(roomId, blockPayload(draft)); onSaved(); }
    catch (cause) { onDenied(cause); setError(roomBlockError(cause)); }
    finally { setSaving(false); }
  }
  return <ManagementDialog title="Tạo khoảng khóa phòng" busy={saving} onClose={onClose}><p className="management-dialog-copy">Phòng: <strong>{roomName}</strong></p><form onSubmit={submit} noValidate><fieldset className="management-fields" disabled={saving}><div className="management-field-pair"><div className="management-field"><label htmlFor="block-start-date">Ngày bắt đầu khóa</label><input id="block-start-date" type="date" value={draft.startDate} onChange={(event) => change('startDate', event.target.value)} /></div><div className="management-field"><label htmlFor="block-start-time">Giờ bắt đầu khóa</label><input id="block-start-time" type="time" step={900} value={draft.startTime} onChange={(event) => change('startTime', event.target.value)} /></div></div><div className="management-field-pair"><div className="management-field"><label htmlFor="block-end-date">Ngày kết thúc khóa</label><input id="block-end-date" type="date" value={draft.endDate} onChange={(event) => change('endDate', event.target.value)} /></div><div className="management-field"><label htmlFor="block-end-time">Giờ kết thúc khóa</label><input id="block-end-time" type="time" step={900} value={draft.endTime} onChange={(event) => change('endTime', event.target.value)} /></div></div><div className="management-field"><label htmlFor="block-reason">Lý do khóa (hiển thị cho khách, không bắt buộc)</label><textarea id="block-reason" value={draft.reason} maxLength={1000} onChange={(event) => change('reason', event.target.value)} rows={3} placeholder="Ví dụ: Bảo trì máy lạnh" /></div><p className="management-small">Thời gian theo múi giờ Việt Nam (UTC+7), bước 15 phút. Cho phép khóa qua nhiều ngày, ngoài giờ mở cửa hoặc đã bắt đầu nhưng chưa kết thúc. Không được giao với booking đang chờ/đã xác nhận; giờ kết thúc phải nằm trong tương lai.</p></fieldset>{error && <p className="staff-action-error" role="alert">{error}</p>}<footer><button type="button" className="staff-secondary" disabled={saving} onClick={onClose}>Quay lại</button><button type="submit" className="staff-primary" disabled={saving}>{saving ? 'Đang tạo…' : 'Tạo khoảng khóa'}</button></footer></form></ManagementDialog>;
}
