import { useEffect, useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import { resetPassword } from '../../api/auth';
import './ResetPasswordPage.css';

export default function ResetPasswordPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    if (password !== confirmation) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setBusy(true);
    setError('');
    try {
      await resetPassword(token, password);
      setPassword('');
      setConfirmation('');
      setSuccess(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể đặt lại mật khẩu. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return <AppLayout variant="auth"><main className="auth-page">
    <p className="auth-eyebrow"><Icon name="shield" size={15} /> BẢO MẬT TÀI KHOẢN</p>
    <h1>Đặt lại mật khẩu</h1>
    {!token ? <p className="auth-feedback auth-feedback-error" role="alert">Liên kết không hợp lệ. Hãy yêu cầu một liên kết mới.</p>
      : success ? <p className="auth-feedback auth-feedback-success" role="status">Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.</p>
      : <><p className="auth-description">Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ cái và chữ số.</p>
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-field"><label htmlFor="new-password">Mật khẩu mới</label><input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={event => setPassword(event.target.value)} required disabled={busy} /></div>
          <div className="auth-field"><label htmlFor="confirm-password">Nhập lại mật khẩu</label><input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={busy} /></div>
          {error && <p className="auth-feedback auth-feedback-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Đặt lại mật khẩu'}</button>
        </form></>}
    <p className="auth-register"><Link to={success ? '/login' : '/forgot-password'}>{success ? 'Đăng nhập' : 'Yêu cầu liên kết mới'}</Link></p>
  </main></AppLayout>;
}
