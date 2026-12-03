import { SmtpTransport } from '@nestjs/mail';

const smtpUrl = process.env.SMTP_URL;
const from = process.env.MAIL_FROM;

if (!smtpUrl || !from) {
  console.error('Cần SMTP_URL và MAIL_FROM trong backend/.env để kiểm tra SMTP.');
  process.exitCode = 1;
} else {
  const transport = new SmtpTransport({ url: smtpUrl });
  try {
    await transport.verify();
    console.log('Kết nối và xác thực SMTP thành công.');
  } catch (error) {
    console.error('Không thể kết nối hoặc xác thực SMTP:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    await transport.close();
  }
}
