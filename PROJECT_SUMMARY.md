# 📊 TỔNG HỢP DỰ ÁN: Google Ads Auto Fill Extension

## 🎯 TỔNG QUAN DỰ ÁN

**Google Ads Auto Fill** là một Chrome Extension (Manifest V3) giúp tự động hóa việc điền dữ liệu quảng cáo Google Ads từ file Excel/CSV hoặc Google Sheet. Extension này giảm thiểu lỗi nhập liệu thủ công và tăng tốc độ triển khai quảng cáo hàng loạt.

### Mục tiêu chính:
- ✅ Tự động điền dữ liệu quảng cáo từ Excel/CSV/Google Sheet
- ✅ Hỗ trợ batch processing (nhiều quảng cáo cùng lúc)
- ✅ Giảm thiểu lỗi nhập liệu thủ công
- ✅ Tăng tốc độ triển khai quảng cáo

---

## 🚀 TÍNH NĂNG

### 1. Đọc dữ liệu từ nhiều nguồn
- **File Excel**: `.xlsx`, `.xls` (sử dụng SheetJS library)
- **File CSV**: `.csv` (parse trực tiếp)
- **Google Sheet**: Nhập link trực tiếp, tự động tải dữ liệu qua CSV export

### 2. Tự động điền các trường
Extension hỗ trợ điền các trường sau:
- Campaign Name (Tên chiến dịch)
- Budget (Ngân sách)
- Ad Group Name (Tên nhóm quảng cáo)
- Headline 1, 2, 3 (Dòng tiêu đề)
- Description 1, 2 (Nội dung mô tả)
- Final URL (URL cuối cùng)
- Display URL (URL hiển thị)
- Keywords (Từ khóa)
- Match Type (Loại khớp)
- CPC Bid (Giá thầu)
- Status (Trạng thái)

### 3. Giao diện người dùng
- **Tabbed Interface**: Chuyển đổi giữa "Upload File" và "Google Sheet"
- **Drag & Drop**: Kéo thả file trực tiếp vào extension
- **Progress Tracking**: Hiển thị tiến trình xử lý real-time
- **Error Handling**: Thông báo lỗi chi tiết và hướng dẫn khắc phục

---

## 🏗️ KIẾN TRÚC KỸ THUẬT

### Chrome Extension Architecture (Manifest V3)

```
┌─────────────────────────────────────────────────────────┐
│                    Chrome Extension                      │
├─────────────────────────────────────────────────────────┤
│                                                           │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────┐ │
│  │   Popup UI   │───▶│  Background  │───▶│  Content  │ │
│  │  (popup.js)  │    │  (service    │    │  Script   │ │
│  │              │    │   worker)    │    │(content.js)│ │
│  └──────────────┘    └──────────────┘    └───────────┘ │
│         │                    │                  │        │
│         │                    │                  │        │
│         └────────────────────┴──────────────────┘        │
│                          │                               │
│                          ▼                               │
│              ┌─────────────────────┐                    │
│              │  Google Ads Page     │                    │
│              │  (ads.google.com)    │                    │
│              └─────────────────────┘                    │
└─────────────────────────────────────────────────────────┘
```

### Luồng xử lý dữ liệu:

1. **User Input** → Popup nhận file/Google Sheet URL
2. **Data Processing** → Parse Excel/CSV/Google Sheet thành JSON
3. **Message Passing** → Gửi dữ liệu từ Popup → Content Script
4. **Form Filling** → Content Script điền dữ liệu vào Google Ads form
5. **Progress Updates** → Cập nhật tiến trình về Popup

---

## 📁 CẤU TRÚC DỰ ÁN

```
auto_fill_ads/
├── manifest.json                    # Extension manifest (Manifest V3)
├── popup.html                       # UI popup (tabbed interface)
├── popup.js                         # Logic popup (file upload, Google Sheet)
├── content.js                       # Content script (form filling)
├── background.js                    # Service worker (message routing)
├── selector-mapping.json            # CSS selectors cho Google Ads fields
│
├── libs/
│   └── xlsx.full.min.js            # SheetJS library (đọc Excel)
│
├── icons/                          # Extension icons (optional)
│   └── README.md
│
├── scripts/                        # Utility scripts
│   ├── download-sheetjs.ps1       # PowerShell script tải SheetJS
│   └── download-sheetjs.js        # Node.js script tải SheetJS
│
├── sample-data.csv                 # File mẫu dữ liệu
│
└── Documentation/
    ├── README.md                   # Hướng dẫn cơ bản
    ├── SETUP.md                    # Hướng dẫn cài đặt
    ├── QUICKSTART.md               # Hướng dẫn nhanh
    ├── TROUBLESHOOTING.md          # Xử lý lỗi chung
    ├── GOOGLE_SHEET_TROUBLESHOOTING.md  # Xử lý lỗi Google Sheet
    └── PROJECT_SUMMARY.md          # Tài liệu này
```

---

## 🔧 CÁC THÀNH PHẦN CHÍNH

### 1. **manifest.json**
- Định nghĩa extension properties, permissions, content scripts
- **Permissions**: `activeTab`, `storage`, `scripting`
- **Host Permissions**: `ads.google.com/*`, `docs.google.com/*`
- **Content Scripts**: Inject vào `ads.google.com` pages
- **Web Accessible Resources**: SheetJS library

### 2. **popup.html**
- Giao diện người dùng với tabbed interface
- **Tab 1**: Upload File (drag & drop hoặc click)
- **Tab 2**: Google Sheet (nhập link)
- Progress bar và status messages

### 3. **popup.js**
- **File Handling**: Đọc và parse CSV files
- **Google Sheet Integration**: 
  - Parse Google Sheet URL → Export URL
  - Download CSV data từ Google Sheets
  - Error handling chi tiết (403, 404, HTML responses, empty data)
- **Debouncing**: Tối ưu validation cho Google Sheet URL input
- **Message Passing**: Gửi dữ liệu đến Content Script

### 4. **content.js**
- **Dynamic Library Loading**: Tải SheetJS library khi cần
- **Selector Mapping**: Load và sử dụng selectors từ JSON
- **Form Filling**: 
  - Tìm elements bằng CSS selectors
  - Điền input fields (với React/Vue support)
  - Điền dropdowns/selects
  - Click buttons (Save, Add Ad)
- **Batch Processing**: Lặp qua từng dòng dữ liệu, tự động tạo quảng cáo mới

### 5. **background.js**
- Service worker đơn giản
- Forward progress messages từ Content Script → Popup

### 6. **selector-mapping.json**
- Mapping giữa field names và CSS selectors
- Hỗ trợ fallback selectors
- Index-based selectors cho Headlines/Descriptions (multiple fields)

---

## 📦 CÀI ĐẶT VÀ SETUP

### Yêu cầu:
- Google Chrome hoặc Chromium-based browser
- Node.js (để tải SheetJS library)

### Các bước cài đặt:

1. **Tải SheetJS Library**:
   ```powershell
   # Windows PowerShell
   Invoke-WebRequest -Uri "https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js" -OutFile "libs\xlsx.full.min.js"
   ```

2. **Load Extension vào Chrome**:
   - Mở `chrome://extensions/`
   - Bật "Developer mode"
   - Click "Load unpacked"
   - Chọn thư mục `auto_fill_ads`

3. **Kiểm tra**:
   - Extension icon xuất hiện trên toolbar
   - Click icon → Popup hiển thị

---

## 📖 HƯỚNG DẪN SỬ DỤNG

### Format dữ liệu Excel/CSV/Google Sheet:

**Các cột bắt buộc** (tên chính xác):
```
Campaign Name, Budget, Ad Group Name, Headline 1, Headline 2, Headline 3, 
Description 1, Description 2, Final URL, Display URL, Keywords, Match Type, 
CPC Bid, Status
```

**Ví dụ dữ liệu**:
```csv
Campaign Name,Budget,Ad Group Name,Headline 1,Headline 2,Headline 3,Description 1,Description 2,Final URL,Display URL,Keywords,Match Type,CPC Bid,Status
MyPham_ThuTest,1,DuongDaGroup,Đẹp hơn từng ngày,Dưỡng da trắng mịn,Tự tin toả sáng,Mỹ phẩm thiên nhiên an toàn,Dưỡng ẩm và tái tạo da,https://mypham.vn,mypham.vn,"mỹ phẩm, dưỡng da, skincare",BROAD,0.1,ENABLED
```

### Quy trình sử dụng:

1. **Chuẩn bị dữ liệu**: Tạo file Excel/CSV hoặc Google Sheet với format đúng
2. **Mở Google Ads**: Truy cập `https://ads.google.com` → Tạo quảng cáo mới
3. **Mở Extension**: Click icon extension trên toolbar
4. **Chọn nguồn dữ liệu**:
   - **Tab "Upload File"**: Kéo thả file hoặc click để chọn
   - **Tab "Google Sheet"**: Dán link Google Sheet (đã share với "Anyone with the link")
5. **Bắt đầu**: Click "Bắt đầu điền dữ liệu"
6. **Theo dõi**: Xem progress bar và status messages

---

## 🐛 XỬ LÝ LỖI

### Các lỗi thường gặp và cách khắc phục:

#### 1. **Extension không load được**
- **Lỗi**: "Could not load javascript 'libs/xlsx.full.min.js'"
- **Giải pháp**: Tải SheetJS library vào thư mục `libs/`
- **Lỗi**: "Manifest is not valid JSON"
- **Giải pháp**: Kiểm tra syntax JSON trong `manifest.json` (không có trailing comma)

#### 2. **Google Sheet không truy cập được**
- **Lỗi**: "Không có quyền truy cập" (403)
- **Giải pháp**: Share Google Sheet với "Anyone with the link" → "Viewer"
- **Lỗi**: "Google Sheet trống hoặc không có dữ liệu"
- **Giải pháp**: Đảm bảo sheet có ít nhất 1 dòng dữ liệu (không chỉ header)
- **Lỗi**: "URL không hợp lệ"
- **Giải pháp**: Copy link trực tiếp từ Google Sheets, không dùng shortened URL

#### 3. **Không điền được dữ liệu**
- **Nguyên nhân**: Selectors không khớp với Google Ads UI
- **Giải pháp**: 
  - Mở DevTools (F12) → Console để xem lỗi
  - Cập nhật selectors trong `selector-mapping.json`
  - Sử dụng `aria-label` hoặc `aria-labelledby` với wildcard

#### 4. **File Excel không đọc được**
- **Nguyên nhân**: SheetJS library chưa load
- **Giải pháp**: 
  - Kiểm tra `libs/xlsx.full.min.js` có tồn tại không
  - Thử với file CSV trước để test

---

## ✨ CẢI TIẾN GẦN ĐÂY

### 1. **Google Sheet Integration** (Mới nhất)
- ✅ Thêm tab "Google Sheet" trong popup
- ✅ Parse Google Sheet URL → Export URL (CSV format)
- ✅ Download và parse CSV data từ Google Sheets
- ✅ Error handling chi tiết:
  - 403 (Access denied)
  - 404 (Sheet not found)
  - HTML responses (login required)
  - Empty/unparsable data
- ✅ Debouncing cho URL input validation
- ✅ Tài liệu troubleshooting chi tiết

### 2. **Dynamic Library Loading**
- ✅ SheetJS library được load động trong Content Script
- ✅ Không cần declare trong `manifest.json` content_scripts
- ✅ Tránh lỗi extension loading khi library chưa có

### 3. **Enhanced CSV Parsing**
- ✅ Xử lý quoted fields với commas
- ✅ Xử lý escaped quotes
- ✅ Hỗ trợ nhiều loại newline characters
- ✅ Filter empty rows

### 4. **Improved Error Messages**
- ✅ Thông báo lỗi cụ thể và dễ hiểu
- ✅ Hướng dẫn khắc phục cho từng loại lỗi
- ✅ Console logging để debug

---

## 🔮 HƯỚNG PHÁT TRIỂN

### Tính năng có thể thêm:

1. **Selector Auto-Detection**:
   - Tự động phát hiện selectors mới khi Google Ads thay đổi UI
   - Machine learning để cải thiện accuracy

2. **Template System**:
   - Lưu và tái sử dụng các template quảng cáo
   - Variable substitution trong templates

3. **Validation & Preview**:
   - Validate dữ liệu trước khi điền
   - Preview quảng cáo trước khi submit

4. **Multi-language Support**:
   - Hỗ trợ nhiều ngôn ngữ cho UI
   - Auto-detect Google Ads language

5. **Scheduling**:
   - Lên lịch tự động điền quảng cáo
   - Batch processing với delay configurable

6. **Analytics**:
   - Track số lượng quảng cáo đã tạo
   - Thống kê success rate

---

## 📊 THỐNG KÊ DỰ ÁN

### Số lượng files:
- **Core files**: 5 (manifest, popup.html, popup.js, content.js, background.js)
- **Configuration**: 1 (selector-mapping.json)
- **Libraries**: 1 (xlsx.full.min.js)
- **Documentation**: 6 files
- **Scripts**: 2 (download utilities)

### Lines of code (ước tính):
- **popup.js**: ~540 lines
- **content.js**: ~450 lines
- **background.js**: ~20 lines
- **Total**: ~1000+ lines

### Dependencies:
- **SheetJS (xlsx)**: External library (CDN)
- **Chrome Extension APIs**: Native

---

## 🔐 BẢO MẬT & QUYỀN RIÊNG TƯ

### Permissions sử dụng:
- `activeTab`: Truy cập tab hiện tại (chỉ khi user click extension)
- `storage`: Lưu trữ cấu hình (chưa implement)
- `scripting`: Inject content script
- `host_permissions`: 
  - `ads.google.com/*`: Để điền form
  - `docs.google.com/*`: Để tải Google Sheet data

### Privacy:
- ✅ Không thu thập dữ liệu người dùng
- ✅ Không gửi dữ liệu đến server bên ngoài
- ✅ Tất cả xử lý local (client-side)
- ✅ Google Sheet data chỉ được tải trực tiếp từ Google (không qua proxy)

---

## 📝 LICENSE

MIT License - Tự do sử dụng và chỉnh sửa

---

## 🤝 ĐÓNG GÓP

Mọi đóng góp đều được chào đón! Các cách đóng góp:
- 🐛 Báo lỗi (Issues)
- 💡 Đề xuất tính năng (Feature requests)
- 🔧 Pull requests
- 📖 Cải thiện tài liệu

---

## 📧 LIÊN HỆ & HỖ TRỢ

- **Issues**: Tạo issue trên repository
- **Documentation**: Xem các file trong thư mục Documentation/
- **Troubleshooting**: 
  - `TROUBLESHOOTING.md` - Lỗi chung
  - `GOOGLE_SHEET_TROUBLESHOOTING.md` - Lỗi Google Sheet

---

**Cập nhật lần cuối**: 2024
**Version**: 1.0.0
**Status**: ✅ Production Ready


