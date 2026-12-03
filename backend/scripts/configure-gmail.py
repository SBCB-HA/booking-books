from getpass import getpass
from pathlib import Path
from urllib.parse import quote
import os
import re
import tempfile

ENV_FILE = Path(__file__).resolve().parent.parent / '.env'
lines = ENV_FILE.read_text().splitlines()
users = [line.split('=', 1)[1].strip() for line in lines if line.startswith('SMTP_USER=')]
if len(users) != 1 or not re.fullmatch(r'[A-Za-z0-9._%+-]+@gmail\.com', users[0]):
    raise SystemExit('Cần đúng một SMTP_USER là địa chỉ @gmail.com trong backend/.env')
password = getpass('Nhập Gmail App Password (không hiện trên màn hình): ').replace(' ', '')
if len(password) != 16:
    raise SystemExit('App Password phải có 16 ký tự sau khi bỏ dấu cách; chưa thay đổi .env.')
url = f"smtps://{quote(users[0], safe='')}:{quote(password, safe='')}@smtp.gmail.com:465"
updated = []
for line in lines:
    if line.startswith('SMTP_URL='):
        continue
    updated.append(line)
updated.append('SMTP_URL=' + url)
fd, tmp = tempfile.mkstemp(prefix='.env-gmail-', dir=ENV_FILE.parent)
try:
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write('\n'.join(updated) + '\n')
    os.replace(tmp, ENV_FILE)
except BaseException:
    if os.path.exists(tmp):
        os.unlink(tmp)
    raise
print('Đã lưu SMTP Gmail vào backend/.env cục bộ. Chạy npm run mail:verify để kiểm tra.')
