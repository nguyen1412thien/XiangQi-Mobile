# XiangQi-Mobile

Phiên bản đóng gói **Cờ Tướng (XiangQi)** cho **iOS** và **Android** sử dụng **Capacitor**, bọc lại từ `XiangQi-Web/web`.

## Chế độ hoạt động

- **Đánh Offline (Mặc định):** Đánh với máy (10 cấp độ AI) và chế độ 2 người chơi chạy hoàn toàn trên thiết bị qua Web Worker (`www/js/ai-worker.js` + `ai.js`), lưu ván cờ bằng `localStorage`.
- **Đánh Online (Chơi với bạn bè):** Khi chọn chế độ PvP, app tự kết nối tới server online (`https://xiangqi-server-uwks.onrender.com`).

## Cấu trúc thư mục

- `www/` — Mã nguồn giao diện web (HTML/CSS/JS/Assets) đóng gói vào app.
- `android/` — Project Android native (mở bằng Android Studio).
- `ios/` — Project iOS native dùng **Swift Package Manager (SPM)** (mở bằng Xcode).
- `capacitor.config.json` — Cấu hình Capacitor (`appId: com.xiangqi.mobile`, `appName: Cờ Tướng`).

## Hướng dẫn sử dụng

### 1. Đồng bộ code sau khi chỉnh sửa giao diện trong `www/`
```bash
npm run sync
```
*(Hoặc nếu muốn copy mới từ `../XiangQi-Web/web` sang `www/` rồi sync: `npm run sync:from-web`)*

### 2. Chạy trên Android
```bash
npm run android
```
Lệnh này mở thư mục `android/` trong **Android Studio** để build APK / chạy trên máy ảo hoặc điện thoại thật.

### 3. Chạy trên iOS (macOS + Xcode, dùng Swift Package Manager)
```bash
npm run ios
```
Lệnh `npm run ios` sẽ mở project (`ios/App/App.xcodeproj`) trong **Xcode** để build và chạy trên iPhone Simulator hoặc iPhone thật.
