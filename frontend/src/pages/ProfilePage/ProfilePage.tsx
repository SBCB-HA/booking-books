import useRequestState from '../../hooks/useRequestState';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import './ProfilePage.css';

type Profile = { id: string; name: string; email: string };

export default function ProfilePage() {
  const [attempt, setAttempt] = useState(0);
  const [profile, setProfile] = useRequestState<Profile | null>(attempt, null);
  const [isLoading, setIsLoading] = useRequestState(attempt, true);
  const [needsLogin, setNeedsLogin] = useRequestState(attempt, false);
  const [error, setError] = useRequestState(attempt, '');

  useEffect(() => {
    let ignore = false;

    async function loadProfile() {
      try {
        const response = await fetch('http://localhost:3000/auth/me', {
          credentials: 'include',
        });

        if (response.status === 401) {
          if (!ignore) {
            setProfile(null);
            setNeedsLogin(true);
          }
          return;
        }

        if (!response.ok) throw new Error('Không thể tải thông tin');
        const data: Profile = await response.json();
        if (!ignore) setProfile(data);
      } catch {
        if (!ignore) setError('Không thể tải thông tin tài khoản. Vui lòng thử lại.');
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    void loadProfile();
    return () => { ignore = true; };
  }, [attempt, setError, setIsLoading, setNeedsLogin, setProfile]);

  return (
    <AppLayout>
      <main className="profile-page">
        {isLoading ? (
          <section className="profile-state" role="status">
            <span className="profile-state-icon"><Icon name="users" size={28} /></span>
            <h1>Thông tin cá nhân</h1>
            <p>Đang tải tài khoản của bạn…</p>
          </section>
        ) : needsLogin ? (
          <section className="profile-state">
            <span className="profile-state-icon"><Icon name="shield" size={28} /></span>
            <h1>Đăng nhập để xem hồ sơ</h1>
            <p>Phiên đăng nhập của bạn chưa có hoặc đã hết hạn.</p>
            <Link className="profile-primary" to="/login">Đăng nhập</Link>
          </section>
        ) : error ? (
          <section className="profile-state">
            <h1>Chưa tải được tài khoản</h1>
            <p role="alert">{error}</p>
            <button className="profile-primary" type="button" onClick={() => setAttempt(value => value + 1)}>Thử lại</button>
          </section>
        ) : profile ? (
          <>
            <header className="profile-header">
              <div className="profile-cover" aria-hidden="true">
                <span className="profile-cover-mark"><Icon name="building" size={90} /></span>
                <span className="profile-cover-word">roomly.</span>
              </div>
              <div className="profile-identity">
                <span className="profile-avatar"><Icon name="users" size={48} /></span>
                <div className="profile-identity-copy">
                  <h1>{profile.name}</h1>
                  <p>Tài khoản cá nhân</p>
                </div>
                <Link className="profile-bookings-button" to="/bookings"><Icon name="calendar" size={18} />Lịch sử đặt phòng</Link>
              </div>
              <nav className="profile-tabs" aria-label="Điều hướng hồ sơ">
                <span className="profile-tab-active" aria-current="page">Giới thiệu</span>
                <Link to="/bookings">Lịch sử đặt phòng</Link>
              </nav>
            </header>

            <div className="profile-content">
              <section className="profile-intro">
                <h2>Giới thiệu</h2>
                <p>Thông tin tài khoản của bạn trên Roomly.</p>
                <div className="profile-intro-row"><Icon name="users" size={18} /><span>{profile.name}</span></div>
                <div className="profile-intro-row"><span className="profile-mail-symbol" aria-hidden="true">@</span><span>{profile.email}</span></div>
              </section>

              <section className="profile-information" aria-labelledby="profile-information-title">
                <header><h2 id="profile-information-title">Thông tin cá nhân</h2><p>Thông tin gắn với tài khoản đang đăng nhập.</p></header>
                <dl className="profile-information-list">
                  <div><dt>Họ và tên</dt><dd>{profile.name}</dd></div>
                  <div><dt>Địa chỉ email</dt><dd>{profile.email}</dd></div>
                </dl>
                <Link className="profile-history-link" to="/bookings"><Icon name="calendar" size={18} /><span><strong>Lịch sử đặt phòng</strong><small>Xem và quản lý các cuộc hẹn của bạn</small></span></Link>
              </section>
            </div>
          </>
        ) : null}
      </main>
    </AppLayout>
  );
}
