/**
 * Popup Script - UI Controller
 * Quản lý UI và giao tiếp với content script
 */

document.addEventListener('DOMContentLoaded', () => {
  const uploadArea = document.getElementById('uploadArea');
  const fileInput = document.getElementById('fileInput');
  const fileInfo = document.getElementById('fileInfo');
  const sheetUrlInput = document.getElementById('sheetUrlInput');
  const sheetInfo = document.getElementById('sheetInfo');
  const processBtn = document.getElementById('processBtn');
  const status = document.getElementById('status');
  const progress = document.getElementById('progress');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');
  
  // Auto-fill controls
  const autofillControls = document.getElementById('autofillControls');
  const autoFillToggle = document.getElementById('autoFillToggle');
  const toggleSlider = document.getElementById('toggleSlider');
  const statusRecords = document.getElementById('statusRecords');
  const statusUsed = document.getElementById('statusUsed');
  const statusCurrent = document.getElementById('statusCurrent');
  const manualFillBtn = document.getElementById('manualFillBtn');
  const resetBtn = document.getElementById('resetBtn');

  let selectedFile = null;
  let fileData = null;
  let currentMode = 'file'; // 'file' or 'sheet'
  let sheetUrl = null;
  let currentTab = null;

  /**
   * Lưu UI state vào storage
   */
  async function saveUIState() {
    try {
      const state = {
        currentMode: currentMode,
        currentTab: currentTab || currentMode,
        sheetUrl: sheetUrl,
        selectedFileName: selectedFile ? selectedFile.name : null,
        // Lưu file info nếu có
        fileInfoVisible: fileInfo.classList.contains('show'),
        sheetInfoVisible: sheetInfo.classList.contains('show'),
        sheetInfoText: sheetInfo.textContent,
        processBtnDisabled: processBtn.disabled,
        autofillControlsVisible: autofillControls.style.display !== 'none'
      };
      
      await chrome.storage.local.set({ popupUIState: state });
      console.log('[Popup] UI state saved:', state);
    } catch (error) {
      console.error('[Popup] Error saving UI state:', error);
    }
  }

  /**
   * Load UI state từ storage
   */
  async function loadUIState() {
    try {
      const result = await chrome.storage.local.get(['popupUIState']);
      const state = result.popupUIState;
      
      if (!state) {
        console.log('[Popup] No saved UI state found');
        return false; // Không có state đã lưu
      }

      console.log('[Popup] Loading UI state:', state);

      // Restore mode và tab
      if (state.currentMode) {
        currentMode = state.currentMode;
        currentTab = state.currentTab || state.currentMode;
        
        // Switch tab UI
        tabs.forEach(t => {
          const tabName = t.getAttribute('data-tab');
          if (tabName === currentTab) {
            t.classList.add('active');
          } else {
            t.classList.remove('active');
          }
        });
        
        tabContents.forEach(content => {
          if (content.id === (currentTab === 'file' ? 'fileTab' : 'sheetTab')) {
            content.classList.add('active');
          } else {
            content.classList.remove('active');
          }
        });
      }

      // Restore Google Sheet URL
      if (state.sheetUrl && state.currentMode === 'sheet') {
        sheetUrl = state.sheetUrl;
        sheetUrlInput.value = state.sheetUrl;
        
        if (state.sheetInfoVisible) {
          sheetInfo.textContent = state.sheetInfoText || '';
          sheetInfo.classList.add('show');
        }
        
        if (!state.processBtnDisabled) {
          processBtn.disabled = false;
        }
      }

      // Restore file info (chỉ hiển thị tên file, không thể restore file object)
      if (state.selectedFileName && state.currentMode === 'file') {
        fileInfo.textContent = `📄 ${state.selectedFileName}`;
        if (state.fileInfoVisible) {
          fileInfo.classList.add('show');
        }
        // Enable process button nếu file info visible
        if (state.fileInfoVisible && !state.processBtnDisabled) {
          processBtn.disabled = false;
        }
      }

      // Restore autofill controls visibility
      if (state.autofillControlsVisible) {
        autofillControls.style.display = 'block';
      }

      return true;
    } catch (error) {
      console.error('[Popup] Error loading UI state:', error);
      return false;
    }
  }

  /**
   * Clear UI state (khi reset hoặc load data mới)
   */
  async function clearUIState() {
    try {
      await chrome.storage.local.remove(['popupUIState']);
      console.log('[Popup] UI state cleared');
    } catch (error) {
      console.error('[Popup] Error clearing UI state:', error);
    }
  }

  /**
   * Tab switching
   */
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.getAttribute('data-tab');
      
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      tabContents.forEach(content => {
        content.classList.remove('active');
      });
      
      if (targetTab === 'file') {
        document.getElementById('fileTab').classList.add('active');
        currentMode = 'file';
        currentTab = 'file';
      } else {
        document.getElementById('sheetTab').classList.add('active');
        currentMode = 'sheet';
        currentTab = 'sheet';
      }
      
      // ✅ Lưu state khi switch tab
      saveUIState();
      
      // ✅ KHÔNG reset state khi switch tab (giữ lại data đã nhập)
      // resetState(); // REMOVED
    });
  });

  /**
   * File upload handlers
   */
  uploadArea.addEventListener('click', () => {
    fileInput.click();
  });

  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
  });

  uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
  });

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  });

  /**
   * Handle file selection
   */
  async function handleFile(file) {
    selectedFile = file;
    
    const validTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv'
    ];
    
    if (!validTypes.includes(file.type) && !file.name.match(/\.(xlsx|xls|csv)$/i)) {
      showStatus('Vui lòng chọn file Excel (.xlsx, .xls) hoặc CSV', 'error');
      return;
    }

    fileInfo.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(2)} KB)`;
    fileInfo.classList.add('show');

    try {
      showStatus('Đang đọc file...', 'info');
      
      if (file.name.endsWith('.csv')) {
        fileData = await readCSVFile(file);
        if (fileData && fileData.length > 0) {
          showStatus(`✅ Đã đọc ${fileData.length} dòng dữ liệu`, 'success');
          processBtn.disabled = false;
        } else {
          showStatus('File không có dữ liệu hợp lệ', 'error');
          processBtn.disabled = true;
        }
      } else {
        showStatus('✅ File Excel đã sẵn sàng. Click "Load Dữ Liệu" để xử lý.', 'success');
        processBtn.disabled = false;
      }
      
      // ✅ Lưu state sau khi chọn file
      await saveUIState();
    } catch (error) {
      console.error('Error reading file:', error);
      showStatus('Lỗi đọc file: ' + error.message, 'error');
      processBtn.disabled = true;
    }
  }

  /**
   * Read CSV file
   */
  function readCSVFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const text = e.target.result;
          const data = parseCSV(text);
          resolve(data);
        } catch (error) {
          reject(error);
        }
      };

      reader.onerror = () => reject(new Error('Lỗi đọc file'));
      reader.readAsText(file, 'UTF-8');
    });
  }

  /**
   * Parse CSV
   */
  function parseCSV(text) {
    if (!text || text.trim().length === 0) {
      return [];
    }

    const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
    
    if (lines.length < 2) {
      return [];
    }

    function parseCSVLine(line) {
      const result = [];
      let current = '';
      let inQuotes = false;
      
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        
        if (char === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      
      result.push(current.trim());
      return result;
    }

    const headers = parseCSVLine(lines[0]).map(h => h.replace(/^"|"$/g, ''));
    
    if (headers.length === 0) {
      return [];
    }
    
    const data = [];
    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]).map(v => v.replace(/^"|"$/g, ''));
      
      const row = {};
      let hasData = false;
      
      headers.forEach((header, index) => {
        const value = values[index] || '';
        row[header] = value;
        if (value && value.trim().length > 0) {
          hasData = true;
        }
      });
      
      if (hasData) {
        data.push(row);
      }
    }

    return data;
  }

  /**
   * Google Sheet URL handling
   */
  let sheetUrlTimeout = null;
  sheetUrlInput.addEventListener('input', async (e) => {
    const url = e.target.value.trim();
    
    if (sheetUrlTimeout) {
      clearTimeout(sheetUrlTimeout);
    }
    
    if (!url) {
      sheetInfo.classList.remove('show');
      processBtn.disabled = true;
      sheetUrl = null;
      // ✅ Lưu state khi clear URL
      await saveUIState();
      return;
    }
    
    if (!url.includes('docs.google.com/spreadsheets')) {
      sheetInfo.textContent = '⚠️ URL không hợp lệ. Vui lòng nhập link Google Sheet.';
      sheetInfo.classList.add('show');
      processBtn.disabled = true;
      sheetUrl = null;
      // ✅ Lưu state khi URL không hợp lệ
      await saveUIState();
      return;
    }
    
    sheetUrlTimeout = setTimeout(async () => {
      try {
        sheetInfo.textContent = '⏳ Đang kiểm tra Google Sheet...';
        sheetInfo.classList.add('show');
        processBtn.disabled = true;
        
        // Test download (will be done in content script)
        sheetUrl = url;
        sheetInfo.textContent = `✅ URL hợp lệ. Click "Load Dữ Liệu" để tải dữ liệu.`;
        sheetInfo.classList.add('show');
        processBtn.disabled = false;
        
        // ✅ Lưu state sau khi validate URL
        await saveUIState();
      } catch (error) {
        console.error('Sheet validation error:', error);
        sheetInfo.textContent = `❌ ${error.message}`;
        sheetInfo.classList.add('show');
        processBtn.disabled = true;
        sheetUrl = null;
        // ✅ Lưu state khi có lỗi
        await saveUIState();
      }
    }, 1000);
  });

  /**
   * Process button - Load data
   */
  processBtn.addEventListener('click', async () => {
    try {
      // Get active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab.url.includes('ads.google.com') && !tab.url.includes('google.com/ads')) {
        showStatus('⚠️ Vui lòng mở trang Google Ads trước', 'error');
        return;
      }

      processBtn.disabled = true;
      showStatus('Đang gửi dữ liệu đến extension...', 'info');
      progress.classList.add('show');

      let message = {
        action: 'loadData',
        fileType: 'csv'
      };

      if (currentMode === 'sheet') {
        message.fileType = 'google_sheet';
        message.url = sheetUrl;
      } else if (selectedFile && selectedFile.name.endsWith('.csv')) {
        message.fileType = 'csv';
        message.data = fileData;
      } else if (selectedFile) {
        // Excel file
        const arrayBuffer = await selectedFile.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        message.fileType = 'excel';
        message.fileData = Array.from(uint8Array);
        message.fileName = selectedFile.name;
      } else {
        showStatus('Vui lòng chọn file hoặc nhập Google Sheet URL', 'error');
        processBtn.disabled = false;
        return;
      }

      // Send to content script with retry
      try {
        const response = await sendMessageWithRetry(tab.id, message);
        
        if (response && response.success) {
          showStatus(`✅ Đã load ${response.recordCount} records!`, 'success');
          autofillControls.style.display = 'block';
          await updateStatus();
          
          // ✅ Lưu state sau khi load data thành công
          await saveUIState();
        } else {
          showStatus(response?.error || 'Có lỗi xảy ra', 'error');
        }
      } catch (error) {
        showStatus('❌ Lỗi: ' + error.message + '. Đảm bảo đang ở trang Google Ads.', 'error');
      } finally {
        processBtn.disabled = false;
        progress.classList.remove('show');
      }

    } catch (error) {
      console.error('Error processing:', error);
      showStatus('Lỗi: ' + error.message, 'error');
      processBtn.disabled = false;
      progress.classList.remove('show');
    }
  });

  /**
   * Auto-fill toggle
   */
  autoFillToggle.addEventListener('change', async () => {
    const enabled = autoFillToggle.checked;
    toggleSlider.style.backgroundColor = enabled ? '#667eea' : '#ccc';
    
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        throw new Error('Không tìm thấy tab');
      }

      const response = await sendMessageWithRetry(tab.id, {
        action: 'toggleAutoFill',
        enabled: enabled
      });

      if (response && response.success) {
        showStatus(response.message, 'success');
        updateStatus();
        
        // ✅ Lưu state sau khi toggle
        await saveUIState();
      } else {
        showStatus('Lỗi: ' + (response?.error || 'Unknown error'), 'error');
        autoFillToggle.checked = !enabled;
        toggleSlider.style.backgroundColor = enabled ? '#ccc' : '#667eea';
      }
    } catch (error) {
      console.error('Error toggling auto-fill:', error);
      showStatus('Lỗi: ' + error.message, 'error');
      autoFillToggle.checked = !enabled;
      toggleSlider.style.backgroundColor = enabled ? '#ccc' : '#667eea';
    }
  });

  /**
   * Manual fill button
   */
  manualFillBtn.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        throw new Error('Không tìm thấy tab');
      }

      manualFillBtn.disabled = true;
      showStatus('Đang điền dữ liệu...', 'info');
      
      const response = await sendMessageWithRetry(tab.id, {
        action: 'manualFill'
      });

      if (response && response.success) {
        showStatus(`✅ Đã điền ${response.filledCount} fields`, 'success');
        updateStatus();
      } else {
        showStatus('Lỗi: ' + (response?.error || 'Unknown error'), 'error');
      }
    } catch (error) {
      console.error('Error manual fill:', error);
      showStatus('Lỗi: ' + error.message, 'error');
    } finally {
      manualFillBtn.disabled = false;
    }
  });

  /**
   * Reset button
   */
  resetBtn.addEventListener('click', async () => {
    if (!confirm('Bạn có chắc muốn reset? Tất cả progress sẽ bị mất.')) {
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        throw new Error('Không tìm thấy tab');
      }

      resetBtn.disabled = true;
      showStatus('Đang reset...', 'info');
      
      const response = await sendMessageWithRetry(tab.id, {
        action: 'reset'
      });

      if (response && response.success) {
        showStatus('✅ Đã reset', 'success');
        
        // ✅ Clear UI state khi reset
        resetState(true); // clearData = true
        await clearUIState();
        
        updateStatus();
      } else {
        showStatus('Lỗi: ' + (response?.error || 'Unknown error'), 'error');
      }
    } catch (error) {
      console.error('Error resetting:', error);
      showStatus('Lỗi: ' + error.message, 'error');
    } finally {
      resetBtn.disabled = false;
    }
  });

  /**
   * Inject content script manually if needed
   */
  async function injectContentScript(tabId) {
    try {
      console.log('[Popup] Injecting content script into tab:', tabId);
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          action: 'injectContentScript',
          tabId: tabId
        }, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });

      if (response && response.success) {
        // Wait longer for content script to initialize (modules need to load)
        console.log('[Popup] Content script injected, waiting for initialization...');
        await new Promise(resolve => setTimeout(resolve, 2000));
        return true;
      } else {
        console.error('[Popup] Injection failed:', response);
        return false;
      }
    } catch (error) {
      console.error('[Popup] Error injecting content script:', error);
      return false;
    }
  }

  /**
   * Check if content script is ready
   */
  async function isContentScriptReady(tabId) {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, { action: 'ping' }, (response) => {
        if (chrome.runtime.lastError) {
          console.log('[Popup] Content script not ready:', chrome.runtime.lastError.message);
          resolve(false);
        } else {
          const ready = response && response.ready === true;
          console.log('[Popup] Content script ready:', ready);
          resolve(ready);
        }
      });
    });
  }

  /**
   * Send message to content script with retry
   */
  async function sendMessageWithRetry(tabId, message, maxRetries = 5) {
    let lastError = null;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        console.log(`[Popup] Attempt ${i + 1}/${maxRetries}: Checking content script...`);
        
        // Check if content script is ready first
        let ready = await isContentScriptReady(tabId);
        
        // If not ready, try to inject (always try on first attempt, or if previous attempt failed)
        if (!ready) {
          console.log('[Popup] Content script not ready, attempting to inject...');
          const injected = await injectContentScript(tabId);
          if (injected) {
            // Check again after injection (wait a bit more if needed)
            ready = await isContentScriptReady(tabId);
            if (!ready) {
              console.log('[Popup] Still not ready after injection, waiting...');
              await new Promise(resolve => setTimeout(resolve, 1000));
              ready = await isContentScriptReady(tabId);
            }
          }
        }
        
        if (!ready) {
          if (i < maxRetries - 1) {
            // Wait longer before retry (increasing wait time)
            const waitTime = 1000 * (i + 1);
            console.log(`[Popup] Content script not ready, waiting ${waitTime}ms before retry...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
            continue;
          } else {
            throw new Error('Content script không sẵn sàng. Vui lòng reload trang Google Ads (F5 hoặc Ctrl+R). Đảm bảo đang ở trang Google Ads.');
          }
        }

        // Send message
        console.log('[Popup] Content script ready, sending message...');
        return await new Promise((resolve, reject) => {
          chrome.tabs.sendMessage(tabId, message, (response) => {
            if (chrome.runtime.lastError) {
              lastError = chrome.runtime.lastError.message;
              console.error('[Popup] Error sending message:', lastError);
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              console.log('[Popup] Message sent successfully');
              resolve(response);
            }
          });
        });
        
      } catch (error) {
        lastError = error.message || error;
        console.error(`[Popup] Attempt ${i + 1} failed:`, lastError);
        
        // If this is the last retry, throw error
        if (i === maxRetries - 1) {
          throw new Error(lastError || 'Không thể kết nối với content script');
        }
        
        // Wait before next retry (increasing wait time)
        const waitTime = 1000 * (i + 2);
        console.log(`[Popup] Waiting ${waitTime}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    throw new Error(lastError || 'Failed to send message after retries');
  }

  /**
   * Update status display
   * Tự động inject content script nếu chưa sẵn sàng
   */
  async function updateStatus() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        return;
      }
      
      // Kiểm tra và inject content script nếu cần
      const ready = await isContentScriptReady(tab.id);
      if (!ready) {
        console.log('[Popup] Content script not ready on popup open, injecting...');
        await injectContentScript(tab.id);
      }

      // Check if it's Google Ads page
      if (!tab.url || (!tab.url.includes('ads.google.com') && !tab.url.includes('google.com/ads'))) {
        // Hide status if not on Google Ads
        autofillControls.style.display = 'none';
        return;
      }

      try {
        const response = await sendMessageWithRetry(tab.id, {
          action: 'getStatus'
        });

        if (response && response.success) {
          const status = response.status;
          
          // ✅ Update UI với data từ content script
          const totalRecords = status.totalRecords || 0;
          const recordsUsed = status.recordsUsed || 0;
          const currentRecordIndex = status.currentRecordIndex || 0;
          
          statusRecords.textContent = `${totalRecords}`;
          statusUsed.textContent = `${recordsUsed}`;
          statusCurrent.textContent = `${currentRecordIndex + 1}`;
          
          // ✅ Log để debug
          console.log(`[Popup] Status updated: Records=${totalRecords}, Used=${recordsUsed}, Current=${currentRecordIndex + 1}`);
          
          // Update toggle
          autoFillToggle.checked = status.autoFillEnabled || false;
          toggleSlider.style.backgroundColor = status.autoFillEnabled ? '#667eea' : '#ccc';
        }
      } catch (error) {
        // Content script not ready - this is OK, just don't show status
        console.log('Content script not ready yet:', error.message);
        autofillControls.style.display = 'none';
      }
    } catch (error) {
      console.error('Error updating status:', error);
    }
  }

  /**
   * Reset state (chỉ reset UI, không clear data đã load nếu clearData = false)
   */
  function resetState(clearData = false) {
    if (clearData) {
      // Chỉ clear data khi thực sự cần (ví dụ: user click reset button)
      selectedFile = null;
      fileData = null;
      sheetUrl = null;
      sheetUrlInput.value = '';
    }
    
    // Reset UI elements
    processBtn.disabled = true;
    fileInfo.classList.remove('show');
    sheetInfo.classList.remove('show');
    status.classList.remove('show');
    progress.classList.remove('show');
    
    // Không ẩn autofillControls nếu đã có data loaded (sẽ được update bởi updateStatus())
    // autofillControls.style.display = 'none'; // REMOVED - let updateStatus() handle it
  }

  /**
   * Show status message
   */
  function showStatus(message, type) {
    status.textContent = message;
    status.className = `status show ${type}`;
    
    // Auto hide after 5 seconds for success/info
    if (type === 'success' || type === 'info') {
      setTimeout(() => {
        status.classList.remove('show');
      }, 5000);
    }
  }

  /**
   * Update progress
   */
  function updateProgress(percent, text) {
    progressFill.style.width = percent + '%';
    progressText.textContent = text || `${percent}%`;
  }

  /**
   * Initialize popup - Load UI state và update status
   */
  async function initializePopup() {
    // Load saved UI state trước
    const hasState = await loadUIState();
    
    if (hasState) {
      console.log('[Popup] UI state restored from storage');
    }
    
    // Sau đó update status từ content script
    setTimeout(() => {
      updateStatus();
    }, 500);
  }

  // ✅ Listen for messages từ content script để update UI real-time
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'recordCompleted') {
      console.log('[Popup] Received recordCompleted:', message);
      // Update UI ngay lập tức
      updateStatus();
      // Có thể show notification
      showStatus(`✅ Hoàn thành record ${message.recordIndex + 1}: "${message.recordName}"`, 'success');
    } else if (message.action === 'recordChanged') {
      console.log('[Popup] Received recordChanged:', message);
      // Update UI ngay lập tức
      updateStatus();
      // Có thể show notification
      showStatus(`🔄 Chuyển sang record ${message.recordIndex + 1}: "${message.recordName}"`, 'info');
    } else if (message.action === 'allRecordsCompleted') {
      console.log('[Popup] Received allRecordsCompleted:', message);
      // Update UI ngay lập tức
      updateStatus();
      // Show notification
      showStatus(`🎉 Hoàn thành tất cả ${message.totalRecords} records!`, 'success');
    }
    
    // Không cần sendResponse cho các messages này
    return false;
  });

  // ✅ Polling: Update status định kỳ để đảm bảo đồng bộ (mỗi 2 giây)
  setInterval(() => {
    // Chỉ update nếu popup đang mở (autofillControls visible)
    if (autofillControls && autofillControls.style.display !== 'none') {
      updateStatus();
    }
  }, 2000); // Update mỗi 2 giây

  // Initial status check - thay thế bằng initializePopup
  initializePopup();
});
