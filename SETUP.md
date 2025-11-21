# Hướng dẫn Setup

## Bước 1: Tải SheetJS Library

### Cách 1: Sử dụng npm script (khuyến nghị)

```bash
npm install
npm run download-sheetjs
```

### Cách 2: Tải thủ công

1. Truy cập: https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js
2. Lưu file vào thư mục `libs/xlsx.full.min.js`

### Cách 3: Sử dụng PowerShell (Windows)

```powershell
Invoke-WebRequest -Uri "https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js" -OutFile "libs\xlsx.full.min.js"
```

## Bước 2: Tạo Icons

Extension cần 3 file icon:
- `icons/icon16.png` (16x16 pixels)
- `icons/icon48.png` (48x48 pixels)  
- `icons/icon128.png` (128x128 pixels)

Bạn có thể:
1. Tạo icons bằng tool online: https://www.favicon-generator.org/
2. Hoặc sử dụng placeholder icons (extension vẫn hoạt động nhưng không có icon)

## Bước 3: Load Extension vào Chrome

1. Mở Chrome
2. Vào `chrome://extensions/`
3. Bật "Developer mode" (góc trên bên phải)
4. Click "Load unpacked"
5. Chọn thư mục `auto_fill_ads`

## Bước 4: Test Extension

1. Mở Google Ads: https://ads.google.com
2. Điều hướng đến trang tạo quảng cáo mới
3. Click icon extension trên thanh công cụ
4. Upload file `sample-data.csv` để test

## Troubleshooting

### Lỗi: "SheetJS library not loaded"
- Đảm bảo file `libs/xlsx.full.min.js` đã được tải
- Kiểm tra file có tồn tại không

### Lỗi: "Extension icons not found"
- Extension vẫn hoạt động, chỉ thiếu icon
- Tạo icons hoặc bỏ qua (không ảnh hưởng chức năng)


