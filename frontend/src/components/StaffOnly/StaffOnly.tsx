import useRequestState from '../../hooks/useRequestState';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { getCurrentUser, isStaff } from '../../api/auth';
import { ApiError } from '../../api/client';
import '../../pages/StaffDashboardPage/StaffDashboardPage.css';
export default function StaffOnly({ children }: { children: ReactNode }) {
  const [retry, setRetry] = useState(0);
  const [allowed, setAllowed] = useRequestState(retry, false), [checking, setChecking] = useRequestState(retry, true), [error, setError] = useRequestState(retry, '');
  useEffect(() => {
    const controller = new AbortController();
    getCurrentUser(controller.signal).then((user) => {
      if (controller.signal.aborted) return;
      if (isStaff(user.role)) setAllowed(true); else setError('Trang này chỉ dành cho STAFF và ADMIN.');
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof ApiError && cause.status === 401 ? 'Vui lòng đăng nhập bằng tài khoản STAFF hoặc ADMIN.' : 'Không thể kiểm tra quyền truy cập. Vui lòng thử lại.'); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [retry, setAllowed, setChecking, setError]);
  return <AppLayout>{allowed ? children : <main className="staff-access"><h1>{checking ? 'Đang kiểm tra quyền truy cập…' : 'Khu vực quản lý'}</h1><p role={checking ? 'status' : 'alert'}>{error || 'Vui lòng chờ trong giây lát.'}</p>{!checking && <><Link className="staff-primary" to="/login">Đăng nhập</Link><button type="button" onClick={() => setRetry((value) => value + 1)}>Thử lại</button><Link to="/rooms">Về khám phá phòng</Link></>}</main>}</AppLayout>;
}
