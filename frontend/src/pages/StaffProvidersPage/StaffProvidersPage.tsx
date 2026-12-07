import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import StaffOnly from '../../components/StaffOnly/StaffOnly';
import ManagementDialog from '../../components/ManagementDialog/ManagementDialog';
import { Icon } from '../../components/Sidebar/Sidebar';
import useRequestState from '../../hooks/useRequestState';
import { ApiError } from '../../api/client';
import { managementError } from '../../api/room-management';
import { listProviders, createProvider, updateProvider, deactivateProvider, type ManagedProvider, type ProviderInput } from '../../api/providers';
import './StaffProvidersPage.css';

export default function StaffProvidersPage() {
  return <StaffOnly><ProvidersContent /></StaffOnly>;
}

function ProvidersContent() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const key = JSON.stringify([page, query, refresh]);
  const [items, setItems] = useRequestState<ManagedProvider[]>(key, []);
  const [total, setTotal] = useRequestState(key, 0);
  const [loading, setLoading] = useRequestState(key, true);
  const [error, setError] = useRequestState(key, '');
  const [notice, setNotice] = useState('');
  const [denied, setDenied] = useState('');
  const [editing, setEditing] = useState<{ provider: ManagedProvider | null } | null>(null);
  const [removing, setRemoving] = useState<ManagedProvider | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      listProviders(page, query, controller.signal).then(data => {
        if (controller.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(data.total / 10));
        if (page > lastPage) { setPage(lastPage); return; }
        setItems(data.items);
        setTotal(data.total);
      }).catch(cause => {
        if (!controller.signal.aborted) setError(managementError(cause));
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, query, refresh, setItems, setTotal, setLoading, setError]);

  function checkDenied(cause: unknown) {
    if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
      setDenied(managementError(cause));
    }
  }

  async function remove() {
    if (!removing || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deactivateProvider(removing.id);
      setNotice(`Đã ngừng hoạt động nhà cung cấp ${removing.name}.`);
      setRemoving(null);
      setRefresh(value => value + 1);
    } catch (cause) {
      checkDenied(cause);
      setDeleteError(managementError(cause));
    } finally { setDeleting(false); }
  }

  if (denied) return <main className="staff-access"><h1>Không thể tiếp tục</h1><p role="alert">{denied}</p><Link to="/login">Đăng nhập lại</Link></main>;

  return <main className="staff-page providers-page">
    <header className="staff-heading">
      <div><p className="staff-eyebrow">ROOMLY · ĐỐI TÁC KHÔNG GIAN</p><h1>Nhà cung cấp</h1><p>Quản lý đơn vị cung cấp phòng họp và thông tin liên hệ.</p></div>
      <button className="staff-primary" type="button" onClick={() => setEditing({ provider: null })}>Thêm nhà cung cấp</button>
    </header>
    <div className="providers-toolbar">
      <label><Icon name="search" /><input aria-label="Tìm nhà cung cấp" placeholder="Tìm theo tên nhà cung cấp" type="search" maxLength={150} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></label>
      <button className="staff-secondary" type="button" disabled={loading} onClick={() => setRefresh(value => value + 1)}>Làm mới</button>
    </div>
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    {loading ? <p className="staff-table-state" role="status">Đang tải nhà cung cấp…</p>
      : error ? <p className="staff-warning" role="alert">{error}</p>
      : !items.length ? <p className="staff-table-state">{query ? 'Không tìm thấy nhà cung cấp phù hợp.' : 'Chưa có nhà cung cấp hoạt động. Thêm nhà cung cấp trước khi tạo phòng.'}</p>
      : <><p className="providers-count">{total} nhà cung cấp đang hoạt động</p><div className="providers-grid">{items.map(provider => <article className="provider-card" key={provider.id}>
        <header><span className="provider-symbol"><Icon name="building" size={23} /></span><h2>{provider.name}</h2></header>
        <dl><div><dt>Email</dt><dd>{provider.email}</dd></div><div><dt>Điện thoại</dt><dd>{provider.phone}</dd></div><div><dt>Địa chỉ</dt><dd>{provider.address}</dd></div><div><dt>Bản đồ</dt><dd>{provider.latitude != null && provider.longitude != null ? 'Đã có tọa độ' : 'Chưa có tọa độ'}</dd></div></dl>
        <p className="provider-description">{provider.description || 'Chưa có mô tả.'}</p>
        <footer><button type="button" className="staff-secondary" onClick={() => setEditing({ provider })}>Sửa thông tin</button><button type="button" className="provider-stop" onClick={() => { setRemoving(provider); setDeleteError(''); }}>Ngừng hoạt động</button></footer>
      </article>)}</div></>}
    {!loading && !error && total > 10 && <nav className="staff-pagination" aria-label="Phân trang nhà cung cấp"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.ceil(total / 10)}</span><button type="button" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    {editing && <ProviderForm provider={editing.provider} onClose={() => setEditing(null)} onDenied={checkDenied} onSaved={provider => { setNotice(`Đã lưu nhà cung cấp ${provider.name}.`); setEditing(null); setRefresh(value => value + 1); }} />}
    {removing && <ManagementDialog title="Ngừng hoạt động nhà cung cấp" busy={deleting} onClose={() => setRemoving(null)}>
      <p className="management-dialog-copy">Ngừng hoạt động <strong>{removing.name}</strong>? Các phòng thuộc đơn vị này sẽ không nhận booking mới. Booking đã có được giữ nguyên; booking chờ xác nhận sẽ không thể xác nhận khi nhà cung cấp ngừng hoạt động.</p>
      {deleteError && <p className="staff-action-error" role="alert">{deleteError}</p>}
      <footer><button type="button" className="staff-secondary" disabled={deleting} onClick={() => setRemoving(null)}>Quay lại</button><button type="button" className="staff-danger" disabled={deleting} onClick={remove}>{deleting ? 'Đang xử lý…' : 'Ngừng hoạt động'}</button></footer>
    </ManagementDialog>}
  </main>;
}

function ProviderForm({ provider, onClose, onSaved, onDenied }: { provider: ManagedProvider | null; onClose: () => void; onSaved: (provider: ManagedProvider) => void; onDenied: (cause: unknown) => void }) {
  const [draft, setDraft] = useState<ProviderInput>({ name: provider?.name || '', email: provider?.email || '', phone: provider?.phone || '', address: provider?.address || '', description: provider?.description || '' });
  const [latitude, setLatitude] = useState(provider?.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(provider?.longitude?.toString() ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  function change(field: keyof ProviderInput, value: string) { setDraft(old => ({ ...old, [field]: value })); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const input: ProviderInput = { name: draft.name.trim(), email: draft.email.trim().toLowerCase(), phone: draft.phone.trim(), address: draft.address.trim(), description: draft.description?.trim() || null };
    if (!input.name || !input.email || !input.phone || !input.address) { setError('Vui lòng điền đủ tên, email, số điện thoại và địa chỉ.'); return; }
    if (Boolean(latitude.trim()) !== Boolean(longitude.trim())) { setError('Nhập đủ cả vĩ độ và kinh độ, hoặc để trống cả hai.'); return; }
    input.latitude = latitude.trim() ? Number(latitude) : null;
    input.longitude = longitude.trim() ? Number(longitude) : null;
    if (input.latitude != null && (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90)
      || input.longitude != null && (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180)) {
      setError('Vĩ độ phải từ -90 đến 90, kinh độ từ -180 đến 180.'); return;
    }
    setSaving(true); setError('');
    try { onSaved(provider ? await updateProvider(provider.id, input) : await createProvider(input)); }
    catch (cause) { onDenied(cause); setError(managementError(cause)); }
    finally { setSaving(false); }
  }
  return <ManagementDialog title={provider ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp'} busy={saving} onClose={onClose}>
    <form onSubmit={submit}><fieldset className="management-fields" disabled={saving}>
      <div className="management-field"><label htmlFor="provider-name">Tên nhà cung cấp</label><input id="provider-name" required maxLength={150} value={draft.name} onChange={event => change('name', event.target.value)} placeholder="Riverfront Office" /></div>
      <div className="management-field"><label htmlFor="provider-email">Email liên hệ</label><input id="provider-email" required type="email" maxLength={254} value={draft.email} onChange={event => change('email', event.target.value)} placeholder="contact@example.com" /></div>
      <div className="management-field"><label htmlFor="provider-phone">Số điện thoại</label><input id="provider-phone" required type="tel" maxLength={20} value={draft.phone} onChange={event => change('phone', event.target.value)} /></div>
      <div className="management-field"><label htmlFor="provider-address">Địa chỉ</label><input id="provider-address" required maxLength={300} value={draft.address} onChange={event => change('address', event.target.value)} /></div>
      <div className="management-field"><label htmlFor="provider-latitude">Vĩ độ (không bắt buộc)</label><input id="provider-latitude" type="number" step="any" min="-90" max="90" value={latitude} onChange={event => setLatitude(event.target.value)} placeholder="10.7738" /></div>
      <div className="management-field"><label htmlFor="provider-longitude">Kinh độ (không bắt buộc)</label><input id="provider-longitude" type="number" step="any" min="-180" max="180" value={longitude} onChange={event => setLongitude(event.target.value)} placeholder="106.6994" /></div>
      <div className="management-field"><label htmlFor="provider-description">Mô tả (không bắt buộc)</label><textarea id="provider-description" rows={3} maxLength={2000} value={draft.description || ''} onChange={event => change('description', event.target.value)} /></div>
      <p className="management-small">Nhập cả hai tọa độ để địa điểm hiện trên bản đồ và trong tìm kiếm gần bạn. Email và số điện thoại là thông tin liên hệ công khai.</p>
    </fieldset>{error && <p className="staff-action-error" role="alert">{error}</p>}
      <footer><button type="button" className="staff-secondary" disabled={saving} onClick={onClose}>Quay lại</button><button type="submit" className="staff-primary" disabled={saving}>{saving ? 'Đang lưu…' : provider ? 'Lưu thay đổi' : 'Tạo nhà cung cấp'}</button></footer>
    </form>
  </ManagementDialog>;
}
