# ขึ้น Sharehost (cPanel + Node.js)

แอปนี้เป็น Next.js ต้องใช้ **Node 20+ ที่รันค้างไว้** แพ็กเกจ PHP อย่างเดียวใช้ไม่ได้  
ตรวจใน cPanel ว่ามีเมนู **Setup Node.js App** / **Application Manager** ก่อน

อย่าวางโฟลเดอร์แอปใน `public_html` เพราะไฟล์ `.env` อาจถูกดาวน์โหลดได้  
แพ็กเกจ zip จาก `npm run pack:sharehost` **ไม่มี `node_modules`** เพราะ CloudLinux Node.js Selector ต้องสร้าง symlink เอง  
หลัง Extract ให้กด **Run NPM Install** บนโฮสต์

## สิ่งที่ต้องมี

- โดเมนที่เปิด HTTPS แล้ว
- Node.js 20 หรือใหม่กว่าใน cPanel
- MySQL ในเมนู **MySQL Databases** (สร้าง database + user + ผูกสิทธิ์ ล่วงหน้า)
- File Manager สำหรับอัปโหลด zip

## 1. สร้างฐานข้อมูล

ใน cPanel → MySQL Databases:

1. สร้าง database
2. สร้าง user พร้อมรหัสผ่าน
3. ผูก user เข้า database ให้มีสิทธิ์ All Privileges
4. จดชื่อเต็ม เช่น `user_dbname`, `user_dbuser` และ host มักเป็น `localhost`

อย่าใช้รหัสผ่านล็อกอิน cPanel เป็นรหัส MySQL

## 2. สร้างแพ็กเกจบนเครื่องคุณ

```bash
npm run pack:sharehost
```

ได้ไฟล์ `dist/ktdevelop-sharehost.zip`

## 3. อัปโหลด

1. เปิด File Manager
2. ใช้โฟลเดอร์ `/home/ktdevelo/webapp` (หรือสร้างโฟลเดอร์นอกเว็บรูท เช่น `webapp`)
3. อัปโหลด zip แล้ว Extract ในโฟลเดอร์นั้น ให้เห็น `app.js`, `index.js`, `package.json`, `.next` ตรงๆ ห้ามซ้อนโฟลเดอร์อีกชั้น
4. ให้ `public/uploads` เขียนได้ (สิทธิ์ 775)

โครงสร้างที่ถูก:

```
/home/ktdevelo/webapp/        ← Application root
/home/ktdevelo/public_html/   ← อย่าใส่ซอร์สแอปที่นี่
```

## 4. สร้างแอป Node.js ใน cPanel

Setup Node.js App:

| ช่อง | ค่า |
| --- | --- |
| Node.js version | 20 ขึ้นไป |
| Application mode | Production |
| Application root | `webapp` (ห้ามขึ้นต้นด้วย `/` อย่าใส่ `/webapp`) |
| Application URL | `ktdevelop.com` (ช่อง path หลังโดเมนเว้นว่าง) |
| Application startup file | `index.js` (DirectAdmin) หรือ `app.js` |

โฟลเดอร์แอปต้องมีอยู่แล้วใน home เช่น `/home/ktdevelo/webapp`  
Application root ใส่ `webapp` ห้ามใส่ `/webapp`  
DirectAdmin มักมี `index.js` เริ่มต้นขนาดเล็ก ให้อัปโหลด zip แล้ว Extract ทับในโฟลเดอร์นั้น จนเห็น `app.js`, `index.js`, `package.json`, `.next`

ถ้ามีโฟลเดอร์ `node_modules` อยู่ใน `/webapp` จาก zip เก่า ให้**ลบทั้งโฟลเดอร์นั้นก่อน** แล้วค่อยกด **Run NPM Install**  
CloudLinux จะสร้าง `node_modules` เป็น symlink ไป virtual environment เอง ห้ามอัปโหลดโฟลเดอร์นี้มาจากเครื่องคุณ

## 5. ใส่ environment ก่อนสตาร์ท

ในหน้าแอป Node.js ใส่ค่าจาก `deploy/sharehost/cpanel-env.txt` อย่างน้อย:

- `NODE_ENV=production`
- `TRUST_PROXY=true`
- `COOKIE_SECURE=false` (ถ้าเปิด HTTPS แล้วค่อยเปลี่ยนเป็น `true`)
- `SETUP_SECRET` สุ่มอย่างน้อย 12 ตัว
- `ADMIN_SESSION_SECRET` สุ่มอย่างน้อย 16 ตัว
- `NEXT_PUBLIC_BASE_PATH=` (เว้นว่าง หรือไม่ต้องใส่ตัวแปรนี้เลย)
- `NEXT_PUBLIC_SITE_URL=http://ktdevelop.com`

แล้วกด **Restart**

## 6. ติดตั้งผ่านเว็บ

เปิด `http://ktdevelop.com/setup`

กรอก MySQL จากขั้นตอนที่ 1 แล้วสร้างบัญชีแอดมิน  
ระบบจะเขียน `.env` สร้างตาราง และใส่คอนเทนต์เริ่มต้น

ถ้าขึ้นว่าแอปเขียน `.env` ไม่ได้ ให้ chmod โฟลเดอร์แอปเป็น 775 แล้ว Restart แล้วลองใหม่  
หรือใส่ `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` ใน environment ของ cPanel แทน

หลังติดตั้งสำเร็จให้ Restart แอปอีกครั้ง แล้วเข้า `http://ktdevelop.com/admin/login`

## 7. ตรวจว่าขึ้นจริง

- หน้าแรกเปิดที่ `http://ktdevelop.com`
- `http://ktdevelop.com/api/health` ได้ `{ "ok": true }`
- `/admin` ส่งไปหน้า login
- อัปโหลดไฟล์ในแอดมินแล้วรูปโชว์

## รีเซ็ตรหัสผ่านทางอีเมล และ 2FA (Authenticator)

**Environment ที่ต้องมีเพิ่ม** (ดู `cpanel-env.txt`)
- `ADMIN_2FA_ENCRYPTION_KEY` คีย์ hex 64 ตัว สร้างด้วย `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` — ถ้าคีย์หาย/เปลี่ยน 2FA ที่เปิดไว้ทั้งหมดจะใช้ไม่ได้ (ตัวติดตั้งผ่านเว็บสร้างให้อัตโนมัติ)
- `NEXT_PUBLIC_SITE_URL` และ `SMTP_*` ต้องตั้งให้ถูกต้อง ไม่เช่นนั้นอีเมลลืมรหัสผ่านจะไม่ถูกส่ง

**รัน migration ใหม่** (`20261201000001-admin-2fa-password-reset`) หลังอัปโหลดแพ็กเกจใหม่ และกด Run NPM Install (มี dependency ใหม่ `qrcode`)  
ถ้าไม่มี SSH ให้ใช้เครื่องคุณชี้ DB ระยะไกลแล้ว `npm run db:migrate:prod` หน้าล็อกอินจะใช้ไม่ได้จนกว่าจะรัน migration นี้ (ติดตั้งใหม่ผ่านหน้าเว็บ `/setup` ไม่ต้องรัน เพราะตัวติดตั้งสร้างตารางและบันทึก migration ให้แล้ว)

**ผู้ดูแลล็อกตัวเองออก (เสีย Authenticator และ recovery code หมด)**  
รันผ่าน SSH ในโฟลเดอร์แอป (หลัง `source` virtualenv ของ Node.js App):

```
node scripts/admin-reset-2fa.js อีเมลหรือชื่อผู้ใช้
```

สคริปต์จะล้าง 2FA และ recovery code ของผู้ใช้นั้น และบังคับล็อกอินใหม่ทุกอุปกรณ์ จากนั้นเข้า `/admin/security` เพื่อเปิด 2FA ใหม่

## ถ้าติดปัญหา

**ไม่มีเมนู Node.js**  
โฮสต์เป็น PHP-only ใช้แพ็กเกจนี้ไม่ได้ ต้องย้ายไปโฮสต์ที่มี Setup Node.js App, VPS, หรือ Docker

**ขึ้นหน้า Passenger สีแดง**  
ดู `passenger-error.log` ในโฟลเดอร์แอป และ log ของ Node.js App  
ถ้าเขียนว่าหา `next` ไม่เจอ ให้ลบโฟลเดอร์ `node_modules` แล้วกด Run NPM Install  

**เปิดหน้าเว็บแล้ว 404 หรือ CSS หาย**  
แพ็กเกจนี้ build ให้รันที่ root โดเมน (`http://ktdevelop.com/`) ต้องใช้ zip ใหม่จาก `npm run pack:sharehost`  
ใน environment ต้อง**ไม่มี** `NEXT_PUBLIC_BASE_PATH=/webapp` (ลบทิ้งหรือเว้นว่าง) แล้ว Restart  
ถ้าเคยตั้งแอปไว้ที่ `ktdevelop.com/webapp` ให้แก้ Application URL เป็น `ktdevelop.com` (path ว่าง)  
ถ้ายังเห็นหน้าเก่าของโฮสต์ ให้ย้าย `index.html` / `index.php` เดิมออกจาก `public_html`

**เชื่อม MySQL ไม่ได้**  
ใช้ host `localhost` ชื่อ database/user แบบเต็มจาก cPanel และ user ถูกผูกกับ database แล้ว

**ล็อกอินแล้วออกทันที**  
ถ้ายังเป็น HTTP ต้องตั้ง `COOKIE_SECURE=false`  
ถ้าเป็น HTTPS ใช้ `COOKIE_SECURE=true` และ `TRUST_PROXY=true`

**หน่วยความจำเต็มตอน build บนโฮสต์**  
อย่า build บน Sharehost ให้แพ็กจากเครื่องคุณด้วย `npm run pack:sharehost`

**อัปเดตครั้งถัดไป**  
แพ็ก zip ใหม่ แล้วอัปโหลดทับ ยกเว้น `.env`, `.setup-complete`, และ `public/uploads`  
ถ้ามี migration ใหม่และไม่มี SSH ให้รัน SQL ใน phpMyAdmin หรือใช้เครื่องคุณชี้ DB ระยะไกลแล้ว `npm run db:migrate:prod`
