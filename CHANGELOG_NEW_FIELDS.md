# Changelog: Cập Nhật Fields Mới

## Tổng Quan
Đã cập nhật hệ thống để hỗ trợ **72 fields mới** từ cấu trúc Excel mới.

---

## 📋 Danh Sách Fields Mới

### 1. Basic Fields (7 fields)
- ✅ **Business Name** - Tên doanh nghiệp
- ✅ **Ad Group Name** - Tên nhóm quảng cáo (đã có)
- ✅ **Keyword Group (QC1/QC2)** - Keywords (match với "keyword" đã có)
- ✅ **Final URL (RSA)** - URL đích cho Responsive Search Ads
- ✅ **Max CPC** - Giá thầu tối đa
- ✅ **Daily Budget** - Ngân sách hằng ngày
- ✅ **Campaign Name** - Tên chiến dịch (đã có)

### 2. Indexed Fields

#### Headlines: 1-25 (25 fields)
- ✅ Tăng từ 15 lên **25 headlines**

#### Descriptions: 1-11 (11 fields)
- ✅ Tăng từ 4 lên **11 descriptions**

#### Paths: 1-2 (2 fields)
- ✅ **Path 1, Path 2** - Display URL paths

#### Sitelinks: 1-6 (24 fields)
- ✅ **Sitelink Title 1-6** - Văn bản liên kết trang web
- ✅ **Sitelink Desc1 1-6** - Dòng mô tả 1
- ✅ **Sitelink Desc2 1-6** - Dòng mô tả 2
- ✅ **Sitelink URL 1-6** - URL cuối cùng (trong sitelink)

#### SN Types: 1-3 (3 fields)
- ✅ **SN Types 1-3** - Structured Snippet Values

---

## 🔧 Các Thay Đổi Code

### 1. `utils/matcher.js`

#### a. Cập nhật `fieldKeywords`:
```javascript
// Thêm keywords cho các fields mới:
'business_name': ['business name', 'tên doanh nghiệp', ...]
'daily_budget': ['daily budget', 'ngân sách hằng ngày', ...]
'final_url_rsa': ['final url rsa', 'url cuối rsa', ...]
'max_cpc': ['max cpc', 'giá thầu tối đa', ...]
'path': ['path', 'đường dẫn', ...]
'sitelink_title': ['sitelink title', 'văn bản liên kết trang web', ...]
'sitelink_desc1': ['sitelink desc1', 'dòng mô tả 1', ...]
'sitelink_desc2': ['sitelink desc2', 'dòng mô tả 2', ...]
'sitelink_url': ['sitelink url', 'url sitelink', ...]
'sn_types': ['sn types', 'structured snippet', 'giá trị', ...]
```

#### b. Cập nhật `indexedFields`:
```javascript
'headline': { pattern: /headline|tiêu đề/i, maxIndex: 25 }, // ✅ Tăng từ 15
'description': { pattern: /description|mô tả/i, maxIndex: 11 }, // ✅ Tăng từ 4
'path': { pattern: /path|đường dẫn/i, maxIndex: 2 },
'sitelink_title': { pattern: /sitelink.*title|văn bản liên kết trang web/i, maxIndex: 6 },
'sitelink_desc1': { pattern: /sitelink.*desc1|dòng mô tả 1/i, maxIndex: 6 },
'sitelink_desc2': { pattern: /sitelink.*desc2|dòng mô tả 2/i, maxIndex: 6 },
'sitelink_url': { pattern: /sitelink.*url|url sitelink/i, maxIndex: 6 },
'sn_types': { pattern: /sn.*type|structured snippet|giá trị/i, maxIndex: 3 }
```

#### c. Thêm logic identify:
- ✅ Daily Budget phrase matching (priority cao hơn Budget)
- ✅ Path indexed fields matching
- ✅ Sitelink indexed fields matching (title, desc1, desc2, url)
- ✅ SN Types indexed fields matching

### 2. `utils/autofill.js`

#### a. Cập nhật `autoFillPage()`:
- ✅ Hỗ trợ indexed fields mới: path, sitelink, sn_types
- ✅ Logic matching cho tất cả indexed fields

#### b. Cập nhật `fillInputOnClick()`:
- ✅ Hỗ trợ indexed fields mới trong event-driven fill
- ✅ Track click order cho tất cả indexed fields

---

## 🎯 Keywords Mapping Chi Tiết

### Business Name
- `'business name'`, `'tên doanh nghiệp'`, `'ten doanh nghiep'`, `'business'`, `'doanh nghiệp'`, `'tên công ty'`

### Daily Budget
- `'daily budget'`, `'ngân sách hằng ngày'`, `'ngan sach hang ngay'`, `'ngân sách trung bình hằng ngày'`

### Final URL (RSA)
- `'final url rsa'`, `'url cuối rsa'`, `'url cuoi rsa'`, `'rsa'`, `'final url (rsa)'`

### Max CPC
- `'max cpc'`, `'giá thầu tối đa'`, `'gia thau toi da'`, `'max bid'`, `'giới hạn giá thầu cpc tối đa'`

### Path
- `'path'`, `'đường dẫn'`, `'duong dan'`, `'display path'`, `'đường dẫn hiển thị'`

### Sitelink Title
- `'sitelink title'`, `'văn bản liên kết trang web'`, `'van ban lien ket trang web'`, `'tiêu đề sitelink'`

### Sitelink Desc1
- `'sitelink desc1'`, `'dòng mô tả 1'`, `'dong mo ta 1'`, `'mô tả 1 sitelink'`, `'dòng mô tả 1 (khuyến nghị)'`

### Sitelink Desc2
- `'sitelink desc2'`, `'dòng mô tả 2'`, `'dong mo ta 2'`, `'mô tả 2 sitelink'`, `'dòng mô tả 2 (khuyến nghị)'`

### Sitelink URL
- `'sitelink url'`, `'url sitelink'`, `'url cuối cùng sitelink'`, `'url cuoi cung sitelink'`

### SN Types
- `'sn types'`, `'loại sn'`, `'loai sn'`, `'structured snippet'`, `'đoạn thông tin có cấu trúc'`, `'giá trị'`, `'gia tri'`, `'values'`

---

## ✅ Testing Checklist

- [ ] Test Business Name matching
- [ ] Test Daily Budget matching (priority cao hơn Budget)
- [ ] Test Final URL (RSA) matching
- [ ] Test Max CPC matching
- [ ] Test Headline 1-25 (tất cả 25 headlines)
- [ ] Test Description 1-11 (tất cả 11 descriptions)
- [ ] Test Path 1-2 matching
- [ ] Test Sitelink Title 1-6 matching
- [ ] Test Sitelink Desc1 1-6 matching
- [ ] Test Sitelink Desc2 1-6 matching
- [ ] Test Sitelink URL 1-6 matching
- [ ] Test SN Types 1-3 matching
- [ ] Test Keyword Group (QC1/QC2) matching với keyword field

---

## 📝 Notes

1. **Keyword Group (QC1/QC2)**: Sử dụng chung field "keyword" đã có, không cần field mới
2. **Daily Budget**: Có priority cao hơn Budget để tránh match nhầm
3. **Indexed Fields**: Tất cả indexed fields đều hỗ trợ matching theo index và click order
4. **Normalize**: Tất cả field names đều được normalize để match với nhiều format khác nhau

---

## 🚀 Next Steps

1. Test với file Excel mới có đầy đủ 72 fields
2. Verify matching accuracy cho từng field type
3. Test với Google Ads UI thực tế
4. Điều chỉnh keywords nếu cần thiết dựa trên kết quả test

---

**Cập nhật lần cuối**: 2024
**Version**: 2.1.0

