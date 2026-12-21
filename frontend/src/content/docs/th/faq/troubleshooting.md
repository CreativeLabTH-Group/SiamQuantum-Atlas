---
title: คำถามที่พบบ่อยและการแก้ไขปัญหา
description: แก้ไขปัญหาการเข้าสู่ระบบ ข้อผิดพลาด Google Sign-In คุกกี้เซสชัน ขีดจำกัดการอัปโหลดชุดข้อมูล และข้อผิดพลาดการส่งผลลัพธ์เบนช์มาร์ก
order: 1
section: faq
updated: 2026-12-18
---

รวมปัญหาที่พบบ่อยในการยืนยันตัวตน การอัปโหลดไฟล์ และการส่งผลลัพธ์บน SiamQuantum Atlas พร้อมรหัสสถานะ HTTP และรหัสข้อผิดพลาดจริงจาก API

## ปัญหาการเข้าสู่ระบบและเซสชัน

### คุกกี้ `sq_local_session` ไม่ถูกบันทึก

SiamQuantum Atlas เก็บเซสชันไว้ในคุกกี้ `sq_local_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, อายุ 30 วัน)

- **ใช้งานผ่าน HTTP บนเครื่องร่วมกับ `SESSION_COOKIE_SECURE=true`**: หากตั้งค่า `SESSION_COOKIE_SECURE=true` บนเซิร์ฟเวอร์แต่เข้าใช้งานผ่าน `http://localhost` เบราว์เซอร์จะปฏิเสธการเก็บหรือส่งคุกกี้ ทำให้คำขอทั้งหมดอยู่ในสถานะไม่ได้เข้าสู่ระบบ (`401`) ให้ตั้งค่า `SESSION_COOKIE_SECURE=false` สำหรับการพัฒนาบน HTTP และใช้ `true` เมื่อใช้งานผ่าน HTTPS จริง
- **การจำกัดอัตราการเรียก (Rate limiting)**: `POST /api/auth/local/login` และ `POST /api/auth/local/register` อนุญาตสูงสุด **10 ครั้งต่อ 10 นาที** หากเกินกำหนดจะได้รับ HTTP `429`

### Google Sign-In ล้มเหลวหรือไม่แสดงผล

- **ไม่ได้ตั้งค่า Client ID (`503 google_not_configured`)**: ยังไม่ได้กำหนด `GOOGLE_CLIENT_ID` บนเซิร์ฟเวอร์ ทำให้ `GET /api/auth/config` คืนค่า `google_oauth_available: false`
- **Origin ไม่ตรงใน Google Identity Services**: ต้องเพิ่ม Origin ที่ใช้งานจริง (เช่น `http://localhost:5173` หรือโดเมน `https://` ของคุณ) ลงใน **Authorized JavaScript origins** ใน Google Cloud Console สำหรับ OAuth 2.0 Client ID นั้น
- **ข้อผิดพลาดจากการตรวจสอบโทเค็น**:
  - `401 google_invalid`: Google ID token ไม่ผ่านการตรวจสอบจาก `oauth2.googleapis.com/tokeninfo` หรือค่า `aud` ไม่ตรงกับ `GOOGLE_CLIENT_ID`
  - `401 google_email_unverified`: บัญชี Google ดังกล่าวยังไม่ได้ยืนยันอีเมล

### รหัสข้อผิดพลาดด้านการยืนยันตัวตนที่พบบ่อย

| HTTP | รหัสข้อผิดพลาด | สาเหตุและวิธีแก้ไข |
| --- | --- | --- |
| `400` | `reset_token_invalid` | โทเค็นรีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว (โทเค็นมีอายุ 30 นาที) |
| `401` | `auth_invalid` | อีเมลหรือรหัสผ่านไม่ถูกต้อง (รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร) |
| `409` | `email_exists` | มีบัญชีที่ใช้อีเมลนี้อยู่แล้ว ให้เข้าสู่ระบบหรือรีเซ็ตรหัสผ่าน |
| `409` | `handle_taken` | ชื่อ handle ที่ระบุถูกใช้งานโดยนักวิจัยท่านอื่นแล้ว |
| `422` | `profile_invalid` | ข้อมูลโปรไฟล์ไม่ถูกต้อง (เช่น `handle` ต้องตรงตามรูปแบบ `^[a-z0-9_-]{3,30}$`) |

> [!WARNING]
> ห้ามเปิดเผยคุกกี้ `sq_local_session` หรือโทเค็นรีเซ็ตรหัสผ่านให้ผู้อื่น ในโหมดใช้งานจริง (`NODE_ENV=production`) `/api/auth/local/forgot-password` จะไม่ส่งคืนค่า `reset_token` ใน JSON response

## ขีดจำกัดและข้อผิดพลาดการอัปโหลดชุดข้อมูล

ไฟล์ชุดข้อมูลที่อัปโหลดผ่าน `POST /api/datasets/:slug/versions` จะถูกตรวจสอบก่อนจัดเก็บ:

- **ขนาดไฟล์สูงสุด**: ไฟล์ต้องมีขนาดระหว่าง **1 ไบต์ ถึง 50 MB** (`422 dataset_file_size_invalid`)
- **สิทธิ์เจ้าของ**: เฉพาะเจ้าของชุดข้อมูลเท่านั้นที่สามารถเผยแพร่เวอร์ชันใหม่ได้ (`403 dataset_forbidden`)
- **Slug และเวอร์ชันซ้ำ**: slug ซ้ำจะคืนค่า `409 dataset_slug_taken` และแท็กเวอร์ชันซ้ำในชุดข้อมูลเดียวกันจะคืนค่า `409 dataset_version_exists`
- **พื้นที่จัดเก็บและความสมบูรณ์ของไฟล์**:
  - `503 storage_not_configured`: ยังไม่ได้ตั้งค่า Object Storage (R2/Local storage) บนเซิร์ฟเวอร์
  - `500 dataset_artifact_corrupted`: การตรวจสอบ SHA-256 ล้มเหลวเมื่ออ่านไฟล์กลับมาจากพื้นที่จัดเก็บ

## ข้อผิดพลาดการส่งผลลัพธ์เบนช์มาร์กและการแข่งขัน

การส่งผลลัพธ์ไปยัง `POST /api/benchmarks/:slug/submissions` มีการตรวจสอบช่วงเวลา รูปแบบ ขนาดไฟล์ และโควตาอย่างเข้มงวด:

- **ขนาดไฟล์สูงสุด**: ไฟล์ต้องมีขนาดระหว่าง **1 ไบต์ ถึง 25 MB** (`422 benchmark_file_size_invalid`)
- **รูปแบบไฟล์ที่รองรับ**: รองรับเฉพาะไฟล์ **CSV, TSV, JSON, JSONL หรือ QASM** (`422 benchmark_file_type_invalid`)
- **ช่วงเวลาและสถานะการเปิดรับ**:
  - `409 benchmark_closed`: เบนช์มาร์กหรือการแข่งขันไม่ได้เปิดรับการส่งผลลัพธ์
  - `409 benchmark_not_started`: ยังไม่ถึงเวลาเริ่มต้น (`starts_at`)
  - `409 benchmark_ended`: เลยเวลาสิ้นสุด (`ends_at`) แล้ว
- **โควตาและสมาชิกทีม**:
  - `403 team_membership_required`: มีการส่ง `team_id` โดยที่ผู้ใช้ยังไม่ได้มีสถานะ `accepted` ในทีมนั้น
  - `409 benchmark_submission_limit_exceeded`: ผู้ใช้หรือทีมส่งครบตามจำนวน `submission_limit_per_user` หรือ `submission_limit_per_team` แล้ว (รายการที่ถูกตัดสิทธิ์ `disqualified` จะไม่ถูกนับรวม)
- **ข้อผิดพลาดจากตัวตรวจคะแนน (`422 benchmark_submission_invalid`)**: ไม่ได้ระบุ `title` (1–200 ตัวอักษร), `notes` ยาวเกิน 2,000 ตัวอักษร หรือไฟล์ไม่ผ่านการตรวจสอบโครงสร้าง/ตัวชี้วัด

> [!TIP]
> ตรวจสอบแท็บ **Overview** และ **Rules** ของเบนช์มาร์กก่อนอัปโหลดทุกครั้ง เพื่อดูรูปแบบไฟล์ที่กำหนด (CSV/TSV/JSON/JSONL/QASM) คอลัมน์เป้าหมาย และขีดจำกัดการส่งต่อผู้ใช้หรือต่อทีม
