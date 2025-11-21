# 🚀 Google Ads Auto Fill Pro - Extension

Chrome Extension tự động điền form Google Ads từ Excel/Google Sheet với thuật toán matching thông minh.

## ✨ Tính Năng

### 🎯 Core Features
- ✅ **Load Excel/CSV/Google Sheet** - Hỗ trợ đầy đủ các định dạng
- ✅ **Fuzzy Matching** - Matching thông minh với Levenshtein distance (70-90%)
- ✅ **DOM Dynamic Handling** - MutationObserver theo dõi thay đổi DOM
- ✅ **Multi-Record Processing** - Xử lý nhiều records tự động
- ✅ **Duplicate Detection** - Tránh trùng lặp headlines/descriptions/keywords
- ✅ **State Management** - Quản lý state trong localStorage
- ✅ **Auto-Fill Toggle** - Bật/tắt auto-fill dễ dàng
- ✅ **Manual Fill** - Điền thủ công khi cần

### 🧠 Smart Features
- **Auto DOM Scanning** - Tự động scan tất cả form elements
- **Element Context Detection** - Phát hiện context (section/card)
- **Indexed Fields Support** - Hỗ trợ Headline 1, 2, 3... Description 1, 2...
- **Type Validation** - Validate URL, email, number tự động
- **Fallback Mechanisms** - 3 lớp fallback để tìm elements

## 📦 Cài Đặt

### 1. Load Extension vào Chrome

1. Mở Chrome và vào `chrome://extensions/`
2. Bật "Developer mode" (góc phải trên)
3. Click "Load unpacked"
4. Chọn thư mục `auto_fill_ads`

### 2. Kiểm Tra Installation

- Icon extension xuất hiện trên toolbar
- Click icon → Popup mở ra
- Không có lỗi trong Console

## 📖 Hướng Dẫn Sử Dụng

### Bước 1: Chuẩn Bị Dữ Liệu

**Format Excel/CSV:**
```
Campaign Name, Budget, Headline 1, Headline 2, Headline 3, Description 1, Description 2, Final URL, Keywords
Campaign 1, 100, H1, H2, H3, D1, D2, https://example.com, keyword1
Campaign 2, 200, H1, H2, H3, D1, D2, https://example2.com, keyword2
```

**Lưu ý:**
- Header row (dòng đầu) chứa tên cột
- Tên cột có thể là tiếng Anh hoặc tiếng Việt
- Hỗ trợ fuzzy matching (ví dụ: "Campaign Name", "Tên chiến dịch", "campaign_name" đều được)

### Bước 2: Load Dữ Liệu

**Option 1: Upload File**
1. Click icon extension
2. Tab "Upload File"
3. Click vào upload area hoặc kéo thả file
4. Chọn file Excel (.xlsx, .xls) hoặc CSV
5. Click "📥 Load Dữ Liệu"

**Option 2: Google Sheet**
1. Mở Google Sheet
2. Share → "Anyone with the link" → "Viewer"
3. Copy link
4. Tab "Google Sheet" trong popup
5. Dán link vào ô input
6. Click "📥 Load Dữ Liệu"

### Bước 3: Auto-Fill

1. Mở trang Google Ads (trang tạo campaign/ad mới)
2. Click icon extension
3. Bật toggle "Auto-Fill"
4. Extension sẽ tự động:
   - Scan DOM
   - Match fields với elements
   - Fill dữ liệu
   - Chuyển sang record tiếp theo khi hoàn tất

### Bước 4: Manual Fill (Optional)

Nếu muốn điền thủ công:
1. Click button "⚡ Điền Ngay"
2. Extension sẽ fill record hiện tại ngay lập tức

## 🎛️ UI Controls

### Auto-Fill Toggle
- **ON**: Auto-fill tự động chạy khi có elements mới
- **OFF**: Tắt auto-fill

### Status Display
- **📊 Records**: Tổng số records
- **✅ Đã dùng**: Số records đã hoàn tất
- **🔄 Đang xử lý**: Record hiện tại

### Buttons
- **📥 Load Dữ Liệu**: Load file/Google Sheet
- **⚡ Điền Ngay**: Fill record hiện tại ngay
- **🔄 Reset**: Reset toàn bộ state

## 🔧 Cấu Trúc Module

### 1. SheetLoader (`utils/sheetLoader.js`)
Load và parse dữ liệu từ Excel/CSV/Google Sheet

### 2. Matcher (`utils/matcher.js`)
Fuzzy matching logic với Levenshtein distance

### 3. DOMWatcher (`utils/domWatcher.js`)
DOM scanning và MutationObserver

### 4. AutoFiller (`utils/autofill.js`)
Auto-fill logic và state management

Xem chi tiết trong [ARCHITECTURE.md](./ARCHITECTURE.md)

## 🧪 Thuật Toán Matching

### Matching Levels

1. **Exact Match (Score: 1.0)**
   - Khớp chính xác tên field với element label

2. **Keyword Match (Score: 0.9)**
   - Khớp keywords (campaign, headline, description...)

3. **Fuzzy Match (Score: 0.7-0.9)**
   - Levenshtein distance ≥ 70%

4. **Type Match (Score: 0.8-0.85)**
   - Match theo element type (number, url, checkbox...)

5. **Indexed Match (Score: 0.9)**
   - Match indexed fields (Headline 1, 2, 3...)

### Matching Keywords

```javascript
{
  'campaign_name': ['campaign', 'chiến dịch', 'tên'],
  'budget': ['budget', 'ngân sách', 'spending'],
  'headline': ['headline', 'tiêu đề', 'title'],
  'description': ['description', 'mô tả', 'desc'],
  'final_url': ['final url', 'url cuối', 'destination'],
  // ... more
}
```

## 🔄 State Management

### LocalStorage Keys

```javascript
{
  autoFillEnabled: boolean,      // Auto-fill enabled
  currentRecordIndex: number,    // Current record
  recordsUsed: Array<number>,    // Completed records
  completedFields: Array<number>,// Completed fields
  usedHeadlines: Set<string>,    // Used headlines
  usedDescriptions: Set<string>, // Used descriptions
  usedKeywords: Set<string>      // Used keywords
}
```

### Field Pending Tracking

Mỗi record có `fields_pending` set:
- Khi field được fill → Remove khỏi set
- Khi set empty → Mark record as completed
- Chuyển sang record tiếp theo

## 🐛 Troubleshooting

### Extension không load được

**Kiểm tra:**
1. File `manifest.json` hợp lệ
2. Thư mục `libs/` có file `xlsx.full.min.js`
3. Không có lỗi trong Console (`chrome://extensions/` → "Errors")

### Không tìm thấy elements

**Giải pháp:**
1. Đảm bảo đang ở trang Google Ads (ads.google.com)
2. Đảm bảo form đã load xong (wait 2-3 giây)
3. Kiểm tra Console để xem log warnings
4. Thử "⚡ Điền Ngay" để force fill

### Dữ liệu không match

**Giải pháp:**
1. Kiểm tra tên cột trong Excel có đúng không
2. Extension hỗ trợ fuzzy matching, nhưng tên cột nên rõ ràng
3. Xem Console để xem matching score

### Auto-fill không chạy

**Kiểm tra:**
1. Toggle "Auto-Fill" đã bật chưa
2. Đã load dữ liệu chưa
3. Có records pending không
4. Đang ở trang Google Ads đúng không

## 📝 Notes

### Best Practices

1. **File Format**: 
   - Header row rõ ràng
   - Tên cột bằng tiếng Anh hoặc tiếng Việt
   - Tránh ký tự đặc biệt

2. **Data Quality**:
   - Không có dữ liệu trùng lặp
   - URLs hợp lệ
   - Headlines/Descriptions đúng format

3. **Usage**:
   - Load dữ liệu trước khi bật auto-fill
   - Đợi form load xong trước khi fill
   - Monitor Console để debug

### Limitations

- Extension cần quyền truy cập trang Google Ads
- Google Sheet phải được share "Anyone with the link"
- Một số field có thể không match nếu Google Ads thay đổi structure
- Dynamic elements cần thời gian load (delay 500ms)

## 🔐 Permissions

Extension yêu cầu:
- `storage`: Lưu state trong localStorage
- `activeTab`: Truy cập tab hiện tại
- `tabs`: Query tabs
- `host_permissions`: Truy cập Google Ads và Google Sheets

## 📚 Tài Liệu

- [ARCHITECTURE.md](./ARCHITECTURE.md) - Kiến trúc chi tiết
- [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) - Hướng dẫn troubleshooting

## 🆘 Support

Nếu gặp vấn đề:
1. Kiểm tra Console (F12)
2. Xem file TROUBLESHOOTING.md
3. Kiểm tra ARCHITECTURE.md để hiểu flow

## 📄 License

MIT License

---

**Version:** 2.0.0  
**Last Updated:** 2024

