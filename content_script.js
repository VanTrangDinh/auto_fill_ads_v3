/**
 * Content Script - Main entry point
 * Tích hợp tất cả modules và xử lý messages từ popup
 */

(function() {
  'use strict';

  // ========================================
  // ERROR SUPPRESSION: Google Ads Internal Errors
  // ========================================
  // These errors come from Google Ads' internal iframe sandbox code,
  // NOT from our extension. We suppress them to keep the console clean.
  
  const suppressedPatterns = [
    /SecurityError.*cookie.*sandboxed/i,
    /sandboxed.*allow-same-origin/i,
    /tpc\.googlesyndication\.com/i,
    /Access to XMLHttpRequest.*tpc\.googlesyndication/i,
    /CORS policy.*tpc\.googlesyndication/i,
    /Failed to read.*cookie.*property.*Document/i,
    /Failed to read the 'cookie' property/i,
    /ERR_FAILED.*jserror/i,
    /SearchAdsViewerRenderingUi/i,
    /container\.html/i,
    /safeframe/i,
    /net::ERR_FAILED/i,
    /POST.*tpc\.googlesyndication/i,
    /from origin 'null'/i,
    /blocked by CORS policy/i,
    /No 'Access-Control-Allow-Origin' header/i,
    /404.*Not Found.*jserror/i,
    // ✅ Thêm patterns mới để suppress lỗi Google Ads internal
    /RootRpcProvider.*Error routing responses/i,
    /Bad state: No element/i,
    /\[CM_EDITING\].*SEVERE/i,
    /minified:bfH/i,
    /minified:Y9A/i,
    /awn-cm-mss/i,
    /construction_module/i,
    /\.ca\.get|\.ca\.send/i, // Minified code patterns
    /m=ws9Tlc|m=_b,_tp|m=_c,_b/i // Minified code patterns
  ];
  
  function shouldSuppressError(message, source) {
    if (!message && !source) return false;
    const msg = String(message || '');
    const src = String(source || '');
    const combined = msg + ' ' + src;
    return suppressedPatterns.some(pattern => 
      pattern.test(msg) || pattern.test(src) || pattern.test(combined)
    );
  }
  
  // Suppress console.error - Improve to catch all variations
  const originalConsoleError = console.error;
  console.error = function(...args) {
    const errorMsg = args.map(arg => {
      if (arg && typeof arg === 'object') {
        try {
          return JSON.stringify(arg);
        } catch (e) {
          return String(arg);
        }
      }
      return String(arg);
    }).join(' ');
    
    if (shouldSuppressError(errorMsg)) {
      return; // Silently ignore
    }
    originalConsoleError.apply(console, args);
  };
  
  // Suppress console.warn (some errors appear as warnings)
  const originalConsoleWarn = console.warn;
  if (console.warn) {
    console.warn = function(...args) {
      const errorMsg = args.map(arg => {
        if (arg && typeof arg === 'object') {
          try {
            return JSON.stringify(arg);
          } catch (e) {
            return String(arg);
          }
        }
        return String(arg);
      }).join(' ');
      
      if (shouldSuppressError(errorMsg)) {
        return; // Silently ignore
      }
      originalConsoleWarn.apply(console, args);
    };
  }
  
  // Suppress window.onerror - Improve to check stack traces
  const originalOnError = window.onerror;
  window.onerror = function(message, source, lineno, colno, error) {
    const errorStack = error && error.stack ? String(error.stack) : '';
    const errorMsg = error && error.message ? String(error.message) : '';
    const msgStr = String(message || '');
    
    // ✅ Check cả message string và combined message
    if (shouldSuppressError(msgStr, source) || 
        shouldSuppressError(errorStack) || 
        shouldSuppressError(errorMsg) ||
        shouldSuppressError(msgStr + ' ' + errorStack)) {
      return true; // Suppress the error
    }
    if (originalOnError) {
      return originalOnError.apply(this, arguments);
    }
    return false;
  };
  
  // Suppress unhandled promise rejections - Improve to catch all
  window.addEventListener('unhandledrejection', function(event) {
    if (!event || !event.reason) return;
    
    const reason = event.reason;
    const reasonStr = reason ? (reason.message || String(reason) || '') : '';
    const errorStr = reason && reason.stack ? reason.stack : '';
    const stackStr = errorStr || reasonStr;
    
    if (shouldSuppressError(reasonStr) || 
        shouldSuppressError(errorStr) || 
        shouldSuppressError(stackStr)) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }
  }, true); // Use capture phase to catch early
  
  // Suppress error event listener - Improve to catch all
  window.addEventListener('error', function(event) {
    if (!event) return;
    
    const message = String(event.message || '');
    const source = String(event.filename || event.source || '');
    const stack = event.error && event.error.stack ? String(event.error.stack) : '';
    const errorMsg = event.error && event.error.message ? String(event.error.message) : '';
    
    if (shouldSuppressError(message, source) || 
        shouldSuppressError(stack) || 
        shouldSuppressError(errorMsg)) {
      event.stopPropagation();
      event.preventDefault();
      event.stopImmediatePropagation();
      return false;
    }
  }, true); // Use capture phase to catch early
  
  // Intercept fetch requests to prevent errors from being logged
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    const url = args[0];
    if (url && typeof url === 'string' && url.includes('tpc.googlesyndication.com')) {
      // Suppress fetch errors for tpc.googlesyndication.com
      return originalFetch.apply(this, args).catch(() => {
        // Silently ignore fetch errors
        return Promise.reject(new Error('Suppressed'));
      });
    }
    return originalFetch.apply(this, args);
  };
  
  // Intercept XMLHttpRequest to prevent errors from being logged
  const originalXHROpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    if (url && typeof url === 'string' && url.includes('tpc.googlesyndication.com')) {
      // Store URL for later suppression
      this._suppressErrors = true;
    }
    return originalXHROpen.apply(this, [method, url, ...rest]);
  };
  
  const originalXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function(...args) {
    if (this._suppressErrors) {
      this.addEventListener('error', function(e) {
        e.stopPropagation();
      }, true);
      this.addEventListener('loadend', function() {
        if (this.status === 0 || this.status >= 400) {
          // Suppress error status
          this.dispatchEvent = function() {}; // Disable event dispatching
        }
      });
    }
    return originalXHRSend.apply(this, args);
  };

  // Prevent multiple initialization
  if (window.googleAdsAutoFillInitialized) {
    console.log('[ContentScript] Already initialized, skipping...');
    return;
  }
  window.googleAdsAutoFillInitialized = true;

  console.log('[ContentScript] Initializing...');

  // Initialize modules
  let matcher, domWatcher, autoFiller, sheetLoader;
  
  try {
    matcher = new Matcher();
    domWatcher = new DOMWatcher();
    autoFiller = new AutoFiller(matcher, domWatcher);
    sheetLoader = new SheetLoader();
    console.log('[ContentScript] Modules initialized successfully');
  } catch (error) {
    console.error('[ContentScript] Error initializing modules:', error);
    throw error;
  }

  let isProcessing = false;

  /**
   * Kiểm tra có đúng trang Google Ads không
   */
  function isGoogleAdsPage() {
    const url = window.location.href;
    return url.includes('ads.google.com') || url.includes('google.com/ads');
  }

  /**
   * Detect form mới (form empty/clear) - khi user chuyển sang campaign mới
   * ✅ Mới: Detect khi tất cả inputs trong form đều empty hoặc có placeholder
   */
  async function detectNewForm() {
    try {
      // Chỉ detect nếu auto-fill enabled và có records
      if (!autoFiller.state.autoFillEnabled || autoFiller.state.records.length === 0) {
        return false;
      }

      // Scan tất cả inputs trên page
      const elements = domWatcher.scanAllElements();
      if (elements.length === 0) {
        return false; // Chưa có form
      }

      // Check xem tất cả inputs có empty không (hoặc chỉ có placeholder/demo data)
      let allEmpty = true;
      let hasFilledElements = false;

      for (const elInfo of elements) {
        const element = elInfo.element;
        if (!element) continue;

        const currentValue = (element.value || '').toString().trim();
        const elementId = elInfo.id;

        // Nếu element đã mark as filled → không phải form mới
        if (autoFiller.state.filledElements.has(elementId)) {
          hasFilledElements = true;
          
          // Nếu có value → không phải form mới
          if (currentValue.length > 0) {
            allEmpty = false;
            break;
          }
        }

        // Nếu có value không phải placeholder → không phải form mới
        if (currentValue.length > 0 && !isPlaceholderValue(currentValue)) {
          allEmpty = false;
          break;
        }
      }

      // Form mới khi: tất cả empty VÀ không có filledElements
      return allEmpty && !hasFilledElements;
    } catch (error) {
      console.error('[ContentScript] Error detecting new form:', error);
      console.error('[ContentScript] Error details:', {
        message: error?.message,
        stack: error?.stack,
        name: error?.name
      });
      return false;
    }
  }

  /**
   * Auto-fill record tiếp theo khi detect form mới
   * ✅ Mới: Tự động fill record tiếp theo khi user chuyển sang campaign mới
   */
  async function autoFillNextRecordOnNewForm() {
    try {
      // Check nếu có form mới
      const isNewForm = await detectNewForm();
      if (!isNewForm) {
        return false;
      }

      // Check nếu có record tiếp theo
      if (!autoFiller.hasNextRecord()) {
        console.log('[ContentScript] ⚠️ New form detected but no next record available');
        return false;
      }

      // ✅ QUAN TRỌNG: Check và chuyển sang record tiếp theo TRƯỚC KHI getCurrentRecord
      // Vì record hiện tại có thể đã completed rồi
      const currentRecordIndex = autoFiller.state.currentRecordIndex;
      const currentRecord = autoFiller.getCurrentRecord();
      
      console.log(`[ContentScript] 🔍 Checking record status: currentRecordIndex=${currentRecordIndex}, recordsUsed=[${autoFiller.state.recordsUsed.join(', ')}]`);
      
      if (!currentRecord) {
        // Không có record hiện tại → try move to next
        const nextRecord = autoFiller.moveToNextRecord();
        if (!nextRecord) {
          console.log('[ContentScript] ⚠️ New form detected but no next record available');
          return false;
        }
        console.log(`[ContentScript] 🔄 Moved to next record: ${autoFiller.state.currentRecordIndex + 1}/${autoFiller.state.records.length}`);
      } else {
        // Check nếu record hiện tại đã completed
        if (autoFiller.state.recordsUsed.includes(currentRecord.index)) {
          console.log(`[ContentScript] ⚠️ Current record ${currentRecord.index + 1} already completed, moving to next...`);
          
          // Record đã completed, chuyển sang record tiếp theo
          const nextRecord = autoFiller.moveToNextRecord();
          if (!nextRecord) {
            console.log('[ContentScript] ✅ All records completed');
            return false;
          }
          
          console.log(`[ContentScript] 🔄 Form mới detected - chuyển sang record tiếp theo: ${autoFiller.state.currentRecordIndex + 1}/${autoFiller.state.records.length}`);
        } else {
          // Check nếu record hiện tại đã hết pending fields (completed nhưng chưa mark)
          const pendingFields = autoFiller.state.fieldsPending.get(currentRecord.index);
          if (pendingFields && pendingFields.size === 0) {
            console.log(`[ContentScript] ⚠️ Current record ${currentRecord.index + 1} has no pending fields, marking as completed and moving to next...`);
            
            // Mark as completed
            await autoFiller.completeRecord(currentRecord.index);
            
            // Move to next
            const nextRecord = autoFiller.moveToNextRecord();
            if (!nextRecord) {
              console.log('[ContentScript] ✅ All records completed');
              return false;
            }
            
            console.log(`[ContentScript] 🔄 Form mới detected - chuyển sang record tiếp theo: ${autoFiller.state.currentRecordIndex + 1}/${autoFiller.state.records.length}`);
          } else {
            console.log(`[ContentScript] ✅ Current record ${currentRecord.index + 1} is ready (${pendingFields?.size || 0} pending fields)`);
          }
        }
      }

      // Clear filledElements để có thể fill record mới
      autoFiller.state.filledElements.clear();
      
      // ✅ Clear indexedFieldClickOrder nếu có
      if (autoFiller.indexedFieldClickOrder) {
        autoFiller.indexedFieldClickOrder.clear();
      }

      console.log(`[ContentScript] 🚀 Form mới detected - sẵn sàng fill record tiếp theo khi user click: ${autoFiller.state.currentRecordIndex + 1}/${autoFiller.state.records.length}`);
      
      // ✅ KHÔNG tự động fill - chỉ fill khi user click vào input
      // Extension sẽ tự động fill khi user click/focus vào input fields
      // Điều này tránh fill vô tổ chức và cho phép user kiểm soát khi nào fill
      
      return true;
    } catch (error) {
      console.error('[ContentScript] Error auto-filling next record on new form:', error);
      return false;
    }
  }

  /**
   * Khởi động DOM watcher và auto-fill
   */
  function startAutoFill() {
    if (!isGoogleAdsPage()) {
      console.warn('[ContentScript] Not on Google Ads page');
      return;
    }

  // Start DOM watcher
  domWatcher.startObserving();
  
  // ✅ Build Sitelink sections map khi DOM ready (delay để đảm bảo sections đã render)
  setTimeout(() => {
    try {
      domWatcher.buildSitelinkSectionsMap();
    } catch (error) {
      console.error('[ContentScript] Error building Sitelink sections map:', error);
    }
  }, 2000); // Delay 2s để đảm bảo sections đã render
  
  // ✅ Debounce map để tránh multiple calls cho cùng một element
  const fillingElements = new WeakMap();
  const debounceTimers = new WeakMap();
  let isProgrammaticFill = false; // Flag để track khi đang fill programmatically
  
  // ✅ Helper: Check xem value có phải placeholder không
  function isPlaceholderValue(value) {
    if (!value || value.trim().length === 0) {
      return true; // Empty = placeholder
    }
    
    const normalized = value.toLowerCase().trim();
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

  // ✅ EVENT-DRIVEN APPROACH: Auto-fill CHỈ khi user click/focus vào input
  // KHÔNG tự động fill - chỉ fill khi có sự kiện click/focus thực sự từ user
  function handleInputClickOrFocus(element, event) {
    // ✅ Skip nếu đang fill programmatically (tránh loop)
    if (isProgrammaticFill) {
      return;
    }

    // ✅ QUAN TRỌNG: Check nếu event là programmatic (không phải từ user thực sự)
    // Nếu event không có isTrusted hoặc là programmatic → skip
    if (event && !event.isTrusted) {
      console.log(`[ContentScript] ⏭️ SKIP: Event not trusted (programmatic) - ${event.type}`);
      return;
    }

    // Chỉ xử lý nếu là input, textarea, hoặc select
    if (!element || (!element.tagName || 
        (element.tagName.toLowerCase() !== 'input' && 
         element.tagName.toLowerCase() !== 'textarea' && 
         element.tagName.toLowerCase() !== 'select'))) {
      return;
    }

    // ✅ QUAN TRỌNG: Skip search inputs và combobox (tránh fill nhầm vào search bar)
    // Check nếu là search input
    const elementType = element.type || '';
    const elementRole = element.getAttribute('role') || '';
    const ariaLabel = (element.getAttribute('aria-label') || '').toLowerCase();
    const placeholder = (element.placeholder || '').toLowerCase();
    const className = (element.className || '').toLowerCase();
    
    const isSearchInput = elementType === 'search' ||
                         elementRole === 'search' ||
                         elementRole === 'combobox' ||
                         ariaLabel.includes('tìm') ||
                         ariaLabel.includes('search') ||
                         placeholder.includes('tìm') ||
                         placeholder.includes('search') ||
                         className.includes('search');
    
    if (isSearchInput) {
      console.log(`[ContentScript] ⏭️ SKIP: Search input detected - ${ariaLabel || placeholder || 'search'}`);
      return;
    }

    // Skip radio buttons
    if (element.type === 'radio') {
      return;
    }

    // ✅ Check nếu đang fill element này → skip để tránh loop
    if (fillingElements.has(element)) {
      return;
    }

    // ✅ QUAN TRỌNG: Check input đã fill đúng chưa TRƯỚC KHI fill
    // Logic: Cho phép fill vào input có sẵn dữ liệu mẫu (demo data)
    // NHƯNG skip nếu đã fill đúng rồi (tránh loop và ghi đè dữ liệu đã fill đúng)
    const currentValue = (element.value || '').toString().trim();
    const elementId = domWatcher.getElementId(element);
    
    // Case 1: Đã mark as filled → check xem value có đúng không
    // Nếu value đúng → skip (đã fill thành công rồi)
    // Nếu value khác → có thể là element mới hoặc bị thay đổi, cho phép fill lại
    if (autoFiller.state.filledElements.has(elementId)) {
      // Element đã mark as filled → chỉ skip nếu có value (đã fill thành công)
      // Nếu empty → có thể là element mới, cho phép fill lại
      if (currentValue.length > 0) {
        console.log(`[ContentScript] ⏭️ SKIP: Input already filled (${elementId}) - assuming already correct`);
        return;
      } else {
        // Element đã mark nhưng empty → có thể là element mới, cho phép fill lại
        console.log(`[ContentScript] ⚠️ Input was marked as filled but is now empty - allowing re-fill`);
        autoFiller.state.filledElements.delete(elementId);
        autoFiller.saveState();
      }
    }
    
    // ✅ KHÔNG skip nếu input có dữ liệu mẫu - sẽ fill dữ liệu mới vào
    // Chỉ skip nếu đã mark as filled (đã fill đúng rồi)

    // ✅ Debounce: Clear timer cũ nếu có
    if (debounceTimers.has(element)) {
      clearTimeout(debounceTimers.get(element));
    }

    // Auto-fill khi user click/focus vào input
    if (autoFiller.state.autoFillEnabled) {
      // ✅ Debounce: Chỉ fill sau 300ms, nếu user click lại trong 300ms thì cancel
      const timer = setTimeout(async () => {
        // ✅ Check lại một lần nữa trước khi fill
        if (fillingElements.has(element) || isProgrammaticFill) {
          return;
        }
        
        // ✅ Mark element đang được fill
        fillingElements.set(element, true);
        isProgrammaticFill = true; // Set flag để prevent re-trigger
        
        try {
          console.log(`[ContentScript] 👆 User clicked/focused on input, attempting auto-fill...`);
          await autoFiller.fillInputOnClick(element);
        } catch (error) {
          console.error(`[ContentScript] Error filling input:`, error);
        } finally {
          // ✅ Unmark sau khi fill xong (delay để tránh immediate re-trigger)
          setTimeout(() => {
            fillingElements.delete(element);
            isProgrammaticFill = false; // Reset flag
          }, 3000); // ✅ Tăng delay lên 3s để đảm bảo không re-trigger sau khi fill
        }
      }, 300); // Tăng debounce lên 300ms
      
      debounceTimers.set(element, timer);
    }
  }

  // Listen for focus events (khi user click vào input)
  document.addEventListener('focusin', (e) => {
    try {
      // ✅ Skip nếu đang fill programmatically
      if (isProgrammaticFill) {
        return;
      }
      handleInputClickOrFocus(e.target, e);
    } catch (err) {
      // Ignore errors
    }
  }, true); // Use capture phase để catch sớm

  // Listen for click events (backup cho các trường hợp focus không trigger)
  document.addEventListener('click', (e) => {
    try {
      // ✅ Skip nếu đang fill programmatically
      if (isProgrammaticFill) {
        return;
      }
      
      const clickedElement = e.target;
      
      // SPECIAL: Handle CPC Bid material-input (logic cũ giữ lại)
      if (clickedElement.tagName === 'MATERIAL-INPUT') {
        const debugId = clickedElement.getAttribute('debugid');
        if (debugId === 'max-bid-input') {
          const innerInput = clickedElement.querySelector('input[type="money64"], input');
          if (innerInput) {
            const elementId = domWatcher.getElementId(innerInput);
            if (autoFiller.state.filledElements.has(elementId)) {
              console.log(`[ContentScript] 🔄 User clicked on CPC Bid input - clearing filledElements`);
              autoFiller.state.filledElements.delete(elementId);
              autoFiller.saveState();
              // ✅ Set flag trước khi fill
              isProgrammaticFill = true;
              setTimeout(async () => {
                try {
                  await autoFiller.fillInputOnClick(innerInput);
                } finally {
                  setTimeout(() => {
                    isProgrammaticFill = false;
                  }, 1500);
                }
              }, 800);
              return;
            }
          }
        }
      }

      // Check nếu click vào input bên trong material-input
      const materialInput = clickedElement.closest('material-input[debugid="max-bid-input"]');
      if (materialInput) {
        const innerInput = materialInput.querySelector('input[type="money64"], input');
        if (innerInput && clickedElement === innerInput) {
          handleInputClickOrFocus(innerInput, e);
          return;
        }
      }

      // Generic input/textarea/select click handler
      handleInputClickOrFocus(clickedElement, e);
    } catch (e) {
      // Ignore errors
    }
  }, false);

    // ✅ EVENT-DRIVEN: Chỉ fill khi user click vào input
    // Không tự động fill khi detect form mới - chỉ fill khi user click/focus vào input
    // MutationObserver chỉ để track DOM changes, không auto-fill
    console.log('[ContentScript] ✅ Event-driven auto-fill enabled - sẽ CHỈ fill khi user click vào input (không tự động fill)');

    // ✅ VÔ HIỆU HÓA: Tự động detect và fill form mới
    // Người dùng muốn chỉ fill khi click, không tự động fill
    // Các listeners sau đây chỉ track để sẵn sàng, nhưng KHÔNG tự động trigger fill
    
    // 1. Listen cho DOM mutations (form mới xuất hiện) - CHỈ để track, KHÔNG auto-fill
    domWatcher.on('onElementAdded', async (elements) => {
      if (!autoFiller.state.autoFillEnabled || autoFiller.state.records.length === 0) {
        return;
      }

      // ✅ CHỈ detect form mới và chuyển record - KHÔNG tự động fill
      // Fill sẽ xảy ra khi user click vào input
      setTimeout(async () => {
        // Chỉ detect và chuyển record, không fill
        await autoFillNextRecordOnNewForm();
      }, 2000);
    });

    // 2. Listen cho URL changes (user navigate sang campaign mới) - CHỈ để track, KHÔNG auto-fill
    let lastUrl = window.location.href;
    setInterval(() => {
      const currentUrl = window.location.href;
      if (currentUrl !== lastUrl && isGoogleAdsPage()) {
        lastUrl = currentUrl;
        console.log('[ContentScript] 🔄 URL changed - preparing for new form (will fill on click)...');
        
        // ✅ CHỈ detect form mới và chuyển record - KHÔNG tự động fill
        setTimeout(async () => {
          await autoFillNextRecordOnNewForm();
        }, 3000);
      }
    }, 1000);

    // 3. Listen cho popstate (back/forward navigation) - CHỈ để track, KHÔNG auto-fill
    window.addEventListener('popstate', async () => {
      if (isGoogleAdsPage()) {
        console.log('[ContentScript] 🔄 Popstate - preparing for new form (will fill on click)...');
        setTimeout(async () => {
          await autoFillNextRecordOnNewForm();
        }, 2000);
      }
    });

    // 4. Listen cho hashchange (nếu Google Ads dùng hash routing) - CHỈ để track, KHÔNG auto-fill
    window.addEventListener('hashchange', async () => {
      if (isGoogleAdsPage()) {
        console.log('[ContentScript] 🔄 Hashchange - preparing for new form (will fill on click)...');
        setTimeout(async () => {
          await autoFillNextRecordOnNewForm();
        }, 2000);
      }
    });
  }

  /**
   * Xử lý message từ popup/background
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Ping check - để popup biết content script đã sẵn sàng
    if (message.action === 'ping') {
      sendResponse({ ready: true });
      return false;
    }

    if (message.action === 'loadData') {
      handleLoadData(message, sendResponse);
      return true; // Will respond asynchronously
    }

    if (message.action === 'toggleAutoFill') {
      handleToggleAutoFill(message, sendResponse);
      return true;
    }

    if (message.action === 'getStatus') {
      handleGetStatus(sendResponse);
      return true;
    }

    if (message.action === 'reset') {
      handleReset(sendResponse);
      return true;
    }

    if (message.action === 'manualFill') {
      handleManualFill(sendResponse);
      return true;
    }

    // Default response for unknown actions
    return false;
  });

  /**
   * Load data từ popup
   */
  async function handleLoadData(message, sendResponse) {
    // ✅ LOG NGAY ĐẦU HÀM - XEM MESSAGE NHƯ THẾ NÀO
    console.log(`\n\n\n[ContentScript] ========================================`);
    console.log(`[ContentScript] 🚀🚀🚀 HÀM handleLoadData ĐƯỢC GỌI 🚀🚀🚀`);
    console.log(`[ContentScript] Message:`, {
      action: message.action,
      fileType: message.fileType,
      fileName: message.fileName,
      fileDataLength: message.fileData ? message.fileData.length : 0,
      dataLength: message.data ? message.data.length : 0,
      url: message.url
    });
    console.log(`[ContentScript] ========================================\n\n\n`);
    
    if (isProcessing) {
      sendResponse({ success: false, error: 'Đang xử lý dữ liệu khác' });
      return;
    }

    isProcessing = true;

    try {
      let data = [];

      // Parse data based on type
      if (message.fileType === 'csv') {
        console.log(`[ContentScript] 📂 Processing CSV file`);
        data = message.data || [];
      } else if (message.fileType === 'excel') {
        console.log(`\n[ContentScript] ========================================`);
        console.log(`[ContentScript] 📂 Calling sheetLoader.parseExcelFile`);
        console.log(`[ContentScript] File name: ${message.fileName}`);
        console.log(`[ContentScript] File data length: ${message.fileData ? message.fileData.length : 0}`);
        console.log(`[ContentScript] sheetLoader exists: ${typeof sheetLoader !== 'undefined'}`);
        console.log(`[ContentScript] parseExcelFile exists: ${typeof sheetLoader?.parseExcelFile === 'function'}`);
        console.log(`[ContentScript] ========================================\n`);
        
        data = await sheetLoader.parseExcelFile(message.fileData, message.fileName);
        
        console.log(`\n[ContentScript] ========================================`);
        console.log(`[ContentScript] 📂 parseExcelFile returned`);
        console.log(`[ContentScript] Data type: ${Array.isArray(data) ? 'Array' : typeof data}`);
        console.log(`[ContentScript] Records count: ${data ? data.length : 0}`);
        console.log(`[ContentScript] ========================================\n`);
      } else if (message.fileType === 'google_sheet') {
        data = await sheetLoader.downloadGoogleSheet(message.url);
      } else {
        data = message.data || [];
      }

      if (!data || data.length === 0) {
        sendResponse({ success: false, error: 'Không có dữ liệu để xử lý' });
        isProcessing = false;
        return;
      }

      // Load records vào autoFiller
      const records = autoFiller.loadRecords(data);

      sendResponse({
        success: true,
        recordCount: records.length,
        message: `Đã load ${records.length} records`
      });

      // Auto-start nếu enabled
      if (autoFiller.state.autoFillEnabled) {
        startAutoFill();
      }

    } catch (error) {
      console.error('[ContentScript] Error loading data:', error);
      sendResponse({
        success: false,
        error: error.message || 'Có lỗi xảy ra khi load dữ liệu'
      });
    } finally {
      isProcessing = false;
    }
  }

  /**
   * Toggle auto-fill
   */
  async function handleToggleAutoFill(message, sendResponse) {
    try {
      const enabled = message.enabled !== undefined ? message.enabled : !autoFiller.state.autoFillEnabled;
      autoFiller.setAutoFillEnabled(enabled);

      if (enabled) {
        startAutoFill();
      } else {
        domWatcher.stopObserving();
      }

      sendResponse({
        success: true,
        enabled: enabled,
        message: `Auto-fill ${enabled ? 'enabled' : 'disabled'}`
      });
    } catch (error) {
      console.error('[ContentScript] Error toggling auto-fill:', error);
      sendResponse({
        success: false,
        error: error.message || 'Có lỗi xảy ra'
      });
    }
  }

  /**
   * Get status
   */
  async function handleGetStatus(sendResponse) {
    try {
      const record = autoFiller.getCurrentRecord();
      
      sendResponse({
        success: true,
        status: {
          autoFillEnabled: autoFiller.state.autoFillEnabled,
          currentRecordIndex: autoFiller.state.currentRecordIndex,
          totalRecords: autoFiller.state.records.length,
          recordsUsed: autoFiller.state.recordsUsed.length,
          currentRecord: record ? {
            index: record.index,
            fieldsCount: Object.keys(record.fields).length,
            pendingFields: autoFiller.state.fieldsPending.get(record.index)?.size || 0
          } : null
        }
      });
    } catch (error) {
      console.error('[ContentScript] Error getting status:', error);
      sendResponse({
        success: false,
        error: error.message || 'Có lỗi xảy ra'
      });
    }
  }

  /**
   * Reset state
   */
  async function handleReset(sendResponse) {
    try {
      await autoFiller.reset();
      domWatcher.reset();
      
      sendResponse({
        success: true,
        message: 'Đã reset state'
      });
    } catch (error) {
      console.error('[ContentScript] Error resetting:', error);
      sendResponse({
        success: false,
        error: error.message || 'Có lỗi xảy ra'
      });
    }
  }

  /**
   * Manual fill - fill một lần
   */
  async function handleManualFill(sendResponse) {
    try {
      if (autoFiller.state.records.length === 0) {
        sendResponse({
          success: false,
          error: 'Chưa có dữ liệu. Vui lòng load file trước.'
        });
        return;
      }

      const filledCount = await autoFiller.autoFillPage();

      sendResponse({
        success: true,
        filledCount: filledCount,
        message: `Đã điền ${filledCount} fields`
      });
    } catch (error) {
      console.error('[ContentScript] Error manual fill:', error);
      sendResponse({
        success: false,
        error: error.message || 'Có lỗi xảy ra'
      });
    }
  }

  /**
   * Initialize khi page load
   */
  function init() {
    if (!isGoogleAdsPage()) {
      return;
    }

    console.log('[ContentScript] Initialized on Google Ads page');

    // Wait for page to be ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        startAutoFill();
      });
    } else {
      startAutoFill();
    }

    // Listen for navigation (SPA)
    let lastUrl = location.href;
    new MutationObserver(() => {
      const url = location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        console.log('[ContentScript] Page navigation detected');
        
        // Reset và scan lại
        domWatcher.reset();
        setTimeout(() => {
          startAutoFill();
        }, 1000);
      }
    }).observe(document, { subtree: true, childList: true });
  }

  // Start
  init();

})();

