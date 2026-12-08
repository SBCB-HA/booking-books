import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Sidebar, { Icon } from '../../components/Sidebar/Sidebar';
import { SITE_DISCLOSURE } from '../../data/site-disclosure';
import './AppLayout.css';

export default function AppLayout({ children, variant = 'default' }: {
  children: ReactNode;
  variant?: 'default' | 'auth';
}) {
  if (variant === 'auth') {
    return (
      <div className="auth-layout">
        <aside className="auth-scene">
          <Link to="/rooms" className="auth-brand">
            <span><Icon name="building" size={24} /></span>roomly.
          </Link>
          <div className="auth-scene-copy">
            <p>KHÔNG GIAN CHO NHỮNG Ý TƯỞNG</p>
            <h2>Cuộc gặp tốt.<br />Khởi đầu mới.</h2>
            <span>Một không gian vừa vặn cho cuộc họp tiếp theo của bạn.</span>
          </div>
          <div className="auth-scene-footer">
            <Icon name="clock" size={16} />Linh hoạt thời gian. Trọn vẹn kết nối.
          </div>
        </aside>
        <div className="auth-main">
          <Link to="/rooms" className="auth-back">Về khám phá phòng</Link>
          <div className="auth-form-container">{children}</div>
          <p className="auth-footer">Roomly · Không gian gặp gỡ · {SITE_DISCLOSURE}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-layout-content">{children}</div>
    </div>
  );
}
