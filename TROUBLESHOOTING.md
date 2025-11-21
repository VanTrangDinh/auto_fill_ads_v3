# Troubleshooting Guide

## ❌ Lỗi thường gặp và cách khắc phục

### 1. Extension không load vào Chrome

**Lỗi:** "Manifest file is missing or unreadable"

**Giải pháp:**
- Kiểm tra file `manifest.json` có tồn tại không
- Kiểm tra syntax JSON có đúng không (dùng JSON validator)
- Đảm bảo tất cả file được reference trong manifest đều tồn tại

---

### 2. "SheetJS library not loaded"

**Lỗi:** Console hiển thị: "SheetJS library not loaded"

**Giải pháp:**
1. Kiểm tra file `libs/xlsx.full.min.js` có tồn tại không
2. Nếu chưa có, chạy script tải:
   ```powershell
   .\scripts\download-sheetjs.ps1
   ```
3. Reload extension trong `chrome://extensions/`
4. Reload trang Google Ads

---

### 3. Không tìm thấy field để điền

**Lỗi:** Console hiển thị: "Could not find element for [field name]"

**Giải pháp:**
1. Mở DevTools (F12) → Console
2. Kiểm tra selector trong `selector-mapping.json` có đúng không
3. Inspect element trên Google Ads để tìm selector mới
4. Cập nhật `selector-mapping.json` với selector mới

**Cách tìm selector mới:**
```javascript
// Trong Console của Google Ads
// 1. Inspect element
// 2. Copy selector từ Elements tab
// 3. Hoặc dùng:
document.querySelector('input[aria-label*="Campaign"]')
```

---

### 4. Dữ liệu không điền vào form

**Lỗi:** Extension chạy nhưng không điền được dữ liệu

**Giải pháp:**
1. Kiểm tra tên cột trong Excel có khớp chính xác không:
   - `Campaign Name` (không phải `CampaignName` hay `campaign name`)
   - `Headline 1`, `Headline 2`, `Headline 3` (có khoảng trắng)
2. Kiểm tra dữ liệu có giá trị không (không phải empty)
3. Kiểm tra console để xem có lỗi JavaScript không

---

### 5. File Excel không đọc được

**Lỗi:** "Error parsing Excel file"

**Giải pháp:**
1. Kiểm tra định dạng file (.xlsx, .xls)
2. Thử convert sang CSV và test
3. Kiểm tra file có bị corrupt không
4. Đảm bảo SheetJS đã được load

---

### 6. Extension không phản hồi

**Lỗi:** Click button không có phản hồi

**Giải pháp:**
1. Kiểm tra đang ở đúng trang Google Ads không
2. Reload extension
3. Reload trang Google Ads
4. Kiểm tra Console để xem lỗi

---

### 7. Progress bar không cập nhật

**Lỗi:** Progress bar không hiển thị hoặc không cập nhật

**Giải pháp:**
- Đây có thể là vấn đề với message passing
- Kiểm tra Console để xem có lỗi không
- Extension vẫn hoạt động, chỉ progress bar không hiển thị

---

### 8. Multiple ads không tạo được

**Lỗi:** Chỉ tạo được 1 quảng cáo, không tạo được quảng cáo tiếp theo

**Giải pháp:**
1. Kiểm tra button "Add Ad" có được tìm thấy không
2. Có thể cần cập nhật selector cho button "Add Ad" trong code
3. Kiểm tra delay có đủ không (có thể cần tăng delay)

---

## 🔍 Debug Tips

### 1. Kiểm tra Console

Luôn mở DevTools (F12) → Console để xem:
- Lỗi JavaScript
- Log messages từ extension
- Warnings về selectors

### 2. Kiểm tra Network

Nếu có vấn đề với file loading:
- DevTools → Network tab
- Kiểm tra file `xlsx.full.min.js` có load không
- Kiểm tra `selector-mapping.json` có load không

### 3. Test từng bước

1. Test với 1 dòng dữ liệu trước
2. Test với CSV trước (đơn giản hơn Excel)
3. Kiểm tra từng field một

### 4. Inspect Elements

Sử dụng DevTools → Elements để:
- Tìm selector chính xác
- Kiểm tra element có tồn tại không
- Xem structure của form

---

## 📝 Checklist Debug

Khi gặp vấn đề, kiểm tra:

- [ ] SheetJS library đã được tải (`libs/xlsx.full.min.js`)
- [ ] Extension đã được load vào Chrome
- [ ] Đang ở đúng trang Google Ads (tạo quảng cáo mới)
- [ ] File Excel/CSV có format đúng
- [ ] Tên cột trong file khớp chính xác
- [ ] Console không có lỗi JavaScript
- [ ] Selectors trong `selector-mapping.json` đúng
- [ ] Dữ liệu trong file không empty

---

## 💡 Tips

1. **Luôn test với 1-2 quảng cáo trước** khi chạy batch lớn
2. **Backup dữ liệu** trước khi chạy automation
3. **Kiểm tra kết quả** sau mỗi batch để đảm bảo dữ liệu đúng
4. **Cập nhật selectors** nếu Google Ads thay đổi UI


