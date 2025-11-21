/**
 * AutoFill Module
 * Xử lý logic auto-fill và quản lý state
 */

class AutoFiller {
  constructor(matcher, domWatcher) {
    this.matcher = matcher;
    this.domWatcher = domWatcher;
    this.state = {
      autoFillEnabled: false,
      currentRecordIndex: 0,
      records: [],
      recordsUsed: [],
      completedFields: [],
      filledElements: new Set(),
      usedHeadlines: new Set(),
      usedDescriptions: new Set(),
      usedKeywords: new Set(),
      fieldsPending: new Map() // Map recordIndex -> Set of field names
    };
    
    // ✅ Cache để track các material-input đã click (tránh click nhiều lần)
    this.clickedMaterialInputs = new WeakSet();
    
    // ✅ Track index cho indexed fields (headline/description) dựa trên thứ tự user click
    // Map: elementId -> index đã sử dụng
    this.indexedFieldClickOrder = new Map(); // elementId -> { type: 'headline'|'description', index: number }
    
    // ✅ Track elements đang được fill để tránh concurrent fills (tránh loop)
    // Dùng Map để track timestamp (element -> timestamp)
    this.fillingElements = new WeakMap();

    this.init();
  }

  /**
   * Khởi tạo - load state từ localStorage
   */
  async init() {
    try {
      const saved = await chrome.storage.local.get([
        'autoFillEnabled',
        'currentRecordIndex',
        'recordsUsed',
        'completedFields',
        'usedHeadlines',
        'usedDescriptions',
        'usedKeywords'
      ]);

      if (saved.autoFillEnabled !== undefined) {
        this.state.autoFillEnabled = saved.autoFillEnabled;
      }

      // ✅ QUAN TRỌNG: KHÔNG load state khác từ chrome.storage khi init
      // Vì state nên được reset khi load file mới hoặc reload trang
      // Reset tất cả state về giá trị ban đầu
      this.state.currentRecordIndex = 0;
      this.state.recordsUsed = [];
      this.state.completedFields = [];
      this.state.usedHeadlines.clear();
      this.state.usedDescriptions.clear();
      this.state.usedKeywords.clear();
    } catch (error) {
      // Silent error
    }
  }

  /**
   * Lưu state vào localStorage
   * ✅ KHÔNG lưu records và fieldsPending để tránh lưu quá nhiều data
   * Records và fieldsPending chỉ tồn tại trong memory và được load lại mỗi khi user load file
   */
  async saveState() {
    try {
      await chrome.storage.local.set({
        autoFillEnabled: this.state.autoFillEnabled,
        currentRecordIndex: this.state.currentRecordIndex,
        recordsUsed: this.state.recordsUsed,
        completedFields: this.state.completedFields,
        usedHeadlines: Array.from(this.state.usedHeadlines),
        usedDescriptions: Array.from(this.state.usedDescriptions),
        usedKeywords: Array.from(this.state.usedKeywords)
        // ✅ KHÔNG lưu records và fieldsPending - chúng sẽ được load lại từ file
      });
    } catch (error) {
      // Silent error
    }
  }

  /**
   * Load records từ data
   */
  loadRecords(data) {
    // ✅ LOG NGAY ĐẦU HÀM - XEM DỮ LIỆU ĐẾN TỪ ĐÂU
    console.log(`\n\n\n[AutoFiller] ========================================`);
    console.log(`[AutoFiller] 🚀🚀🚀 HÀM loadRecords ĐƯỢC GỌI 🚀🚀🚀`);
    console.log(`[AutoFiller] Data type: ${Array.isArray(data) ? 'Array' : typeof data}`);
    console.log(`[AutoFiller] Data length: ${data ? data.length : 0}`);
    console.log(`[AutoFiller] Stack trace:`, new Error().stack);
    console.log(`[AutoFiller] ========================================\n\n\n`);
    
    if (!data || !Array.isArray(data)) {
      throw new Error('Invalid data format');
    }

    console.log(`[AutoFiller] 📊 Loading ${data.length} raw records from data...`);

    // ✅ Log chi tiết RAW data trước khi process
    console.log(`\n[AutoFiller] ========================================`);
    console.log(`[AutoFiller] 📋 RAW DATA (trước khi process - từ sheetLoader):`);
    console.log(`[AutoFiller] ========================================`);
    data.forEach((rawRecord, idx) => {
      const rawFieldCount = Object.keys(rawRecord).length;
      console.log(`\n[AutoFiller] 📄 RAW Record ${idx + 1} (${rawFieldCount} fields):`);
      
      // ✅ Log đặc biệt cho các fields quan trọng để debug
      const importantFieldsToCheck = [
        'Path 1', 'Path 2', 'Final URL (RSA)', 'Campaign Name', 
        'Max CPC', 'Daily Budget', 'Description 10', 'Description 11',
        'Sitelink Title 1', 'SN Types 1'
      ];
      
      Object.entries(rawRecord).forEach(([fieldName, fieldValue]) => {
        // Check raw value type
        const rawType = typeof fieldValue;
        const rawValue = fieldValue;
        
        let displayValue = '';
        if (fieldValue === null) {
          displayValue = '(null)';
        } else if (fieldValue === undefined) {
          displayValue = '(undefined)';
        } else {
          const strValue = fieldValue.toString();
          displayValue = strValue.trim() === '' ? '(empty string)' : strValue.trim();
        }
        
        const valuePreview = displayValue.length > 80 
          ? displayValue.substring(0, 80) + '...' 
          : displayValue;
        
        // Highlight important fields
        const isImportant = importantFieldsToCheck.some(imp => 
          fieldName.toLowerCase().includes(imp.toLowerCase())
        );
        const marker = isImportant ? '⭐' : '  ';
        
        console.log(`${marker} ${fieldName}: "${valuePreview}" [type: ${rawType}, length: ${String(rawValue).length}]`);
      });
    });
    console.log(`[AutoFiller] ========================================\n`);

    // Filter và process records
    this.state.records = data.map((record, index) => {
      return this.processRecord(record, index);
    }).filter(record => record !== null);

    console.log(`[AutoFiller] ✅ Processed ${this.state.records.length} valid records (filtered ${data.length - this.state.records.length} empty/invalid records)`);
    
    // ✅ Log chi tiết từng record SAU KHI process
    if (this.state.records.length > 0) {
      console.log(`\n[AutoFiller] ========================================`);
      console.log(`[AutoFiller] 📋 PROCESSED RECORDS (sau khi filter):`);
      console.log(`[AutoFiller] ========================================`);
      this.state.records.forEach((record, idx) => {
        // ✅ Phân loại fields: có giá trị vs empty (required fields)
        const fieldsWithValues = Object.entries(record.fields).filter(([_, value]) => 
          value !== null && value !== undefined && value.toString().trim() !== ''
        );
        const emptyFields = Object.entries(record.fields).filter(([_, value]) => 
          value === null || value === undefined || value.toString().trim() === ''
        );
        
        console.log(`\n[AutoFiller] ✅ Record ${idx + 1} (${fieldsWithValues.length} fields with values${emptyFields.length > 0 ? `, ${emptyFields.length} empty required fields` : ''}):`);
        
        // Log fields có giá trị
        fieldsWithValues.forEach(([fieldName, fieldValue]) => {
          const valuePreview = fieldValue.length > 50 
            ? fieldValue.substring(0, 50) + '...' 
            : fieldValue;
          console.log(`  ✅ ${fieldName}: "${valuePreview}"`);
        });
        
        // Log empty required fields (nếu có)
        if (emptyFields.length > 0) {
          console.log(`  ⚠️ Empty required fields (kept for structure): ${emptyFields.map(([name]) => name).join(', ')}`);
        }
      });
      console.log(`[AutoFiller] ========================================\n`);
    }

    // ✅ QUAN TRỌNG: Reset TẤT CẢ state khi load file mới
    // Vì đây là session mới, cần bắt đầu từ đầu
    this.state.currentRecordIndex = 0;
    this.state.recordsUsed = []; // ✅ Reset recordsUsed
    this.state.completedFields = []; // ✅ Reset completedFields
    this.state.filledElements.clear();
    this.state.fieldsPending.clear();
    this.state.usedHeadlines.clear(); // ✅ Reset usedHeadlines
    this.state.usedDescriptions.clear(); // ✅ Reset usedDescriptions
    this.state.usedKeywords.clear(); // ✅ Reset usedKeywords
    
    // ✅ Clear indexedFieldClickOrder
    if (this.indexedFieldClickOrder) {
      this.indexedFieldClickOrder.clear();
    }
    
    // ✅ Clear clickedMaterialInputs và fillingElements
    this.clickedMaterialInputs = new WeakSet();
    this.fillingElements = new WeakMap();

    // Initialize fields_pending cho mỗi record
    this.state.records.forEach((record, index) => {
      const fields = new Set(Object.keys(record.fields));
      this.state.fieldsPending.set(index, fields);
      
    });

    // ✅ QUAN TRỌNG: Lưu state sau khi reset để đảm bảo chrome.storage cũng được reset
    this.saveState().catch(() => {});
    return this.state.records;
  }

  /**
   * Process một record - loại bỏ trùng lặp và normalize
   */
  processRecord(record, index) {
    const processed = {
      index: index,
      fields: {},
      original: record
    };

    const originalFieldCount = Object.keys(record).length;

    // ✅ QUAN TRỌNG: GIỮ LẠI TẤT CẢ CÁC FIELDS, kể cả khi empty
    // Vì user nói "trường nào cũng có giá trị hết", nên giữ lại tất cả để đảm bảo không mất dữ liệu
    // Logic: Giữ lại tất cả fields từ sheet, không loại bỏ field nào

    // Process từng field
    // Track normalized names để detect collision
    const normalizedNameMap = new Map(); // Map: normalizedName -> original fieldName
    
    for (const [fieldName, fieldValue] of Object.entries(record)) {
       // ✅ Cải thiện: Check kỹ hơn để loại bỏ empty values
       // Loại bỏ null, undefined, empty string, whitespace-only strings
       let originalValue = null;
       if (fieldValue !== null && fieldValue !== undefined) {
         originalValue = fieldValue.toString().trim();
       }
       
       // ✅ QUAN TRỌNG: GIỮ LẠI TẤT CẢ CÁC FIELDS, kể cả khi empty
       // Không loại bỏ field nào, giữ lại tất cả để đảm bảo không mất dữ liệu
       const isEmpty = !originalValue || originalValue === '';
       const value = isEmpty ? '' : originalValue;
       
       // Không skip field nào, giữ lại tất cả
       
       // Normalize field name để check collision
       const normalizedName = this.normalizeFieldName(fieldName);

      // Check nếu normalized name đã được dùng (collision)
      if (normalizedNameMap.has(normalizedName)) {
        const existingFieldName = normalizedNameMap.get(normalizedName);
        // Giữ nguyên tên gốc để tránh ghi đè
        processed.fields[fieldName] = value;
      } else {
        normalizedNameMap.set(normalizedName, fieldName);
        // Giữ nguyên tên gốc, không normalize trong processed.fields
        processed.fields[fieldName] = value;
      }
    }

    // ✅ Đếm số fields có giá trị (không tính empty fields, kể cả important fields empty)
    const fieldsWithValues = Object.entries(processed.fields).filter(([_, value]) => 
      value !== null && value !== undefined && value.toString().trim() !== ''
    );
    const processedFieldCount = fieldsWithValues.length;
    const totalFieldCount = Object.keys(processed.fields).length; // Tổng số fields (bao gồm cả empty - giữ lại tất cả)
    
    // ✅ Bỏ record nếu không còn field nào có giá trị
    if (processedFieldCount === 0) {
      console.log(`[AutoFiller] ⚠️ Skipping record ${index + 1}: No valid fields (${originalFieldCount} original fields, all empty)`);
      return null;
    }

    // ✅ QUAN TRỌNG: Loại bỏ records có quá ít fields có giá trị (có thể là dòng trống hoặc dòng không hợp lệ)
    // Một record hợp lệ cần ít nhất 3 fields có giá trị (ví dụ: Campaign Name, Ad Group Name, và một field khác)
    const MIN_REQUIRED_FIELDS = 3;
    if (processedFieldCount < MIN_REQUIRED_FIELDS) {
      const fieldNames = Object.keys(processed.fields).join(', ');
      console.log(`[AutoFiller] ⚠️ Skipping record ${index + 1}: Too few fields with values (${processedFieldCount} fields with values, minimum required: ${MIN_REQUIRED_FIELDS}, total fields: ${totalFieldCount}). Fields: ${fieldNames}`);
      return null;
    }

    // ✅ Log thông tin về fields (giữ lại tất cả, kể cả empty)
    const emptyFieldCount = totalFieldCount - processedFieldCount;
    if (emptyFieldCount > 0) {
      console.log(`[AutoFiller] ℹ️ Record ${index + 1}: ${processedFieldCount} fields with values, ${emptyFieldCount} empty fields (all kept)`);
    }

    return processed;
  }

  /**
   * Normalize field name
   */
  normalizeFieldName(fieldName) {
    if (!fieldName) return '';
    
    return fieldName.toLowerCase()
      .replace(/[_\s-]+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .trim();
  }

  /**
   * Kiểm tra trùng lặp
   */
  isDuplicate(fieldType, value) {
    const normalizedValue = value.toLowerCase().trim();

    if (fieldType.includes('headline')) {
      if (this.state.usedHeadlines.has(normalizedValue)) {
        return true;
      }
    }

    if (fieldType.includes('description')) {
      if (this.state.usedDescriptions.has(normalizedValue)) {
        return true;
      }
    }

    if (fieldType.includes('keyword')) {
      if (this.state.usedKeywords.has(normalizedValue)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Đánh dấu đã sử dụng
   */
  markAsUsed(fieldType, value) {
    const normalizedValue = value.toLowerCase().trim();

    if (fieldType.includes('headline')) {
      this.state.usedHeadlines.add(normalizedValue);
    }

    if (fieldType.includes('description')) {
      this.state.usedDescriptions.add(normalizedValue);
    }

    if (fieldType.includes('keyword')) {
      this.state.usedKeywords.add(normalizedValue);
    }
  }

  /**
   * Lấy record hiện tại
   */
  getCurrentRecord() {
    if (this.state.currentRecordIndex >= this.state.records.length) {
      return null;
    }

    return this.state.records[this.state.currentRecordIndex];
  }

  /**
   * Lấy record chưa dùng tiếp theo
   * ✅ Cải thiện: Tìm từ record tiếp theo, nếu không có thì tìm từ đầu
   */
  getNextUnusedRecord() {
    // Bước 1: Tìm từ record tiếp theo (currentRecordIndex + 1)
    const startIndex = this.state.currentRecordIndex + 1;
    for (let i = startIndex; i < this.state.records.length; i++) {
      if (!this.state.recordsUsed.includes(i)) {
        return i;
      }
    }

    // Bước 2: Nếu không tìm thấy từ record tiếp theo, tìm từ đầu (có thể skip records đã dùng ở giữa)
    for (let i = 0; i < startIndex; i++) {
      if (!this.state.recordsUsed.includes(i)) {
        return i;
      }
    }

    // Không còn record nào chưa dùng
    return null;
  }

  /**
   * Kiểm tra xem có record tiếp theo để fill không
   */
  hasNextRecord() {
    const nextIndex = this.getNextUnusedRecord();
    return nextIndex !== null && nextIndex < this.state.records.length;
  }

  /**
   * Lấy record tiếp theo và chuyển sang record đó
   * Return: record tiếp theo hoặc null nếu không còn
   */
  moveToNextRecord() {
    const nextIndex = this.getNextUnusedRecord();
    if (nextIndex !== null) {
      // ✅ QUAN TRỌNG: Clear indexedFieldClickOrder entries của record cũ
      // (entries có recordIndex khác với record hiện tại)
      const oldRecordIndex = this.state.currentRecordIndex;
      if (oldRecordIndex !== nextIndex && this.indexedFieldClickOrder && this.indexedFieldClickOrder.size > 0) {
        const entriesToDelete = [];
        for (const [elementId, indexData] of this.indexedFieldClickOrder.entries()) {
          if (indexData && indexData.recordIndex === oldRecordIndex) {
            entriesToDelete.push(elementId);
          }
        }
        entriesToDelete.forEach(elementId => this.indexedFieldClickOrder.delete(elementId));
      }

      // ✅ QUAN TRỌNG: Clear filledElements khi chuyển sang record mới
      // Vì form mới có thể có cùng elementId nhưng là elements khác
      this.state.filledElements.clear();
      
      // ✅ QUAN TRỌNG: Clear ALL indexedFieldClickOrder khi chuyển sang record mới
      // Vì elements mới cần assign index mới từ đầu
      if (this.indexedFieldClickOrder && this.indexedFieldClickOrder.size > 0) {
        this.indexedFieldClickOrder.clear();
      }

      this.state.currentRecordIndex = nextIndex;
      const record = this.state.records[nextIndex];
      
      // ✅ QUAN TRỌNG: Đảm bảo record mới có pendingFields đầy đủ
      // Nếu record này chưa có pendingFields hoặc đã bị clear, re-initialize từ record.fields
      let pendingFields = this.state.fieldsPending.get(nextIndex);
      if (!pendingFields || pendingFields.size === 0) {
        // Re-initialize pendingFields từ record.fields
        pendingFields = new Set(Object.keys(record.fields));
        this.state.fieldsPending.set(nextIndex, pendingFields);
      }
      
      return record;
    }
    return null;
  }

  /**
   * Điền một field
   */
  async fillField(element, elementInfo, fieldName, fieldValue) {
    try {
      const elementId = this.domWatcher.getElementId(element);
      const targetValue = (fieldValue || '').toString().trim();
      const currentValue = (element.value || '').toString().trim();
      
      // Check 1: Đã mark as filled?
      if (this.state.filledElements.has(elementId)) {
        // Nếu value hiện tại = value cần fill → skip
        if (currentValue === targetValue && currentValue.length > 0) {
          console.log(`[AutoFiller] ⏭️ SKIP: Element ${elementId} already marked as filled with correct value "${targetValue}"`);
          return false;
        }
        // Nếu value khác → có thể element bị replace, cho phép fill lại
        console.log(`[AutoFiller] ⚠️ Element ${elementId} was marked as filled but value changed, allowing re-fill`);
        this.state.filledElements.delete(elementId);
      }
      
      // Check 2: Value hiện tại đã đúng chưa?
      // ✅ QUAN TRỌNG: Check TRƯỚC KHI fill để tránh loop
      if (currentValue === targetValue && currentValue.length > 0) {
        console.log(`[AutoFiller] ⏭️ SKIP: Element ${elementId} already has correct value "${targetValue}" - marking as filled`);
        this.state.filledElements.add(elementId);
        await this.saveState();
        return false;
      }
      
      // ✅ QUAN TRỌNG: Check nếu đã mark as filled → skip luôn (tránh re-fill)
      if (this.state.filledElements.has(elementId)) {
        console.log(`[AutoFiller] ⏭️ SKIP: Element ${elementId} already marked as filled - skipping to avoid loop`);
        return false;
      }
      
      // Check 3: Value hiện tại khác nhưng không empty
      // ✅ LOGIC MỚI: Cho phép fill vào input có dữ liệu mẫu (demo data)
      // Chỉ skip nếu đã mark as filled VÀ value đã đúng (tránh loop)
      if (currentValue.length > 0 && currentValue !== targetValue) {
        // ✅ Nếu chưa mark as filled → cho phép fill (có thể là dữ liệu mẫu, sẽ ghi đè)
        if (!this.state.filledElements.has(elementId)) {
          // Element chưa mark as filled → cho phép fill dữ liệu mới vào (ghi đè dữ liệu mẫu)
          console.log(`[AutoFiller] 🔄 Input has existing value "${currentValue.substring(0, 50)}" (demo data) - will fill new value "${targetValue.substring(0, 50)}"`);
          // Tiếp tục fill
        } else {
          // Element đã mark as filled nhưng value khác → có thể bị thay đổi bởi user
          // Kiểm tra xem có phải placeholder không
          const isPlaceholder = this.isPlaceholderValue(currentValue);
          
          if (!isPlaceholder) {
            // Value không phải placeholder → có thể là user đã thay đổi, không nên ghi đè
            console.log(`[AutoFiller] ⏭️ SKIP: Element ${elementId} already filled but value changed to "${currentValue.substring(0, 50)}" - user may have changed it, skipping`);
            return false;
          } else {
            // Value là placeholder → có thể element bị reset, cho phép fill lại
            console.log(`[AutoFiller] ⚠️ Element ${elementId} was filled but now has placeholder - allowing re-fill`);
            this.state.filledElements.delete(elementId);
          }
        }
      }

      // Validate value
      if (!this.matcher.validateValueForElement(elementInfo, fieldValue)) {
        console.warn(`[AutoFiller] Invalid value for element: ${fieldValue}`);
        return false;
      }

      // Fill based on element type
      let filled = false;

      if (elementInfo.tagName === 'input' || elementInfo.tagName === 'textarea') {
        filled = await this.fillInput(element, fieldValue);
      } else if (elementInfo.tagName === 'select') {
        filled = await this.fillSelect(element, fieldValue);
      } else if (elementInfo.type === 'checkbox') {
        filled = await this.fillCheckbox(element, fieldValue);
      } else if (elementInfo.type === 'radio') {
        filled = await this.fillRadio(element, fieldValue);
      }

      if (filled) {
        // ✅ QUAN TRỌNG: Verify lại value sau khi fill để đảm bảo đúng
        await this.delay(150); // Đợi một chút để value được set
        const finalValue = (element.value || '').toString().trim();
        const targetValueStr = (fieldValue || '').toString().trim();
        
        // Check xem value có đúng không
        const valueCorrect = finalValue === targetValueStr || 
                            finalValue.includes(targetValueStr) || 
                            targetValueStr.includes(finalValue);
        
        if (valueCorrect || finalValue.length > 0) {
          // ✅ Đánh dấu đã điền (đã mark trong fillInput, nhưng đảm bảo lại lần nữa)
          if (!this.state.filledElements.has(elementId)) {
            this.state.filledElements.add(elementId);
          }
          
          // Mark as used
          this.markAsUsed(fieldName, fieldValue);
          
          // Save state ngay
          await this.saveState();

          console.log(`[AutoFiller] ✅ Filled ${fieldName} with "${fieldValue}" (verified: "${finalValue}")`);
          return true;
        } else {
          // Value không đúng → không mark as filled, để có thể retry
          console.log(`[AutoFiller] ⚠️ Fill attempted but value not verified. Expected: "${targetValueStr}", Got: "${finalValue}"`);
          this.state.filledElements.delete(elementId);
          await this.saveState();
          return false;
        }
      }

      return false;
    } catch (error) {
      console.error(`[AutoFiller] Error filling field ${fieldName}:`, error);
      return false;
    }
  }

  /**
   * Fill input/textarea
   * Cải thiện cho textarea: scroll, focus, clear, set value
   */
  async fillInput(element, value) {
    try {
      if (!element || !value) {
        console.warn('[AutoFiller] Invalid element or value');
        return false;
      }

      // ✅ QUAN TRỌNG: Check nếu element đang được fill → skip (tránh concurrent fills)
      // ✅ NHƯNG: Chỉ skip nếu đang fill trong vòng 500ms gần đây, không block quá lâu
      const fillStartTime = this.fillingElements.get(element);
      if (fillStartTime) {
        const timeSinceStart = Date.now() - fillStartTime;
        if (timeSinceStart < 100) {
          console.log(`[AutoFiller] ⏭️ SKIP: Element is already being filled (${timeSinceStart}ms ago) - skipping to avoid loop`);
          return false;
        } else {
          // Đã quá lâu (có thể fill đã xong hoặc bị stuck) → remove và cho phép fill lại
          this.fillingElements.delete(element);
          console.log(`[AutoFiller] 🔄 Removing stale fillingElements entry (${timeSinceStart}ms old, > 100ms threshold)`);
        }
      }
      
      // ✅ QUAN TRỌNG: Check value TRƯỚC KHI fill (nếu đã đúng → skip luôn)
      const targetValue = value.toString().trim();
      const currentValue = (element.value || '').toString().trim();
      
      // Check xem value có đúng không (exact match hoặc contains)
      const valueMatch = currentValue === targetValue || 
                        currentValue.includes(targetValue) || 
                        targetValue.includes(currentValue);
      
      if (valueMatch && currentValue.length > 0) {
        console.log(`[AutoFiller] ⏭️ SKIP: Element already has correct value "${currentValue}" - skipping fill`);
        return true; // Return true vì value đã đúng, không cần fill lại
      }

      // Mark element đang được fill (với timestamp)
      this.fillingElements.set(element, Date.now());
      
      const isTextarea = element.tagName.toLowerCase() === 'textarea';
      
      console.log(`[AutoFiller] 🔄 Filling ${element.tagName} with value: "${targetValue.substring(0, 50)}${targetValue.length > 50 ? '...' : ''}" (length: ${targetValue.length})`);
      
      // ✅ Tối ưu: Giảm delay để fill nhanh hơn
      // Scroll vào view để đảm bảo element visible
      element.scrollIntoView({ behavior: 'auto', block: 'center' }); // 'auto' thay vì 'smooth' để nhanh hơn
      await this.delay(30); // ✅ Giảm từ 100ms xuống 30ms
      
      // ✅ TỐI ƯU: Chỉ click material-input một lần (cache bằng WeakSet)
      // SPECIAL: Nếu element nằm trong material-input, click vào material-input trước
      const materialInput = element.closest('material-input');
      if (materialInput) {
        // ✅ Chỉ click nếu chưa click trong session này
        if (!this.clickedMaterialInputs.has(materialInput)) {
          console.log(`[AutoFiller] 🔍 Element is inside material-input, clicking component first...`);
          materialInput.click();
          this.clickedMaterialInputs.add(materialInput); // Mark as clicked
          await this.delay(100); // ✅ Giảm từ 200ms xuống 100ms
        } else {
          // Đã click rồi → skip, chỉ focus/click vào input bên trong
          console.log(`[AutoFiller] ⏭️ Material-input already clicked, skipping...`);
        }
      }
      
      // Focus và click element
      element.focus();
      element.click();
      await this.delay(30); // ✅ Giảm từ 100ms xuống 30ms

      // Clear existing value trước
      // ✅ Wrap select() trong try-catch để tránh "Illegal invocation" error
      try {
        element.select();
      } catch (e) {
        // select() có thể fail nếu element không trong active document
        // Không cần log, tiếp tục với các bước khác
      }
      await this.delay(20); // ✅ Giảm từ 50ms xuống 20ms
      
      // Clear bằng cách set empty
      element.value = '';
      element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      await this.delay(20); // ✅ Giảm từ 50ms xuống 20ms

      // Set value trực tiếp
      element.value = targetValue;

      // Trigger events cơ bản để React/Vue nhận biết
      element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      
      // Dùng native setter cho React controlled components
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype || window.HTMLTextAreaElement.prototype,
        'value'
      )?.set;

      if (nativeInputValueSetter) {
        try {
          nativeInputValueSetter.call(element, targetValue);
        } catch (e) {
          // Nếu lỗi Illegal invocation, thử cách khác
          try {
            Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set?.call(element, targetValue);
          } catch (e2) {
            // Fallback: set trực tiếp
            element.value = targetValue;
          }
        }
        element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        
        // Nếu có material-input component, trigger event trên component
        if (materialInput) {
          materialInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
          materialInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
          
          // Thử set value trên component nếu có property
          if (materialInput.value !== undefined) {
            materialInput.value = targetValue;
          }
        }
      }

      // Cho textarea, thử thêm cách khác
      if (isTextarea) {
        // Method 1: Set innerHTML nếu cần (một số framework dùng innerHTML)
        element.innerHTML = targetValue;
        
        // Trigger thêm events
        element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        
        // Method 2: Set lại value sau khi set innerHTML
        element.value = targetValue;
        
        // Method 3: Set bằng textContent
        element.textContent = targetValue;
        
        // Method 4: Thử execCommand insertText (giống user nhất)
        try {
          element.focus();
          element.select();
          await this.delay(20); // ✅ Giảm từ 50ms xuống 20ms
          const success = document.execCommand('insertText', false, targetValue);
          if (success) {
            console.log(`[AutoFiller] ✅ Used execCommand to fill textarea`);
            await this.delay(50); // ✅ Giảm từ 100ms xuống 50ms
          }
        } catch (e) {
          console.log(`[AutoFiller] execCommand not available:`, e);
        }
        
        // Trigger events lại
        element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        
        // Set lại value để đảm bảo
        element.value = targetValue;
      }

      // ✅ Tối ưu: Giảm delay để fill nhanh hơn
      // Đợi một chút để đảm bảo value được set
      await this.delay(100); // ✅ Giảm từ 200ms xuống 100ms

      // Verify value đã được set
      const actualValue = (element.value || '').toString().trim();
      
      // SPECIAL: Cho material-input với type="money64", có thể value được format khác
      // Nên cần check cả giá trị số (bỏ qua ký tự định dạng)
      let success = false;
      const isMaterialMoney64 = materialInput && element.type === 'money64';
      
      if (isMaterialMoney64) {
        // Lấy số từ actualValue và targetValue để so sánh (bỏ qua dấu phẩy, chấm, khoảng trắng, ký tự)
        const actualNum = actualValue.replace(/[^\d]/g, '');
        const targetNum = targetValue.replace(/[^\d]/g, '');
        success = actualNum === targetNum || actualValue === targetValue || actualValue.includes(targetValue) || targetValue.includes(actualValue);
        console.log(`[AutoFiller] 🔍 Material-input money64 verification: actual="${actualValue}" (num: ${actualNum}), target="${targetValue}" (num: ${targetNum}), match=${success}`);
      } else {
        success = actualValue === targetValue || actualValue.includes(targetValue) || targetValue.includes(actualValue);
      }
      
      // ✅ QUAN TRỌNG: Unmark element đang được fill (sau khi fill xong)
      this.fillingElements.delete(element);
      
      if (success) {
        console.log(`[AutoFiller] ✅ Value set successfully: "${targetValue.substring(0, 50)}${targetValue.length > 50 ? '...' : ''}"`);
        console.log(`[AutoFiller] Actual value: "${actualValue}", Expected: "${targetValue}"`);
        
        // ✅ QUAN TRỌNG: Mark element as filled NGAY khi fill thành công (trong fillInput)
        // Để tránh re-trigger khi material-input trigger focus event
        const elementId = this.domWatcher.getElementId(element);
        this.state.filledElements.add(elementId);
        // Lưu state ngay (nhưng không await để không block)
        this.saveState().catch(err => console.error('[AutoFiller] Error saving state:', err));
        
        return true;
      } else {
        console.error(`[AutoFiller] ❌ Failed to set value. Expected: "${targetValue}", Got: "${actualValue}"`);
        
        // Fallback: Thử lại với typing simulation cho material-input
        if (isMaterialMoney64) {
          console.log(`[AutoFiller] 🔄 Retrying with typing simulation for material-input...`);
          try {
            element.focus();
            element.click();
            // ✅ Tối ưu: Giảm delay
            await this.delay(30); // ✅ Giảm từ 100ms xuống 30ms
            // ✅ Wrap select() trong try-catch để tránh "Illegal invocation" error
            try {
              element.select();
            } catch (e) {
              // select() có thể fail nếu element không trong active document
              // Không cần log, tiếp tục với các bước khác
            }
            await this.delay(20); // ✅ Giảm từ 50ms xuống 20ms
            
            // Clear
            element.value = '';
            element.dispatchEvent(new Event('input', { bubbles: true }));
            await this.delay(20); // ✅ Giảm từ 50ms xuống 20ms
            
            // ✅ Tối ưu: Type nhanh hơn - chỉ delay ở cuối
            for (let i = 0; i < targetValue.length; i++) {
              const char = targetValue[i];
              element.value += char;
              element.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
              element.dispatchEvent(new Event('input', { bubbles: true }));
              element.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
              // ✅ Chỉ delay ở ký tự cuối
              if (i === targetValue.length - 1) {
                await this.delay(10); // ✅ Giảm từ 20ms xuống 10ms
              }
            }
            
            // Trigger change events
            element.dispatchEvent(new Event('change', { bubbles: true }));
            materialInput.dispatchEvent(new Event('change', { bubbles: true }));
            await this.delay(100); // ✅ Giảm từ 200ms xuống 100ms
            
            // Verify lại
            const finalValue = (element.value || '').toString().trim();
            const finalNum = finalValue.replace(/[^\d]/g, '');
            const targetNum = targetValue.replace(/[^\d]/g, '');
            if (finalNum === targetNum || finalValue === targetValue) {
              console.log(`[AutoFiller] ✅ Value set successfully after retry: "${finalValue}"`);
              success = true;
            }
          } catch (e) {
            console.error(`[AutoFiller] Error in retry:`, e);
          }
        }
      }

      if (!success) {
        // ✅ Unmark element nếu fill thất bại sau retry
        this.fillingElements.delete(element);
      }
      
      return success;
    } catch (error) {
      // ✅ QUAN TRỌNG: Unmark element nếu có lỗi (đảm bảo không bị stuck)
      this.fillingElements.delete(element);
      console.error('[AutoFiller] Error filling input:', error);
      console.error('[AutoFiller] Error details:', {
        message: error?.message,
        stack: error?.stack,
        name: error?.name,
        element: element?.tagName,
        elementId: element?.id,
        elementName: element?.name,
        elementType: element?.type,
        value: value?.toString()?.substring(0, 50)
      });
      return false;
    }
  }

  /**
   * Fill select dropdown
   */
  async fillSelect(element, value) {
    try {
      element.focus();

      // Try exact match first
      element.value = value;

      // If not found, try fuzzy match
      if (element.value !== value) {
        const options = Array.from(element.options);
        const matchedOption = options.find(opt => {
          const optText = opt.text.toLowerCase();
          const optValue = opt.value.toLowerCase();
          const searchValue = value.toLowerCase();
          return optText.includes(searchValue) || optValue.includes(searchValue);
        });

        if (matchedOption) {
          element.value = matchedOption.value;
        }
      }

      element.dispatchEvent(new Event('change', { bubbles: true }));
      await this.delay(100);

      return true;
    } catch (error) {
      console.error('[AutoFiller] Error filling select:', error);
      return false;
    }
  }

  /**
   * Fill checkbox
   */
  async fillCheckbox(element, value) {
    try {
      const boolValue = this.parseBoolean(value);
      
      if (element.checked !== boolValue) {
        element.click();
        await this.delay(100);
      }

      return element.checked === boolValue;
    } catch (error) {
      console.error('[AutoFiller] Error filling checkbox:', error);
      return false;
    }
  }

  /**
   * Fill radio button
   */
  async fillRadio(element, value) {
    try {
      const elementValue = (element.value || '').toLowerCase();
      const searchValue = value.toLowerCase();

      if (elementValue.includes(searchValue) || searchValue.includes(elementValue)) {
        element.click();
        await this.delay(100);
        return true;
      }

      return false;
    } catch (error) {
      console.error('[AutoFiller] Error filling radio:', error);
      return false;
    }
  }

  /**
   * Parse boolean value
   */
  parseBoolean(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const lower = value.toLowerCase().trim();
      return lower === 'true' || lower === '1' || lower === 'yes' || lower === 'on';
    }
    if (typeof value === 'number') {
      return value !== 0;
    }
    return false;
  }

  /**
   * Auto-fill toàn bộ trang với record hiện tại
   * Logic mới: Quét tất cả inputs → Xác định field → Tìm value → Fill
   */
  async autoFillPage() {
    if (!this.state.autoFillEnabled) {
      console.log('[AutoFiller] Auto-fill is disabled');
      return;
    }

    // Check if already filling to prevent concurrent fills
    if (this.state.isFilling) {
      console.log('[AutoFiller] Already filling, skipping...');
      return 0;
    }

    this.state.isFilling = true;
    this.domWatcher.setFilling(true); // Báo cho DOMWatcher biết đang fill để ignore mutations

    try {
      const record = this.getCurrentRecord();
      if (!record) {
        console.log('[AutoFiller] No more records');
        return 0;
      }

      const pendingFields = this.state.fieldsPending.get(record.index);

      // ✅ Log: Trường còn lại trong record đang điền
      if (pendingFields && pendingFields.size > 0) {
        console.log(`📋 Trường còn lại (${pendingFields.size}): ${Array.from(pendingFields).join(', ')}`);
      }

    // Check pending fields trước
    if (!pendingFields || pendingFields.size === 0) {
      return;
    }

    // ✅ Tối ưu: Scan nhanh, không đợi dialog - để người dùng tự thao tác
    // Scan tất cả elements trên page với retry nhanh nếu không tìm thấy
    let elements = [];
    let retryCount = 0;
    const maxRetries = 3; // ✅ Giảm từ 5 xuống 3 (nhanh hơn)
    const retryDelay = 500; // ✅ Giảm từ 2s xuống 500ms (nhanh hơn 4 lần)
    
    while (elements.length === 0 && retryCount < maxRetries) {
      // Clear scanned elements khi retry để đảm bảo scan lại từ đầu
      if (retryCount > 0) {
        this.domWatcher.scannedElements.clear();
      }
      
      elements = this.domWatcher.scanAllElements();
      
      if (elements.length === 0) {
        retryCount++;
        if (retryCount < maxRetries) {
          await this.delay(retryDelay);
        }
      }
    }
    

    if (elements.length === 0) {
      return 0;
    }

    let filledCount = 0;

    // Loop qua từng element trên page
    for (const elementInfo of elements) {
      // Kiểm tra element đã fill chưa
      const elementId = this.domWatcher.getElementId(elementInfo.element);
      const currentValue = (elementInfo.element.value || '').toString().trim();
      
      // Check 1: Đã mark as filled?
      // Chỉ skip nếu đã mark as filled VÀ value vẫn còn (element không bị replace)
      if (this.state.filledElements.has(elementId)) {
        // Nếu element vẫn còn value → có thể đã fill đúng, check kỹ hơn ở bước sau
        // Nhưng nếu element empty → có thể là element mới, cho phép fill lại
        if (currentValue.length > 0) {
          // Element đã fill và vẫn có value → skip (sẽ check lại ở fillField nếu cần)
          console.log(`[AutoFiller] ⏭️ SKIP: Element ${elementId} already marked as filled with value "${currentValue.substring(0, 50)}${currentValue.length > 50 ? '...' : ''}"`);
          continue;
        } else {
          // Element đã mark as filled nhưng empty → có thể là element mới, cho phép fill lại
          console.log(`[AutoFiller] ⚠️ Element ${elementId} was marked as filled but is now empty - allowing fill`);
          this.state.filledElements.delete(elementId);
        }
      }

      // QUAN TRỌNG: Skip radio buttons - không fill radio buttons
      // Radio buttons không phải là form input cần fill dữ liệu
      if (elementInfo.type === 'radio' || elementInfo.tagName.toLowerCase() === 'input' && elementInfo.element && elementInfo.element.type === 'radio') {
        continue; // Skip radio buttons hoàn toàn
      }
      
      // Xác định field type từ element (QUAN TRỌNG: phải identify trước khi skip)
      const fieldIdentification = this.matcher.identifyFieldFromElement(elementInfo);
      
      if (!fieldIdentification || !fieldIdentification.fieldType) {
        // Không xác định được field type, skip
        continue;
      }

      const identifiedFieldType = fieldIdentification.fieldType;
      const matchScore = fieldIdentification.score;

      console.log(`\n🔍 [AutoFiller] ========================================`);
      console.log(`🔍 [AutoFiller] Element identified as "${identifiedFieldType}" (score: ${matchScore.toFixed(2)})`);
      console.log(`🔍 [AutoFiller] Input tìm được:`);
      console.log(`     📝 aria-label: "${elementInfo.ariaLabel || '(none)'}"`);
      console.log(`     🏷️  label text: "${elementInfo.labelText || '(none)'}"`);
      console.log(`     📛 name: "${elementInfo.name || '(none)'}"`);
      console.log(`     💭 placeholder: "${elementInfo.placeholder || '(none)'}"`);
      console.log(`     🆔 id: "${elementInfo.id || '(none)'}"`);
      console.log(`     📦 element: ${elementInfo.tagName}${elementInfo.type ? `[${elementInfo.type}]` : ''}`);
      console.log(`🔍 [AutoFiller] ========================================`);

      // Tìm field name tương ứng trong record
      // Có thể là exact match hoặc fuzzy match
      let matchedFieldName = null;
      let matchedFieldValue = null;

      // Check if this is an indexed field type (headline, description, path, sitelink, sn_types)
      const baseType = identifiedFieldType.toLowerCase();
      const isIndexedField = baseType.includes('headline') || 
                            baseType.includes('description') ||
                            baseType.includes('path') ||
                            baseType.includes('sitelink') ||
                            baseType.includes('sn_types');
      
      // 1. Special handling for indexed fields (headline_1-25, description_1-11, path_1-2, sitelink_1-6, sn_types_1-3)
      if (isIndexedField) {
        // Determine base type name
        let baseTypeName = null;
        if (baseType.includes('headline')) {
          baseTypeName = 'headline';
        } else if (baseType.includes('description')) {
          baseTypeName = 'description';
        } else if (baseType.includes('path')) {
          baseTypeName = 'path';
        } else if (baseType.includes('sitelink_title')) {
          baseTypeName = 'sitelink_title';
        } else if (baseType.includes('sitelink_desc1')) {
          baseTypeName = 'sitelink_desc1';
        } else if (baseType.includes('sitelink_desc2')) {
          baseTypeName = 'sitelink_desc2';
        } else if (baseType.includes('sitelink_url')) {
          baseTypeName = 'sitelink_url';
        } else if (baseType.includes('sn_types')) {
          baseTypeName = 'sn_types';
        }
        
        if (baseTypeName) {
        // ✅ QUAN TRỌNG: Với Sitelink fields, detect section index từ parent elements
        // Để đảm bảo tất cả fields trong cùng Sitelink section (Title, Desc1, Desc2, URL) dùng cùng index
        let sitelinkSectionIndex = null;
        if (baseTypeName.startsWith('sitelink_')) {
          sitelinkSectionIndex = this.domWatcher.getSitelinkSectionIndex(elementInfo.element);
          if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
            console.log(`[AutoFiller] 📌 Detected Sitelink section index ${sitelinkSectionIndex} from parent elements for ${baseTypeName}`);
          }
        }
        
        // Get all pending fields of this type (sorted by number)
        const pendingFieldsArray = Array.from(pendingFields);
        const pendingIndexedFields = pendingFieldsArray
          .filter(fieldName => {
            const normalized = this.normalizeFieldName(fieldName);
            return normalized.includes(baseTypeName);
          })
          .sort((a, b) => {
            // Extract number from field name (e.g., "Headline 1" -> 1, "Headline 2" -> 2)
            const numA = parseInt(a.match(/\d+/)?.[0] || '999');
            const numB = parseInt(b.match(/\d+/)?.[0] || '999');
            return numA - numB;
          });
        
        // ✅ Nếu detect được Sitelink section index, ưu tiên dùng index đó
        if (sitelinkSectionIndex && pendingIndexedFields.length > 0) {
          // Tìm field có index tương ứng với section index
          const matchedIndexedField = pendingIndexedFields.find(fieldName => {
            const fieldIndexMatch = fieldName.match(/(\d+)/);
            const fieldIndex = fieldIndexMatch ? parseInt(fieldIndexMatch[1]) : null;
            return fieldIndex === sitelinkSectionIndex;
          });
          
          if (matchedIndexedField) {
            matchedFieldName = matchedIndexedField;
            matchedFieldValue = record.fields[matchedIndexedField];
            console.log(`[AutoFiller] ✅ Matched ${baseTypeName} with section index ${sitelinkSectionIndex}: "${matchedIndexedField}"`);
          }
        }
        
        // ✅ Nếu chưa match được bằng section index, dùng logic cũ (DOM position)
        if (!matchedFieldName) {
          const sameTypeElements = elements.filter(el => {
            const elId = this.matcher.identifyFieldFromElement(el);
            if (!elId || !elId.fieldType) return false;
            const elBaseType = elId.fieldType.toLowerCase();
            return elBaseType.includes(baseTypeName);
          });
          
          // Sort elements by their DOM position
          sameTypeElements.sort((a, b) => {
            const pos = a.element.compareDocumentPosition(b.element);
            if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
            if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
            return 0;
          });
          
          // Filter out already filled elements to get only unfilled ones
          const unfilledSameTypeElements = sameTypeElements.filter(el => {
            const elId = this.domWatcher.getElementId(el.element);
            return !this.state.filledElements.has(elId);
          });
          
          // Find index of current element in UNFILLED same type elements
          const currentElementIndex = unfilledSameTypeElements.findIndex(el => el.element === elementInfo.element);
          
          // Match current element with field by index
          // Index trong unfilled elements tương ứng với index trong pending fields
          if (currentElementIndex >= 0 && currentElementIndex < pendingIndexedFields.length) {
            const matchedIndexedFieldName = pendingIndexedFields[currentElementIndex];
            matchedFieldName = matchedIndexedFieldName;
            matchedFieldValue = record.fields[matchedIndexedFieldName];
          }
        }
        }
      }
      
      // 2. Try exact match với field type (nếu chưa match được bằng indexed logic)
      if (!matchedFieldName) {
        for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
          const normalizedFieldName = this.normalizeFieldName(fieldName);
          const normalizedFieldType = this.normalizeFieldName(identifiedFieldType);

          // Exact match
          if (normalizedFieldName === normalizedFieldType) {
            matchedFieldName = fieldName;
            matchedFieldValue = fieldValue;
            break;
          }
          
          // Partial match (field name contains type or vice versa)
          // Nhưng skip nếu là indexed field type để tránh match sai
          if (!isIndexedField) {
            const nameContainsType = normalizedFieldName.includes(normalizedFieldType);
            const typeContainsName = normalizedFieldType.includes(normalizedFieldName);
            
            if (nameContainsType || typeContainsName) {
              // Check if it's a good match (not too generic)
              if (normalizedFieldType.length >= 3) { // Avoid matching "name" với mọi thứ
                if (!matchedFieldName) {
                  // Chỉ set nếu chưa có match nào
                  matchedFieldName = fieldName;
                  matchedFieldValue = fieldValue;
                }
                // Continue để tìm match tốt hơn, nhưng nếu không có thì dùng cái này
              }
            }
          }
        }
      }

      // 2. Nếu không tìm thấy exact match, try fuzzy match
      if (!matchedFieldName) {
        let bestFuzzyScore = 0;
        let bestMatch = null;
        
        for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
          const normalizedFieldName = this.normalizeFieldName(fieldName);
          const normalizedFieldType = this.normalizeFieldName(identifiedFieldType);
          
          const similarity = this.matcher.similarity(normalizedFieldName, normalizedFieldType);
          
          if (similarity > bestFuzzyScore && similarity >= 0.7) {
            bestFuzzyScore = similarity;
            bestMatch = { fieldName, fieldValue };
          }
        }
        
        if (bestMatch) {
          matchedFieldName = bestMatch.fieldName;
          matchedFieldValue = bestMatch.fieldValue;
        } else {
          // Nếu không match được và element có value hợp lệ nhưng không match → skip
          // Nhưng nếu element empty → không skip, có thể là element mới sẽ match sau
          if (currentValue.length > 0) {
            const isPlaceholder = currentValue.includes('(') || 
                                  currentValue.includes('...') || 
                                  currentValue.toLowerCase().includes('none') ||
                                  currentValue.toLowerCase().includes('empty') ||
                                  currentValue.length < 3;
            
            if (!isPlaceholder) {
              // Skip element này vì không match với bất kỳ pending field nào
            }
          }
          continue; // Skip element này vì không match với bất kỳ pending field nào
        }
      }
      
      // Nếu sau khi match vẫn không có matchedFieldName → skip
      if (!matchedFieldName) {
        continue;
      }

      // 3. Kiểm tra field có trong pending không
      if (matchedFieldName && pendingFields.has(matchedFieldName)) {

        // ✅ QUAN TRỌNG: Check value TRƯỚC KHI fill (nếu đã đúng → skip và remove khỏi pending)
        const currentValueBeforeFill = (elementInfo.element.value || '').toString().trim();
        const targetValueBeforeFill = (matchedFieldValue || '').toString().trim();
        
        // Helper function để xóa field khỏi pending (với normalize support)
        const removeFieldFromPending = (fieldName) => {
          let removed = false;
          const pendingArray = Array.from(pendingFields);
          
          // Tìm field tương ứng trong pendingFields (có thể tên khác do normalize)
          const foundField = pendingArray.find(fn => {
            const normalized = this.normalizeFieldName(fn);
            const normalizedMatched = this.normalizeFieldName(fieldName);
            const exactMatch = fn === fieldName;
            const caseMatch = fn.toLowerCase() === fieldName.toLowerCase();
            const includesMatch1 = fn.toLowerCase().includes(fieldName.toLowerCase());
            const includesMatch2 = fieldName.toLowerCase().includes(fn.toLowerCase());
            const normalizedMatch = normalized === normalizedMatched;
            
            if (exactMatch || caseMatch || includesMatch1 || includesMatch2 || normalizedMatch) {
              return true;
            }
            return false;
          });
          
          if (foundField) {
            pendingFields.delete(foundField);
            removed = true;
            this.state.fieldsPending.set(record.index, pendingFields);
          } else {
            // Fallback: thử delete với tên chính xác
            removed = pendingFields.delete(fieldName);
            if (removed) {
              this.state.fieldsPending.set(record.index, pendingFields);
            } else {
              // Fallback 2: thử delete tất cả field có tên tương tự
              const removedFields = [];
              pendingArray.forEach(fn => {
                const normalized = this.normalizeFieldName(fn);
                const normalizedMatched = this.normalizeFieldName(fieldName);
                if (normalized === normalizedMatched || 
                    fn.toLowerCase().includes(fieldName.toLowerCase()) ||
                    fieldName.toLowerCase().includes(fn.toLowerCase())) {
                  pendingFields.delete(fn);
                  removedFields.push(fn);
                  removed = true;
                }
              });
              
              if (removedFields.length > 0) {
                this.state.fieldsPending.set(record.index, pendingFields);
              }
            }
          }
          
          return removed;
        };
        
        // Check nếu value đã đúng → skip fill nhưng remove khỏi pending
        if (currentValueBeforeFill === targetValueBeforeFill && currentValueBeforeFill.length > 0) {
          const elementId = this.domWatcher.getElementId(elementInfo.element);
          this.state.filledElements.add(elementId);
          
          // Remove from pending
          const removed = removeFieldFromPending(matchedFieldName);
          if (removed) {
            filledCount++; // Count as filled vì value đã đúng
            this.state.fieldsPending.set(record.index, pendingFields);
            
            // ✅ Log: Trường còn lại
            console.log(`📋 Trường còn lại (${pendingFields.size}): ${Array.from(pendingFields).join(', ') || 'none'}`);
            
            // Kiểm tra record đã hoàn tất chưa
            if (pendingFields.size === 0) {
              await this.completeRecord(record.index);
            }
            
            await this.saveState();
          }
          
          await this.delay(50);
          continue; // Skip to next element
        }

        // Fill field
        const filled = await this.fillField(
          elementInfo.element,
          elementInfo,
          matchedFieldName,
          matchedFieldValue
        );

        if (filled) {
          filledCount++;
          
          // Remove field khỏi pending
          const removed = removeFieldFromPending(matchedFieldName);
          if (removed) {
            this.state.fieldsPending.set(record.index, pendingFields);
          }
          
          // ✅ Log: Đã điền trường nào
          console.log(`✅ Đã điền: ${matchedFieldName}`);
          
          // ✅ Log: Trường còn lại
          console.log(`📋 Trường còn lại (${pendingFields.size}): ${Array.from(pendingFields).join(', ') || 'none'}`);

          // Kiểm tra record đã hoàn tất chưa
          if (pendingFields.size === 0) {
            await this.completeRecord(record.index);
          }

          await this.delay(50); // ✅ Tối ưu: Giảm delay giữa các field từ 200ms xuống 50ms
        } else {
          // QUAN TRỌNG: Nếu fillField trả về false, vẫn cần check xem value có được set không
          // Để remove khỏi pendingFields nếu value đã đúng
          if (matchedFieldName && matchedFieldValue) {
            const currentValue = (elementInfo.element.value || '').toString().trim();
            const targetValue = (matchedFieldValue || '').toString().trim();
            
            // Check value có đúng không (exact hoặc contains)
            const valueCorrect = currentValue === targetValue || 
                                currentValue.includes(targetValue) || 
                                targetValue.includes(currentValue);
            
            if (valueCorrect && currentValue.length > 0) {
              // Remove from pending
              const removed = removeFieldFromPending(matchedFieldName);
              if (removed) {
                filledCount++; // Count as filled vì value đã đúng
                this.state.fieldsPending.set(record.index, pendingFields);
              }
              
              // Mark element as filled
              const elementId = this.domWatcher.getElementId(elementInfo.element);
              this.state.filledElements.add(elementId);
              
              // ✅ Log: Đã điền trường nào
              console.log(`✅ Đã điền: ${matchedFieldName}`);
              
              // ✅ Log: Trường còn lại
              console.log(`📋 Trường còn lại (${pendingFields.size}): ${Array.from(pendingFields).join(', ') || 'none'}`);
              
              // Kiểm tra record đã hoàn tất chưa
              if (pendingFields.size === 0) {
                await this.completeRecord(record.index);
              }
              
              await this.saveState();
            }
          }
        }
      }
    }

      await this.saveState();

      return filledCount;
    } finally {
      // Luôn unset flag sau khi fill xong (dù thành công hay lỗi)
      this.state.isFilling = false;
      this.domWatcher.setFilling(false);
    }
  }

  /**
   * Hoàn tất một record
   * ✅ Cải thiện: Notify và chuẩn bị cho record tiếp theo
   */
  async completeRecord(recordIndex) {
    if (this.state.recordsUsed.includes(recordIndex)) {
      return; // Đã completed rồi
    }

    const record = this.state.records[recordIndex];
    const recordName = record ? (record.fields.campaign_name || record.fields.Campaign_Name || `Record ${recordIndex + 1}`) : `Record ${recordIndex + 1}`;

    this.state.recordsUsed.push(recordIndex);
    this.state.completedFields.push(recordIndex);

    // ✅ Gửi thông báo đến popup
    try {
      chrome.runtime.sendMessage({
        action: 'recordCompleted',
        recordIndex: recordIndex,
        recordName: recordName,
        totalRecords: this.state.records.length,
        completedCount: this.state.recordsUsed.length
      }).catch(() => {}); // Ignore nếu popup đóng
    } catch (e) {}

    // Chuyển sang record tiếp theo
    const nextRecord = this.moveToNextRecord();
    if (nextRecord) {
      const nextRecordName = nextRecord.fields.campaign_name || nextRecord.fields.Campaign_Name || `Record ${this.state.currentRecordIndex + 1}`;
      
      // ✅ Gửi thông báo record tiếp theo
      try {
        chrome.runtime.sendMessage({
          action: 'recordChanged',
          recordIndex: this.state.currentRecordIndex,
          recordName: nextRecordName,
          totalRecords: this.state.records.length
        }).catch(() => {});
      } catch (e) {}
    } else {
      this.state.autoFillEnabled = false;
      
      // ✅ Gửi thông báo hoàn thành tất cả
      try {
        chrome.runtime.sendMessage({
          action: 'allRecordsCompleted',
          totalRecords: this.state.records.length
        }).catch(() => {});
      } catch (e) {}
    }

    await this.saveState();
  }

  /**
   * Bật/tắt auto-fill
   */
  setAutoFillEnabled(enabled) {
    this.state.autoFillEnabled = enabled;
    this.saveState();
  }

  /**
   * Reset state - Xóa tất cả records và reset về trạng thái ban đầu
   */
  async reset() {
    // ✅ Xóa tất cả records đã import
    this.state.records = [];
    
    // ✅ Reset về record đầu tiên (không còn record nào nữa)
    this.state.currentRecordIndex = 0;
    
    // ✅ Clear tất cả state liên quan
    this.state.recordsUsed = [];
    this.state.completedFields = [];
    this.state.filledElements.clear();
    this.state.fieldsPending.clear();
    this.state.usedHeadlines.clear();
    this.state.usedDescriptions.clear();
    this.state.usedKeywords.clear();
    
    // ✅ Disable auto-fill khi reset
    this.state.autoFillEnabled = false;
    
    // ✅ Clear indexedFieldClickOrder (Map có thể clear)
    this.indexedFieldClickOrder.clear();
    
    // ✅ clickedMaterialInputs và fillingElements là WeakSet, không thể clear
    // Nhưng không sao, chúng sẽ tự garbage collect khi không còn reference
    
    // ✅ Lưu state sau khi reset
    await this.saveState();
    
    console.log('[AutoFiller] ✅ Reset hoàn tất - Không còn records nào đang xử lý');
  }

  /**
   * Fill input khi user click vào input (event-driven approach)
   * ✅ Mới: Xử lý khi user click/focus vào input thay vì scan toàn bộ page
   */
  async fillInputOnClick(element) {
    try {
      // Kiểm tra auto-fill có enabled không
      if (!this.state.autoFillEnabled || this.state.records.length === 0) {
        return false;
      }

      // Skip nếu là radio button
      if (element.type === 'radio' || element.tagName.toLowerCase() === 'input' && element.getAttribute('type') === 'radio') {
        return false;
      }

      // Kiểm tra element đã fill chưa
      const elementId = this.domWatcher.getElementId(element);
      const currentValue = (element.value || '').toString().trim();
      
      // Lấy current record trước khi check filledElements
      const record = this.getCurrentRecord();
      if (!record || !record.fields || Object.keys(record.fields).length === 0) {
        console.log(`[AutoFiller] ⚠️ No current record or no data`);
        return false;
      }

      // ✅ QUAN TRỌNG: Check filledElements với context của record hiện tại
      // Vì form mới có thể có cùng elementId nhưng cần fill dữ liệu khác
      // Logic: Nếu có pending fields cho record hiện tại → cho phép fill lại (vì đã clear filledElements khi chuyển record)
      // Nhưng để an toàn, vẫn check nếu element đã mark as filled
      if (this.state.filledElements.has(elementId)) {
        const pendingFields = this.state.fieldsPending.get(record.index) || new Set();
        
        // Nếu có pending fields → có thể cần fill lại với dữ liệu mới cho record mới
        if (pendingFields.size > 0) {
          // Unmark để cho phép fill lại với dữ liệu mới
          console.log(`[AutoFiller] ⚠️ Element was marked as filled but has pending fields for new record - allowing re-fill`);
          this.state.filledElements.delete(elementId);
        } else if (currentValue.length > 0) {
          // Không có pending fields và đã có value → đã fill thành công, skip
          console.log(`[AutoFiller] ⏭️ SKIP: Input already filled (${elementId}) - value: "${currentValue.substring(0, 50)}"`);
          return false;
        } else {
          // Element đã mark nhưng empty → có thể là element mới, cho phép fill lại
          console.log(`[AutoFiller] ⚠️ Element was marked as filled but is now empty - allowing re-fill`);
          this.state.filledElements.delete(elementId);
        }

      }
      
      // ✅ KHÔNG skip nếu input có dữ liệu mẫu - sẽ fill dữ liệu mới vào
      // Dữ liệu mẫu sẽ bị ghi đè bởi dữ liệu thực tế từ record
      // ✅ Record đã được lấy ở trên, không cần lấy lại

      // ✅ Log để debug
      console.log(`[AutoFiller] 📋 Current record: ${record.index + 1}/${this.state.records.length}`);
      console.log(`[AutoFiller] 📋 Available fields in record: ${Object.keys(record.fields).join(', ')}`);
      
      // Lấy pending fields cho record này
      let pendingFields = this.state.fieldsPending.get(record.index);
      
      // ✅ QUAN TRỌNG: Nếu pendingFields không tồn tại hoặc rỗng, khởi tạo lại từ record.fields
      if (!pendingFields || pendingFields.size === 0) {
        console.log(`[AutoFiller] ⚠️ Pending fields for record ${record.index} is empty or missing, initializing from record.fields...`);
        pendingFields = new Set(Object.keys(record.fields));
        this.state.fieldsPending.set(record.index, pendingFields);
        console.log(`[AutoFiller] ✅ Initialized pending fields: ${Array.from(pendingFields).join(', ')}`);
      }
      
      console.log(`[AutoFiller] 📋 Pending fields for record ${record.index}: ${Array.from(pendingFields).join(', ') || 'none'}`);

      // Tạo elementInfo từ element
      const elementInfo = {
        element: element,
        id: elementId,
        tagName: element.tagName.toLowerCase(),
        type: element.type || null,
        name: element.name || null,
        elementId: element.id || null,
        ariaLabel: element.getAttribute('aria-label') || null,
        ariaLabelledBy: element.getAttribute('aria-labelledby') || null,
        placeholder: element.placeholder || null,
        role: element.getAttribute('role') || null,
        className: element.className || null,
        value: element.value || null,
        labelText: this.domWatcher.getLabelText(element)
      };

      // Identify field type
      const fieldIdentification = this.matcher.identifyFieldFromElement(elementInfo);
      if (!fieldIdentification || !fieldIdentification.fieldType) {
        console.log(`[AutoFiller] ⚠️ Could not identify field type for clicked input`);
        return false;
      }

      const identifiedFieldType = fieldIdentification.fieldType;
      console.log(`[AutoFiller] 🎯 User clicked on input identified as: "${identifiedFieldType}" (score: ${fieldIdentification.score.toFixed(2)})`);

      // Match với field trong record
      let matchedFieldName = null;
      let matchedFieldValue = null;

      // Get pending fields (đã lấy ở trên, không cần lấy lại)
      // const pendingFields = this.state.fieldsPending.get(record.index) || new Set();
      
      // Check if this is an indexed field (headline, description, path, sitelink, sn_types)
      const baseType = identifiedFieldType.toLowerCase();
      const isIndexedField = baseType.includes('headline') || 
                            baseType.includes('description') ||
                            baseType.includes('path') ||
                            baseType.includes('sitelink') ||
                            baseType.includes('sn_types');

      console.log(`[AutoFiller] 🔍 Identified field type: "${identifiedFieldType}", baseType: "${baseType}", isIndexedField: ${isIndexedField}`);

      // Match logic (tương tự autoFillPage nhưng đơn giản hơn cho 1 element)
      if (isIndexedField) {
        // ✅ QUAN TRỌNG: Determine base type name
        let baseTypeName = null;
        console.log(`[AutoFiller] 🔍 Entering indexed field logic for baseType: "${baseType}"`);
        if (baseType.includes('headline')) {
          baseTypeName = 'headline';
        } else if (baseType.includes('description')) {
          baseTypeName = 'description';
        } else if (baseType.includes('path')) {
          baseTypeName = 'path';
        } else if (baseType.includes('sitelink_title')) {
          baseTypeName = 'sitelink_title';
        } else if (baseType.includes('sitelink_desc1')) {
          baseTypeName = 'sitelink_desc1';
        } else if (baseType.includes('sitelink_desc2')) {
          baseTypeName = 'sitelink_desc2';
        } else if (baseType.includes('sitelink_url')) {
          baseTypeName = 'sitelink_url';
        } else if (baseType.includes('sn_types')) {
          baseTypeName = 'sn_types';
        }
        
        if (!baseTypeName) {
          console.log(`[AutoFiller] ⚠️ Could not determine base type name for indexed field: ${identifiedFieldType}`);
          return false;
        }
        const pendingArray = Array.from(pendingFields);
        
        // ✅ QUAN TRỌNG: Extract số từ identifiedFieldType
        // ⚠️ Với Sitelink fields, KHÔNG extract số từ fieldType vì số trong "desc1", "desc2" là phần của tên field, KHÔNG phải section index
        // Ví dụ: "sitelink_desc2" → KHÔNG extract số "2" vì đó là Desc2, không phải section 2
        let identifiedIndex = null;
        if (baseTypeName && baseTypeName.startsWith('sitelink_')) {
          // Với Sitelink fields, chỉ extract số nếu fieldType có format "sitelink_title_1" (số ở CUỐI)
          // Không extract số từ "desc1" hoặc "desc2" vì đó là phần của tên field
          const indexMatch = identifiedFieldType.match(/_(\d+)$/); // Match số ở cuối, sau dấu gạch dưới cuối cùng
          if (indexMatch) {
            identifiedIndex = parseInt(indexMatch[1]);
            console.log(`[AutoFiller] 📌 Extracted index ${identifiedIndex} from Sitelink fieldType: "${identifiedFieldType}"`);
          } else {
            // Không có số ở cuối → matcher đã identify base type, index sẽ được xác định từ section
            identifiedIndex = null;
            console.log(`[AutoFiller] 📌 No index in fieldType "${identifiedFieldType}", will determine from section index`);
          }
        } else {
          // Với các indexed fields khác (headline, description), extract số bình thường
          const identifiedIndexMatch = identifiedFieldType.match(/(\d+)/);
          identifiedIndex = identifiedIndexMatch ? parseInt(identifiedIndexMatch[1]) : null;
        }
        
        // ✅ QUAN TRỌNG: Tìm pending fields của baseType này để xác định index có sẵn
        const pendingIndexedFields = pendingArray
          .filter(fieldName => {
            const normalized = this.normalizeFieldName(fieldName);
            return normalized.includes(baseTypeName);
          })
          .sort((a, b) => {
            const numA = parseInt(a.match(/\d+/)?.[0] || '999');
            const numB = parseInt(b.match(/\d+/)?.[0] || '999');
            return numA - numB;
          });
        
        console.log(`[AutoFiller] 📋 Pending ${baseTypeName} fields: [${pendingIndexedFields.join(', ')}]`);
        
        // ✅ QUAN TRỌNG: Với Sitelink fields, detect section index từ parent elements TRƯỚC
        // Để đảm bảo tất cả fields trong cùng Sitelink section (Title, Desc1, Desc2, URL) dùng cùng index
        let sitelinkSectionIndex = null;
        if (baseTypeName.startsWith('sitelink_')) {
          console.log(`[AutoFiller] 🔍 Detecting Sitelink section index for ${baseTypeName}...`);
          
          // ✅ QUAN TRỌNG: Tìm section element chứa input này
          const sectionElement = element.closest('section');
          if (sectionElement && this.sitelinkSectionIndices.has(sectionElement)) {
            // Section đã có index được assign → dùng index đó (đảm bảo consistency)
            sitelinkSectionIndex = this.sitelinkSectionIndices.get(sectionElement);
            console.log(`[AutoFiller] 🔄 Reusing Sitelink section index ${sitelinkSectionIndex} from cached section element`);
          } else {
            // Section chưa có index → detect từ DOM
            sitelinkSectionIndex = this.domWatcher.getSitelinkSectionIndex(element);
            console.log(`[AutoFiller] 🔍 getSitelinkSectionIndex returned: ${sitelinkSectionIndex}`);
            
            // ✅ QUAN TRỌNG: Nếu detect được index, cache nó vào section element
            if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
              if (sectionElement) {
                this.sitelinkSectionIndices.set(sectionElement, sitelinkSectionIndex);
                console.log(`[AutoFiller] 💾 Cached Sitelink section index ${sitelinkSectionIndex} for section element`);
              }
            }
          }
          
          if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
            // ✅ QUAN TRỌNG: Ưu tiên dùng section index, override identifiedIndex từ matcher
            // ✅ QUAN TRỌNG: Đảm bảo index chính xác (sectionIndex từ 1-6)
            const previousIdentifiedIndex = identifiedIndex;
            identifiedIndex = sitelinkSectionIndex;
            console.log(`[AutoFiller] 📌 PRIORITY: Detected Sitelink section index ${sitelinkSectionIndex} from parent elements`);
            console.log(`[AutoFiller] 📌 Overriding identifiedIndex: ${previousIdentifiedIndex} → ${identifiedIndex} for ${baseTypeName}`);
          } else {
            console.log(`[AutoFiller] ⚠️ Could not detect Sitelink section index for ${baseTypeName} (detected: ${sitelinkSectionIndex})`);
            
            // ✅ FALLBACK: Nếu không detect được, thử tìm section index từ các fields khác trong cùng section đã được fill
            if (sectionElement) {
              console.log(`[AutoFiller] 🔍 Attempting to infer section index from other fields in the same section...`);
              
              // ✅ QUAN TRỌNG: Tìm tất cả input elements trong cùng section (không chỉ text inputs)
              const otherInputsInSection = Array.from(sectionElement.querySelectorAll('input, textarea'));
              console.log(`[AutoFiller] 📋 Found ${otherInputsInSection.length} inputs in section`);
              
              let inferredIndex = null;
              
              for (const otherInput of otherInputsInSection) {
                if (otherInput === element) continue; // Skip current element
                
                const otherElementId = this.domWatcher.getElementId(otherInput);
                
                // ✅ QUAN TRỌNG: Check cả indexedFieldClickOrder VÀ sitelinkSectionIndices
                // 1. Check indexedFieldClickOrder (đã fill)
                const otherIndexedField = this.indexedFieldClickOrder.get(otherElementId);
                if (otherIndexedField && otherIndexedField.type && otherIndexedField.type.startsWith('sitelink_')) {
                  inferredIndex = otherIndexedField.index;
                  console.log(`[AutoFiller] ✅ Found index ${inferredIndex} from indexedFieldClickOrder for ${otherIndexedField.type}`);
                  break;
                }
                
                // 2. Check sitelinkSectionIndices (nếu section đã có cached index)
                if (this.sitelinkSectionIndices.has(sectionElement)) {
                  inferredIndex = this.sitelinkSectionIndices.get(sectionElement);
                  console.log(`[AutoFiller] ✅ Found index ${inferredIndex} from sitelinkSectionIndices cache for section`);
                  break;
                }
              }
              
              // ✅ QUAN TRỌNG: Nếu tìm được inferred index, dùng nó và cache cho section
              if (inferredIndex && inferredIndex >= 1 && inferredIndex <= 6) {
                sitelinkSectionIndex = inferredIndex;
                this.sitelinkSectionIndices.set(sectionElement, sitelinkSectionIndex);
                identifiedIndex = sitelinkSectionIndex;
                console.log(`[AutoFiller] 🔄 Inferred Sitelink section index ${sitelinkSectionIndex} from other fields in same section`);
              } else {
                console.log(`[AutoFiller] ⚠️ Could not infer section index from other fields in section`);
              }
            } else {
              console.log(`[AutoFiller] ⚠️ No section element found, cannot infer from other fields`);
            }
            
            if (!sitelinkSectionIndex) {
              console.log(`[AutoFiller] ⚠️ Will use identifiedIndex from matcher/click order: ${identifiedIndex}`);
            }
          }
        }
        
        // ✅ QUAN TRỌNG: Với Headline và Description, assign index dựa trên DOM position
        // Để đảm bảo tuân theo thứ tự DOM, không phải thứ tự click
        let domBasedIndex = null;
        console.log(`[AutoFiller] 🔍 Checking DOM-based index for baseTypeName: "${baseTypeName}"`);
        if (baseTypeName === 'headline' || baseTypeName === 'description') {
          console.log(`[AutoFiller] ✅ Entering DOM-based index calculation for ${baseTypeName}`);
          
          // ✅ QUAN TRỌNG: Query TẤT CẢ elements trực tiếp từ DOM, không phụ thuộc scanAllElements()
          // Vì scanAllElements() có thể trả về 0 elements trong một số trường hợp
          // Query tất cả inputs/textareas trên page và filter những elements có thể là headline/description
          const allInputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type]), textarea'));
          
          // ✅ Filter để tìm elements cùng type (headline hoặc description)
          const sameTypeElements = allInputs
            .map(inputEl => {
              // Tạo elementInfo đơn giản để identify
              const simpleElementInfo = {
                element: inputEl,
                tagName: inputEl.tagName.toLowerCase(),
                type: inputEl.type || null,
                ariaLabel: inputEl.getAttribute('aria-label') || null,
                labelText: this.domWatcher.getLabelText(inputEl),
                placeholder: inputEl.placeholder || null
              };
              
              // Identify field type
              const fieldId = this.matcher.identifyFieldFromElement(simpleElementInfo);
              if (!fieldId || !fieldId.fieldType) return null;
              
              const elBaseType = fieldId.fieldType.toLowerCase();
              // Check nếu là headline hoặc description
              if (baseTypeName === 'headline' && elBaseType.includes('headline')) {
                return { element: inputEl, elementInfo: simpleElementInfo };
              } else if (baseTypeName === 'description' && elBaseType.includes('description')) {
                return { element: inputEl, elementInfo: simpleElementInfo };
              }
              
              return null;
            })
            .filter(item => item !== null)
            .sort((a, b) => {
              // ✅ Sort theo DOM position (top, left)
              try {
                const rectA = a.element.getBoundingClientRect();
                const rectB = b.element.getBoundingClientRect();
                
                const topDiff = rectA.top - rectB.top;
                if (Math.abs(topDiff) > 1) {
                  return topDiff;
                }
                
                const leftDiff = rectA.left - rectB.left;
                if (Math.abs(leftDiff) > 1) {
                  return leftDiff;
                }
              } catch (e) {
                // Fallback
              }
              
              const pos = a.element.compareDocumentPosition(b.element);
              if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
              if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
              
              return 0;
            })
            .map(item => ({ element: item.element, elementInfo: item.elementInfo }));
          
          console.log(`[AutoFiller] 📋 Found ${sameTypeElements.length} ${baseTypeName} elements by direct DOM query`);
          
            // ✅ QUAN TRỌNG: Log danh sách elements đã sort để debug
            if (sameTypeElements.length > 0) {
              console.log(`[AutoFiller] 📋 All ${baseTypeName} elements found (${sameTypeElements.length}):`);
              sameTypeElements.forEach((item, idx) => {
                const el = item.element;
                const elId = this.domWatcher.getElementId(el);
                const rect = el.getBoundingClientRect();
                const isCurrentElement = el === element;
                const elValue = (el.value || '').toString().trim().substring(0, 30);
                const isFilled = this.state.filledElements.has(elId);
                console.log(`  ${isCurrentElement ? '✅' : '  '} [${idx + 1}] ${elId} (top: ${rect.top.toFixed(0)}, left: ${rect.left.toFixed(0)}) ${isFilled ? '[FILLED]' : '[UNFILLED]'} ${elValue ? `value: "${elValue}..."` : ''} ${isCurrentElement ? '<-- current element' : ''}`);
              });
            }
            
            // ✅ QUAN TRỌNG: Tìm vị trí của element hiện tại trong danh sách TẤT CẢ elements (theo thứ tự DOM)
            // Index dựa trên vị trí DOM: element ở vị trí X (0-based) → index = X + 1 (1-based)
            // Logic: Element ở position 0 → Headline 1, position 1 → Headline 2, position 2 → Headline 3, etc.
            // Không trừ đi filledBeforeCount vì elements đã fill vẫn chiếm vị trí của chúng
            // Việc match với field sẽ tự động skip các fields đã fill (vì chúng không còn trong pendingFields)
            const currentElementPosition = sameTypeElements.findIndex(item => item.element === element);
            if (currentElementPosition >= 0) {
              // ✅ QUAN TRỌNG: Index = DOM position + 1 (vì position là 0-based, index là 1-based)
              // Element ở position 0 → index = 1 → match với "Headline 1"
              // Element ở position 1 → index = 2 → match với "Headline 2"
              // Element ở position 6 → index = 7 → match với "Headline 7"
              domBasedIndex = currentElementPosition + 1;
              
              console.log(`[AutoFiller] 📌 ${baseTypeName} element at DOM position ${currentElementPosition} (total: ${sameTypeElements.length})`);
              console.log(`[AutoFiller] 📌 Calculated index: ${domBasedIndex} (position ${currentElementPosition} + 1)`);
              console.log(`[AutoFiller] 📌 This means: element will match with field having index ${domBasedIndex} in data (e.g., ${baseTypeName} ${domBasedIndex})`);
            } else {
              console.log(`[AutoFiller] ⚠️ Could not find ${baseTypeName} element in sorted list`);
            }
        }
        
        // ✅ QUAN TRỌNG: Ưu tiên Sitelink section index và DOM-based index TRƯỚC tất cả
        // Vì section index và DOM-based index chính xác hơn existingIndex và matcher index
        let hasPriorityIndex = false; // Flag để track nếu đã có priority index (section hoặc DOM-based)
        
        console.log(`[AutoFiller] 🔍 Checking priority index for baseTypeName: "${baseTypeName}"`);
        console.log(`[AutoFiller] 🔍 domBasedIndex: ${domBasedIndex}, sitelinkSectionIndex: ${sitelinkSectionIndex}`);
        
        // ✅ QUAN TRỌNG: Với Sitelink fields, LUÔN ưu tiên section index nếu detect được
        if (baseTypeName.startsWith('sitelink_') && sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
          // Section index đã được detect → LUÔN dùng nó, bỏ qua existingIndex và matcher index
          identifiedIndex = sitelinkSectionIndex;
          hasPriorityIndex = true; // Đã có priority index
          console.log(`[AutoFiller] 📌 PRIORITY: Using detected Sitelink section index ${sitelinkSectionIndex} for ${baseTypeName} (overriding all other indexes)`);
        }
        // ✅ QUAN TRỌNG: Với Headline và Description, LUÔN ưu tiên DOM-based index nếu có
        else if ((baseTypeName === 'headline' || baseTypeName === 'description') && domBasedIndex && domBasedIndex >= 1) {
          identifiedIndex = domBasedIndex;
          hasPriorityIndex = true; // Đã có priority index
          console.log(`[AutoFiller] 📌 PRIORITY: Using DOM-based index ${domBasedIndex} for ${baseTypeName} (overriding all other indexes)`);
        }
        // ✅ QUAN TRỌNG: Với Sitelink fields, nếu không có section index, thử dùng DOM-based index
        else if (baseTypeName.startsWith('sitelink_') && domBasedIndex && domBasedIndex >= 1) {
          identifiedIndex = domBasedIndex;
          hasPriorityIndex = true; // Đã có priority index
          console.log(`[AutoFiller] 📌 PRIORITY: Using DOM-based index ${domBasedIndex} for ${baseTypeName} (no section index detected)`);
        } else {
          console.log(`[AutoFiller] ⚠️ No priority index found for ${baseTypeName} (domBasedIndex: ${domBasedIndex}, sitelinkSectionIndex: ${sitelinkSectionIndex})`);
        }
        
        // ✅ QUAN TRỌNG: Nếu đã có priority index (section hoặc DOM-based), skip tất cả logic khác
        if (hasPriorityIndex) {
          // Đã có priority index, lưu và dùng nó
          this.indexedFieldClickOrder.set(elementId, { 
            type: baseTypeName, 
            index: identifiedIndex,
            recordIndex: record.index // Track record để reset đúng
          });
        }
        // ✅ QUAN TRỌNG: Nếu chưa có priority index, xử lý logic còn lại
        else if (!identifiedIndex || identifiedIndex === 1) {
          // Check xem element này đã được click trong record hiện tại chưa (đã có index được assign)
          const existingIndex = this.indexedFieldClickOrder.get(elementId);
          if (existingIndex && existingIndex.type === baseTypeName && existingIndex.recordIndex === record.index) {
            // Element đã có index được assign cho record này → sử dụng index đó
            identifiedIndex = existingIndex.index;
            console.log(`[AutoFiller] 🔄 Using previously assigned index ${identifiedIndex} for ${baseTypeName} element (record ${record.index})`);
          } else {
            // Element chưa có index cho record này → assign index mới
            // ✅ QUAN TRỌNG: Nếu đã có section index hoặc DOM-based index ở trên → đã set rồi, skip
            // Nếu chưa có → assign index mới
            if (!identifiedIndex || identifiedIndex === 1) {
              // ✅ QUAN TRỌNG: Với Sitelink fields, nếu đã detect được section index → ưu tiên dùng nó
              if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
                // Section index đã được detect ở trên, sử dụng nó
                identifiedIndex = sitelinkSectionIndex;
                console.log(`[AutoFiller] 📌 Using detected Sitelink section index ${sitelinkSectionIndex} for ${baseTypeName}`);
              }
              // ✅ QUAN TRỌNG: Với Headline và Description, ưu tiên dùng DOM-based index
              else if (domBasedIndex && domBasedIndex >= 1) {
                identifiedIndex = domBasedIndex;
                console.log(`[AutoFiller] 📌 Using DOM-based index ${domBasedIndex} for ${baseTypeName}`);
              } else {
                // ✅ QUAN TRỌNG: Ưu tiên match với pending field đầu tiên (chưa được fill)
                // Tìm pending field đầu tiên chưa được fill bởi element nào
                const filledIndexes = Array.from(this.indexedFieldClickOrder.values())
                  .filter(item => item.type === baseTypeName && item.recordIndex === record.index)
                  .map(item => item.index)
                  .sort((a, b) => a - b);
                
                console.log(`[AutoFiller] 📋 Already filled indexes for ${baseTypeName}: [${filledIndexes.join(', ')}]`);
                
                // Tìm index nhỏ nhất chưa được fill trong pending fields
                let assignedIndex = null;
                for (let i = 0; i < pendingIndexedFields.length; i++) {
                  const fieldName = pendingIndexedFields[i];
                  // ✅ QUAN TRỌNG: Match số CUỐI CÙNG trong field name (không phải số đầu tiên)
                  // Ví dụ: "Sitelink Desc2 1" → match "1" ở cuối, không phải "2" trong Desc2
                  const allMatches = fieldName.match(/\d+/g);
                  const fieldIndex = allMatches && allMatches.length > 0 ? parseInt(allMatches[allMatches.length - 1]) : (i + 1);
                  
                  // Check xem index này đã được fill chưa
                  if (!filledIndexes.includes(fieldIndex)) {
                    assignedIndex = fieldIndex;
                    break;
                  }
                }
                
                // Nếu không tìm thấy index chưa được fill, dùng index tiếp theo
                if (!assignedIndex) {
                  const maxFilledIndex = filledIndexes.length > 0 ? Math.max(...filledIndexes) : 0;
                  assignedIndex = maxFilledIndex + 1;
                }
                
                identifiedIndex = assignedIndex;
              }
            }
            
            console.log(`[AutoFiller] 📌 Assigning index ${identifiedIndex} to ${baseTypeName} element (based on ${sitelinkSectionIndex ? 'Sitelink section' : domBasedIndex ? 'DOM position' : 'pending fields and already filled indexes'})`);
            
            // ✅ QUAN TRỌNG: Lưu index cùng với recordIndex để reset khi chuyển record
            this.indexedFieldClickOrder.set(elementId, { 
              type: baseTypeName, 
              index: identifiedIndex,
              recordIndex: record.index // Track record để reset đúng
            });
          }
        } else {
          // Matcher đã identify được index rõ ràng → sử dụng index đó
          // ✅ QUAN TRỌNG: Nhưng vẫn ưu tiên Sitelink section index nếu có (override matcher)
          if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
            identifiedIndex = sitelinkSectionIndex;
            console.log(`[AutoFiller] 📌 Overriding matcher index with Sitelink section index ${sitelinkSectionIndex} for ${baseTypeName}`);
          }
          // ✅ QUAN TRỌNG: Với Headline và Description, ưu tiên DOM-based index nếu có (override matcher)
          else if ((baseTypeName === 'headline' || baseTypeName === 'description') && domBasedIndex && domBasedIndex >= 1) {
            identifiedIndex = domBasedIndex;
            console.log(`[AutoFiller] 📌 Overriding matcher index with DOM-based index ${domBasedIndex} for ${baseTypeName}`);
          }
          // ✅ QUAN TRỌNG: Lưu index cùng với recordIndex để reset khi chuyển record
          this.indexedFieldClickOrder.set(elementId, { 
            type: baseTypeName, 
            index: identifiedIndex,
            recordIndex: record.index // Track record để reset đúng
          });
        }
        
        // ✅ Tìm field có index tương ứng với identifiedIndex trong pendingFields
        // Sort pendingFields theo index để đảm bảo match đúng
        const pendingIndexedFieldsSorted = pendingArray
          .filter(fieldName => {
            const normalized = this.normalizeFieldName(fieldName);
            const normalizedBaseType = this.normalizeFieldName(baseTypeName);
            
            // ✅ QUAN TRỌNG: Với Sitelink fields, cần match chính xác hơn
            // baseTypeName có thể là: sitelink_title, sitelink_desc1, sitelink_desc2, sitelink_url
            // fieldName có thể là: "Sitelink Title 1", "Sitelink Desc1 1", "Sitelink Desc2 1", "Sitelink URL 1"
            if (normalizedBaseType.startsWith('sitelink')) {
              // Match pattern: fieldName phải chứa cả "sitelink" và keyword tương ứng (title, desc1, desc2, url)
              if (!normalized.includes('sitelink')) return false;
              
              // Check keyword tương ứng
              if (normalizedBaseType.includes('title') || normalizedBaseType.includes('title')) {
                return normalized.includes('title') || normalized.includes('tieu');
              } else if (normalizedBaseType.includes('desc1') || normalizedBaseType.includes('desc1')) {
                return normalized.includes('desc1') || normalized.includes('dongmo ta1') || normalized.includes('dong mo ta 1');
              } else if (normalizedBaseType.includes('desc2') || normalizedBaseType.includes('desc2')) {
                return normalized.includes('desc2') || normalized.includes('dongmo ta2') || normalized.includes('dong mo ta 2');
              } else if (normalizedBaseType.includes('url')) {
                return normalized.includes('url') || normalized.includes('duong dan') || normalized.includes('duongdan');
              }
            }
            
            // Default: match nếu normalized fieldName chứa baseTypeName hoặc ngược lại
            return normalized.includes(normalizedBaseType) || normalizedBaseType.includes(normalized);
          })
          .sort((a, b) => {
            // ✅ QUAN TRỌNG: Sort theo số CUỐI CÙNG trong tên field (không phải số đầu tiên)
            // Ví dụ: "Sitelink Desc1 1" → sort theo "1" ở cuối, không phải "1" trong Desc1
            const allMatchesA = a.match(/\d+/g);
            const allMatchesB = b.match(/\d+/g);
            const numA = allMatchesA && allMatchesA.length > 0 ? parseInt(allMatchesA[allMatchesA.length - 1]) : 999;
            const numB = allMatchesB && allMatchesB.length > 0 ? parseInt(allMatchesB[allMatchesB.length - 1]) : 999;
            return numA - numB;
          });
        
        console.log(`[AutoFiller] 🔍 Looking for ${baseTypeName} field with index ${identifiedIndex} in pending: [${pendingIndexedFieldsSorted.join(', ')}]`);
        
        // ✅ QUAN TRỌNG: Log chi tiết để debug index matching
        // ✅ Đặc biệt quan trọng với Sitelink: mỗi bộ có 4 fields (Title, Desc1, Desc2, URL) cùng index
        if (pendingIndexedFieldsSorted.length > 0) {
          console.log(`[AutoFiller] 📋 Pending ${baseTypeName} fields with indexes:`);
          if (baseTypeName.startsWith('sitelink_')) {
            console.log(`[AutoFiller] 🎯 Sitelink: Bộ ${identifiedIndex} có 4 fields: Title ${identifiedIndex}, Desc1 ${identifiedIndex}, Desc2 ${identifiedIndex}, URL ${identifiedIndex}`);
          }
          pendingIndexedFieldsSorted.forEach((fieldName, idx) => {
            // ✅ QUAN TRỌNG: Match số CUỐI CÙNG trong field name (không phải số đầu tiên)
            // Ví dụ: "Sitelink Desc1 1" → match "1" ở cuối, không phải "1" trong Desc1
            const allMatches = fieldName.match(/\d+/g);
            const fieldIndex = allMatches && allMatches.length > 0 ? parseInt(allMatches[allMatches.length - 1]) : null;
            const isMatch = fieldIndex === identifiedIndex;
            console.log(`  ${isMatch ? '✅' : '  '} [${idx + 1}] "${fieldName}" → index: ${fieldIndex} ${isMatch ? `(MATCH với bộ ${identifiedIndex})` : ''}`);
          });
        }
        
        // Tìm field có index tương ứng với identifiedIndex
        // ✅ QUAN TRỌNG: Ưu tiên match bằng index trong tên field (chính xác hơn)
        // Sau đó mới fallback về position matching
        let matchingField = null;
        
        // ✅ ƯU TIÊN: Tìm field có index trong tên match với identifiedIndex
        matchingField = pendingIndexedFieldsSorted.find(fieldName => {
          // ✅ QUAN TRỌNG: Match số CUỐI CÙNG trong field name (không phải số đầu tiên)
          const allMatches = fieldName.match(/\d+/g);
          const fieldIndex = allMatches && allMatches.length > 0 ? parseInt(allMatches[allMatches.length - 1]) : null;
          const isMatch = fieldIndex === identifiedIndex;
          if (isMatch) {
            console.log(`[AutoFiller] 🔍 Found match: "${fieldName}" has index ${fieldIndex} === identifiedIndex ${identifiedIndex}`);
          }
          return isMatch;
        });
        
        if (matchingField) {
          console.log(`[AutoFiller] ✅ Matched by field name index: "${matchingField}" has index ${identifiedIndex}`);
        } else {
          // Fallback: Match với field tại vị trí identifiedIndex - 1 (vì index bắt đầu từ 1, array từ 0)
          if (identifiedIndex > 0 && identifiedIndex <= pendingIndexedFieldsSorted.length) {
            matchingField = pendingIndexedFieldsSorted[identifiedIndex - 1];
            // ✅ QUAN TRỌNG: Match số CUỐI CÙNG trong field name
            const allMatches = matchingField.match(/\d+/g);
            const fieldIndex = allMatches && allMatches.length > 0 ? parseInt(allMatches[allMatches.length - 1]) : null;
            console.log(`[AutoFiller] ⚠️ Matched by position: index ${identifiedIndex} → field at position ${identifiedIndex - 1}: "${matchingField}" (field has index: ${fieldIndex})`);
            // ✅ WARNING: Nếu field index không khớp với identifiedIndex, log cảnh báo
            if (fieldIndex !== identifiedIndex) {
              console.log(`[AutoFiller] ⚠️ WARNING: Position match found "${matchingField}" but field index (${fieldIndex}) !== identifiedIndex (${identifiedIndex})`);
            }
          } else {
            console.log(`[AutoFiller] ⚠️ Could not match: identifiedIndex ${identifiedIndex} is out of range (available: 0-${pendingIndexedFieldsSorted.length})`);
          }
        }
        
        if (matchingField) {
          matchedFieldName = matchingField;
          matchedFieldValue = record.fields[matchingField];
          // ✅ QUAN TRỌNG: Match số CUỐI CÙNG trong field name
          const allMatches = matchingField.match(/\d+/g);
          const finalFieldIndex = allMatches && allMatches.length > 0 ? allMatches[allMatches.length - 1] : null;
          console.log(`[AutoFiller] ✅ Matched indexed field: "${identifiedFieldType}" → "${matchedFieldName}" (click index: ${identifiedIndex}, field index: ${finalFieldIndex})`);
        } else {
          // Fallback: Nếu không tìm thấy field với index tương ứng, lấy field đầu tiên
          // Nhưng log warning
          const pendingIndexedFields = pendingArray
            .filter(fieldName => {
              const normalized = this.normalizeFieldName(fieldName);
              return normalized.includes(baseTypeName);
            })
            .sort((a, b) => {
              // ✅ QUAN TRỌNG: Sort theo số CUỐI CÙNG trong field name (không phải số đầu tiên)
              // Ví dụ: "Sitelink Desc2 1" → sort theo "1" ở cuối, không phải "2" trong Desc2
              const allMatchesA = a.match(/\d+/g);
              const allMatchesB = b.match(/\d+/g);
              const numA = allMatchesA && allMatchesA.length > 0 ? parseInt(allMatchesA[allMatchesA.length - 1]) : 999;
              const numB = allMatchesB && allMatchesB.length > 0 ? parseInt(allMatchesB[allMatchesB.length - 1]) : 999;
              return numA - numB;
            });
          
          if (pendingIndexedFields.length > 0) {
            console.log(`[AutoFiller] ⚠️ Could not find field with index ${identifiedIndex}, using first available: "${pendingIndexedFields[0]}"`);
            matchedFieldName = pendingIndexedFields[0];
            matchedFieldValue = record.fields[matchedFieldName];
          }
        }
      } else {
        // ✅ SPECIAL: Budget field matching
        if (identifiedFieldType === 'budget' || identifiedFieldType.toLowerCase() === 'budget') {
          const budgetKeywords = ['budget', 'ngân sách', 'ngan sach', 'spending', 'chi phí'];
          for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
            const normalizedFieldName = this.normalizeFieldName(fieldName);
            for (const keyword of budgetKeywords) {
              const normalizedKeyword = this.normalizeFieldName(keyword);
              if (normalizedFieldName.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedFieldName)) {
                matchedFieldName = fieldName;
                matchedFieldValue = fieldValue;
                break;
              }
            }
            if (matchedFieldName) break;
          }
        }

        // ✅ SPECIAL: CPC Bid field matching
        // "cpc_bid" có thể match với "Max CPC", "max_cpc", "CPC Bid", "cpc_bid", etc.
        if ((identifiedFieldType === 'cpc_bid' || identifiedFieldType === 'max_cpc' || identifiedFieldType.toLowerCase().includes('cpc')) && !matchedFieldName) {
          const cpcKeywords = ['max cpc', 'max_cpc', 'cpc', 'giá thầu', 'gia thau', 'bid', 'giá thầu tối đa', 'gia thau toi da', 'cpc tối đa', 'cpc toi da'];
          for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
            const normalizedFieldName = this.normalizeFieldName(fieldName);
            for (const keyword of cpcKeywords) {
              const normalizedKeyword = this.normalizeFieldName(keyword);
              if (normalizedFieldName.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedFieldName)) {
                matchedFieldName = fieldName;
                matchedFieldValue = fieldValue;
                break;
              }
            }
            if (matchedFieldName) break;
          }
        }

        // ✅ SPECIAL: Path indexed field matching (path_1, path_2)
        // Nếu identifiedFieldType là "path_1" hoặc "path_2", match trực tiếp với "Path 1" hoặc "Path 2"
        if (identifiedFieldType && identifiedFieldType.startsWith('path_') && !matchedFieldName) {
          const pathIndexMatch = identifiedFieldType.match(/path_(\d+)/);
          if (pathIndexMatch) {
            const pathIndex = parseInt(pathIndexMatch[1]);
            // Tìm field có tên chứa "Path" hoặc "path" và số tương ứng
            for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
              const normalizedFieldName = this.normalizeFieldName(fieldName);
              // Check nếu field name chứa "path" và số tương ứng
              const fieldIndexMatch = fieldName.match(/(\d+)/);
              const fieldIndex = fieldIndexMatch ? parseInt(fieldIndexMatch[1]) : null;
              if (normalizedFieldName.includes('path') && fieldIndex === pathIndex) {
                matchedFieldName = fieldName;
                matchedFieldValue = fieldValue;
                console.log(`[AutoFiller] ✅ Matched path_${pathIndex} with "${fieldName}"`);
                break;
              }
            }
          }
        }

        // ✅ SPECIAL: Display URL / Path field matching (fallback)
        // "display_url" hoặc "path" (không có index) có thể match với "Path 1", "Path 2", "Display URL", "display_url", etc.
        if ((identifiedFieldType === 'display_url' || identifiedFieldType === 'path') && !matchedFieldName) {
          const pathKeywords = ['path 1', 'path 2', 'path_1', 'path_2', 'path', 'đường dẫn', 'duong dan', 'display url', 'display_url'];
          for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
            const normalizedFieldName = this.normalizeFieldName(fieldName);
            for (const keyword of pathKeywords) {
              const normalizedKeyword = this.normalizeFieldName(keyword);
              if (normalizedFieldName.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedFieldName)) {
                matchedFieldName = fieldName;
                matchedFieldValue = fieldValue;
                break;
              }
            }
            if (matchedFieldName) break;
          }
        }

        // Exact/partial match (nếu chưa match được budget hoặc cpc)
        if (!matchedFieldName) {
          for (const [fieldName, fieldValue] of Object.entries(record.fields)) {
            const normalizedFieldName = this.normalizeFieldName(fieldName);
            const normalizedFieldType = this.normalizeFieldName(identifiedFieldType);

            if (normalizedFieldName === normalizedFieldType) {
              matchedFieldName = fieldName;
              matchedFieldValue = fieldValue;
              break;
            }

            // Partial match
            if (normalizedFieldName.includes(normalizedFieldType) || normalizedFieldType.includes(normalizedFieldName)) {
              if (!matchedFieldName) {
                matchedFieldName = fieldName;
                matchedFieldValue = fieldValue;
              }
            }
          }
        }
      }

      if (!matchedFieldName || !matchedFieldValue) {
        console.log(`[AutoFiller] ⚠️ No matching field in data for "${identifiedFieldType}"`);
        console.log(`[AutoFiller] 📋 Available fields in record ${record.index}: ${Object.keys(record.fields).join(', ')}`);
        return false;
      }

      console.log(`[AutoFiller] 🔍 Matched field: "${matchedFieldName}" with value: "${matchedFieldValue}"`);

      // ✅ QUAN TRỌNG: Check nếu field không trong pending (đã fill rồi)
      // Check với normalize để tìm field tương ứng (ví dụ: "Budget" vs "budget" vs "Ngân sách")
      let isFieldInPending = pendingFields.has(matchedFieldName);
      
      if (!isFieldInPending) {
        // Thử tìm field tương ứng với normalize
        const pendingArray = Array.from(pendingFields);
        const normalizedMatched = this.normalizeFieldName(matchedFieldName);
        
        console.log(`[AutoFiller] 🔍 Searching for "${matchedFieldName}" in pending fields...`);
        console.log(`[AutoFiller] 📋 Pending fields array: [${pendingArray.join(', ')}]`);
        console.log(`[AutoFiller] 📋 Normalized "${matchedFieldName}": "${normalizedMatched}"`);
        
        const foundInPending = pendingArray.find(fieldName => {
          const normalized = this.normalizeFieldName(fieldName);
          const match1 = normalized === normalizedMatched;
          const match2 = fieldName.toLowerCase() === matchedFieldName.toLowerCase();
          const match3 = fieldName.toLowerCase().includes(matchedFieldName.toLowerCase());
          const match4 = matchedFieldName.toLowerCase().includes(fieldName.toLowerCase());
          
          if (match1 || match2 || match3 || match4) {
            console.log(`[AutoFiller] 🔍 Match found: "${fieldName}" (normalized: "${normalized}") matches "${matchedFieldName}"`);
            return true;
          }
          return false;
        });
        
        if (foundInPending) {
          console.log(`[AutoFiller] ✅ Found field in pending with different name: "${foundInPending}" (matched with "${matchedFieldName}")`);
          // Update matchedFieldName để match với tên trong pendingFields
          matchedFieldName = foundInPending;
          matchedFieldValue = record.fields[matchedFieldName];
          isFieldInPending = true;
        } else {
      // ✅ QUAN TRỌNG: Check xem field có trong record.fields nhưng không trong pendingFields
      // Nếu có → có thể đã bị remove nhầm, cần add lại vào pending
      if (record.fields[matchedFieldName] && matchedFieldValue) {
        // ✅ QUAN TRỌNG: Re-initialize pendingFields từ record.fields nếu bị thiếu nhiều fields
        // Để đảm bảo record luôn có đầy đủ fields trong pending
        const allRecordFields = new Set(Object.keys(record.fields));
        const missingFields = Array.from(allRecordFields).filter(f => !pendingFields.has(f));
        
        if (missingFields.length > 0) {
          // Có nhiều fields bị thiếu → re-initialize toàn bộ
          pendingFields = new Set(Object.keys(record.fields));
          this.state.fieldsPending.set(record.index, pendingFields);
        } else {
          // Chỉ thiếu field này → chỉ add field này
          pendingFields.add(matchedFieldName);
          this.state.fieldsPending.set(record.index, pendingFields);
        }
        
        isFieldInPending = true;
      } else {
        return false;
      }
        }
      }

      // ✅ QUAN TRỌNG: KHÔNG skip nếu value đã đúng với dữ liệu demo
      // Vì user click vào ô này với mục đích điền dữ liệu mới cho ô đó
      // Chỉ skip nếu element đã được mark as filled VÀ value đúng VÀ element đã được fill từ record này trước đó
      // ✅ elementId đã được khai báo ở dòng 1530, không cần khai báo lại
      const currentValueBeforeFill = (element.value || '').toString().trim();
      const targetValueBeforeFill = (matchedFieldValue || '').toString().trim();
      const isFilledFromThisRecord = this.state.filledElements.has(elementId);
      
      // ✅ QUAN TRỌNG: Chỉ skip nếu element đã được fill từ record này VÀ value đã đúng
      // Nếu value đúng nhưng chưa mark as filled (có thể là dữ liệu demo) → vẫn fill để đảm bảo chính xác
      if (currentValueBeforeFill === targetValueBeforeFill && currentValueBeforeFill.length > 0 && isFilledFromThisRecord) {
        console.log(`[AutoFiller] ⏭️ SKIP: Element already filled from this record with correct value "${targetValueBeforeFill.substring(0, 50)}"`);
        // Remove field khỏi pending (nếu có)
        const pendingArray = Array.from(pendingFields);
        const normalizedMatched = this.normalizeFieldName(matchedFieldName);
        let fieldToRemove = null;
        if (pendingFields.has(matchedFieldName)) {
          fieldToRemove = matchedFieldName;
        } else {
          fieldToRemove = pendingArray.find(fieldName => {
            const normalized = this.normalizeFieldName(fieldName);
            return normalized === normalizedMatched || 
                   fieldName.toLowerCase() === matchedFieldName.toLowerCase() ||
                   fieldName.toLowerCase().includes(matchedFieldName.toLowerCase()) ||
                   matchedFieldName.toLowerCase().includes(fieldName.toLowerCase());
          });
        }
        if (fieldToRemove) {
          pendingFields.delete(fieldToRemove);
          this.state.fieldsPending.set(record.index, pendingFields);
          if (pendingFields.size === 0) {
            await this.completeRecord(record.index);
          }
          await this.saveState();
        }
        return true;
      }
      
      // ✅ QUAN TRỌNG: Nếu value đúng nhưng chưa mark as filled (có thể là dữ liệu demo) → vẫn fill để đảm bảo chính xác
      if (currentValueBeforeFill === targetValueBeforeFill && currentValueBeforeFill.length > 0 && !isFilledFromThisRecord) {
        console.log(`[AutoFiller] 🔄 Value matches but element not marked as filled (might be demo data) - will fill to ensure accuracy`);
        // Tiếp tục fill để đảm bảo chính xác và mark as filled
      }
      
      // Fill field
      const filled = await this.fillField(element, elementInfo, matchedFieldName, matchedFieldValue);

      if (filled) {
        // ✅ fillField đã verify value và mark as filled, chỉ cần remove khỏi pending
        
        // ✅ QUAN TRỌNG: Với Sitelink fields, đảm bảo section index được cache và pre-assign cho các field khác
        // Để các field khác trong cùng section có thể reuse index này
        // ✅ QUAN TRỌNG: Tự động điền cả bộ Sitelink (Title, Desc1, Desc2, URL) khi click một input
        if (isIndexedField && baseTypeName && baseTypeName.startsWith('sitelink_')) {
          // ✅ Tìm container (không chỉ section) chứa Sitelink fields
          let containerElement = element.closest('section');
          if (!containerElement) {
            // Tìm container gần nhất chứa Sitelink inputs
            let container = element.parentElement;
            let depth = 0;
            while (container && container !== document.body && depth < 10) {
              const sitelinkInputs = container.querySelectorAll('input, textarea');
              for (const input of sitelinkInputs) {
                const inputAriaLabel = (input.getAttribute('aria-label') || '').toLowerCase();
                const inputLabelTextRaw = this.domWatcher.getLabelText(input);
                const inputLabelText = (inputLabelTextRaw || '').toLowerCase();
                if (inputAriaLabel.includes('văn bản liên kết') ||
                    inputAriaLabel.includes('dòng mô tả') ||
                    inputAriaLabel.includes('url cuối cùng') ||
                    (inputLabelText && inputLabelText.includes('văn bản liên kết')) ||
                    (inputLabelText && inputLabelText.includes('dòng mô tả')) ||
                    (inputLabelText && inputLabelText.includes('url cuối cùng'))) {
                  containerElement = container;
                  break;
                }
              }
              if (containerElement) break;
              container = container.parentElement;
              depth++;
            }
          }
          
          if (containerElement) {
            // ✅ QUAN TRỌNG: Xác định section index từ nhiều nguồn:
            // 1. sitelinkSectionIndex (đã detect trước đó)
            // 2. indexedFieldClickOrder (index đã assign cho element hiện tại)
            // 3. sitelinkSectionIndices cache (nếu section đã có cached index)
            let finalSectionIndex = null;
            
            // ✅ QUAN TRỌNG: Xác định section index đơn giản nhất
            // 1. Ưu tiên sitelinkSectionIndex (đã detect)
            // 2. Nếu không có, xác định từ DOM position (tìm tất cả sections, xác định thứ tự)
            if (sitelinkSectionIndex && sitelinkSectionIndex >= 1 && sitelinkSectionIndex <= 6) {
              finalSectionIndex = sitelinkSectionIndex;
              console.log(`[AutoFiller] ✅ Using detected sitelinkSectionIndex: ${finalSectionIndex}`);
            } else {
              // ✅ QUAN TRỌNG: Tìm label "Đường liên kết trang web X" trong container và parent containers
              // Đây là cách chính xác nhất vì label có số rõ ràng (X)
              console.log(`[AutoFiller] 🔍 Finding "Đường liên kết trang web X" label to determine index...`);
              
              let sectionLabelFound = false;
              let searchContainer = containerElement;
              let searchDepth = 0;
              
              // Tìm trong container hiện tại và parent containers (tối đa 5 levels)
              while (searchContainer && searchContainer !== document.body && searchDepth < 5 && !sectionLabelFound) {
                // Tìm tất cả headings/labels trong container
                const headings = searchContainer.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, [aria-label*="Đường"], [aria-label*="đường"], label');
                
                for (const heading of headings) {
                  const headingText = heading.textContent || heading.getAttribute('aria-label') || '';
                  const normalizedHeading = headingText.toLowerCase();
                  
                  // Check xem có phải là label "Đường liên kết trang web X" không
                  if (normalizedHeading.includes('đường liên kết trang web') ||
                      normalizedHeading.includes('duong lien ket trang web') ||
                      normalizedHeading.includes('tạo đường liên kết')) {
                    // Tìm số trong label (X) - lấy số cuối cùng nếu có nhiều số
                    const allNumbers = headingText.match(/\d+/g);
                    if (allNumbers && allNumbers.length > 0) {
                      // Lấy số cuối cùng (trong trường hợp "Đường liên kết trang web 1")
                      const lastNumber = allNumbers[allNumbers.length - 1];
                      const index = parseInt(lastNumber);
                      if (index >= 1 && index <= 6) {
                        finalSectionIndex = index;
                        sectionLabelFound = true;
                        console.log(`[AutoFiller] ✅ Found section label: "${headingText.substring(0, 80)}" → index ${finalSectionIndex} (number: ${lastNumber})`);
                        break;
                      }
                    }
                  }
                }
                
                // Nếu không tìm thấy, tìm trong parent container
                if (!sectionLabelFound) {
                  searchContainer = searchContainer.parentElement;
                  searchDepth++;
                }
              }
              
              // Nếu không tìm thấy label có số, tìm tất cả Sitelink sections trên trang và xác định thứ tự
              if (!sectionLabelFound) {
                console.log(`[AutoFiller] 🔍 Section label not found, determining index from DOM position...`);
                
                // Tìm tất cả containers có chứa "Đường liên kết trang web" labels
                const allSitelinkContainers = Array.from(document.querySelectorAll('section, div, form'))
                  .filter(container => {
                    const containerText = container.textContent || '';
                    return containerText.includes('Đường liên kết trang web') ||
                           containerText.includes('đường liên kết trang web') ||
                           containerText.includes('Tạo đường liên kết');
                  })
                  .sort((a, b) => {
                    try {
                      const rectA = a.getBoundingClientRect();
                      const rectB = b.getBoundingClientRect();
                      const topDiff = rectA.top - rectB.top;
                      if (Math.abs(topDiff) > 10) return topDiff;
                      return rectA.left - rectB.left;
                    } catch (e) {
                      return 0;
                    }
                  });
                
                // Tìm container chứa element hiện tại
                const containerIndex = allSitelinkContainers.findIndex(c => c.contains(element) || c.contains(containerElement));
                if (containerIndex >= 0) {
                  finalSectionIndex = containerIndex + 1; // Index bắt đầu từ 1
                  console.log(`[AutoFiller] ✅ Determined section index ${finalSectionIndex} from container position (container at position ${containerIndex} out of ${allSitelinkContainers.length})`);
                } else {
                  // Fallback cuối cùng: Tìm tất cả Sitelink inputs, sort theo DOM position
                  const allSitelinkInputs = Array.from(document.querySelectorAll('input, textarea'))
                    .filter(input => {
                      const labelTextRaw = this.domWatcher.getLabelText(input);
                      const labelText = (labelTextRaw || '').toLowerCase();
                      return (labelText && labelText.includes('văn bản liên kết')) ||
                             (labelText && labelText.includes('dòng mô tả')) ||
                             (labelText && labelText.includes('url cuối cùng'));
                    })
                    .sort((a, b) => {
                      try {
                        const rectA = a.getBoundingClientRect();
                        const rectB = b.getBoundingClientRect();
                        const topDiff = rectA.top - rectB.top;
                        if (Math.abs(topDiff) > 10) return topDiff;
                        return rectA.left - rectB.left;
                      } catch (e) {
                        return 0;
                      }
                    });
                  
                  const elementIndex = allSitelinkInputs.indexOf(element);
                  if (elementIndex >= 0) {
                    finalSectionIndex = Math.floor(elementIndex / 4) + 1;
                    console.log(`[AutoFiller] ✅ Determined section index ${finalSectionIndex} from input position (element at position ${elementIndex} out of ${allSitelinkInputs.length})`);
                  } else {
                    // Fallback: Thử lấy từ indexedFieldClickOrder
                    const currentElementIndexedField = this.indexedFieldClickOrder.get(elementId);
                    if (currentElementIndexedField && currentElementIndexedField.index >= 1 && currentElementIndexedField.index <= 6) {
                      finalSectionIndex = currentElementIndexedField.index;
                      console.log(`[AutoFiller] 🔍 Using index from indexedFieldClickOrder: ${finalSectionIndex}`);
                    } else if (this.sitelinkSectionIndices.has(containerElement)) {
                      finalSectionIndex = this.sitelinkSectionIndices.get(containerElement);
                      console.log(`[AutoFiller] 🔍 Using index from sitelinkSectionIndices cache: ${finalSectionIndex}`);
                    }
                  }
                }
              }
            }
            
            // ✅ Nếu tìm được section index, cache và tự động điền cả bộ
            if (finalSectionIndex && finalSectionIndex >= 1 && finalSectionIndex <= 6) {
              // Cache section index để các field khác trong cùng container có thể reuse
              if (!this.sitelinkSectionIndices.has(containerElement)) {
                this.sitelinkSectionIndices.set(containerElement, finalSectionIndex);
                console.log(`[AutoFiller] 💾 Cached Sitelink section index ${finalSectionIndex} for container element`);
              }
              
              // ✅ QUAN TRỌNG: Chỉ cache index, KHÔNG tự động điền cả bộ
              // Logic: Khi user click vào một input, chỉ điền input đó với đúng index
              // Các input khác trong bộ sẽ được điền khi user click vào chúng
              // Điều này tránh việc focus/nhảy đến các input khác không mong muốn
              console.log(`[AutoFiller] ✅ Cached Sitelink section index ${finalSectionIndex} for container`);
              console.log(`[AutoFiller] 📋 When user clicks other inputs in this container, they will use index ${finalSectionIndex}`);
              
              // ✅ Pre-assign index cho các Sitelink inputs khác trong cùng container
              // Để khi user click vào chúng, chúng sẽ biết dùng index này
              const allInputsInContainer = Array.from(containerElement.querySelectorAll('input, textarea'));
              
              for (const otherInput of allInputsInContainer) {
                if (otherInput === element) continue; // Skip current element
                
                const otherElementId = this.domWatcher.getElementId(otherInput);
                const otherElementInfo = {
                  element: otherInput,
                  tagName: otherInput.tagName.toLowerCase(),
                  type: otherInput.type || null,
                  ariaLabel: otherInput.getAttribute('aria-label') || null,
                  labelText: this.domWatcher.getLabelText(otherInput),
                  placeholder: otherInput.placeholder || null
                };
                
                const otherFieldId = this.matcher.identifyFieldFromElement(otherElementInfo);
                if (otherFieldId && otherFieldId.fieldType) {
                  const otherBaseType = otherFieldId.fieldType.toLowerCase();
                  if (otherBaseType.startsWith('sitelink_')) {
                    // Pre-assign section index để các field khác biết index khi được click
                    let otherBaseTypeName = null;
                    if (otherBaseType.includes('title')) {
                      otherBaseTypeName = 'sitelink_title';
                    } else if (otherBaseType.includes('desc1')) {
                      otherBaseTypeName = 'sitelink_desc1';
                    } else if (otherBaseType.includes('desc2')) {
                      otherBaseTypeName = 'sitelink_desc2';
                    } else if (otherBaseType.includes('url')) {
                      otherBaseTypeName = 'sitelink_url';
                    }
                    
                    if (otherBaseTypeName) {
                      const existingIndex = this.indexedFieldClickOrder.get(otherElementId);
                      if (!existingIndex || existingIndex.recordIndex !== record.index) {
                        this.indexedFieldClickOrder.set(otherElementId, {
                          type: otherBaseTypeName,
                          index: finalSectionIndex,
                          recordIndex: record.index
                        });
                        console.log(`[AutoFiller] 🔄 Pre-assigned section index ${finalSectionIndex} to ${otherBaseTypeName} (will use when clicked)`);
                      }
                    }
                  }
                }
              }
            } else {
              console.log(`[AutoFiller] ⚠️ Could not determine final section index for pre-assignment`);
            }
          } else {
            console.log(`[AutoFiller] ⚠️ No container element found for Sitelink fields`);
          }
        }
        
        // ✅ QUAN TRỌNG: Remove field với normalize support (vì tên có thể khác)
        const pendingArray = Array.from(pendingFields);
        const normalizedMatched = this.normalizeFieldName(matchedFieldName);
        
        // Tìm field tương ứng trong pendingFields (có thể tên khác do normalize)
        let fieldToRemove = null;
        if (pendingFields.has(matchedFieldName)) {
          fieldToRemove = matchedFieldName;
        } else {
          // Thử tìm với normalize
          fieldToRemove = pendingArray.find(fieldName => {
            const normalized = this.normalizeFieldName(fieldName);
            return normalized === normalizedMatched || 
                   fieldName.toLowerCase() === matchedFieldName.toLowerCase() ||
                   fieldName.toLowerCase().includes(matchedFieldName.toLowerCase()) ||
                   matchedFieldName.toLowerCase().includes(fieldName.toLowerCase());
          });
        }
        
        if (fieldToRemove) {
          pendingFields.delete(fieldToRemove);
          this.state.fieldsPending.set(record.index, pendingFields);
          
          // ✅ Log: Đã điền trường nào
          console.log(`✅ Đã điền: ${matchedFieldName}`);
          
          // ✅ Log: Trường còn lại
          console.log(`📋 Trường còn lại (${pendingFields.size}): ${Array.from(pendingFields).join(', ') || 'none'}`);
          
          // ✅ QUAN TRỌNG: Check if record is complete NGAY SAU KHI remove field
          if (pendingFields.size === 0) {
            await this.completeRecord(record.index);
          }
        } else {
          // ✅ Check nếu pendingFields đã empty → complete record
          if (pendingFields.size === 0) {
            await this.completeRecord(record.index);
          }
        }

        await this.saveState();
        return true;
      }

      return false;
    } catch (error) {
      // Silent error
      return false;
    }
  }

  /**
   * Check xem value có phải placeholder không
   * ✅ Helper để detect input có sẵn dữ liệu hay không
   */
  isPlaceholderValue(value) {
    if (!value || typeof value !== 'string') {
      return true; // Empty hoặc không phải string = placeholder
    }
    
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return true; // Empty = placeholder
    }
    
    const normalized = trimmed.toLowerCase();
    const placeholderPatterns = [
      /^\(/, // Bắt đầu bằng dấu ngoặc đơn
      /\.\.\./, // Chứa dấu ba chấm
      /^(none|empty|placeholder)$/i,
      /^(nhập|enter|type|input)/i,
      /^(chọn|select|choose)/i,
      /^0+$/, // Chỉ toàn số 0
      /^0+\.0+$/, // 0.0, 0.00, etc.
      /^-+$/, // Chỉ toàn dấu gạch ngang
      /^\s*$/ // Chỉ whitespace
    ];
    
    return placeholderPatterns.some(pattern => pattern.test(normalized));
  }

  /**
   * Delay helper
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Export cho ES6 modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AutoFiller;
} else {
  window.AutoFiller = AutoFiller;
}



