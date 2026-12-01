import { Link } from 'react-router-dom';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { Icon } from '../../components/Sidebar/Sidebar';
import './CancellationPolicyPage.css';

export default function CancellationPolicyPage() {
  return (
    <AppLayout>
            <main
              className="cancellation-policy-page"
              id="cancellation-policy"
              aria-labelledby="cancellation-title"
            >
              <p className="cancellation-eyebrow">HỖ TRỢ KHÁCH HÀNG</p>
              <h1 id="cancellation-title">Chính sách hủy phòng</h1>
              <p>Phí hủy phụ thuộc vào trạng thái đặt phòng và thời gian còn lại trước giờ bắt đầu thuê.</p>
              <dl className="cancellation-rules">
                <div>
                  <dt><strong>Đang chờ xác nhận</strong><span>Hủy trước giờ bắt đầu thuê.</span></dt>
                  <dd className="cancellation-free">Miễn phí</dd>
                </div>
                <div>
                  <dt><strong>Đã xác nhận · còn ít nhất 24 giờ</strong><span>Hủy khi còn đúng 24 giờ hoặc nhiều hơn trước giờ thuê.</span></dt>
                  <dd className="cancellation-free">Miễn phí</dd>
                </div>
                <div>
                  <dt><strong>Đã xác nhận · còn dưới 24 giờ</strong><span>Hủy khi chưa đến giờ bắt đầu nhưng còn ít hơn 24 giờ.</span></dt>
                  <dd className="cancellation-fee">50% tổng tiền</dd>
                </div>
                <div>
                  <dt><strong>Đã đến hoặc qua giờ bắt đầu</strong><span>Không thể tự hủy trên hệ thống. Vui lòng liên hệ bộ phận hỗ trợ.</span></dt>
                  <dd>Không thể tự hủy</dd>
                </div>
              </dl>
              <div className="cancellation-example">
                <Icon name="clock" size={18} />
                <p><strong>Ví dụ dễ hiểu</strong>Phòng bắt đầu lúc 15:00 ngày 05/12. Với đặt phòng đã xác nhận: hủy chậm nhất 15:00 ngày 04/12 được miễn phí; hủy sau mốc này và trước 15:00 ngày 05/12 chịu phí 50%. Tổng tiền 100.000đ thì phí hủy là 50.000đ.</p>
              </div>
              <p className="cancellation-note">Mốc 24 giờ được tính từ lúc bạn hủy đến giờ bắt đầu thuê, không tính từ ngày tạo đặt phòng.</p>
              <Link className="cancellation-explore-link" to="/rooms">Khám phá phòng</Link>
            </main>
    </AppLayout>
  );
}
