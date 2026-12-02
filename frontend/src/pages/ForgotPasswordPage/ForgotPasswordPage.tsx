import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import { requestPasswordReset } from '../../api/auth';
import './ForgotPasswordPage.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await requestPasswordReset(email.trim());
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể gửi yêu cầu. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return <AppLayout variant="auth"><main className="auth-page">
    <p className="auth-eyebrow"><Icon name="shield" size={15} /> BẢO MẬT TÀI KHOẢN</p>
    <h1>Quên mật khẩu?</h1>
    <p className="auth-description">Nhập email tài khoản. Nếu tài khoản tồn tại, chúng tôi sẽ gửi liên kết đặt lại mật khẩu có hiệu lực 15 phút.</p>
    <form className="auth-form" onSubmit={submit}>
      <div className="auth-field"><label htmlFor="reset-email">Email</label><input id="reset-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required disabled={busy} /></div>
      {error && <p className="auth-feedback auth-feedback-error" role="alert">{error}</p>}
      {message && <p className="auth-feedback auth-feedback-success" role="status">{message}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi liên kết'}</button>
    </form>
    <p className="auth-register"><Link to="/login">Quay lại đăng nhập</Link></p>
  </main></AppLayout>;
}
