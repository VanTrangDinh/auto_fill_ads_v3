/**
 * Sheet Loader Module
 * Xử lý việc load và parse dữ liệu từ Excel/Google Sheet
 */

class SheetLoader {
  constructor() {
    this.xlsxLoaded = false;
  }

  /**
   * Load SheetJS library nếu chưa load
   */
  async loadSheetJS() {
    if (this.xlsxLoaded || typeof XLSX !== 'undefined') {
      this.xlsxLoaded = true;
      return true;
    }

    try {
      // SheetJS đã được inject qua content_scripts trong manifest
      if (typeof XLSX !== 'undefined') {
        this.xlsxLoaded = true;
        return true;
      }

      // Fallback: load động nếu cần
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('libs/xlsx.full.min.js');
      document.head.appendChild(script);

      return new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          if (typeof XLSX !== 'undefined') {
            clearInterval(checkInterval);
            this.xlsxLoaded = true;
            resolve(true);
          }
        }, 100);

        setTimeout(() => {
          clearInterval(checkInterval);
          if (typeof XLSX === 'undefined') {
            resolve(false);
          }
        }, 5000);
      });
    } catch (error) {
      console.error('Error loading SheetJS:', error);
      return false;
    }
  }

  /**
   * Parse Excel file (xlsx, xls)
   * Viết lại từ đầu - tập trung từng bước
   */
  async parseExcelFile(fileDataArray, fileName) {
    // ✅ LOG NGAY ĐẦU HÀM - ĐẢM BẢO HÀM ĐƯỢC GỌI
    console.log(`\n\n\n[SheetLoader] ========================================`);
    console.log(`[SheetLoader] 🚀🚀🚀 HÀM parseExcelFile ĐƯỢC GỌI 🚀🚀🚀`);
    console.log(`[SheetLoader] File name: ${fileName}`);
    console.log(`[SheetLoader] File data length: ${fileDataArray ? fileDataArray.length : 0}`);
    console.log(`[SheetLoader] File data type: ${Array.isArray(fileDataArray) ? 'Array' : typeof fileDataArray}`);
    console.log(`[SheetLoader] ========================================\n\n\n`);
    
    try {
      // BƯỚC 1: Load SheetJS
      console.log(`[SheetLoader] BƯỚC 1: Loading SheetJS...`);
      const loaded = await this.loadSheetJS();
      if (!loaded || typeof XLSX === 'undefined') {
        throw new Error('SheetJS library not loaded');
      }
      console.log(`[SheetLoader] ✅ SheetJS loaded`);

      // BƯỚC 2: Đọc Excel file
      console.log(`[SheetLoader] BƯỚC 2: Reading Excel file...`);
      const uint8Array = new Uint8Array(fileDataArray);
      const arrayBuffer = uint8Array.buffer;
      const workbook = XLSX.read(arrayBuffer, { 
        type: 'array',
        cellFormula: false,
        cellDates: true,
        cellStyles: false,
        sheetStubs: false
      });
      console.log(`[SheetLoader] ✅ Excel loaded. Sheets: ${workbook.SheetNames.join(', ')}`);

      // BƯỚC 3: Tìm sheet "Campaign Master"
      console.log(`[SheetLoader] BƯỚC 3: Finding "Campaign Master" sheet...`);
      const targetSheetName = 'Campaign Master';
      let targetSheet = null;
      
      for (const sheetName of workbook.SheetNames) {
        if (sheetName.trim().toLowerCase() === targetSheetName.toLowerCase()) {
          targetSheet = workbook.Sheets[sheetName];
          console.log(`[SheetLoader] ✅ Found sheet: "${sheetName}"`);
          break;
        }
      }
      
      if (!targetSheet) {
        throw new Error(`Sheet "${targetSheetName}" không tồn tại. Các sheet có sẵn: ${workbook.SheetNames.join(', ')}`);
      }

      // BƯỚC 4: Đọc header row (row 1 trong Excel = row 0 trong code)
      console.log(`[SheetLoader] BƯỚC 4: Reading headers...`);
      const initialRange = XLSX.utils.decode_range(targetSheet['!ref'] || 'A1');
      console.log(`[SheetLoader] Range: ${targetSheet['!ref']}`);
      const headerRow = 0;
      const allHeaderFields = [];
      
      // Tìm column cuối cùng có header
      let maxCol = initialRange.e.c;
      const maxScanCol = Math.min(Math.max(initialRange.e.c, 72), 100);
      for (let col = initialRange.s.c; col <= maxScanCol; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: headerRow, c: col });
        const cell = targetSheet[cellAddress];
        if (cell && cell.v) {
          const headerValue = cell.v.toString().trim();
          if (headerValue) {
            maxCol = Math.max(maxCol, col);
          }
        }
      }
      maxCol = Math.max(maxCol + 5, initialRange.e.c);
      
      // Đọc tất cả header fields
      for (let col = initialRange.s.c; col <= maxCol; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: headerRow, c: col });
        const cell = targetSheet[cellAddress];
        if (cell && cell.v) {
          const headerValue = cell.v.toString().trim();
          allHeaderFields.push(headerValue || `Column_${col + 1}`);
        } else {
          allHeaderFields.push(`Column_${col + 1}`);
        }
      }
      console.log(`[SheetLoader] ✅ Headers: ${allHeaderFields.length} fields`);

      // BƯỚC 5: Đọc data rows (bắt đầu từ row 2 trong Excel = row 1 trong code)
      console.log(`[SheetLoader] BƯỚC 5: Reading data rows...`);
      const jsonData = [];
      const dataStartRow = Math.max(initialRange.s.r + 1, 1);
      console.log(`[SheetLoader] Reading rows ${dataStartRow} to ${initialRange.e.r}`);
      const range = {
        s: { r: initialRange.s.r, c: initialRange.s.c },
        e: { r: initialRange.e.r, c: maxCol }
      };

      for (let row = dataStartRow; row <= range.e.r; row++) {
        const rowData = {};
        
        allHeaderFields.forEach((fieldName, colIndex) => {
          const cellAddress = XLSX.utils.encode_cell({ r: row, c: range.s.c + colIndex });
          const cell = targetSheet[cellAddress];
          
          let cellValue = null;
          
          if (cell) {
            // Ưu tiên: cell.v (calculated value) > cell.w (formatted text)
            if (cell.v !== undefined && cell.v !== null) {
              cellValue = cell.v;
            } else if (cell.w !== undefined && cell.w !== null && cell.w.trim() !== '') {
              // Check nếu cell.w là formula string
              const isFormulaString = cell.w.trim().startsWith('=') || 
                                     /^'[^']+'![A-Z$]+\d+/.test(cell.w.trim());
              if (!isFormulaString) {
                cellValue = cell.w;
              }
            }
          }
          
          // Convert to string
          if (cellValue !== null) {
            rowData[fieldName] = cellValue.toString().trim();
          } else {
            rowData[fieldName] = null;
          }
        });
        
        // Chỉ thêm row nếu có ít nhất một field có giá trị
        const hasData = Object.values(rowData).some(val => val !== null && val.toString().trim() !== '');
        if (hasData) {
          jsonData.push(rowData);
        }
      }
      console.log(`[SheetLoader] ✅ Read ${jsonData.length} rows`);

      // BƯỚC 6: LOG RAW DATA (chỉ log row đầu tiên để debug)
      console.log(`\n[SheetLoader] ========================================`);
      console.log(`[SheetLoader] 📋 RAW DATA TỪ EXCEL - ROW 1:`);
      console.log(`[SheetLoader] ========================================`);
      if (jsonData.length > 0) {
        Object.entries(jsonData[0]).forEach(([fieldName, value]) => {
          const displayValue = value === null ? '(null)' : 
                             value === undefined ? '(undefined)' : 
                             value.toString().trim() === '' ? '(empty)' : 
                             value.toString();
          const marker = (value && value.toString().trim() !== '') ? '✅' : '  ';
          console.log(`${marker} [SheetLoader] ${fieldName}: "${displayValue}"`);
        });
      }
      console.log(`[SheetLoader] ========================================\n`);

      // BƯỚC 7: FILTER
      const MIN_FIELD_PERCENTAGE = 0.5;
      const MIN_ABSOLUTE_FIELDS = 10;
      const expectedFieldCount = jsonData.length > 0 ? Object.keys(jsonData[0]).length : 0;
      const minRequiredFields = expectedFieldCount > 0 
        ? Math.max(MIN_ABSOLUTE_FIELDS, Math.floor(expectedFieldCount * MIN_FIELD_PERCENTAGE))
        : MIN_ABSOLUTE_FIELDS;

      const filteredData = jsonData.filter((row, index) => {
        let validFieldCount = 0;
        let hasSuspiciousValue = false;
        
        for (const [fieldName, value] of Object.entries(row)) {
          if (value !== null && value !== undefined) {
            const strValue = value.toString().trim();
            if (strValue.length > 0) {
              validFieldCount++;
              
              // Detect suspicious values
              const isUrlField = fieldName.toLowerCase().includes('url') || 
                                fieldName.toLowerCase().includes('link');
              const hasMultipleCommas = (strValue.match(/,/g) || []).length >= 3;
              const hasConsecutiveCommas = strValue.includes(',,') || strValue.startsWith(',');
              const hasUrlInNonUrlField = !isUrlField && /https?:\/\//.test(strValue);
              const isTooLong = strValue.length > 200 && !isUrlField;
              
              if (hasConsecutiveCommas || (hasMultipleCommas && hasUrlInNonUrlField) || isTooLong) {
                hasSuspiciousValue = true;
              }
            }
          }
        }
        
        if (validFieldCount === 0 || hasSuspiciousValue || validFieldCount < minRequiredFields) {
          return false;
        }
        
        return true;
      });

      return filteredData;
    } catch (error) {
      console.error('[SheetLoader] ❌ Error parsing Excel file:', error);
      throw error;
    }
  }

  /**
   * Parse CSV text
   */
  parseCSV(text) {
    // ✅ LOG NGAY ĐẦU HÀM
    console.log(`\n\n\n[SheetLoader] ========================================`);
    console.log(`[SheetLoader] 🚀🚀🚀 HÀM parseCSV ĐƯỢC GỌI 🚀🚀🚀`);
    console.log(`[SheetLoader] Text length: ${text ? text.length : 0}`);
    console.log(`[SheetLoader] Text preview (first 500 chars): ${text ? text.substring(0, 500) : '(null)'}`);
    console.log(`[SheetLoader] ========================================\n\n\n`);
    
    if (!text || text.trim().length === 0) {
      return [];
    }

    // ✅ QUAN TRỌNG: Parse CSV lines đúng cách - xử lý newlines bên trong quoted fields
    // Không thể đơn giản split bằng \n vì quoted fields có thể chứa newlines
    const lines = [];
    let currentLine = '';
    let inQuotes = false;
    
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];
      
      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          // Escaped quote
          currentLine += '"';
          i++; // Skip next quote
        } else {
          // Toggle quote state
          inQuotes = !inQuotes;
          currentLine += char;
        }
      } else if ((char === '\n' || char === '\r') && !inQuotes) {
        // Real line break (not inside quotes)
        if (currentLine.trim()) {
          lines.push(currentLine);
        }
        currentLine = '';
        // Skip \r\n combination
        if (char === '\r' && nextChar === '\n') {
          i++;
        }
      } else {
        currentLine += char;
      }
    }
    
    // Push last line
    if (currentLine.trim()) {
      lines.push(currentLine);
    }
    
    console.log(`[SheetLoader] 📋 CSV lines: ${lines.length}`);
    console.log(`[SheetLoader] 📋 First line (header): ${lines[0] ? lines[0].substring(0, 200) : '(empty)'}`);
    
    if (lines.length < 2) {
      return [];
    }

    // Parse CSV line handling quoted values
    // ✅ QUAN TRỌNG: Xử lý đúng trường hợp quoted field chứa nhiều quoted strings bên trong
    // Ví dụ: Keyword field = """Aromely coupon"", ""Aromely coupon code"", ..."" 
    // → Đây là MỘT field duy nhất, không tách thành nhiều fields
    // 
    // CSV Format:
    // - Field có thể được quote: "field value"
    // - Trong quoted field, quote được escape bằng double quote: ""
    // - Commas bên trong quoted field KHÔNG phải là field separator
    function parseCSVLine(line) {
      const result = [];
      let current = '';
      let inQuotes = false;
      let i = 0;
      
      while (i < line.length) {
        const char = line[i];
        
        if (char === '"') {
          // Check for escaped quote (double quote "" inside quoted field)
          if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
            // Escaped quote inside quoted value - add single quote to current
            current += '"';
            i += 2; // Skip both quotes
            continue;
          } else {
            // Toggle quote state
            // ✅ QUAN TRỌNG: Khi toggle, vẫn thêm quote vào current để giữ nguyên format
            // Vì đây là quote của field, không phải quote bên trong
            inQuotes = !inQuotes;
            current += char;
            i++;
            continue;
          }
        } else if (char === ',' && !inQuotes) {
          // ✅ QUAN TRỌNG: Chỉ tách field khi KHÔNG trong quotes
          // Field separator - push current field and start new one
          result.push(current);
          current = '';
          i++;
          continue;
        } else {
          // Regular character (bao gồm cả commas bên trong quoted field)
          current += char;
          i++;
        }
      }
      
      // Push the last field (nếu line không kết thúc bằng comma)
      if (current.length > 0 || line.endsWith(',')) {
        result.push(current);
      }
      
      return result;
    }

    // Parse header
    const headers = parseCSVLine(lines[0]).map(h => h.replace(/^"|"$/g, ''));
    
    console.log(`[SheetLoader] 📋 Headers (${headers.length}): ${headers.join(', ')}`);
    
    if (headers.length === 0) {
      return [];
    }
    
    // Parse data rows
    const data = [];
    console.log(`[SheetLoader] 📋 Parsing ${lines.length - 1} data rows...`);
    
    for (let i = 1; i < lines.length; i++) {
      const rawValues = parseCSVLine(lines[i]);
      
      // ✅ LOG chi tiết cho row đầu tiên để debug TRƯỚC KHI clean
      const isFirstRow = i === 1;
      if (isFirstRow) {
        console.log(`[SheetLoader] 📋 Parsing row ${i + 1} (first data row)...`);
        console.log(`[SheetLoader] 📋 Raw CSV line length: ${lines[i].length}`);
        console.log(`[SheetLoader] 📋 Raw CSV line (first 500 chars): ${lines[i].substring(0, 500)}...`);
        console.log(`[SheetLoader] 📋 Raw CSV line (last 200 chars): ...${lines[i].substring(Math.max(0, lines[i].length - 200))}`);
        console.log(`[SheetLoader] 📋 Raw parsed values count (before cleaning): ${rawValues.length}`);
        console.log(`[SheetLoader] 📋 Raw value [2] (Keyword field): "${rawValues[2]?.substring(0, 300)}..."`);
        console.log(`[SheetLoader] 📋 Raw value [2] FULL: "${rawValues[2]}"`);
        console.log(`[SheetLoader] 📋 Raw value [2] length: ${rawValues[2]?.length || 0}`);
        console.log(`[SheetLoader] 📋 Raw value [2] starts with ": ${rawValues[2]?.startsWith('"')}`);
        console.log(`[SheetLoader] 📋 Raw value [2] ends with ": ${rawValues[2]?.endsWith('"')}`);
        console.log(`[SheetLoader] 📋 Raw value [3]: "${rawValues[3]?.substring(0, 100)}"`);
        console.log(`[SheetLoader] 📋 Raw value [4]: "${rawValues[4]?.substring(0, 100)}"`);
        console.log(`[SheetLoader] 📋 Raw value [5]: "${rawValues[5]?.substring(0, 100)}"`);
        console.log(`[SheetLoader] 📋 All raw values (first 10): ${rawValues.slice(0, 10).map((v, idx) => `[${idx}]"${v.substring(0, 50)}"`).join(', ')}`);
      }
      
      // ✅ QUAN TRỌNG: Clean values - remove surrounding quotes và unescape double quotes
      // Nhưng giữ nguyên nội dung bên trong (bao gồm cả các quoted strings trong Keyword field)
      // Tìm index của Keyword field để xử lý đặc biệt
      const keywordFieldIndex = headers.findIndex(h => {
        const normalized = h.toLowerCase().trim();
        return normalized.includes('keyword') || normalized === 'từ khóa' || normalized === 'tu khoa';
      });
      
      const values = rawValues.map((v, index) => {
        let cleaned = v.trim();
        
        // ✅ QUAN TRỌNG: Keyword field - KHÔNG remove surrounding quotes, chỉ unescape double quotes
        // Vì Keyword field có format: "Aromely coupon", "Aromely coupon code", ...
        // Cần giữ nguyên dấu " ở đầu và cuối của toàn bộ string
        // Chỉ remove outer quotes nếu nó là CSV wrapping quotes (bắt đầu bằng "" và kết thúc bằng ")
        if (index === keywordFieldIndex && keywordFieldIndex >= 0) {
          // ✅ QUAN TRỌNG: Chỉ remove 1 layer outer quotes nếu nó là CSV wrapping (""...")
          // Ví dụ: ""Aromely coupon", "Aromely coupon code", ..." → "Aromely coupon", "Aromely coupon code", ...
          // Nhưng giữ nguyên nếu nó là: "Aromely coupon", "Aromely coupon code", ... (không có outer quotes)
          if (cleaned.startsWith('""') && cleaned.endsWith('"')) {
            // Đây là CSV wrapping quotes → remove 1 layer
            cleaned = cleaned.slice(1, -1);
          }
          // Nếu không phải CSV wrapping quotes → giữ nguyên (có thể là quotes bên trong)
          
          // Chỉ unescape double quotes ("" → ")
          cleaned = cleaned.replace(/""/g, '"');
          
          return cleaned;
        }
        
        // ✅ QUAN TRỌNG: Remove surrounding quotes cho các field khác (có thể có nhiều layers)
        // Ví dụ: """value""" → "value" → value
        while (cleaned.startsWith('"') && cleaned.endsWith('"')) {
          cleaned = cleaned.slice(1, -1);
        }
        
        // ✅ QUAN TRỌNG: Unescape double quotes ("" → ")
        // Nhưng chỉ unescape nếu không phải là quoted string bên trong
        // Ví dụ: ""Aromely coupon"" → "Aromely coupon" (giữ nguyên format)
        cleaned = cleaned.replace(/""/g, '"');
        
        return cleaned;
      });
      
      // ✅ LOG chi tiết cho row đầu tiên để debug SAU KHI clean
      if (isFirstRow) {
        console.log(`[SheetLoader] 📋 Parsed values count (after cleaning): ${values.length}`);
        console.log(`[SheetLoader] 📋 Expected headers count: ${headers.length}`);
        console.log(`[SheetLoader] 📋 Keyword field index: ${keywordFieldIndex >= 0 ? keywordFieldIndex : 'not found'}`);
        console.log(`[SheetLoader] 📋 First 5 values: ${values.slice(0, 5).map((v, idx) => `[${idx}]"${v.substring(0, 50)}"`).join(', ')}`);
        if (keywordFieldIndex >= 0 && values[keywordFieldIndex]) {
          const keywordValue = values[keywordFieldIndex];
          console.log(`[SheetLoader] 📋 Keyword field (index ${keywordFieldIndex}) after cleaning FULL: "${keywordValue}"`);
          console.log(`[SheetLoader] 📋 Keyword field length: ${keywordValue.length}`);
          console.log(`[SheetLoader] 📋 Keyword field starts with ": ${keywordValue.startsWith('"')}`);
          console.log(`[SheetLoader] 📋 Keyword field ends with ": ${keywordValue.endsWith('"')}`);
          console.log(`[SheetLoader] 📋 Keyword field first 100 chars: "${keywordValue.substring(0, 100)}"`);
          console.log(`[SheetLoader] 📋 Keyword field last 100 chars: "${keywordValue.substring(Math.max(0, keywordValue.length - 100))}"`);
        }
        console.log(`[SheetLoader] 📋 Last 5 values: ${values.slice(-5).map((v, idx) => `[${values.length - 5 + idx}]"${v.substring(0, 50)}"`).join(', ')}`);
        if (values.length < headers.length) {
          console.log(`[SheetLoader] ⚠️ WARNING: Parsed ${values.length} values but expected ${headers.length} headers! Missing ${headers.length - values.length} values at the end.`);
          console.log(`[SheetLoader] ⚠️ This usually means the CSV line was truncated or the parser split quoted values incorrectly.`);
          console.log(`[SheetLoader] ⚠️ Checking if Keyword field (index 2) was split incorrectly...`);
        }
      }
      
      const row = {};
      let hasData = false;
      
      headers.forEach((header, index) => {
        // ✅ QUAN TRỌNG: Nếu index >= values.length, value là empty string
        // Điều này xử lý trường hợp CSV line có ít fields hơn headers
        const value = index < values.length ? values[index] : '';
        
        // ✅ LOG chi tiết cho critical fields trong row đầu tiên
        if (isFirstRow) {
          const isCriticalField = ['Campaign Name', 'Max CPC', 'Daily Budget', 'Final URL (RSA)', 'Path 1', 'Path 2'].some(cf => 
            header.toLowerCase().includes(cf.toLowerCase())
          );
          if (isCriticalField) {
            const valueStatus = index < values.length ? 'exists' : 'missing (index out of range)';
            console.log(`[SheetLoader] 🔍 ${header} (index ${index}): "${value}" [length: ${value.length}, empty: ${value.trim() === ''}, status: ${valueStatus}]`);
          }
        }
        
        row[header] = value;
        if (value && value.trim().length > 0) {
          hasData = true;
        }
      });
      
      if (hasData) {
        data.push(row);
      }
    }

    console.log(`[SheetLoader] ✅ Parsed ${data.length} rows from CSV`);
    
    // ✅ LOG RAW DATA - ROW 1
    if (data.length > 0) {
      console.log(`\n[SheetLoader] ========================================`);
      console.log(`[SheetLoader] 📋 RAW DATA TỪ CSV - ROW 1:`);
      console.log(`[SheetLoader] ========================================`);
      Object.entries(data[0]).forEach(([fieldName, value]) => {
        const displayValue = value === null ? '(null)' : 
                           value === undefined ? '(undefined)' : 
                           value.toString().trim() === '' ? '(empty)' : 
                           value.toString();
        const marker = (value && value.toString().trim() !== '') ? '✅' : '  ';
        console.log(`${marker} [SheetLoader] ${fieldName}: "${displayValue}"`);
      });
      console.log(`[SheetLoader] ========================================\n`);
    }

    return data;
  }

  /**
   * Parse Google Sheet URL và convert sang export URL
   */
  parseGoogleSheetUrl(url) {
    try {
      url = url.trim();
      
      const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) {
        throw new Error('Invalid Google Sheet URL');
      }
      
      const spreadsheetId = match[1];
      const gidMatch = url.match(/[#&]gid=(\d+)/);
      const gid = gidMatch ? gidMatch[1] : '0';
      
      return {
        exportUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`,
        spreadsheetId: spreadsheetId,
        gid: gid
      };
    } catch (error) {
      throw new Error('Cannot parse Google Sheet URL: ' + error.message);
    }
  }

  /**
   * Download data từ Google Sheet
   */
  async downloadGoogleSheet(url) {
    // ✅ LOG NGAY ĐẦU HÀM
    console.log(`\n\n\n[SheetLoader] ========================================`);
    console.log(`[SheetLoader] 🚀🚀🚀 HÀM downloadGoogleSheet ĐƯỢC GỌI 🚀🚀🚀`);
    console.log(`[SheetLoader] URL: ${url}`);
    console.log(`[SheetLoader] ========================================\n\n\n`);
    
    try {
      const { exportUrl } = this.parseGoogleSheetUrl(url);
      
      console.log(`[SheetLoader] 📂 Export URL: ${exportUrl}`);
      console.log(`[SheetLoader] 📂 Fetching CSV from Google Sheet...`);
      
      const response = await fetch(exportUrl);
      
      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('Không có quyền truy cập. Vui lòng share Google Sheet với "Anyone with the link" (Viewer).');
        } else if (response.status === 404) {
          throw new Error('Google Sheet không tồn tại hoặc URL không đúng.');
        } else {
          throw new Error(`Lỗi tải dữ liệu: ${response.status} ${response.statusText}`);
        }
      }
      
      const csvText = await response.text();
      
      console.log(`[SheetLoader] ✅ CSV downloaded. Length: ${csvText ? csvText.length : 0}`);
      console.log(`[SheetLoader] 📋 CSV preview (first 500 chars): ${csvText ? csvText.substring(0, 500) : '(null)'}`);
      
      // ✅ QUAN TRỌNG: Kiểm tra xem CSV có chứa formula strings không
      const hasFormulaPattern = /^=/.test(csvText) || /'[^']+'![A-Z$]+\d+/.test(csvText);
      if (hasFormulaPattern) {
        console.log(`[SheetLoader] ⚠️ CSV contains formula patterns! This means Google Sheet exported formulas instead of values.`);
        console.log(`[SheetLoader] ⚠️ Solution: In Google Sheet, select all cells → Copy → Paste Special → Values Only, then re-export.`);
      }
      
      // ✅ QUAN TRỌNG: Kiểm tra xem CSV có bị split thành nhiều lines không
      // Vì CSV line có thể chứa newlines bên trong quoted fields
      const csvLinesRaw = csvText.split(/\r?\n/);
      console.log(`[SheetLoader] 📋 CSV raw lines count (before filtering): ${csvLinesRaw.length}`);
      console.log(`[SheetLoader] 📋 CSV Line 1 length: ${csvLinesRaw[0]?.length || 0}`);
      console.log(`[SheetLoader] 📋 CSV Line 2 length: ${csvLinesRaw[1]?.length || 0}`);
      console.log(`[SheetLoader] 📋 CSV Line 3 length: ${csvLinesRaw[2]?.length || 0}`);
      console.log(`[SheetLoader] 📋 CSV Line 4 length: ${csvLinesRaw[3]?.length || 0}`);
      
      // ✅ QUAN TRỌNG: Parse CSV đúng cách - xử lý newlines bên trong quoted fields
      // Không thể đơn giản split bằng \n vì quoted fields có thể chứa newlines
      const csvLines = [];
      let currentLine = '';
      let inQuotes = false;
      
      for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];
        
        if (char === '"') {
          if (inQuotes && nextChar === '"') {
            // Escaped quote
            currentLine += '"';
            i++; // Skip next quote
          } else {
            // Toggle quote state
            inQuotes = !inQuotes;
            currentLine += char;
          }
        } else if ((char === '\n' || char === '\r') && !inQuotes) {
          // Real line break (not inside quotes)
          if (currentLine.trim()) {
            csvLines.push(currentLine);
          }
          currentLine = '';
          // Skip \r\n combination
          if (char === '\r' && nextChar === '\n') {
            i++;
          }
        } else {
          currentLine += char;
        }
      }
      
      // Push last line
      if (currentLine.trim()) {
        csvLines.push(currentLine);
      }
      
      console.log(`[SheetLoader] 📋 CSV has ${csvLines.length} lines (after proper parsing)`);
      if (csvLines.length >= 2) {
        console.log(`[SheetLoader] 📋 CSV Line 2 (first data row) length: ${csvLines[1].length}`);
        console.log(`[SheetLoader] 📋 CSV Line 2 (first 500 chars): ${csvLines[1].substring(0, 500)}...`);
        console.log(`[SheetLoader] 📋 CSV Line 2 (last 200 chars): ...${csvLines[1].substring(Math.max(0, csvLines[1].length - 200))}`);
      }
      
      // Check if response is HTML (login page or error)
      if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
        throw new Error('Google Sheet yêu cầu đăng nhập. Vui lòng share với "Anyone with the link" (Viewer).');
      }
      
      if (!csvText || csvText.trim().length === 0) {
        throw new Error('Google Sheet trống hoặc không có dữ liệu.');
      }
      
      console.log(`[SheetLoader] 📂 Calling parseCSV...`);
      const data = this.parseCSV(csvText);
      console.log(`[SheetLoader] ✅ parseCSV returned ${data ? data.length : 0} records`);
      
      if (!data || data.length === 0) {
        const lineCount = csvText.split('\n').filter(l => l.trim()).length;
        if (lineCount === 1) {
          throw new Error('Google Sheet chỉ có header, không có dữ liệu.');
        } else {
          throw new Error(`Không thể parse dữ liệu. Sheet có ${lineCount} dòng nhưng không parse được.`);
        }
      }
      
      return data;
    } catch (error) {
      console.error('Error downloading Google Sheet:', error);
      if (error.message.includes('fetch')) {
        throw new Error('Không thể kết nối đến Google Sheet. Kiểm tra kết nối internet hoặc URL.');
      } else {
        throw error;
      }
    }
  }
}

// Export cho ES6 modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SheetLoader;
} else {
  window.SheetLoader = SheetLoader;
}

