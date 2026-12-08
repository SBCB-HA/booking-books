

const paths = {
  building: <><path d="M4 21h16M7 21V5l10-2v18M10 8h1m-1 4h1m-1 4h1m3-9h1m-1 4h1m-1 4h1M4 21V11h3" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18M8 15h2m4 0h2m-8 3h2" /></>,
  login: <><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M3 12h12m-4-4 4 4-4 4" /></>,
  search: <><circle cx="10.8" cy="10.8" r="7" /><path d="m16 16 4.5 4.5" /></>,
  sliders: <><path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 3v6m6 0v6m-6 0v6" /></>,
  pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M16 3a4 4 0 0 1 0 8" /><circle cx="9" cy="7" r="4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
  sparkle: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z" /><path d="m20 2 .6 1.4L22 4l-1.4.6L20 6l-.6-1.4L18 4l1.4-.6Z" /></>,
  chevron: <path d="m8 10 4 4 4-4" />,
  shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z" /><path d="m8 12 3 3 5-6" /></>,
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18, className, style }: {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return <svg className={className} style={style} width={size} height={size}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
type CurrentUser = {
  id: string,
  name: string,
  email: string,
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';


}
import { Link, NavLink, useNavigate } from 'react-router-dom';
import './Sidebar.css';
import { API_BASE_URL } from '../../api/client';
import { isStaff } from '../../api/auth';
import { useEffect, useState, type CSSProperties } from 'react';
import { SITE_DISCLOSURE } from '../../data/site-disclosure';
export default function Sidebar() {
  const navigate = useNavigate();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const staff = isStaff(user?.role);

  useEffect(() => {
    let ignore = false;

    async function loadCurrentUser() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/auth/me`,
          {
            credentials: 'include',
          },
        );

        // Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ.
        if (response.status === 401) {
          if (!ignore) {
            setUser(null);
          }

          return;
        }

        // Các lỗi khác không được coi là chưa đăng nhập.
        if (!response.ok) {
          throw new Error('Không thể tải thông tin tài khoản');
        }

        const data: CurrentUser = await response.json();

        if (!ignore) {
          setUser(data);
        }
      } catch {
        if (!ignore) {
          setError('Không thể kiểm tra tài khoản. Vui lòng thử lại.');
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadCurrentUser();

    return () => {
      ignore = true;
    };
  }, []);
async function handleLogout() {
      if (isLoggingOut) return;

      setIsLoggingOut(true);
      setLogoutError('');

      try {
        const response = await fetch(
          `${API_BASE_URL}/auth/logout`,
          {
            method: 'POST',
            credentials: 'include',
          },
        );

        // Cookie hết hạn hoặc đã bị thu hồi thì không còn phiên để đăng xuất.
        if (!response.ok && response.status !== 401) {
          throw new Error('Đăng xuất thất bại');
        }

        setUser(null);
        navigate('/login', { replace: true });
      } catch {
        setLogoutError('Không thể đăng xuất. Vui lòng thử lại.');
      } finally {
        setIsLoggingOut(false);
      }
    }
  return (
    <aside className="sidebar">
      <Link
        className="sidebar-brand"
        to="/rooms"
        aria-label="Roomly — khám phá phòng"
      >
        <span className="sidebar-logo">
          <Icon name="building" size={23} />
        </span>

        <span>
          <strong>
            roomly<span>.</span>
          </strong>
          <small>Đặt phòng theo giờ</small>
        </span>
      </Link>

      <p className="sidebar-label">{staff ? 'QUẢN LÝ KHÔNG GIAN' : 'KHÔNG GIAN'}</p>

      <nav className="sidebar-nav" aria-label="Điều hướng chính">
        {staff && <>
          <NavLink to="/staff" end className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}><Icon name="building" />Tổng quan</NavLink>
          <NavLink to="/staff/bookings" className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}><Icon name="calendar" />Quản lý booking</NavLink>
          <NavLink to="/staff/providers" className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}><Icon name="building" />Nhà cung cấp</NavLink>
          <NavLink to="/staff/rooms" className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}><Icon name="building" />Quản lý phòng</NavLink>
          <NavLink to="/staff/room-blocks" className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}><Icon name="clock" />Khóa lịch phòng</NavLink>
        </>}
        <NavLink
          to="/rooms"
          className={({ isActive }) =>
            `sidebar-link${isActive ? ' is-active' : ''}`
          }
        >
          <Icon name="compass" />
          Khám phá phòng
        </NavLink>

        {!staff && <NavLink
          to="/bookings"
          className={({ isActive }) =>
            `sidebar-link${isActive ? ' is-active' : ''}`
          }
        >
          <Icon name="calendar" />
          Lịch đặt của tôi
        </NavLink>}

        <NavLink
          to="/cancellation-policy"
          className={({ isActive }) =>
            `sidebar-link sidebar-policy-link${isActive ? ' is-active' : ''}`
          }
        >
          <Icon name="shield" />
          Chính sách hủy
        </NavLink>
      </nav>

      <div className="sidebar-bottom">
        <p className="sidebar-hint">
          <Icon name="sparkle" size={17} />
          Chọn giờ, chọn không gian
        </p>

        {isLoading ? (
          <p className="sidebar-link" role="status">
            Đang kiểm tra…
          </p>
        ) : error ? (
          <p className="sidebar-link" role="alert">
            {error}
          </p>
        ) : user ? (
          <section
            className="sidebar-account"
            aria-label="Thông tin tài khoản"
          >
            <details className="sidebar-profile-menu">
              <summary className="sidebar-profile" aria-label={`Thông tin tài khoản của ${user.name}`}>
                <span className="sidebar-profile-avatar">
                  <Icon name="users" size={20} />
                </span>
                <span className="sidebar-profile-details">
                  <strong title={user.name}>{user.name}</strong>
                </span>
                <Icon name="chevron" size={16} className="sidebar-profile-chevron" />
              </summary>

              <div className="sidebar-profile-panel">
                <NavLink to="/profile" className="sidebar-profile-card">
                  <span className="sidebar-profile-avatar"><Icon name="users" size={22} /></span>
                  <span><strong>{user.name}</strong><small>Xem trang cá nhân</small></span>
                </NavLink>
                <NavLink to={staff ? '/staff/bookings' : '/bookings'} className="sidebar-profile-history">
                  <Icon name="calendar" size={17} />
                  {staff ? 'Quản lý booking' : 'Lịch sử đặt phòng'}
                </NavLink>
                <button
                  className="sidebar-logout"
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  <Icon name="login" size={17} />
                  {isLoggingOut ? 'Đang đăng xuất…' : 'Đăng xuất tất cả thiết bị'}
                </button>

                {logoutError && (
                  <p className="sidebar-logout-error" role="alert">
                    {logoutError}
                  </p>
                )}
              </div>
            </details>


          </section>
        ) : (
          <NavLink to="/login" className="sidebar-link">
            <Icon name="login" />
            Đăng nhập
          </NavLink>
        )}

        <p className="sidebar-footer">
          Roomly · Không gian gặp gỡ
        </p>
        <p className="sidebar-disclosure">{SITE_DISCLOSURE}</p>
      </div>
    </aside>
  );
}
