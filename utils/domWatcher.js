/**
 * DOM Watcher Module
 * Theo dõi thay đổi DOM bằng MutationObserver và scan elements
 */

class DOMWatcher {
  constructor() {
    this.observer = null;
    this.isObserving = false;
    this.callbacks = {
      onElementAdded: [],
      onElementChanged: [],
      onFormReady: []
    };
    this.scannedElements = new Set();
    this.knownSelectors = new Set();
    this.mutationDebounceTimer = null;
    this.mutationDebounceDelay = 1500; // 1.5 seconds - tăng debounce để tránh trigger quá nhiều
    this.isFilling = false; // Flag để biết đang fill không
    
    // ✅ GIẢI PHÁP TỐT HƠN: Global map để cache Sitelink section indices
    // Key: section element (HTMLElement), Value: index (1-6)
    // Map này được build một lần khi page load hoặc khi có DOM changes
    this.sitelinkSectionsMap = new WeakMap();
    this.sitelinkSectionsMapBuilt = false; // Flag để biết map đã được build chưa
  }

  /**
   * Scan toàn bộ DOM để tìm tất cả form elements
   * Return: Array of element info objects
   */
  scanAllElements() {
    const elements = [];
    const selectors = [
      'input[type="text"]',
      'input[type="number"]',
      'input[type="email"]',
      'input[type="url"]',
      'input[type="tel"]',
      'input[type="search"]',
      'input[type="password"]',
      'input[type="checkbox"]',
      // KHÔNG scan radio buttons - không fill radio buttons
      // 'input[type="radio"]',
      'textarea',
      'select'
    ];

    // Get all matching elements
    let allElements = Array.from(document.querySelectorAll(selectors.join(',')));

    // QUAN TRỌNG: Thêm các input với type="money64" bên trong material-input
    // Bao gồm: "Giới hạn giá thầu CPC tối đa" (max-bid-input) và "Ngân sách trung bình hằng ngày" (Budget)
    const materialInputs = document.querySelectorAll('material-input');
    console.log(`[DOMWatcher] 🔍 Found ${materialInputs.length} material-input components`);
    materialInputs.forEach((materialInput, idx) => {
      // Tìm input bên trong với type="money64" hoặc generic input
      const innerInputs = materialInput.querySelectorAll('input');
      innerInputs.forEach(innerInput => {
        // Thêm input với type="money64" hoặc bất kỳ input nào trong material-input
        if (!allElements.includes(innerInput)) {
          allElements.push(innerInput);
          const debugId = materialInput.getAttribute('debugid') || '(none)';
          const ariaLabel = innerInput.getAttribute('aria-label') || 
                           innerInput.getAttribute('aria-labelledby') || '(none)';
          const inputType = innerInput.type || '(none)';
          console.log(`[DOMWatcher] 📌 Added material-input inner input #${idx}: type="${inputType}", debugid="${debugId}", aria-label="${ariaLabel.toString().substring(0, 80)}"`);
        }
      });
    });

    allElements.forEach((element, index) => {
      // Skip disabled elements (nhưng không skip hidden vì có thể là dynamic elements)
      if (element.disabled) {
        return;
      }
      
      // QUAN TRỌNG: Skip radio buttons - không fill radio buttons
      // Radio buttons không phải là form input cần fill dữ liệu
      if (element.type === 'radio' || element.tagName.toLowerCase() === 'input' && element.getAttribute('type') === 'radio') {
        return; // Skip radio buttons hoàn toàn
      }

      // Tạo unique identifier cho element
      const elementId = this.getElementId(element);
      
      // Check if element already exists and is still in DOM
      const alreadyScanned = this.scannedElements.has(elementId);
      if (alreadyScanned) {
        // Element đã scan rồi, nhưng vẫn cần check xem nó còn trong DOM không
        // Nếu không, có thể element đã bị replace, nên cần scan lại
        try {
          if (element.isConnected === false) {
            // Element không còn trong DOM, remove khỏi scanned và scan lại
            this.scannedElements.delete(elementId);
          } else {
            // Element vẫn tồn tại và đã scan, skip
            return;
          }
        } catch (e) {
          // Element might have been removed, scan anyway
          this.scannedElements.delete(elementId);
        }
      }

      // Add to scanned elements
      this.scannedElements.add(elementId);

      const elementInfo = {
        element: element,
        index: index,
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
        visible: this.isElementVisible(element),
        context: this.getElementContext(element)
      };

      // Thêm label text
      elementInfo.labelText = this.getLabelText(element);

      elements.push(elementInfo);
    });

    // Log chi tiết tất cả inputs tìm được
    if (elements.length > 0) {
      console.log(`\n📋 [DOMWatcher] ========================================`);
      console.log(`📋 [DOMWatcher] Tìm thấy ${elements.length} inputs trên page:`);
      console.log(`📋 [DOMWatcher] ========================================`);
      
      elements.forEach((el, index) => {
        console.log(`\n  ${index + 1}. ${el.tagName.toUpperCase()}${el.type ? `[type=${el.type}]` : ''}`);
        if (el.ariaLabel) console.log(`     📝 aria-label: "${el.ariaLabel}"`);
        if (el.labelText) console.log(`     🏷️  label text: "${el.labelText}"`);
        if (el.name) console.log(`     📛 name: "${el.name}"`);
        if (el.placeholder) console.log(`     💭 placeholder: "${el.placeholder}"`);
        if (el.id) console.log(`     🆔 id: "${el.id}"`);
        if (el.value) console.log(`     💾 current value: "${el.value}"`);
        console.log(`     🔗 Element ID: ${el.id}`);
      });
      
      console.log(`\n📋 [DOMWatcher] ========================================\n`);
    } else {
      // Nếu không tìm thấy elements, log thêm info để debug
      const totalInputs = document.querySelectorAll('input, textarea, select').length;
      console.log(`\n⚠️ [DOMWatcher] Không tìm thấy elements nào!`);
      console.log(`⚠️ [DOMWatcher] Total inputs trên page: ${totalInputs}`);
      
      // Log tất cả inputs để debug
      if (totalInputs > 0) {
        console.log(`\n🔍 [DOMWatcher] Tất cả inputs trên page:`);
        const allInputs = document.querySelectorAll('input, textarea, select');
        allInputs.forEach((inp, i) => {
          console.log(`  ${i + 1}. ${inp.tagName}${inp.type ? `[${inp.type}]` : ''}`);
          console.log(`     Disabled: ${inp.disabled}, Hidden: ${inp.hidden}`);
          console.log(`     aria-label: ${inp.getAttribute('aria-label') || '(none)'}`);
          console.log(`     name: ${inp.name || '(none)'}`);
          console.log(`     id: ${inp.id || '(none)'}`);
          const style = window.getComputedStyle(inp);
          console.log(`     display: ${style.display}, visibility: ${style.visibility}`);
        });
      }
      console.log(`\n`);
    }
    return elements;
  }

  /**
   * Tạo unique ID cho element
   * Cải thiện: thêm index cho elements có cùng aria-label/class để tránh duplicate
   */
  getElementId(element) {
    const parts = [];

    if (element.id) {
      parts.push(`id:${element.id}`);
      // Nếu có id thì dùng luôn, không cần index
      return parts.join('|');
    }

    // Tạo base identifier từ tagName và attributes
    const tagName = element.tagName.toLowerCase();
    const ariaLabel = element.getAttribute('aria-label');
    const name = element.name;
    const className = element.className && typeof element.className === 'string' ? 
                      element.className.split(' ')[0] : null;

    // ✅ Check nếu ariaLabel chứa ký tự đặc biệt (HTML/script tags) → skip để tránh lỗi
    const hasSpecialChars = ariaLabel && (
      ariaLabel.includes('<') || 
      ariaLabel.includes('>') || 
      ariaLabel.includes('\n') || 
      ariaLabel.includes('\r') ||
      ariaLabel.includes('"') ||
      ariaLabel.length > 200 // Quá dài cũng skip
    );
    const safeAriaLabel = hasSpecialChars ? null : ariaLabel;
    
    // Build base identifier
    if (safeAriaLabel) {
      parts.push(`aria-label:${safeAriaLabel}`);
    }
    
    if (name) {
      parts.push(`name:${name}`);
    }
    
    if (className) {
      parts.push(`class:${className}`);
    } else {
      parts.push(`tag:${tagName}`);
    }

    // Tạo unique identifier với index nếu có nhiều elements cùng loại
    // Tìm tất cả elements cùng loại trong DOM
    const baseId = parts.join('|');
    
    // ✅ safeAriaLabel đã được tính ở trên, không cần tính lại
    // Tìm index của element này trong danh sách elements cùng loại
    let index = 0;
    let similarElements = [];
    
    try {
      // ✅ Tạo selector an toàn (không dùng ariaLabel nếu có ký tự đặc biệt)
      let selector = tagName;
      if (safeAriaLabel) {
        selector += `[aria-label="${safeAriaLabel}"]`;
      }
      if (name) {
        selector += `[name="${name}"]`;
      }
      if (className) {
        selector += `.${className.split(' ')[0]}`;
      }
      
      similarElements = Array.from(document.querySelectorAll(selector));
    } catch (error) {
      // Nếu selector không hợp lệ, dùng cách đơn giản hơn
      console.warn(`[DOMWatcher] ⚠️ Invalid selector for element, using fallback: ${error.message}`);
      similarElements = Array.from(document.querySelectorAll(tagName)).filter(el => {
        // So sánh manual
        if (safeAriaLabel && el.getAttribute('aria-label') !== safeAriaLabel) return false;
        if (name && el.name !== name) return false;
        if (className && el.className && !el.className.includes(className.split(' ')[0])) return false;
        return true;
      });
    }
    
    // Tìm index của element này
    for (let i = 0; i < similarElements.length; i++) {
      if (similarElements[i] === element) {
        index = i;
        break;
      }
    }
    
    // Thêm index nếu có nhiều hơn 1 element cùng loại
    if (similarElements.length > 1) {
      parts.push(`index:${index}`);
    }

    // Fallback: use position in DOM nếu không có gì
    if (parts.length === 0) {
      const path = this.getDOMPath(element);
      parts.push(`path:${path}`);
    }

    const finalId = parts.join('|');
    return finalId;
  }

  /**
   * Lấy DOM path của element
   */
  getDOMPath(element) {
    const path = [];
    let current = element;

    while (current && current !== document.body && current !== document) {
      let selector = current.tagName.toLowerCase();

      if (current.id) {
        selector += `#${current.id}`;
        path.unshift(selector);
        break;
      } else {
        let sibling = current;
        let nth = 1;
        while (sibling.previousElementSibling) {
          sibling = sibling.previousElementSibling;
          if (sibling.tagName === current.tagName) {
            nth++;
          }
        }
        selector += `:nth-of-type(${nth})`;
        path.unshift(selector);
      }

      current = current.parentElement;
    }

    return path.join(' > ');
  }

  /**
   * Kiểm tra element có visible không
   */
  isElementVisible(element) {
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && 
           style.visibility !== 'hidden' && 
           style.opacity !== '0' &&
           element.offsetParent !== null;
  }

  /**
   * Lấy label text cho element
   */
  getLabelText(element) {
    // Method 1: Tìm label qua for attribute
    if (element.id) {
      const label = document.querySelector(`label[for="${element.id}"]`);
      if (label) {
        return label.textContent?.trim();
      }
    }

    // Method 2: Tìm qua aria-labelledby
    const ariaLabelledBy = element.getAttribute('aria-labelledby');
    if (ariaLabelledBy) {
      // aria-labelledby có thể có nhiều IDs, lấy ID đầu tiên
      const firstId = ariaLabelledBy.split(/\s+/)[0];
      const label = document.getElementById(firstId);
      if (label) {
        // Lấy text từ heading element (bỏ qua help icon text)
        let labelText = label.textContent?.trim() || '';
        // Nếu có nhiều dòng, lấy dòng đầu tiên (trước help icon)
        if (labelText.includes('\n')) {
          labelText = labelText.split('\n')[0].trim();
        }
        return labelText;
      }
    }
    
    // SPECIAL: Nếu element nằm trong material-input, tìm heading trong section parent
    if (element.closest) {
      const materialInput = element.closest('material-input');
      if (materialInput) {
        const section = materialInput.closest('section');
        if (section) {
          // Tìm heading trong section (thường là label cho "Giới hạn giá thầu CPC tối đa")
          const heading = section.querySelector('span[role="heading"], h1, h2, h3, h4, h5, h6');
          if (heading) {
            let headingText = heading.textContent?.trim() || '';
            // Bỏ qua help icon text
            if (headingText.includes('\n')) {
              headingText = headingText.split('\n')[0].trim();
            }
            return headingText;
          }
        }
      }
    }

    // Method 3: Tìm parent label
    let parent = element.parentElement;
    let attempts = 0;
    while (parent && attempts < 5) {
      if (parent.tagName === 'LABEL') {
        return parent.textContent?.trim();
      }
      parent = parent.parentElement;
      attempts++;
    }

    // ✅ Method 4: Tìm label từ parent sections/headings (quan trọng cho SN Types fields)
    // Vì SN Types inputs thường chỉ có placeholder, cần tìm label từ section heading
    if (element.closest) {
      const section = element.closest('section');
      if (section) {
        // Tìm tất cả headings trong section và nearby elements
        const headings = section.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, [aria-label]');
        for (const heading of headings) {
          const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
          if (headingText) {
            const normalizedHeading = headingText.toLowerCase();
            // Check xem có phải là SN Types section không (có "Types", "Giá trị", "đoạn thông tin có cấu trúc")
            if (normalizedHeading.includes('types') || 
                normalizedHeading.includes('giá trị') || 
                normalizedHeading.includes('gia tri') ||
                normalizedHeading.includes('đoạn thông tin có cấu trúc') ||
                normalizedHeading.includes('doan thong tin co cau truc') ||
                normalizedHeading.includes('structured snippet') ||
                normalizedHeading.includes('tạo đoạn thông tin có cấu trúc') ||
                normalizedHeading.includes('tao doan thong tin co cau truc')) {
              return headingText; // Trả về heading text để matcher có thể match
            }
          }
        }
        
        // ✅ Fallback: Tìm label từ parent container (có thể là div, form, etc.)
        let container = section.parentElement;
        let containerDepth = 0;
        while (container && container !== document.body && containerDepth < 3) {
          const containerHeadings = container.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, [aria-label]');
          for (const heading of containerHeadings) {
            const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
            if (headingText) {
              const normalizedHeading = headingText.toLowerCase();
              if (normalizedHeading.includes('types') || 
                  normalizedHeading.includes('giá trị') || 
                  normalizedHeading.includes('gia tri') ||
                  normalizedHeading.includes('đoạn thông tin có cấu trúc') ||
                  normalizedHeading.includes('doan thong tin co cau truc')) {
                return headingText;
              }
            }
          }
          container = container.parentElement;
          containerDepth++;
        }
      }
    }

    return null;
  }

  /**
   * Lấy context của element (section/card chứa nó)
   */
  getElementContext(element) {
    let current = element;
    const contexts = [];

    for (let i = 0; i < 5 && current && current !== document.body; i++) {
      // Check for common Google Ads section indicators
      const ariaLabel = current.getAttribute('aria-label');
      const role = current.getAttribute('role');
      const className = current.className || '';

      if (ariaLabel) {
        contexts.push(ariaLabel);
      }

      if (role && ['region', 'group', 'dialog'].includes(role)) {
        contexts.push(role);
      }

      if (className && typeof className === 'string') {
        const sectionMatch = className.match(/(section|card|panel|group)/i);
        if (sectionMatch) {
          contexts.push(sectionMatch[0]);
        }
      }

      current = current.parentElement;
    }

    return contexts.join(' > ');
  }

  /**
   * ✅ GIẢI PHÁP TỐT HƠN: Build global map của tất cả Sitelink sections trên page
   * Method này scan tất cả sections, tìm label "Đường liên kết trang web X" và tạo map
   * Chỉ cần gọi một lần khi page load hoặc khi có DOM changes quan trọng
   */
  buildSitelinkSectionsMap() {
    console.log(`[DOMWatcher] 🔧 Building Sitelink sections map...`);
    
    // Clear existing map
    this.sitelinkSectionsMap = new WeakMap();
    
    // Tìm tất cả sections trên page
    const allSections = Array.from(document.querySelectorAll('section'));
    console.log(`[DOMWatcher] 📋 Found ${allSections.length} sections on page`);
    
    const sitelinkSections = [];
    
    // Scan từng section để tìm label "Đường liên kết trang web X"
    for (const section of allSections) {
      const sectionAriaLabel = section.getAttribute('aria-label') || '';
      const sectionText = section.textContent || '';
      const sectionCombinedText = (sectionAriaLabel + ' ' + sectionText).toLowerCase();
      
      // ✅ PRIORITY 1: Tìm "Đường liên kết trang web X" trong section text
      const linkWebMatch = sectionCombinedText.match(/đường\s+liên\s+kết\s+trang\s+web\s+(\d+)|duong\s+lien\s+ket\s+trang\s+web\s+(\d+)/i);
      if (linkWebMatch) {
        const index = parseInt(linkWebMatch[1] || linkWebMatch[2]);
        if (index >= 1 && index <= 6) {
          sitelinkSections.push({ section, index, label: linkWebMatch[0] });
          this.sitelinkSectionsMap.set(section, index);
          console.log(`[DOMWatcher] ✅ Found Sitelink section ${index}: "${linkWebMatch[0]}"`);
          continue;
        }
      }
      
      // ✅ PRIORITY 2: Tìm trong headings/labels trong section
      const headings = section.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, [aria-label], label');
      for (const heading of headings) {
        const headingText = heading.textContent || heading.getAttribute('aria-label') || '';
        const normalizedHeadingText = headingText.toLowerCase();
        const linkWebMatch = normalizedHeadingText.match(/đường\s+liên\s+kết\s+trang\s+web\s+(\d+)|duong\s+lien\s+ket\s+trang\s+web\s+(\d+)/i);
        if (linkWebMatch) {
          const index = parseInt(linkWebMatch[1] || linkWebMatch[2]);
          if (index >= 1 && index <= 6) {
            sitelinkSections.push({ section, index, label: linkWebMatch[0] });
            this.sitelinkSectionsMap.set(section, index);
            console.log(`[DOMWatcher] ✅ Found Sitelink section ${index} from heading: "${headingText.substring(0, 100)}"`);
            break; // Found in this section, move to next
          }
        }
      }
    }
    
    // ✅ QUAN TRỌNG: Sort sections theo DOM position để đảm bảo thứ tự đúng
    sitelinkSections.sort((a, b) => {
      try {
        const rectA = a.section.getBoundingClientRect();
        const rectB = b.section.getBoundingClientRect();
        const topDiff = rectA.top - rectB.top;
        if (Math.abs(topDiff) > 1) return topDiff;
        return rectA.left - rectB.left;
      } catch (e) {
        return 0;
      }
    });
    
    // ✅ Verify: Nếu có sections nhưng index không match với position, log warning
    sitelinkSections.forEach((item, idx) => {
      const expectedIndex = idx + 1;
      if (item.index !== expectedIndex) {
        console.log(`[DOMWatcher] ⚠️ Warning: Sitelink section at position ${idx + 1} has label index ${item.index} (expected ${expectedIndex})`);
      }
    });
    
    console.log(`[DOMWatcher] ✅ Built Sitelink sections map: ${sitelinkSections.length} sections found`);
    this.sitelinkSectionsMapBuilt = true;
    
    return sitelinkSections.length;
  }

  /**
   * ✅ GIẢI PHÁP ĐƠN GIẢN HƠN: Detect Sitelink section index từ map (đã build trước đó)
   * Nếu map chưa được build, tự động build trước
   * Return: số (1-6) nếu tìm thấy, null nếu không tìm thấy
   */
  getSitelinkSectionIndex(element) {
    if (!element || !element.closest) {
      console.log(`[DOMWatcher] 🔍 getSitelinkSectionIndex: element is null or has no closest method`);
      return null;
    }

    // ✅ Nếu map chưa được build, build ngay
    if (!this.sitelinkSectionsMapBuilt) {
      console.log(`[DOMWatcher] 🔧 Sitelink sections map not built yet, building now...`);
      this.buildSitelinkSectionsMap();
    }

    // ✅ ĐƠN GIẢN: Tìm section chứa element và lookup từ map
    const sectionElement = element.closest('section');
    if (sectionElement && this.sitelinkSectionsMap.has(sectionElement)) {
      const index = this.sitelinkSectionsMap.get(sectionElement);
      console.log(`[DOMWatcher] ✅ Found Sitelink section index ${index} from map for section`);
      return index;
    }

    // ✅ FALLBACK: Nếu không tìm thấy trong map, thử tìm parent sections
    if (sectionElement) {
      let parent = sectionElement.parentElement;
      let depth = 0;
      while (parent && parent !== document.body && depth < 5) {
        const parentSection = parent.closest('section');
        if (parentSection && this.sitelinkSectionsMap.has(parentSection)) {
          const index = this.sitelinkSectionsMap.get(parentSection);
          console.log(`[DOMWatcher] ✅ Found Sitelink section index ${index} from parent section at depth ${depth}`);
          return index;
        }
        parent = parent.parentElement;
        depth++;
      }
    }
    
    // ✅ FALLBACK: Nếu vẫn không tìm thấy, rebuild map (có thể DOM đã thay đổi)
    console.log(`[DOMWatcher] ⚠️ Section not found in map, rebuilding map...`);
    this.buildSitelinkSectionsMap();
    
    // Thử lại sau khi rebuild
    if (sectionElement && this.sitelinkSectionsMap.has(sectionElement)) {
      const index = this.sitelinkSectionsMap.get(sectionElement);
      console.log(`[DOMWatcher] ✅ Found Sitelink section index ${index} from rebuilt map`);
      return index;
    }

    // ✅ Nếu vẫn không tìm thấy sau khi rebuild → return null
    const elementAriaLabel = element.getAttribute('aria-label') || '';
    console.log(`[DOMWatcher] ❌ Could not detect Sitelink section index for element with aria-label: "${elementAriaLabel.substring(0, 100)}"`);
    console.log(`[DOMWatcher] ❌ Section element found: ${!!sectionElement}, but not in map`);
    return null;
  }

  /**
   * Khởi động MutationObserver
   */
  startObserving() {
    if (this.isObserving) {
      return;
    }

    const config = {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'aria-hidden', 'hidden']
    };

    this.observer = new MutationObserver((mutations) => {
      this.handleMutations(mutations);
    });

    this.observer.observe(document.body, config);
    this.isObserving = true;

    console.log('[DOMWatcher] Started observing DOM changes');
  }

  /**
   * Dừng MutationObserver
   */
  stopObserving() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
      this.isObserving = false;
      console.log('[DOMWatcher] Stopped observing DOM changes');
    }
  }

  /**
   * Xử lý mutations
   * Cải thiện: ignore mutations khi đang fill, debounce tốt hơn
   */
  handleMutations(mutations) {
    // Ignore nếu đang fill để tránh re-trigger
    if (this.isFilling) {
      return;
    }

    // Debounce mutations để tránh trigger quá nhiều
    if (this.mutationDebounceTimer) {
      clearTimeout(this.mutationDebounceTimer);
    }

    this.mutationDebounceTimer = setTimeout(() => {
      this.processMutations(mutations);
    }, this.mutationDebounceDelay || 1000); // 1s debounce
  }

  /**
   * Xử lý mutations thực sự
   */
  processMutations(mutations) {
    const newElements = [];
    const changedElements = [];

    mutations.forEach((mutation) => {
      // Handle added nodes
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            // Check if it's a form element
            const formElements = node.querySelectorAll ? 
              node.querySelectorAll('input, textarea, select') : [];
            
            if (formElements.length > 0) {
              formElements.forEach(el => {
                const elementId = this.getElementId(el);
                if (!this.scannedElements.has(elementId)) {
                  newElements.push(el);
                }
              });
            }

            // Check if node itself is a form element
            if (node.tagName && ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName)) {
              const elementId = this.getElementId(node);
              if (!this.scannedElements.has(elementId)) {
                newElements.push(node);
              }
            }
          }
        });

        // Handle removed nodes - clear from scanned
        mutation.removedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.querySelectorAll) {
              node.querySelectorAll('input, textarea, select').forEach(el => {
                const elementId = this.getElementId(el);
                this.scannedElements.delete(elementId);
              });
            }
          }
        });
      }

      // Handle attribute changes
      if (mutation.type === 'attributes') {
        const target = mutation.target;
        if (target.tagName && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
          // Element visibility might have changed
          if (this.isElementVisible(target)) {
            changedElements.push(target);
          }
        }
      }
    });

    // Trigger callbacks
    if (newElements.length > 0) {
      this.triggerCallback('onElementAdded', newElements);
    }

    if (changedElements.length > 0) {
      this.triggerCallback('onElementChanged', changedElements);
    }
  }

  /**
   * Set filling flag
   */
  setFilling(filling) {
    this.isFilling = filling;
  }

  /**
   * Đăng ký callback
   */
  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event].push(callback);
    }
  }

  /**
   * Hủy đăng ký callback
   */
  off(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event] = this.callbacks[event].filter(cb => cb !== callback);
    }
  }

  /**
   * Trigger callback
   */
  triggerCallback(event, data) {
    if (this.callbacks[event]) {
      this.callbacks[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[DOMWatcher] Error in callback for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Reset scanned elements (khi cần scan lại từ đầu)
   */
  reset() {
    this.scannedElements.clear();
    this.knownSelectors.clear();
  }

  /**
   * Chờ element xuất hiện
   */
  async waitForElement(selector, timeout = 5000) {
    const startTime = Date.now();

    // Check immediately
    let element = document.querySelector(selector);
    if (element) return element;

    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        element = document.querySelector(selector);
        if (element) {
          clearInterval(checkInterval);
          resolve(element);
        } else if (Date.now() - startTime > timeout) {
          clearInterval(checkInterval);
          resolve(null);
        }
      }, 200);
    });
  }
}

// Export cho ES6 modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DOMWatcher;
} else {
  window.DOMWatcher = DOMWatcher;
}

