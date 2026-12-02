# booking-books
## Quên mật khẩu

Chạy migration sau khi build backend:

```bash
cd backend
npm run build
npx typeorm migration:run -d ./dist/database/data-source.js
```

Đặt `FRONTEND_URL` trong `backend/.env` theo địa chỉ frontend. Khi phát triển mà chưa cấu hình SMTP, `POST /auth/forgot-password` ghi email vào `backend/var/mail/`; mở email mới nhất và bấm liên kết để nhập mật khẩu mới. Thư mục này đã được bỏ qua bởi Git vì chứa token đặt lại mật khẩu. Không chia sẻ các file email đó.

Để gửi email thật, cấu hình `SMTP_URL` và `MAIL_FROM` trong `backend/.env` (xem `backend/.env.example`). Môi trường production bắt buộc cả `SMTP_URL`, `MAIL_FROM`, `FRONTEND_URL`. Liên kết có hiệu lực 15 phút, chỉ sử dụng một lần; đặt lại mật khẩu xong thì các JWT cũ hết hiệu lực. Trang bắt đầu tại `/forgot-password` trên frontend.
