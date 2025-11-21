# Google Ads Auto Fill - Chrome Extension

Chrome Extension tự động điền dữ liệu quảng cáo Google Ads từ file Excel hoặc Google Sheet.

## 🎯 Tính năng

- ✅ Đọc dữ liệu từ Excel (.xlsx, .xls) hoặc CSV
- ✅ Tự động điền các trường: Campaign, Ad Group, Headlines, Descriptions, URLs, Keywords, Match Type, CPC Bid, Status
- ✅ Hỗ trợ nhiều dòng quảng cáo (batch processing)
- ✅ Giảm thiểu lỗi nhập liệu thủ công
- ✅ Giao diện đẹp, dễ sử dụng

## 📋 Yêu cầu

- Google Chrome hoặc Chromium-based browser
- Node.js (để build extension)
- Quyền truy cập Google Ads

## 🚀 Cài đặt

### 1. Clone hoặc tải dự án

```bash
git clone <repository-url>
cd auto_fill_ads
```

### 2. Tải SheetJS library

```bash
npm install
npm run download-sheetjs
```

Hoặc tải thủ công từ: https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js
và đặt vào thư mục `libs/xlsx.full.min.js`

### 3. Tạo icons (tùy chọn)

Tạo thư mục `icons/` và thêm các file:
- `icon16.png` (16x16)
- `icon48.png` (48x48)
- `icon128.png` (128x128)

Hoặc sử dụng placeholder icons.

### 4. Load extension vào Chrome

1. Mở Chrome và vào `chrome://extensions/`
2. Bật "Developer mode" (góc trên bên phải)
3. Click "Load unpacked"
4. Chọn thư mục `auto_fill_ads`

## 📖 Hướng dẫn sử dụng

### 1. Chuẩn bị file Excel/CSV

File Excel/CSV cần có các cột sau (tên cột chính xác):

| Campaign Name | Budget | Ad Group Name | Headline 1 | Headline 2 | Headline 3 | Description 1 | Description 2 | Final URL | Display URL | Keywords | Match Type | CPC Bid | Status |
|---------------|--------|---------------|------------|------------|------------|---------------|---------------|-----------|-------------|----------|------------|---------|--------|

**Ví dụ dữ liệu:**

```
Campaign Name,Budget,Ad Group Name,Headline 1,Headline 2,Headline 3,Description 1,Description 2,Final URL,Display URL,Keywords,Match Type,CPC Bid,Status
MyPham_ThuTest,1,DuongDaGroup,Đẹp hơn từng ngày,Dưỡng da trắng mịn,Tự tin toả sáng,Mỹ phẩm thiên nhiên an toàn,Dưỡng ẩm và tái tạo da,https://mypham.vn,mypham.vn,"mỹ phẩm, dưỡng da, skincare",BROAD,0.1,ENABLED
TinhDau_ThuTest,1,TinhDauGroup,Không gian thơm ngát,Tự nhiên thư giãn,Tinh dầu nguyên chất,Hương thơm dễ chịu thư giãn,Tinh dầu tự nhiên nguyên chất,https://tinhdau.vn,tinhdau.vn,"tinh dầu, hương thơm, relax",BROAD,0.1,ENABLED
```

### 2. Sử dụng Extension

1. **Mở Google Ads**: Truy cập https://ads.google.com và điều hướng đến trang tạo quảng cáo mới
2. **Mở Extension**: Click vào icon extension trên thanh công cụ Chrome
3. **Upload file**: 
   - Kéo thả file Excel/CSV vào vùng upload
   - Hoặc click để chọn file
4. **Bắt đầu**: Click nút "Bắt đầu điền dữ liệu"
5. **Theo dõi**: Extension sẽ tự động điền từng quảng cáo và hiển thị tiến trình

### 3. Xử lý lỗi

- **Không tìm thấy field**: Kiểm tra selector mapping trong `selector-mapping.json`
- **Dữ liệu không điền**: Đảm bảo tên cột trong Excel khớp với yêu cầu
- **Extension không hoạt động**: Kiểm tra console (F12) để xem lỗi

## 🔧 Cấu trúc dự án

```
auto_fill_ads/
├── manifest.json              # Chrome Extension manifest
├── popup.html                 # UI popup
├── popup.js                   # Logic popup
├── content.js                 # Content script (điền dữ liệu)
├── background.js              # Service worker
├── selector-mapping.json      # Mapping selectors cho các field
├── libs/
│   └── xlsx.full.min.js       # SheetJS library (tải sau khi npm install)
├── icons/                     # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── scripts/
│   └── download-sheetjs.js    # Script tải SheetJS
├── package.json
└── README.md
```

## 🎨 Tùy chỉnh Selectors

Nếu Google Ads thay đổi UI, bạn có thể cập nhật selectors trong `selector-mapping.json`:

```json
{
  "fieldName": "Tên chiến dịch",
  "purpose": "Campaign Name",
  "suggestedSelector": "input[aria-label*='Campaign']",
  "fallbackSelectors": [
    "input[name*='campaign']",
    "#campaign-name"
  ],
  "type": "input"
}
```

## ⚠️ Lưu ý

1. **Selector động**: Google Ads sử dụng ID động, nên extension dùng `aria-label` và `aria-labelledby` với wildcard
2. **Delay**: Extension có delay giữa các thao tác để đảm bảo trang load đầy đủ
3. **Batch processing**: Extension sẽ tự động click "Add Ad" để tạo quảng cáo tiếp theo
4. **Testing**: Nên test với 1-2 quảng cáo trước khi chạy batch lớn

## 🐛 Troubleshooting

### Extension không load được
- Kiểm tra `manifest.json` có lỗi syntax không
- Đảm bảo SheetJS library đã được tải vào `libs/`

### Không điền được dữ liệu
- Mở DevTools (F12) và kiểm tra Console để xem lỗi
- Kiểm tra selectors trong `selector-mapping.json` có đúng không
- Đảm bảo đang ở đúng trang Google Ads (tạo quảng cáo mới)

### File Excel không đọc được
- Kiểm tra định dạng file (.xlsx, .xls, .csv)
- Đảm bảo SheetJS library đã được load
- Thử với file CSV trước để test

## 📝 License

MIT License

## 🤝 Đóng góp

Mọi đóng góp đều được chào đón! Vui lòng tạo issue hoặc pull request.

## 📧 Liên hệ

Nếu có vấn đề hoặc câu hỏi, vui lòng tạo issue trên repository.


