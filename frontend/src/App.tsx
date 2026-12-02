import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import AppLayout from './layouts/AppLayout/AppLayout';
import LoginPage from './pages/LoginPage/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage/ResetPasswordPage';
import ExplorePage from './pages/ExplorePage/ExplorePage';
import ProfilePage from './pages/ProfilePage/ProfilePage';
import RoomDetailPage from './pages/RoomDetailPage/RoomDetailPage';
import BookingsPage from './pages/BookingsPage/BookingsPage';
import CancellationPolicyPage from './pages/CancellationPolicyPage/CancellationPolicyPage';
import StaffDashboardPage from './pages/StaffDashboardPage/StaffDashboardPage';
import StaffProvidersPage from './pages/StaffProvidersPage/StaffProvidersPage';
import StaffRoomsPage from './pages/StaffRoomsPage/StaffRoomsPage';
import StaffRoomBlocksPage from './pages/StaffRoomBlocksPage/StaffRoomBlocksPage';

function NotFoundPage() {
  return (
    <AppLayout>
      <main>
        <h1>Không tìm thấy trang</h1>
        <Link to="/rooms">Về danh sách phòng</Link>
      </main>
    </AppLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/rooms" replace />} />

        <Route path="/rooms" element={<ExplorePage />} />
        <Route path="/rooms/:roomId" element={<RoomDetailPage />} />

        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/register"
          element={<LoginPage initialMode="register" />}
        />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route
          path="/cancellation-policy"
          element={<CancellationPolicyPage />}
        />

        <Route path="/staff" element={<StaffDashboardPage />} />
        <Route
          path="/staff/bookings"
          element={<StaffDashboardPage view="bookings" />}
        />
        <Route path="/staff/providers" element={<StaffProvidersPage />} />
        <Route path="/staff/rooms" element={<StaffRoomsPage />} />
        <Route
          path="/staff/room-blocks"
          element={<StaffRoomBlocksPage />}
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}