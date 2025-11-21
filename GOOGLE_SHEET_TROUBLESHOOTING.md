# Hướng dẫn xử lý lỗi Google Sheet

## ❌ Lỗi: "Google Sheet không có dữ liệu hoặc không thể truy cập"

### Nguyên nhân và cách khắc phục:

#### 1. Google Sheet chưa được share đúng cách

**Triệu chứng:** Lỗi 403 hoặc "yêu cầu đăng nhập"

**Cách khắc phục:**
1. Mở Google Sheet của bạn
2. Click nút **"Share"** (góc trên bên phải)
3. Trong phần "Get link", chọn **"Anyone with the link"**
4. Chọn quyền **"Viewer"** (không cần Editor)
5. Click **"Copy link"**
6. Dán link vào extension

#### 2. Google Sheet trống hoặc chỉ có header

**Triệu chứng:** "Google Sheet chỉ có header, không có dữ liệu"

**Cách khắc phục:**
- Đảm bảo sheet có ít nhất 1 dòng dữ liệu (không chỉ header)
- Kiểm tra dữ liệu có trong sheet không

#### 3. Format dữ liệu không đúng

**Triệu chứng:** "Không thể parse dữ liệu"

**Cách khắc phục:**
- Đảm bảo sheet có các cột sau (tên chính xác):
  ```
  Campaign Name, Budget, Ad Group Name, Headline 1, Headline 2, Headline 3, 
  Description 1, Description 2, Final URL, Display URL, Keywords, Match Type, 
  CPC Bid, Status
  ```
- Không có dòng trống giữa header và dữ liệu
- Không có ký tự đặc biệt gây lỗi trong dữ liệu

#### 4. URL không đúng format

**Triệu chứng:** "URL không hợp lệ" hoặc "Lỗi parse URL"

**Cách khắc phục:**
- Đảm bảo URL có dạng: `https://docs.google.com/spreadsheets/d/...`
- Không dùng URL rút gọn (shortened URL)
- Copy link trực tiếp từ Google Sheets

#### 5. Sheet có nhiều tab (sheets)

**Cách khắc phục:**
- Extension sẽ tự động lấy tab đầu tiên (gid=0)
- Nếu muốn dùng tab khác, thêm `#gid=XXXX` vào cuối URL
- Để tìm gid của tab: Click vào tab → xem URL, số sau `#gid=` là ID của tab

### Debug Steps:

1. **Mở Console (F12)** trong extension popup để xem log:
   - Export URL được tạo
   - Response status
   - CSV preview
   - Parsed data

2. **Test URL trực tiếp:**
   - Mở URL export trong browser: 
     `https://docs.google.com/spreadsheets/d/{ID}/export?format=csv&gid=0`
   - Nếu thấy CSV data → URL đúng
   - Nếu thấy HTML/login page → chưa share đúng

3. **Kiểm tra format:**
   - Mở Google Sheet
   - File → Download → Comma-separated values (.csv)
   - Mở file CSV để kiểm tra format

### Ví dụ URL đúng:

```
https://docs.google.com/spreadsheets/d/1ABC123xyz/edit#gid=0
https://docs.google.com/spreadsheets/d/1ABC123xyz/edit
https://docs.google.com/spreadsheets/d/1ABC123xyz
```

Tất cả các format trên đều được hỗ trợ.

### Lưu ý:

- Extension cần quyền truy cập `docs.google.com` (đã có trong manifest)
- Google Sheet phải được share với "Anyone with the link"
- Dữ liệu phải có ít nhất 1 dòng (không chỉ header)
- Format CSV từ Google Sheets có thể khác với file CSV thông thường


