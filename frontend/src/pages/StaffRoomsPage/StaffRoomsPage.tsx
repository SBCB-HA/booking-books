import useRequestState from '../../hooks/useRequestState';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import StaffOnly from '../../components/StaffOnly/StaffOnly';
import ManagementDialog from '../../components/ManagementDialog/ManagementDialog';
import { Icon } from '../../components/Sidebar/Sidebar';
import { ApiError } from '../../api/client';
import { getManagedRooms, getProviderOptions, createManagedRoom, updateManagedRoom, deactivateRoom, managementError, type ManagedRoom, type ProviderOption } from '../../api/room-management';
import { validateRoomDraft, type RoomDraft } from '../../data/management-validation';
import { previewRooms } from '../../data/rooms';
import './StaffRoomsPage.css';

export default function StaffRoomsPage() { return <StaffOnly><RoomsContent /></StaffOnly>; }
function RoomsContent() {
  const [page, setPage] = useState(1), [q, setQ] = useState(''), [refresh, setRefresh] = useState(0);
  const requestKey = JSON.stringify([page, q, refresh]);
  const [rooms, setRooms] = useRequestState<ManagedRoom[]>(requestKey, []), [total, setTotal] = useRequestState(requestKey, 0);
  const [loading, setLoading] = useRequestState(requestKey, true), [error, setError] = useRequestState(requestKey, ''), [notice, setNotice] = useState(''), [denied, setDenied] = useState('');
  const [editing, setEditing] = useState<{ room: ManagedRoom | null } | null>(null), [removing, setRemoving] = useState<ManagedRoom | null>(null), [deleting, setDeleting] = useState(false), [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getManagedRooms(page, q, controller.signal).then((data) => {
        if (controller.signal.aborted) return;
        if (data.total > 0 && !data.items.length && page > 1) { setPage(Math.max(1, Math.ceil(data.total / 10))); return; }
        setRooms(data.items); setTotal(data.total);
      }).catch((cause) => { if (!controller.signal.aborted) setError(managementError(cause)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, q, refresh, setError, setLoading, setRooms, setTotal]);
  function checkDenied(cause: unknown) { if (cause instanceof ApiError && [401, 403].includes(cause.status)) setDenied(managementError(cause)); }
  async function handleDeactivate() {
    if (!removing || deleting) return;
    setDeleting(true); setDeleteError('');
    try { await deactivateRoom(removing.id); setNotice(`Đã ngừng hoạt động phòng ${removing.name}.`); setRemoving(null); setRefresh((value) => value + 1); }
    catch (cause) { checkDenied(cause); setDeleteError(managementError(cause)); }
    finally { setDeleting(false); }
  }
  if (denied) return <main className="staff-access"><h1>Không thể tiếp tục</h1><p role="alert">{denied}</p><Link to="/login" className="staff-primary">Đăng nhập lại</Link></main>;
  return <main className="staff-page staff-rooms-page"><header className="staff-heading"><div><p className="staff-eyebrow">ROOMLY · QUẢN LÝ KHÔNG GIAN</p><h1>Quản lý phòng</h1><p>Chuẩn bị không gian, cập nhật thông tin và quản lý lịch khóa.</p></div><button type="button" className="staff-primary" onClick={() => setEditing({ room: null })}>Thêm phòng</button></header>
    <div className="rooms-overview"><span><Icon name="building" size={22} /><strong>{loading ? '—' : total}</strong> phòng hoạt động</span><p>Chỉ hiển thị phòng thuộc nhà cung cấp đang hoạt động.</p></div>
    <div className="rooms-toolbar"><label htmlFor="managed-room-search"><Icon name="search" /><input id="managed-room-search" type="search" aria-label="Tìm tên phòng" placeholder="Tìm theo tên phòng" value={q} maxLength={150} onChange={(event) => { setQ(event.target.value); setPage(1); }} /></label><button type="button" className="staff-secondary" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Làm mới</button></div>
    {notice && <p className="staff-notice" role="status">{notice}</p>}{loading ? <p className="staff-table-state" role="status">Đang tải phòng…</p> : error ? <p className="staff-warning" role="alert">{error}</p> : !rooms.length ? <div className="staff-table-state"><Icon name="building" size={30} /><p>{q ? 'Không tìm thấy phòng phù hợp.' : 'Chưa có phòng hoạt động. Bấm Thêm phòng để bắt đầu.'}</p></div> : <div className="managed-rooms-grid">{rooms.map((room) => <article className="managed-room" key={room.id}><div className="managed-room-image"><img src={room.imageUrl || previewRooms[0].image} alt={room.imageUrl ? room.name : 'Ảnh minh họa phòng'} loading="lazy" />{!room.imageUrl && <span>Ảnh minh họa</span>}</div><div className="managed-room-body"><header><h2>{room.name}</h2><span className="managed-room-active">Hoạt động</span></header><p className="managed-room-id">Mã phòng: {room.id}</p><div className="managed-room-facts"><span><Icon name="users" />{room.capacity} người</span><span><Icon name="clock" />{room.openTime.slice(0, 5)} – {room.closeTime.slice(0, 5)}</span></div><p className="managed-room-description">{room.description || 'Chưa có mô tả.'}</p><div className="managed-room-links"><Link to={`/rooms/${room.id}`}>Xem phòng</Link><Link to={`/staff/room-blocks?roomId=${room.id}`}>Khóa lịch phòng</Link></div><footer><button type="button" className="staff-secondary" onClick={() => setEditing({ room })}>Sửa thông tin</button><button type="button" className="managed-room-stop" onClick={() => { setRemoving(room); setDeleteError(''); }}>Ngừng hoạt động</button></footer></div></article>)}</div>}
    {!loading && !error && total > 10 && <nav className="staff-pagination" aria-label="Phân trang phòng"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.ceil(total / 10)}</span><button type="button" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    <p className="rooms-price-note">Các phòng cùng áp dụng bảng giá: 30 phút–2 giờ 100.000đ · trên 2–4 giờ 250.000đ · trên 4–12 giờ 400.000đ.</p>
    {editing && <RoomForm room={editing.room} onClose={() => setEditing(null)} onDenied={checkDenied} onSaved={(room) => { setNotice(`Đã lưu phòng ${room.name}.`); setEditing(null); setRefresh((value) => value + 1); }} />}
    {removing && <ManagementDialog title="Ngừng hoạt động phòng" busy={deleting} onClose={() => setRemoving(null)}><p className="management-dialog-copy">Bạn muốn ngừng hoạt động <strong>{removing.name}</strong>? Phòng sẽ không còn hiển thị để khách đặt mới. Các booking đã có được giữ nguyên.</p>{deleteError && <p className="staff-action-error" role="alert">{deleteError}</p>}<footer><button type="button" className="staff-secondary" disabled={deleting} onClick={() => setRemoving(null)}>Quay lại</button><button type="button" className="staff-danger" disabled={deleting} onClick={handleDeactivate}>{deleting ? 'Đang xử lý…' : 'Ngừng hoạt động'}</button></footer></ManagementDialog>}
  </main>;
}
function RoomForm({ room, onClose, onSaved, onDenied }: { room: ManagedRoom | null; onClose: () => void; onSaved: (room: ManagedRoom) => void; onDenied: (error: unknown) => void }) {
  const [draft, setDraft] = useState<RoomDraft>({ name: room?.name || '', description: room?.description || '', capacity: String(room?.capacity || 8), openTime: room?.openTime.slice(0, 5) || '08:00', closeTime: room?.closeTime.slice(0, 5) || '22:00', imageUrl: room?.imageUrl || '', providerId: room?.providerId || '' });
  const [providerPage, setProviderPage] = useState(1), [providerRetry, setProviderRetry] = useState(0);
  const providerRequestKey = JSON.stringify([providerPage, providerRetry]);
  const [providers, setProviders] = useState<ProviderOption[]>([]), [providerTotal, setProviderTotal] = useState(0), [providerLoading, setProviderLoading] = useRequestState(providerRequestKey, true), [providerError, setProviderError] = useRequestState(providerRequestKey, '');
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (room) return;
    const controller = new AbortController();
    getProviderOptions(providerPage, controller.signal).then((data) => { if (!controller.signal.aborted) { setProviders((old) => [...new Map([...(providerPage === 1 ? [] : old), ...data.items].map((provider) => [provider.id, provider])).values()]); setProviderTotal(data.total); } })
      .catch(() => { if (!controller.signal.aborted) setProviderError('Không thể tải nhà cung cấp.'); }).finally(() => { if (!controller.signal.aborted) setProviderLoading(false); });
    return () => controller.abort();
  }, [room, providerPage, providerRetry, setProviderError, setProviderLoading]);
  function change(field: keyof RoomDraft, value: string) { setDraft((old) => ({ ...old, [field]: value })); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving) return;
    const validation = validateRoomDraft(draft, !room); if (validation) { setError(validation); return; }
    setSaving(true); setError('');
    const input = { name: draft.name.trim(), description: draft.description.trim() || null, capacity: Number(draft.capacity), openTime: draft.openTime, closeTime: draft.closeTime, imageUrl: draft.imageUrl.trim() || null };
    try { onSaved(room ? await updateManagedRoom(room.id, input) : await createManagedRoom(input, draft.providerId)); }
    catch (cause) { onDenied(cause); setError(managementError(cause)); }
    finally { setSaving(false); }
  }
  return <ManagementDialog title={room ? 'Sửa thông tin phòng' : 'Thêm phòng mới'} busy={saving} onClose={onClose}><form onSubmit={submit} noValidate><fieldset className="management-fields" disabled={saving}>
    {!room ? <div className="management-field"><label htmlFor="room-provider">Nhà cung cấp</label><select id="room-provider" value={draft.providerId} onChange={(event) => change('providerId', event.target.value)}><option value="">Chọn nhà cung cấp đang hoạt động</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select>{providerLoading && <small role="status">Đang tải…</small>}{!providerLoading && !providerError && !providers.length && <small>Chưa có nhà cung cấp hoạt động. Cần <Link to="/staff/providers">tạo nhà cung cấp</Link> trước khi thêm phòng.</small>}{providerError && <p role="alert">{providerError} <button type="button" onClick={() => setProviderRetry((value) => value + 1)}>Thử lại</button></p>}{providers.length < providerTotal && !providerLoading && <button type="button" onClick={() => setProviderPage(providerPage + 1)}>Tải thêm nhà cung cấp</button>}</div> : <p className="management-small">Nhà cung cấp: {room.providerId}. Không đổi nhà cung cấp của phòng đã tạo.</p>}
    <div className="management-field"><label htmlFor="room-name">Tên phòng</label><input id="room-name" value={draft.name} maxLength={150} onChange={(event) => change('name', event.target.value)} placeholder="Phòng Atlas" /></div>
    <div className="management-field"><label htmlFor="room-capacity">Sức chứa tối đa</label><input id="room-capacity" type="number" min={1} step={1} value={draft.capacity} onChange={(event) => change('capacity', event.target.value)} /></div>
    <div className="management-field-pair"><div className="management-field"><label htmlFor="room-open">Giờ mở cửa</label><input id="room-open" type="time" step={900} value={draft.openTime} onChange={(event) => change('openTime', event.target.value)} /></div><div className="management-field"><label htmlFor="room-close">Giờ đóng cửa</label><input id="room-close" type="time" step={900} value={draft.closeTime} onChange={(event) => change('closeTime', event.target.value)} /></div></div>
    <div className="management-field"><label htmlFor="room-image">Đường dẫn ảnh (không bắt buộc)</label><input id="room-image" type="url" value={draft.imageUrl} onChange={(event) => change('imageUrl', event.target.value)} placeholder="https://…" /><small>Để trống sẽ dùng ảnh minh họa.</small></div>
    <div className="management-field"><label htmlFor="room-description">Mô tả phòng</label><textarea id="room-description" value={draft.description} onChange={(event) => change('description', event.target.value)} rows={3} /></div><p className="management-small">Giờ Việt Nam (UTC+7), theo bước 15 phút. Phòng áp dụng bảng giá chung theo thời lượng.</p>
    </fieldset>{error && <p className="staff-action-error" role="alert">{error}</p>}<footer><button type="button" className="staff-secondary" disabled={saving} onClick={onClose}>Quay lại</button><button type="submit" className="staff-primary" disabled={saving || (!room && !providers.length)}>{saving ? 'Đang lưu…' : room ? 'Lưu thay đổi' : 'Tạo phòng'}</button></footer></form></ManagementDialog>;
}
