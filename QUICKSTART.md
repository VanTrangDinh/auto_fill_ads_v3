# Quick Start Guide

## 🚀 Cài đặt nhanh (5 phút)

### Bước 1: Tải SheetJS Library

**Windows (PowerShell):**
```powershell
.\scripts\download-sheetjs.ps1
```

**Hoặc tải thủ công:**
1. Mở: https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js
2. Lưu vào: `libs/xlsx.full.min.js`

### Bước 2: Load Extension vào Chrome

1. Mở Chrome → `chrome://extensions/`
2. Bật **Developer mode** (góc trên bên phải)
3. Click **Load unpacked**
4. Chọn thư mục `auto_fill_ads`

### Bước 3: Test với file mẫu

1. Mở Google Ads: https://ads.google.com
2. Điều hướng đến trang tạo quảng cáo mới
3. Click icon extension trên thanh công cụ
4. Upload file `sample-data.csv`
5. Click **Bắt đầu điền dữ liệu**

## 📝 Format file Excel/CSV

File cần có các cột sau (tên cột chính xác):

```
Campaign Name, Budget, Ad Group Name, Headline 1, Headline 2, Headline 3, 
Description 1, Description 2, Final URL, Display URL, Keywords, Match Type, 
CPC Bid, Status
```

Xem file `sample-data.csv` để tham khảo format.

## ⚠️ Lưu ý quan trọng

1. **Icons**: Extension vẫn hoạt động nếu thiếu icons, chỉ không có icon đẹp
2. **Selectors**: Nếu Google Ads thay đổi UI, cần cập nhật `selector-mapping.json`
3. **Testing**: Luôn test với 1-2 quảng cáo trước khi chạy batch lớn
4. **Delays**: Extension có delay tự động để đảm bảo trang load đầy đủ

## 🐛 Troubleshooting

### Extension không load
- Kiểm tra `manifest.json` có lỗi không
- Đảm bảo SheetJS đã được tải vào `libs/`

### Không điền được dữ liệu
- Mở DevTools (F12) → Console để xem lỗi
- Kiểm tra selectors trong `selector-mapping.json`
- Đảm bảo đang ở đúng trang Google Ads (tạo quảng cáo mới)

### File Excel không đọc được
- Kiểm tra SheetJS đã được load chưa
- Thử với file CSV trước để test
- Kiểm tra format file có đúng không

## 📞 Hỗ trợ

Nếu gặp vấn đề, kiểm tra:
1. Console errors (F12)
2. Extension popup có hiển thị lỗi không
3. File format có đúng không


