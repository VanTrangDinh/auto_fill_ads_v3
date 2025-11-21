# 🏗️ Kiến Trúc Extension

## 📁 Cấu Trúc Thư Mục

```
/extension
  ├─ manifest.json              # Manifest V3 configuration
  ├─ popup.html                 # Popup UI
  ├─ popup.js                   # Popup controller
  ├─ background.js              # Service worker
  ├─ content_script.js          # Main content script (entry point)
  ├─ libs/
  │   └─ xlsx.full.min.js       # SheetJS library for Excel parsing
  └─ utils/                     # Modules
       ├─ sheetLoader.js        # Load & parse Excel/Google Sheet
       ├─ matcher.js            # Fuzzy matching logic
       ├─ domWatcher.js         # DOM scanning & MutationObserver
       └─ autofill.js           # Auto-fill logic & state management
```

## 🔄 Luồng Hoạt Động

### 1. Khởi Tạo
```
User mở Google Ads page
  → content_script.js load
  → Initialize: Matcher, DOMWatcher, AutoFiller
  → Start DOM scanning
```

### 2. Load Dữ Liệu
```
User chọn file/Google Sheet trong popup
  → popup.js parse file
  → Send message to content_script.js
  → sheetLoader.js parse Excel/CSV/Google Sheet
  → autoFiller.loadRecords(data)
```

### 3. Auto-Fill Process
```
Auto-fill enabled
  → DOMWatcher scan elements
  → For each record:
     → For each field:
        → Matcher.matchElement()
        → AutoFiller.fillField()
        → Remove from fields_pending
     → If all fields filled:
        → Mark record as used
        → Move to next record
```

### 4. Dynamic DOM Handling
```
MutationObserver detects DOM changes
  → New elements added
  → DOMWatcher.on('onElementAdded')
  → AutoFiller.autoFillPage()
  → Fill remaining fields
```

## 📦 Modules

### 1. SheetLoader (`utils/sheetLoader.js`)
**Chức năng:**
- Load và parse Excel files (.xlsx, .xls)
- Load và parse CSV files
- Download và parse Google Sheets
- Convert data sang JSON format

**Methods:**
- `parseExcelFile(fileDataArray, fileName)`
- `parseCSV(text)`
- `downloadGoogleSheet(url)`
- `parseGoogleSheetUrl(url)`

### 2. Matcher (`utils/matcher.js`)
**Chức năng:**
- Match field names với DOM elements
- Fuzzy matching với Levenshtein distance
- Extract element info (name, id, aria-label, etc.)
- Validate values theo element type

**Methods:**
- `matchElement(elementInfo, fieldName, fieldValue)`
- `similarity(str1, str2)` - Tính độ tương đồng (0-1)
- `fuzzyMatch(text1, text2, threshold)`
- `extractElementInfo(element)`
- `validateValueForElement(elementInfo, value)`

**Matching Logic:**
1. Exact match (score: 1.0)
2. Keyword match (score: 0.9)
3. Fuzzy match 70-90% (score: 0.7-0.9)
4. Type-based match (score: 0.8-0.85)
5. Indexed fields match (Headline 1, 2, 3...)

### 3. DOMWatcher (`utils/domWatcher.js`)
**Chức năng:**
- Scan toàn bộ DOM để tìm form elements
- Theo dõi DOM changes với MutationObserver
- Extract element metadata
- Generate unique element IDs

**Methods:**
- `scanAllElements()` - Scan tất cả input/textarea/select
- `startObserving()` - Bật MutationObserver
- `stopObserving()` - Tắt MutationObserver
- `on(event, callback)` - Subscribe events
- `waitForElement(selector, timeout)`

**Events:**
- `onElementAdded` - Khi có element mới
- `onElementChanged` - Khi element thay đổi
- `onFormReady` - Khi form sẵn sàng

### 4. AutoFiller (`utils/autofill.js`)
**Chức năng:**
- Quản lý state (records, fields_pending, filledElements)
- Xử lý auto-fill logic
- Quản lý localStorage
- Tránh trùng lặp dữ liệu

**State Management:**
```javascript
{
  autoFillEnabled: boolean,
  currentRecordIndex: number,
  records: Array<Record>,
  recordsUsed: Array<number>,
  completedFields: Array<number>,
  filledElements: Set<string>,
  usedHeadlines: Set<string>,
  usedDescriptions: Set<string>,
  usedKeywords: Set<string>,
  fieldsPending: Map<number, Set<string>>
}
```

**Methods:**
- `loadRecords(data)` - Load records từ data
- `processRecord(record, index)` - Process và filter duplicates
- `autoFillPage()` - Fill toàn bộ trang với record hiện tại
- `fillField(element, elementInfo, fieldName, fieldValue)`
- `completeRecord(recordIndex)` - Đánh dấu record hoàn tất
- `setAutoFillEnabled(enabled)`

**Field Filling:**
- `fillInput(element, value)` - Fill input/textarea
- `fillSelect(element, value)` - Fill select dropdown
- `fillCheckbox(element, value)` - Fill checkbox
- `fillRadio(element, value)` - Fill radio button

## 🔄 State Flow

### Record Processing
```
Record 1 loaded
  → fields_pending = {headline_1, headline_2, description_1, ...}
  → Auto-fill starts
  → Fill headline_1 → Remove from fields_pending
  → Fill headline_2 → Remove from fields_pending
  → ... (continue for all fields)
  → fields_pending empty
  → Mark record as used
  → Move to Record 2
```

### Duplicate Detection
```
Before filling:
  → Check if headline in usedHeadlines
  → Check if description in usedDescriptions
  → Check if keyword in usedKeywords
  → If duplicate → Remove from record
  → If record empty → Skip record
```

### DOM Dynamic Handling
```
User checks checkbox
  → DOM changes (new fields appear)
  → MutationObserver detects
  → onElementAdded event fired
  → Scan new elements
  → Try to fill with current record
  → Continue filling remaining fields
```

## 💾 Storage

**LocalStorage Keys:**
- `autoFillEnabled` - Auto-fill enabled state
- `currentRecordIndex` - Current record index
- `recordsUsed` - Array of used record indices
- `completedFields` - Array of completed field indices
- `usedHeadlines` - Array of used headlines
- `usedDescriptions` - Array of used descriptions
- `usedKeywords` - Array of used keywords

## 📡 Message Passing

### Popup → Content Script
```javascript
{
  action: 'loadData',
  fileType: 'csv' | 'excel' | 'google_sheet',
  data: Array | null,
  fileData: Array | null,
  fileName: string | null,
  url: string | null
}
```

```javascript
{
  action: 'toggleAutoFill',
  enabled: boolean
}
```

```javascript
{
  action: 'getStatus'
}
```

```javascript
{
  action: 'reset'
}
```

```javascript
{
  action: 'manualFill'
}
```

### Content Script → Popup
```javascript
{
  success: boolean,
  recordCount?: number,
  error?: string,
  message?: string
}
```

```javascript
{
  success: boolean,
  status?: {
    autoFillEnabled: boolean,
    currentRecordIndex: number,
    totalRecords: number,
    recordsUsed: number,
    currentRecord: object | null
  }
}
```

## 🎯 Features

### ✅ Implemented
- ✅ Excel/CSV/Google Sheet loading
- ✅ DOM scanning
- ✅ Fuzzy matching
- ✅ MutationObserver for dynamic DOM
- ✅ State management
- ✅ Duplicate detection
- ✅ Multi-record processing
- ✅ Field pending tracking
- ✅ Auto-fill toggle
- ✅ Manual fill
- ✅ Reset function
- ✅ Status display

### 🔮 Future Enhancements
- [ ] Mapping configuration UI
- [ ] Field mapping editor
- [ ] Custom selectors editor
- [ ] Export/import configuration
- [ ] Batch processing status
- [ ] Error logging & reporting
- [ ] Undo functionality
- [ ] Preview before fill

