# Roomly - Đặt phòng họp theo giờ

Roomly là ứng dụng web giúp khách hàng tìm phòng họp, xem lịch còn trống và đặt phòng theo khung giờ. Nhân viên quản lý nhà cung cấp, phòng họp, lịch khóa phòng và xử lý yêu cầu đặt phòng.

## Tài liệu dự án

- [Đặc tả phần mềm Roomly (Word)](docs/roomly-dac-ta-phan-mem.docx): nghiệp vụ, vai trò, từ điển dữ liệu, thuật toán, API, mã lỗi, unit test và phạm vi hiện tại.
- [Giao diện Roomly trên Figma](https://www.figma.com/design/c1n7osSBg7gyKUieVukdii/ROMLY---FIGMA?node-id=0-1&p=f&t=QZHKPN6s87f6cCoM-0).

README này tóm tắt cách chạy và phạm vi hệ thống; bản đặc tả trình bày chi tiết từng quy tắc, ví dụ nghiệp vụ và kiểm thử đơn vị.

## Chức năng chính

| Vai trò | Chức năng |
| --- | --- |
| CUSTOMER | Đăng ký, đăng nhập, tìm và xem phòng, tạo booking, xem lịch đặt của mình, xem phí hủy và hủy khi được phép. |
| STAFF | Xem và xử lý booking; quản lý nhà cung cấp, phòng họp và các khoảng khóa phòng. |
| ADMIN | Sử dụng các chức năng quản lý của STAFF. |

Booking mới có trạng thái `PENDING` và đã giữ khung giờ. STAFF hoặc ADMIN có thể xác nhận thành `CONFIRMED`, từ chối thành `REJECTED` kèm lý do, hoặc hủy thành `CANCELLED` theo quy tắc. Khi xác nhận, backend kiểm tra lại trạng thái phòng và nhà cung cấp, sức chứa, giờ mở cửa và lịch khóa. Booking `REJECTED` hoặc `CANCELLED` không còn giữ chỗ. Mỗi booking gắn với một phòng; một khách hàng có thể có nhiều booking riêng.

Khách chọn giờ bắt đầu trong tương lai theo bước 15 phút và thời lượng từ 30 phút đến 12 giờ, là bội số của 15 phút. Booking phải nằm trong cùng một ngày theo giờ Việt Nam (`Asia/Ho_Chi_Minh`), trong giờ mở cửa, không vượt sức chứa và không giao với lịch khóa phòng. Khoảng giờ được hiểu là `[startAt, endAt)`: booking 09:00–10:00 và 10:00–11:00 không trùng nhau. Backend tính giá chung cho mọi phòng:

| Thời lượng | Tổng tiền |
| --- | ---: |
| 30 phút đến 2 giờ | 100.000 ₫ |
| Trên 2 giờ đến 4 giờ | 250.000 ₫ |
| Trên 4 giờ đến 12 giờ | 400.000 ₫ |

Khách hủy `PENDING` trước giờ bắt đầu được miễn phí. Booking `CONFIRMED` được hủy miễn phí khi còn ít nhất 24 giờ; nếu còn dưới 24 giờ nhưng chưa bắt đầu, phí hủy bằng 50% tổng tiền. Khách không được hủy sau giờ bắt đầu. Hệ thống hiển thị phí dự kiến trước khi khách xác nhận hủy. Phí hiện được **ghi nhận**, chưa được thu hoặc hoàn qua cổng thanh toán.

STAFF hoặc ADMIN có thể tạo `RoomBlock` để khóa phòng. Hệ thống từ chối block giao với booking `PENDING` hoặc `CONFIRMED`; nhân viên cần xử lý booking trước. Block không tự hủy lịch của khách. Khoảng khóa đã kết thúc hoàn toàn bị từ chối; khoảng đang diễn ra vẫn được phép để xử lý bảo trì khẩn cấp.

Booking trùng booking được PostgreSQL chặn bằng ràng buộc `booking_no_overlap`. Booking giao RoomBlock được backend kiểm tra trong transaction cùng khóa dòng `Room`; đây không phải ràng buộc chéo giữa hai bảng trong database. Các quy tắc và ví dụ chạy đồng thời được trình bày trong bản đặc tả.

## Công nghệ và cấu trúc

- Frontend: React, TypeScript, Vite; bản Docker được Nginx phục vụ.
- Backend: NestJS, TypeORM; API và tài liệu Swagger.
- Cơ sở dữ liệu: PostgreSQL, cập nhật schema bằng migration.
- Xác thực: mật khẩu băm bằng bcrypt; JWT lưu trong cookie HttpOnly; đặt lại mật khẩu qua liên kết email dùng một lần. Logout và reset mật khẩu thu hồi mọi phiên cũ qua `User.tokenVersion`.

```text
backend/             API, nghiệp vụ, migration và script dữ liệu demo
frontend/            Giao diện React
docs/                Đặc tả phần mềm Word
docker-compose.yml   PostgreSQL, migrate, seed, backend và frontend
.env.example         Mẫu cấu hình Docker Compose
```

## Chạy bằng Docker Compose

Cần Docker Compose và hai cổng trống trên máy: `3000` cho API, `5173` cho giao diện.

1. Từ thư mục gốc, sao chép file cấu hình và thay giá trị mẫu của `POSTGRES_PASSWORD`, `JWT_SECRET`:

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

   Dùng chuỗi vừa tạo cho `JWT_SECRET`. Giữ `.env` trên máy, không commit lên Git. `FRONTEND_URL` và `CORS_ORIGINS` mặc định là `http://localhost:5173`; `VITE_API_URL` mặc định là `http://localhost:3000`. Khi đổi `VITE_API_URL` cần build lại frontend vì giá trị này được nhúng lúc build.

2. Kiểm tra cấu hình, build và chạy:

   ```bash
   docker compose config --quiet
   docker compose up --build -d
   docker compose ps -a
   ```

   `db`, `backend`, `frontend` cần chạy. `migrate` và `seed` chạy một lần, đều cần kết thúc với mã `0`. Mở giao diện tại <http://localhost:5173> và tài liệu API tại <http://localhost:3000/docs>.

3. Xem log khi cần:

   ```bash
   docker compose logs -f backend
   ```

Docker Compose hiện dành cho **demo trên localhost**: backend chạy `NODE_ENV=development`. Không dùng nguyên cấu hình này để triển khai công khai.

### Tài khoản STAFF để thử giao diện quản lý

Tài khoản đăng ký trên web mặc định có role `CUSTOMER`. Sau khi đăng ký một tài khoản thử nghiệm, có thể đổi role trong database Docker:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Trong `psql`, thay email ví dụ bằng tài khoản vừa đăng ký:

```sql
UPDATE "User"
SET role = 'STAFF'
WHERE email = 'staff@example.com'
RETURNING email, role;
```

Gõ `\q` để thoát, rồi đăng xuất và đăng nhập lại. Bản demo hiện chưa có màn hình đổi role.

### Dữ liệu demo

Khi `docker compose up --build -d`, service `seed` tự chạy sau migration và trước backend. Nó thêm 4 Provider, 20 phòng (19 hoạt động) và 2 RoomBlock dùng chung. Vì vậy người mới đăng ký hoặc đăng nhập đều thấy cùng danh sách phòng; **không cần tạo CUSTOMER trước và không seed lại mỗi lần đăng nhập**. Script không tạo tài khoản, không đổi role và từ chối chạy khi `NODE_ENV=production`.

Có thể kiểm tra hoặc chạy lại thủ công; các bản ghi mẫu có ID cố định nên lần chạy lại không thêm bản trùng:

```bash
docker compose exec backend node scripts/seed-demo.mjs --check
docker compose exec backend node scripts/seed-demo.mjs --apply
```

`--check` kiểm tra trong transaction rồi rollback. Mặc định script **không tạo booking cho người dùng**. Nếu cần 6 booking mẫu để thử màn hình lịch đặt, hãy đăng ký một tài khoản CUSTOMER và chạy riêng, thay email ví dụ bằng tài khoản đó:

```bash
docker compose exec backend node scripts/seed-demo.mjs --apply --customer-email=customer@example.com
```

Booking mẫu chỉ được gắn với tài khoản được chọn lần đầu; script không tự gắn booking vào mọi tài khoản mới. STAFF/ADMIN vẫn được nâng quyền thủ công theo hướng dẫn trên.

### Quên mật khẩu qua email

Để gửi liên kết thật từ Docker, cấu hình `SMTP_URL` và `MAIL_FROM` trong `.env` ở **thư mục gốc**, sau đó tạo lại backend container:

```bash
docker compose up -d --no-deps --force-recreate backend
```

Với Gmail, dùng App Password thay cho mật khẩu đăng nhập Gmail. Không đưa App Password vào Git. Liên kết đặt lại mật khẩu có hiệu lực 15 phút và chỉ sử dụng một lần. Trang bắt đầu tại <http://localhost:5173/forgot-password>. Liên kết chứa `localhost` chỉ mở được trên chính máy chạy ứng dụng; khi triển khai công khai phải đặt `FRONTEND_URL` thành URL thật.

Nếu chạy backend trực tiếp ngoài Docker trong môi trường phát triển mà không cấu hình SMTP, email thử nghiệm được ghi ở `backend/var/mail/`. Thư mục này chứa token đặt lại mật khẩu và đã được Git bỏ qua. Script `backend/scripts/configure-gmail.py` sửa `backend/.env`, **không sửa `.env` gốc mà Docker Compose đọc**.

## Kiểm thử và dừng ứng dụng

Phiên bản Node.js đã dùng để build và chạy test: `26.13.0`.

```bash
cd backend
npm ci
npm test
npm run test:e2e
npm run lint
npm run build

cd ../frontend
npm ci
npm run lint
npm run build
```

Luồng thử thủ công: CUSTOMER tạo booking `PENDING` → STAFF xác nhận → CUSTOMER thấy `CONFIRMED`. Có thể thử thêm khóa phòng, chính sách hủy, đặt lại mật khẩu và kiểm tra JWT cũ bị từ chối sau logout.

Unit test backend dùng Jest, nằm trong các file `backend/src/**/*.spec.ts`; chạy `npm test` từ `backend/` để kiểm tra xác thực, phân quyền, Provider, Room, Booking, RoomBlock và các mã lỗi. Các test này dùng mock cho phụ thuộc phù hợp và không cần database đang chạy. Bản đặc tả có mục riêng về nhóm test, đầu vào và kết quả mong đợi.

`npm run test:e2e` là kiểm thử HTTP riêng, không tính là unit test. Các test tích hợp PostgreSQL cho xác nhận booking và RoomBlock dùng database `*_test` riêng; xem [hướng dẫn kiểm thử tích hợp](backend/test/README.md). Không chạy chúng trên database chứa dữ liệu demo.

```bash
docker compose down
```

Lệnh trên giữ dữ liệu PostgreSQL trong Docker volume. Chỉ dùng `docker compose down -v` khi **muốn xóa toàn bộ database Docker**.

## Hạn chế và hướng phát triển

Các mục sau là giới hạn hiện tại hoặc hướng phát triển, chưa phải tính năng đã hoàn thành:

1. **Booking `PENDING` chưa tự hết hạn và chưa giới hạn số lịch chờ của mỗi khách.** Lịch chờ giữ phòng cho đến khi được xử lý hoặc hủy. Có thể đặt thời hạn chờ, giới hạn số lịch chờ và dùng tác vụ định kỳ để giải phóng lịch quá hạn; khi chạy nhiều backend cần phối hợp khóa để tránh xử lý trùng.
2. **STAFF là đội vận hành chung.** Mọi STAFF có thể xử lý booking của mọi Provider. Nếu cần phân quyền theo nhà cung cấp, bổ sung quan hệ STAFF–Provider và kiểm tra quyền ở cả danh sách lẫn từng thao tác.
3. **Chưa có refresh token hoặc thu hồi riêng từng thiết bị.** Access token hết hạn sau 30 phút. Logout hiện tăng `User.tokenVersion` và thu hồi *tất cả* JWT cũ của tài khoản ở request được bảo vệ tiếp theo, kể cả token chưa hết hạn. Muốn giữ phiên lâu hơn hoặc logout một thiết bị cần quản lý phiên và refresh token riêng.
4. **Chưa sửa giờ hoặc số khách của booking đã tạo.** Nếu bổ sung, cần kiểm tra lại sức chứa, giờ mở cửa, RoomBlock và ràng buộc chống đặt trùng trong cùng transaction.
5. **Chưa gửi thông báo khi booking được xác nhận hoặc từ chối.** Có thể gửi email sau khi transaction xử lý booking hoàn tất.
6. **Chưa tích hợp thanh toán.** Tổng tiền và phí hủy đã được tính, hiển thị và lưu nhưng chưa được thu hoặc hoàn. Cần quản lý giao dịch và xác nhận kết quả qua webhook của cổng thanh toán.
7. **Tạo STAFF/ADMIN vẫn là thao tác thủ công.** Bản demo hướng dẫn đổi role bằng SQL; seed phòng dùng chung chạy tự động, còn booking mẫu chỉ được tạo thủ công cho CUSTOMER được chọn. Có thể bổ sung công cụ quản trị hoặc seed tài khoản mẫu cho môi trường thử nghiệm.
8. **Cột `Room.pricePerHour` vẫn còn trong database để tương thích migration cũ.** API không nhận/trả cột này và giá booking tính theo thời lượng chung. Có thể xóa cột bằng migration sau khi chốt chính sách giá.

Trước khi triển khai công khai hoặc chạy nhiều bản backend, cần xử lý thêm:

- **Giới hạn đăng nhập sau reverse proxy:** hiện chưa cấu hình `trust proxy`; bộ đếm giới hạn đăng nhập lưu trong bộ nhớ từng tiến trình. Cấu hình đúng proxy tin cậy và dùng kho lưu trữ chung nếu chạy nhiều backend.
- **Swagger và bảo vệ request:** `/docs` hiện luôn được bật, kể cả khi `NODE_ENV=production`. Các request ghi dữ liệu chưa kiểm tra `Origin` hoặc dùng CSRF token riêng; cookie đang dựa vào `SameSite=Lax`.
- **Email đặt lại mật khẩu:** request hiện chờ gửi email xong mới phản hồi; token hết hạn chưa có tác vụ dọn định kỳ. Có thể dùng hàng đợi gửi mail và dọn token cũ.
- **Kiểm thử và vận hành:** backend đã có unit test và test tích hợp PostgreSQL, nhưng frontend chưa có test tự động; chưa có GitHub Actions, endpoint health check và log có mã request.
