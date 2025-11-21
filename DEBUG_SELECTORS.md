# 🔍 Hướng dẫn Debug Selectors

Khi extension không tìm thấy elements, bạn cần tự tìm selectors mới. Đây là hướng dẫn chi tiết.

## 📋 Bước 1: Mở Developer Tools

1. Mở trang Google Ads (trang tạo quảng cáo mới)
2. Nhấn `F12` hoặc `Ctrl+Shift+I` (Windows) / `Cmd+Option+I` (Mac)
3. Chuyển sang tab **Console**

## 🔎 Bước 2: Tìm Element

### Cách 1: Inspect Element

1. Click chuột phải vào field cần điền (ví dụ: "Campaign Name")
2. Chọn **"Inspect"** hoặc **"Kiểm tra"**
3. Element sẽ được highlight trong Elements panel

### Cách 2: Tìm bằng Console

Mở Console và thử các lệnh sau:

```javascript
// Tìm tất cả inputs
document.querySelectorAll('input')

// Tìm input có aria-label chứa "campaign"
document.querySelectorAll('input[aria-label*="campaign" i]')

// Tìm input có aria-label chứa "chiến dịch"
document.querySelectorAll('input[aria-label*="chiến dịch" i]')

// Tìm input có aria-labelledby
document.querySelectorAll('input[aria-labelledby]')

// Tìm input có placeholder
document.querySelectorAll('input[placeholder]')
```

## 🎯 Bước 3: Xác định Selector tốt nhất

### Ưu tiên các selector:

1. **aria-label** (tốt nhất - ổn định):
   ```javascript
   input[aria-label*="Campaign Name" i]
   ```

2. **aria-labelledby** (tốt - nhưng có thể thay đổi):
   ```javascript
   input[aria-labelledby*="campaign" i]
   ```

3. **placeholder** (tạm được):
   ```javascript
   input[placeholder*="Enter campaign name" i]
   ```

4. **name attribute** (nếu có):
   ```javascript
   input[name="campaignName"]
   ```

5. **id** (ít khi dùng - thường thay đổi):
   ```javascript
   input#campaign-name-input
   ```

### Tránh các selector:

- ❌ `debugid` - Thay đổi theo session
- ❌ Class names phức tạp - Thay đổi thường xuyên
- ❌ XPath - Khó maintain
- ❌ Selector quá cụ thể - Dễ break

## 📝 Bước 4: Test Selector

Sau khi tìm được selector, test trong Console:

```javascript
// Test selector
const element = document.querySelector('input[aria-label*="Campaign Name" i]');
console.log('Found:', element);
console.log('Value:', element?.value);
console.log('Type:', element?.type);

// Thử điền giá trị
if (element) {
  element.value = 'Test Campaign';
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}
```

## 🔧 Bước 5: Cập nhật selector-mapping.json

Mở file `selector-mapping.json` và cập nhật:

```json
{
  "fieldName": "Tên chiến dịch",
  "purpose": "Campaign Name",
  "suggestedSelector": "input[aria-label*='Campaign Name' i]",
  "fallbackSelectors": [
    "input[aria-label*='chiến dịch' i]",
    "input[aria-labelledby*='campaign' i]",
    "input[name*='campaign' i]"
  ],
  "type": "input"
}
```

## 🎨 Ví dụ: Tìm Headline Fields

Headlines thường có nhiều fields (Headline 1, 2, 3). Cần tìm tất cả và xác định index:

```javascript
// Tìm tất cả headline inputs
const headlines = document.querySelectorAll('input[aria-label*="Headline" i]');
console.log('Found', headlines.length, 'headlines');

// Kiểm tra từng headline
headlines.forEach((el, index) => {
  console.log(`Headline ${index + 1}:`, el.getAttribute('aria-label'));
});
```

Sau đó trong `selector-mapping.json`:

```json
{
  "purpose": "Headline 1",
  "suggestedSelector": "input[aria-label*='Headline' i]",
  "type": "input",
  "index": 0
},
{
  "purpose": "Headline 2",
  "suggestedSelector": "input[aria-label*='Headline' i]",
  "type": "input",
  "index": 1
}
```

## 🐛 Troubleshooting

### Không tìm thấy element

1. **Kiểm tra page đã load xong chưa:**
   ```javascript
   // Đợi page load
   window.addEventListener('load', () => {
     console.log('Page loaded');
   });
   ```

2. **Kiểm tra element có trong DOM không:**
   ```javascript
   // Tìm tất cả inputs
   const allInputs = document.querySelectorAll('input');
   console.log('Total inputs:', allInputs.length);
   
   // In ra tất cả aria-labels
   allInputs.forEach((input, i) => {
     const label = input.getAttribute('aria-label');
     if (label) {
       console.log(`Input ${i}:`, label);
     }
   });
   ```

3. **Kiểm tra element có bị ẩn không:**
   ```javascript
   const element = document.querySelector('input[aria-label*="Campaign" i]');
   if (element) {
     console.log('Display:', window.getComputedStyle(element).display);
     console.log('Visibility:', window.getComputedStyle(element).visibility);
     console.log('Hidden:', element.hidden);
   }
   ```

### Element tìm thấy nhưng không điền được

1. **Thử các cách điền khác nhau:**
   ```javascript
   const element = document.querySelector('input[aria-label*="Campaign" i]');
   
   // Cách 1: Set value trực tiếp
   element.value = 'Test';
   
   // Cách 2: Trigger events
   element.dispatchEvent(new Event('input', { bubbles: true }));
   element.dispatchEvent(new Event('change', { bubbles: true }));
   
   // Cách 3: Dùng native setter (cho React/Vue)
   const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
     window.HTMLInputElement.prototype,
     'value'
   )?.set;
   if (nativeInputValueSetter) {
     nativeInputValueSetter.call(element, 'Test');
     element.dispatchEvent(new Event('input', { bubbles: true }));
   }
   
   // Cách 4: Focus và type (giống user)
   element.focus();
   element.select();
   document.execCommand('insertText', false, 'Test');
   ```

## 📚 Tài liệu tham khảo

- [MDN: CSS Selectors](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_Selectors)
- [MDN: aria-label](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-label)
- [Chrome DevTools Guide](https://developer.chrome.com/docs/devtools/)

## 💡 Tips

1. **Dùng `*=` thay vì `=`**: Cho phép tìm partial match
   ```javascript
   // ✅ Tốt - tìm "Campaign Name" hoặc "Campaign name"
   input[aria-label*="Campaign" i]
   
   // ❌ Không tốt - phải match chính xác
   input[aria-label="Campaign Name"]
   ```

2. **Dùng `i` flag**: Case-insensitive search
   ```javascript
   input[aria-label*="campaign" i]  // Tìm "Campaign", "CAMPAIGN", "campaign"
   ```

3. **Dùng fallback selectors**: Nếu selector chính không work, có backup
   ```json
   {
     "suggestedSelector": "input[aria-label*='Campaign' i]",
     "fallbackSelectors": [
       "input[aria-labelledby*='campaign' i]",
       "input[name*='campaign' i]"
     ]
   }
   ```

4. **Test trên nhiều browsers**: Selectors có thể khác nhau giữa Chrome và Edge

5. **Lưu screenshot**: Chụp màn hình khi tìm được selector để reference sau


