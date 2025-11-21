/**
 * Matcher Module
 * Xử lý matching dữ liệu với DOM elements sử dụng fuzzy search
 */

class Matcher {
  constructor() {
    // Từ khóa mapping cho các field types
    // Keys phải match với phần đầu của field name (campaign_name → campaign)
    this.fieldKeywords = {
      'campaign': ['campaign', 'chiến dịch', 'chien dich', 'ten chien dich', 'tên chiến dịch'],
      'business_name': ['business name', 'tên doanh nghiệp', 'ten doanh nghiep', 'business', 'doanh nghiệp', 'doanh nghiep', 'tên công ty', 'ten cong ty'],
      'budget': ['budget', 'ngân sách', 'ngan sach', 'spending', 'chi phí', 'ngân sách trung bình hằng ngày', 'ngan sach trung binh hang ngay', 'đặt ngân sách trung bình hằng ngày', 'dat ngan sach trung binh hang ngay', 'ngân sách trung bình', 'ngan sach trung binh', 'ngân sách hằng ngày', 'ngan sach hang ngay'],
      'daily_budget': ['daily budget', 'ngân sách hằng ngày', 'ngan sach hang ngay', 'ngân sách trung bình hằng ngày', 'ngan sach trung binh hang ngay', 'daily', 'hằng ngày', 'hang ngay', 'ngân sách hàng ngày', 'ngan sach hang ngay'],
      'ad_group': ['ad group', 'adgroup', 'nhóm quảng cáo', 'nhom quang cao', 'tên doanh nghiệp', 'ten doanh nghiep'],
      'headline': ['headline', 'tiêu đề', 'tieu de', 'title', 'head', 'dòng tiêu đề'],
      'description': ['description', 'mô tả', 'mo ta', 'desc', 'content', 'nội dung'],
      'final_url': ['final url', 'url cuối', 'url cuoi', 'destination', 'landing', 'trang web', 'website', 'trang web doanh nghiệp', 'trang web doanh nghiep', 'trang web doanh nghiệp của bạn', 'trang web doanh nghiep cua ban', 'url', 'website url', 'trang web của bạn', 'trang web cua ban'],
      'final_url_rsa': ['final url rsa', 'url cuối rsa', 'url cuoi rsa', 'rsa', 'final url (rsa)', 'url cuối cùng rsa', 'url cuoi cung rsa', 'trang web doanh nghiệp của bạn', 'trang web doanh nghiep cua ban', 'trang web của bạn', 'trang web cua ban'],
      'display_url': ['display url', 'url hiển thị', 'url hien thi', 'display', 'hiển thị url', 'hien thi url', 'url hiện thị', 'đường dẫn hiển thị', 'duong dan hien thi', 'đường dẫn', 'duong dan'],
      'path': ['path', 'đường dẫn', 'duong dan', 'path 1', 'path 2', 'display path', 'đường dẫn hiển thị', 'duong dan hien thi'],
      'keyword': ['keyword', 'từ khóa', 'tu khoa', 'kw', 'search term', 'nhập từ khóa', 'nhap tu khoa', 'nhập hoặc dán từ khoá', 'nhap hoac dan tu khoa', 'keyword group', 'nhóm từ khóa', 'nhom tu khoa'],
      'match_type': ['match type', 'loại khớp', 'loai khop', 'match'],
      'cpc_bid': ['cpc', 'bid', 'giá thầu', 'gia thau', 'cost per click'],
      'max_cpc': ['max cpc', 'giá thầu tối đa', 'gia thau toi da', 'max bid', 'giá thầu max', 'gia thau max', 'cpc tối đa', 'cpc toi da', 'giới hạn giá thầu cpc tối đa', 'gioi han gia thau cpc toi da'],
      'sitelink_title': ['sitelink title', 'văn bản liên kết trang web', 'van ban lien ket trang web', 'tiêu đề sitelink', 'tieu de sitelink', 'sitelink text', 'văn bản liên kết', 'van ban lien ket', 'liên kết trang web', 'lien ket trang web'],
      'sitelink_desc1': ['sitelink desc1', 'dòng mô tả 1', 'dong mo ta 1', 'mô tả 1 sitelink', 'mo ta 1 sitelink', 'sitelink description 1', 'dòng mô tả 1 (khuyến nghị)', 'dong mo ta 1 khuyen nghi'],
      'sitelink_desc2': ['sitelink desc2', 'dòng mô tả 2', 'dong mo ta 2', 'mô tả 2 sitelink', 'mo ta 2 sitelink', 'sitelink description 2', 'dòng mô tả 2 (khuyến nghị)', 'dong mo ta 2 khuyen nghi'],
      'sitelink_url': ['sitelink url', 'url sitelink', 'url cuối cùng sitelink', 'url cuoi cung sitelink', 'sitelink final url', 'url cuối cùng', 'url cuoi cung', 'url cuối', 'url cuoi'],
      'sn_types': ['sn types', 'loại sn', 'loai sn', 'sn type', 'types', 'structured snippet', 'đoạn thông tin có cấu trúc', 'doan thong tin co cau truc', 'giá trị', 'gia tri', 'values', 'tạo đoạn thông tin có cấu trúc', 'tao doan thong tin co cau truc'],
      'status': ['status', 'trạng thái', 'trang thai', 'state']
    };

    // Patterns cho các field có index (Headline 1-25, Description 1-11, Sitelink 1-6, Path 1-2, SN Types 1-3)
    this.indexedFields = {
      'headline': { pattern: /headline|tiêu đề/i, maxIndex: 25 }, // ✅ Tăng từ 15 lên 25
      'description': { pattern: /description|mô tả/i, maxIndex: 11 }, // ✅ Tăng từ 4 lên 11
      'path': { pattern: /path|đường dẫn|duong dan/i, maxIndex: 2 },
      'sitelink_title': { pattern: /sitelink.*title|văn bản liên kết trang web|van ban lien ket trang web|tiêu đề sitelink/i, maxIndex: 6 },
      'sitelink_desc1': { pattern: /sitelink.*desc1|dòng mô tả 1|dong mo ta 1|mô tả 1 sitelink/i, maxIndex: 6 },
      'sitelink_desc2': { pattern: /sitelink.*desc2|dòng mô tả 2|dong mo ta 2|mô tả 2 sitelink/i, maxIndex: 6 },
      'sitelink_url': { pattern: /sitelink.*url|url sitelink|url cuối cùng sitelink/i, maxIndex: 6 },
      'sn_types': { pattern: /sn.*type|loại sn|loai sn|structured snippet|đoạn thông tin có cấu trúc|giá trị|gia tri/i, maxIndex: 3 }
    };
  }

  /**
   * Tính độ tương đồng giữa 2 chuỗi (Levenshtein distance)
   * Return: 0-1 (1 = giống 100%)
   */
  similarity(str1, str2) {
    if (!str1 || !str2) return 0;
    
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();
    
    if (s1 === s2) return 1;
    
    // Simple substring match
    if (s1.includes(s2) || s2.includes(s1)) {
      return Math.min(s1.length, s2.length) / Math.max(s1.length, s2.length);
    }
    
    // Levenshtein distance
    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;
    
    if (longer.length === 0) return 1;
    
    const distance = this.levenshteinDistance(longer, shorter);
    return 1 - (distance / longer.length);
  }

  /**
   * Tính Levenshtein distance
   */
  levenshteinDistance(str1, str2) {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }

  /**
   * Fuzzy match với threshold (mặc định 70%)
   */
  fuzzyMatch(text1, text2, threshold = 0.7) {
    return this.similarity(text1, text2) >= threshold;
  }

  /**
   * Lấy tất cả thông tin từ một DOM element
   */
  extractElementInfo(element) {
    const info = {
      element: element,
      tagName: element.tagName.toLowerCase(),
      type: element.type || null,
      name: element.name || null,
      id: element.id || null,
      ariaLabel: element.getAttribute('aria-label') || null,
      ariaLabelledBy: element.getAttribute('aria-labelledby') || null,
      placeholder: element.placeholder || null,
      role: element.getAttribute('role') || null,
      className: element.className || null,
      value: element.value || null,
      text: element.textContent?.trim() || null,
      labelText: null
    };

    // Tìm label text
    if (info.id) {
      const label = document.querySelector(`label[for="${info.id}"]`);
      if (label) {
        info.labelText = label.textContent?.trim();
      }
    }

    // Tìm label qua aria-labelledby
    if (info.ariaLabelledBy) {
      // aria-labelledby có thể có nhiều IDs, lấy ID đầu tiên
      const firstId = info.ariaLabelledBy.split(/\s+/)[0];
      const label = document.getElementById(firstId);
      if (label) {
        let labelText = label.textContent?.trim() || '';
        // Nếu có nhiều dòng, lấy dòng đầu tiên (trước help icon)
        if (labelText.includes('\n')) {
          labelText = labelText.split('\n')[0].trim();
        }
        info.labelText = labelText;
      }
    }
    
    // SPECIAL: Nếu element nằm trong material-input, tìm label qua aria-label trực tiếp
    // Hoặc tìm trong section parent nếu có
    if (!info.labelText && element.closest) {
      // Kiểm tra aria-label trực tiếp trên element (thường có cho material-input)
      const ariaLabel = element.getAttribute('aria-label');
      if (ariaLabel && ariaLabel.trim().length > 0) {
        // Lấy text từ aria-label (ví dụ: "Đặt ngân sách trung bình hằng ngày của bạn cho chiến dịch này")
        // Có thể cần extract phần quan trọng
        info.labelText = ariaLabel.trim();
      }
      
      // Nếu vẫn chưa có, tìm trong section parent
      if (!info.labelText) {
        const materialInput = element.closest('material-input');
        if (materialInput) {
          const section = materialInput.closest('section');
          if (section) {
            // Tìm heading trong section (thường là label)
            const heading = section.querySelector('span[role="heading"], h1, h2, h3, h4, h5, h6');
            if (heading) {
              let headingText = heading.textContent?.trim() || '';
              // Bỏ qua help icon text
              if (headingText.includes('\n')) {
                headingText = headingText.split('\n')[0].trim();
              }
              info.labelText = headingText;
            }
          }
        }
      }
    }

    // Tìm parent label
    if (!info.labelText) {
      let parent = element.parentElement;
      let attempts = 0;
      while (parent && attempts < 5) {
        if (parent.tagName === 'LABEL') {
          info.labelText = parent.textContent?.trim();
          break;
        }
        parent = parent.parentElement;
        attempts++;
      }
    }
    
    // ✅ QUAN TRỌNG: Tìm label từ parent sections/headings (quan trọng cho SN Types fields)
    // Vì SN Types inputs thường chỉ có placeholder (vd: "T-Shirts", "Mugs", "Bags") và label nằm ở heading của section
    if (!info.labelText && element.closest) {
      // ✅ Tìm tất cả headings gần input (trong section, parent containers, và previous siblings)
      const snTypesKeywords = ['types', 'giá trị', 'gia tri', 'đoạn thông tin có cấu trúc', 'doan thong tin co cau truc', 
                               'structured snippet', 'tạo đoạn thông tin có cấu trúc', 'tao doan thong tin co cau truc'];
      
      // Method 1: Tìm trong section chứa input
      const section = element.closest('section');
      if (section) {
        // Tìm tất cả headings trong section (bao gồm cả text nodes)
        const headings = section.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, div[role="heading"], [aria-label], .heading, [class*="heading"], [class*="title"]');
        
        // ✅ Tìm text nodes chứa keywords trong section
        const allTextInSection = section.textContent || '';
        const normalizedSectionText = allTextInSection.toLowerCase();
        for (const keyword of snTypesKeywords) {
          if (normalizedSectionText.includes(keyword)) {
            // Tìm element chứa keyword này
            const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT, null);
            let textNode;
            while (textNode = walker.nextNode()) {
              if (textNode.textContent && textNode.textContent.toLowerCase().includes(keyword)) {
                const parentElement = textNode.parentElement;
                if (parentElement) {
                  const headingText = parentElement.textContent?.trim() || textNode.textContent.trim();
                  if (headingText) {
                    info.labelText = headingText;
                    break;
                  }
                }
              }
            }
            if (info.labelText) break;
          }
        }
        
        // Nếu chưa tìm thấy, tìm trong headings
        if (!info.labelText) {
          for (const heading of headings) {
            const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
            if (headingText) {
              const normalizedHeading = headingText.toLowerCase();
              // Check xem có phải là SN Types section không
              for (const keyword of snTypesKeywords) {
                if (normalizedHeading.includes(keyword)) {
                  info.labelText = headingText;
                  break;
                }
              }
              if (info.labelText) break;
            }
          }
        }
      }
      
      // Method 2: Tìm trong parent containers (nếu không tìm thấy trong section)
      if (!info.labelText) {
        let container = element.parentElement;
        let containerDepth = 0;
        while (container && container !== document.body && containerDepth < 10) {
          // Tìm headings trong container này
          const headings = container.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, div[role="heading"], [aria-label]');
          for (const heading of headings) {
            const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
            if (headingText) {
              const normalizedHeading = headingText.toLowerCase();
              for (const keyword of snTypesKeywords) {
                if (normalizedHeading.includes(keyword)) {
                  info.labelText = headingText;
                  break;
                }
              }
              if (info.labelText) break;
            }
          }
          if (info.labelText) break;
          
          // Tìm previous siblings có thể chứa heading
          let sibling = container.previousElementSibling;
          let siblingDepth = 0;
          while (sibling && siblingDepth < 3) {
            const siblingHeadings = sibling.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, div[role="heading"], [aria-label]');
            for (const heading of siblingHeadings) {
              const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
              if (headingText) {
                const normalizedHeading = headingText.toLowerCase();
                for (const keyword of snTypesKeywords) {
                  if (normalizedHeading.includes(keyword)) {
                    info.labelText = headingText;
                    break;
                  }
                }
                if (info.labelText) break;
              }
            }
            if (info.labelText) break;
            sibling = sibling.previousElementSibling;
            siblingDepth++;
          }
          
          if (info.labelText) break;
          container = container.parentElement;
          containerDepth++;
        }
      }
    }

    return info;
  }

  /**
   * Normalize field name để match
   * Giữ Vietnamese characters để có thể match với tiếng Việt
   */
  normalizeFieldName(fieldName) {
    if (!fieldName) return '';
    
    return fieldName.toLowerCase()
      .replace(/[_\s-]+/g, ' ')
      .replace(/[^\w\s\u00C0-\u1EF9]/g, '') // Giữ Vietnamese characters (\u00C0-\u1EF9)
      .trim();
  }

  /**
   * Tìm keyword phù hợp với field name
   */
  findMatchingKeywords(fieldName) {
    const normalized = this.normalizeFieldName(fieldName);
    
    // Check all keywords for all field types
    for (const [key, keywords] of Object.entries(this.fieldKeywords)) {
      // Check if field name contains any keyword
      for (const keyword of keywords) {
        const normalizedKeyword = this.normalizeFieldName(keyword);
        if (normalized.includes(normalizedKeyword) || 
            normalizedKeyword.includes(normalized) ||
            this.fuzzyMatch(normalized, normalizedKeyword, 0.6)) {
          // console.log(`[Matcher] Found keyword match: "${fieldName}" contains keyword "${keyword}" (type: ${key})`);
          return { type: key, keywords: keywords };
        }
      }
      
      // Also check if key itself matches
      if (normalized.includes(key.replace('_', ' ')) || key.includes(normalized.replace(' ', '_'))) {
        return { type: key, keywords: keywords };
      }
    }
    
    return null;
  }

  /**
   * Xác định field type từ element (reverse matching)
   * Return: { fieldType: string, score: number, reason: string } hoặc null
   */
  identifyFieldFromElement(elementInfo) {
    const result = {
      fieldType: null,
      score: 0,
      reason: ''
    };

    // Lấy text từ element
    const ariaLabel = (elementInfo.ariaLabel || '').toLowerCase();
    const labelText = (elementInfo.labelText || '').toLowerCase();
    const placeholder = (elementInfo.placeholder || '').toLowerCase();
    const name = (elementInfo.name || '').toLowerCase();
    const id = (elementInfo.id || '').toLowerCase();

    // Combine tất cả text để search
    const combinedText = `${ariaLabel} ${labelText} ${placeholder} ${name} ${id}`.toLowerCase();
    
    // Normalize để so sánh (quan trọng cho Vietnamese characters) - làm một lần cho tất cả field types
    const normalizedAriaLabel = ariaLabel ? this.normalizeFieldName(ariaLabel) : '';
    const normalizedLabelText = labelText ? this.normalizeFieldName(labelText) : '';
    const normalizedCombinedText = this.normalizeFieldName(combinedText);
    
    // Debug logging
    console.log(`[Matcher] 🔍 Identifying element:`, {
      ariaLabel: elementInfo.ariaLabel || '(none)',
      labelText: elementInfo.labelText || '(none)',
      placeholder: elementInfo.placeholder || '(none)',
      combinedText: combinedText.substring(0, 100)
    });

    // ✅ QUAN TRỌNG: Check Daily Budget phrases TRƯỚC để tránh match nhầm với campaign
    // Daily Budget phrases có priority cao hơn campaign keywords
    const dailyBudgetPhrases = [
      'ngân sách hằng ngày',
      'ngan sach hang ngay',
      'daily budget',
      'ngân sách trung bình hằng ngày',
      'ngan sach trung binh hang ngay',
      'đặt ngân sách trung bình hằng ngày',
      'dat ngan sach trung binh hang ngay',
      'ngân sách hàng ngày',
      'ngan sach hang ngay'
    ];
    
    let dailyBudgetMatched = false;
    let dailyBudgetScore = 0;
    for (const phrase of dailyBudgetPhrases) {
      const normalizedPhrase = this.normalizeFieldName(phrase);
      if (normalizedAriaLabel && (normalizedAriaLabel.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedAriaLabel))) {
        dailyBudgetScore = 0.98;
        dailyBudgetMatched = true;
        break;
      }
      if (normalizedLabelText && (normalizedLabelText.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedLabelText))) {
        dailyBudgetScore = 0.98;
        dailyBudgetMatched = true;
        break;
      }
      if (normalizedCombinedText && (normalizedCombinedText.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedCombinedText))) {
        dailyBudgetScore = 0.95;
        dailyBudgetMatched = true;
        break;
      }
    }
    
    // Nếu match daily budget phrase → set result ngay
    if (dailyBudgetMatched) {
      result.fieldType = 'daily_budget';
      result.score = dailyBudgetScore;
      result.reason = 'daily_budget_phrase_match';
      console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
      return result;
    }

    // ✅ QUAN TRỌNG: Check budget phrases (ngân sách chung, không phải daily)
    const budgetPhrases = [
      'đặt ngân sách trung bình hằng ngày cho chiến dịch này',
      'dat ngan sach trung binh hang ngay cho chien dich nay',
      'đặt ngân sách trung bình hằng ngày của bạn cho chiến dịch này',
      'dat ngan sach trung binh hang ngay cua ban cho chien dich nay',
      'ngân sách trung bình hằng ngày',
      'ngan sach trung binh hang ngay',
      'đặt ngân sách trung bình hằng ngày',
      'dat ngan sach trung binh hang ngay'
    ];
    
    let budgetMatched = false;
    let budgetScore = 0;
    for (const phrase of budgetPhrases) {
      const normalizedPhrase = this.normalizeFieldName(phrase);
      if (normalizedAriaLabel && (normalizedAriaLabel.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedAriaLabel))) {
        budgetScore = 0.98;
        budgetMatched = true;
        break;
      }
      if (normalizedLabelText && (normalizedLabelText.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedLabelText))) {
        budgetScore = 0.98;
        budgetMatched = true;
        break;
      }
      if (normalizedCombinedText && (normalizedCombinedText.includes(normalizedPhrase) || normalizedPhrase.includes(normalizedCombinedText))) {
        budgetScore = 0.95;
        budgetMatched = true;
        break;
      }
    }
    
    // Nếu match budget phrase → set result ngay và skip campaign matching
    if (budgetMatched) {
      result.fieldType = 'budget';
      result.score = budgetScore;
      result.reason = 'budget_phrase_match';
      console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
      return result;
    }

    // ✅ QUAN TRỌNG: Check Path indexed fields TRƯỚC URL fields
    // Vì "Đường dẫn 1", "Đường dẫn 2" nên match với "path_1", "path_2" thay vì "display_url"
    const pathPattern = /path|đường dẫn|duong dan/i;
    if (pathPattern.test(combinedText)) {
      // Tìm số trong ariaLabel, labelText, hoặc combinedText
      const numberMatch = normalizedAriaLabel.match(/(\d+)/) || 
                          normalizedLabelText.match(/(\d+)/) || 
                          combinedText.match(/(\d+)/);
      if (numberMatch) {
        const index = parseInt(numberMatch[1]);
        if (index >= 1 && index <= 2) {
          const fieldName = `path_${index}`;
          result.fieldType = fieldName;
          result.score = 0.98;
          result.reason = `indexed_path_${index}`;
          console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
          return result;
        }
      }
      // ✅ Nếu có "path" hoặc "đường dẫn" nhưng không có số, vẫn có thể là Path 1 (mặc định)
      // Nhưng chỉ nếu không có keyword "hiển thị" (display) để tránh nhầm với display_url
      if (!normalizedCombinedText.includes('hien thi') && !normalizedCombinedText.includes('hiển thị')) {
        // Có thể là Path 1 (mặc định), nhưng ưu tiên thấp hơn
        // Chỉ set nếu chưa có result nào khác
        if (!result.fieldType) {
          result.fieldType = 'path_1';
          result.score = 0.85;
          result.reason = 'indexed_path_default';
          // Không return ngay, để các check khác có cơ hội match tốt hơn
        }
      }
    }

    // ✅ QUAN TRỌNG: Check Sitelink indexed fields TRƯỚC URL fields
    // Vì "Văn bản liên kết trang web 1", "URL cuối cùng 1" nên match với "sitelink_title_1", "sitelink_url_1" thay vì "final_url_rsa"
    const sitelinkTitlePattern = /văn bản liên kết trang web|van ban lien ket trang web|sitelink.*title|tiêu đề sitelink/i;
    const sitelinkUrlPattern = /url cuối cùng|url cuoi cung|sitelink.*url/i;
    
    // ✅ QUAN TRỌNG: Với Sitelink Title, chỉ extract index nếu có format rõ ràng như "Đường liên kết trang web X"
    // Không extract số bất kỳ vì có thể là số của field khác
    if (sitelinkTitlePattern.test(combinedText)) {
      const sectionIndexPattern = /(?:đường\s+liên\s+kết\s+trang\s+web|duong\s+lien\s+ket\s+trang\s+web|sitelink)\s+(\d+)/i;
      const sectionIndexMatch = normalizedAriaLabel.match(sectionIndexPattern) || 
                                 normalizedLabelText.match(sectionIndexPattern) || 
                                 combinedText.match(sectionIndexPattern);
      if (sectionIndexMatch) {
        // Có section index rõ ràng (ví dụ: "Đường liên kết trang web 1")
        const index = parseInt(sectionIndexMatch[1]);
        if (index >= 1 && index <= 6) {
          const fieldName = `sitelink_title_${index}`;
          result.fieldType = fieldName;
          result.score = 0.98;
          result.reason = `indexed_sitelink_title_${index}_from_section_label`;
          console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
          return result;
        }
      } else {
        // Không có section index rõ ràng → chỉ identify base type
        result.fieldType = 'sitelink_title';
        result.score = 0.95;
        result.reason = 'sitelink_title_base_only';
        // Không return, để tiếp tục check các fields khác
      }
    }
    
    // ✅ QUAN TRỌNG: Check "URL cuối cùng" - có thể là Sitelink URL
    // ⚠️ KHÔNG extract số từ label vì số có thể là phần của field khác
    // Chỉ extract index nếu có format rõ ràng như "Đường liên kết trang web X - URL"
    if (sitelinkUrlPattern.test(combinedText)) {
      // Check xem có format section index rõ ràng không
      const sectionIndexPattern = /(?:đường\s+liên\s+kết\s+trang\s+web|duong\s+lien\s+ket\s+trang\s+web|sitelink)\s+(\d+)/i;
      const sectionIndexMatch = normalizedAriaLabel.match(sectionIndexPattern) || 
                                 normalizedLabelText.match(sectionIndexPattern) || 
                                 combinedText.match(sectionIndexPattern);
      if (sectionIndexMatch) {
        // Có section index rõ ràng
        const index = parseInt(sectionIndexMatch[1]);
        if (index >= 1 && index <= 6) {
          const fieldName = `sitelink_url_${index}`;
          result.fieldType = fieldName;
          result.score = 0.98;
          result.reason = `indexed_sitelink_url_${index}_from_section_label`;
          console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
          return result;
        }
      } else {
        // Không có section index rõ ràng → chỉ identify base type
        result.fieldType = 'sitelink_url';
        result.score = 0.95;
        result.reason = 'sitelink_url_base_only';
        // Không return, để tiếp tục check các fields khác
      }
    }
    
    // ✅ QUAN TRỌNG: Check "URL cuối cùng" ngay cả khi không có "sitelink" trong text
    // ⚠️ KHÔNG extract số bất kỳ vì có thể là số của field khác
    // Chỉ identify base type nếu không có "trang web doanh nghiệp" (là Final URL RSA)
    const urlCuoiCungPattern = /url cuối cùng|url cuoi cung/i;
    if (urlCuoiCungPattern.test(combinedText) || urlCuoiCungPattern.test(normalizedLabelText) || urlCuoiCungPattern.test(normalizedAriaLabel)) {
      // Check xem có section index rõ ràng không (ví dụ: "Đường liên kết trang web 1")
      const sectionIndexPattern = /(?:đường\s+liên\s+kết\s+trang\s+web|duong\s+lien\s+ket\s+trang\s+web|sitelink)\s+(\d+)/i;
      const sectionIndexMatch = normalizedAriaLabel.match(sectionIndexPattern) || 
                                 normalizedLabelText.match(sectionIndexPattern) || 
                                 combinedText.match(sectionIndexPattern);
      if (sectionIndexMatch) {
        // Có section index rõ ràng
        const index = parseInt(sectionIndexMatch[1]);
        if (index >= 1 && index <= 6) {
          const fieldName = `sitelink_url_${index}`;
          result.fieldType = fieldName;
          result.score = 0.98;
          result.reason = `indexed_sitelink_url_${index}_from_section_label`;
          console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
          return result;
        }
      }
      
      // ✅ QUAN TRỌNG: Nếu không có section index rõ ràng, check xem có phải Final URL RSA không
      // Final URL RSA thường có "trang web doanh nghiệp của bạn" trong label
      const hasFinalUrlRsaKeywords = normalizedAriaLabel.includes('trang web doanh nghiep') ||
                                     normalizedAriaLabel.includes('trang web doanh nghiệp') ||
                                     normalizedLabelText.includes('trang web doanh nghiep') ||
                                     normalizedLabelText.includes('trang web doanh nghiệp') ||
                                     normalizedCombinedText.includes('trang web doanh nghiep') ||
                                     normalizedCombinedText.includes('trang web doanh nghiệp') ||
                                     normalizedAriaLabel.includes('final url rsa') ||
                                     normalizedLabelText.includes('final url rsa');
      
      if (!hasFinalUrlRsaKeywords) {
        // Không có keywords của Final URL RSA → có thể là Sitelink URL
        // Chỉ identify base type, index sẽ được xác định từ section trong autofill.js
        result.fieldType = 'sitelink_url';
        result.score = 0.95;
        result.reason = 'sitelink_url_base_only';
        // Không return, để tiếp tục check các fields khác
      }
    }

    // ✅ QUAN TRỌNG: Check SN Types indexed fields TRƯỚC URL fields
    // Vì "Types", "Giá trị" trong section "Tạo đoạn thông tin có cấu trúc" nên match với "sn_types_1", "sn_types_2", "sn_types_3"
    const snTypesPattern = /types|giá trị|gia tri|đoạn thông tin có cấu trúc|doan thong tin co cau truc|structured snippet|sn.*type/i;
    
    // ✅ FALLBACK: Nếu chỉ có placeholder và không có label, check xem input có nằm trong SN Types section không
    // Đây là cách identify SN Types fields khi chúng chỉ có placeholder (vd: "T-Shirts", "Mugs", "Bags")
    let hasSnTypesContext = false;
    if (!labelText && !ariaLabel && placeholder && elementInfo.element) {
      try {
        const element = elementInfo.element;
        console.log(`[Matcher] 🔍 Checking SN Types context for element with placeholder: "${placeholder}"`);
        
        // Method 1: Tìm section chứa input
        let section = null;
        if (element.closest) {
          section = element.closest('section');
        }
        
        // Method 2: Nếu không có section, tìm parent containers
        let container = section || element.parentElement;
        let containerDepth = 0;
        
        while (container && container !== document.body && containerDepth < 10) {
          // Check xem container có chứa text keywords SN Types không
          const containerText = container.textContent || '';
          const normalizedContainerText = containerText.toLowerCase();
          
          console.log(`[Matcher] 🔍 Checking container depth ${containerDepth}, text preview: "${containerText.substring(0, 200)}"`);
          
          if (snTypesPattern.test(normalizedContainerText)) {
            hasSnTypesContext = true;
            console.log(`[Matcher] ✅ Found SN Types context in container!`);
            
            // Tìm heading trong container để lấy label
            const headings = container.querySelectorAll('span[role="heading"], h1, h2, h3, h4, h5, h6, div[role="heading"], [aria-label], [class*="heading"], [class*="title"]');
            console.log(`[Matcher] 🔍 Found ${headings.length} headings in container`);
            
            for (const heading of headings) {
              const headingText = heading.textContent?.trim() || heading.getAttribute('aria-label') || '';
              if (headingText && snTypesPattern.test(headingText.toLowerCase())) {
                // Cập nhật labelText để matching logic có thể sử dụng
                elementInfo.labelText = headingText;
                labelText = headingText.toLowerCase();
                normalizedLabelText = this.normalizeFieldName(labelText);
                console.log(`[Matcher] ✅ Updated labelText from heading: "${headingText}"`);
                break;
              }
            }
            
            // Nếu không tìm thấy heading, vẫn identify là SN Types dựa trên context
            if (!labelText) {
              console.log(`[Matcher] ⚠️ No heading found, but container has SN Types context`);
            }
            break;
          }
          
          // Move to next parent
          container = container.parentElement;
          containerDepth++;
        }
        
        if (!hasSnTypesContext) {
          console.log(`[Matcher] ⚠️ Could not find SN Types context for element with placeholder: "${placeholder}"`);
        }
      } catch (error) {
        console.error(`[Matcher] ❌ Error checking SN Types context:`, error);
      }
    }
    
    // Check SN Types pattern trong combinedText, labelText, hoặc ariaLabel (hoặc từ section context)
    if (snTypesPattern.test(combinedText) || snTypesPattern.test(normalizedLabelText) || snTypesPattern.test(normalizedAriaLabel) || hasSnTypesContext) {
      // Tìm số trong ariaLabel, labelText, hoặc combinedText
      const numberMatch = normalizedAriaLabel.match(/(\d+)/) || 
                          normalizedLabelText.match(/(\d+)/) || 
                          combinedText.match(/(\d+)/);
      if (numberMatch) {
        const index = parseInt(numberMatch[1]);
        if (index >= 1 && index <= 3) {
          const fieldName = `sn_types_${index}`;
          result.fieldType = fieldName;
          result.score = 0.98;
          result.reason = `indexed_sn_types_${index}`;
          console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
          return result;
        }
      }
      // ✅ Nếu không có số nhưng có "Types" hoặc "Giá trị" → có thể là SN Types (mặc định)
      // Vì các input trong section "Tạo đoạn thông tin có cấu trúc" thường không có số rõ ràng
      // Nhưng chúng được sắp xếp theo thứ tự (1, 2, 3) dựa trên vị trí trong DOM
      if (!result.fieldType) {
        // Sẽ được xử lý trong indexed field logic sau, nhưng set score cao để ưu tiên
        result.fieldType = 'sn_types';
        result.score = 0.90;
        result.reason = 'indexed_sn_types_base_only';
        console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
        // Không return ngay, để indexed field logic xử lý index chính xác hơn
      }
    }

    // ✅ QUAN TRỌNG: Check Final URL và Display URL TRƯỚC Business Name
    // Vì "Trang web doanh nghiệp của bạn" có thể match với cả "doanh nghiệp" (business_name) và "trang web doanh nghiệp" (final_url)
    // Cần ưu tiên URL fields vì chúng cụ thể hơn
    const urlFieldTypes = ['final_url_rsa', 'final_url', 'display_url'];
    let urlMatched = false;
    let urlMaxScore = 0;
    let urlMatchedType = null;
    let urlMatchedKeyword = null;
    
    for (const fieldType of urlFieldTypes) {
      const keywords = this.fieldKeywords[fieldType] || [];
      for (const keyword of keywords) {
        const normalizedKeyword = this.normalizeFieldName(keyword);
        
        // ✅ Skip "đường dẫn" keyword trong display_url nếu đã có số (Path 1, Path 2)
        // Vì "Đường dẫn 1" nên match với "path_1" thay vì "display_url"
        if (fieldType === 'display_url' && (normalizedKeyword === 'duong dan' || normalizedKeyword === 'đường dẫn')) {
          // Check số trong ariaLabel, labelText, hoặc combinedText
          const hasNumber = normalizedAriaLabel.match(/(\d+)/) || 
                           normalizedLabelText.match(/(\d+)/) || 
                           combinedText.match(/(\d+)/);
          if (hasNumber) {
            // Nếu đã có result từ Path check ở trên, skip hoàn toàn
            if (result.fieldType && result.fieldType.startsWith('path_')) {
              continue; // Skip keyword này, Path đã match
            }
            // Nếu chưa có result nhưng có số → có thể là Path, skip để tránh match nhầm
            continue; // Skip keyword này, để path matching xử lý
          }
        }
        
        // ✅ Skip "trang web" keyword trong final_url/final_url_rsa nếu có số (Sitelink 1, 2, 3...)
        // Vì "Văn bản liên kết trang web 1" nên match với "sitelink_title_1" thay vì "final_url_rsa"
        if ((fieldType === 'final_url' || fieldType === 'final_url_rsa') && 
            (normalizedKeyword === 'trang web' || normalizedKeyword === 'trang web doanh nghiep' || normalizedKeyword === 'trang web doanh nghiệp')) {
          // Check số trong ariaLabel, labelText, hoặc combinedText
          const hasNumber = normalizedAriaLabel.match(/(\d+)/) || 
                           normalizedLabelText.match(/(\d+)/) || 
                           combinedText.match(/(\d+)/);
          // Check xem có phải là Sitelink không (có "liên kết" hoặc "sitelink")
          const isSitelink = normalizedAriaLabel.includes('lien ket') || 
                             normalizedAriaLabel.includes('liên kết') ||
                             normalizedLabelText.includes('lien ket') ||
                             normalizedLabelText.includes('liên kết') ||
                             normalizedCombinedText.includes('sitelink');
          if (hasNumber && isSitelink) {
            // Nếu đã có result từ Sitelink check ở trên, skip hoàn toàn
            if (result.fieldType && result.fieldType.startsWith('sitelink_')) {
              continue; // Skip keyword này, Sitelink đã match
            }
            // Nếu chưa có result nhưng có số và là Sitelink → skip để tránh match nhầm
            continue; // Skip keyword này, để sitelink matching xử lý
          }
        }
        
        // ✅ Skip "url cuối" keyword trong final_url/final_url_rsa nếu có số (Sitelink 1, 2, 3...)
        // Vì "URL cuối cùng 1" nên match với "sitelink_url_1" thay vì "final_url_rsa"
        if ((fieldType === 'final_url' || fieldType === 'final_url_rsa') && 
            (normalizedKeyword === 'url cuoi' || normalizedKeyword === 'url cuối' || normalizedKeyword === 'url cuoi cung' || normalizedKeyword === 'url cuối cùng')) {
          // Check số trong ariaLabel, labelText, hoặc combinedText
          const hasNumber = normalizedAriaLabel.match(/(\d+)/) || 
                           normalizedLabelText.match(/(\d+)/) || 
                           combinedText.match(/(\d+)/);
          
          if (hasNumber) {
            const numberValue = parseInt(hasNumber[1]);
            // ✅ QUAN TRỌNG: Nếu có số từ 1-6 → có thể là Sitelink URL (vì Final URL RSA không có số)
            if (numberValue >= 1 && numberValue <= 6) {
              // Nếu đã có result từ Sitelink check ở trên, skip hoàn toàn
              if (result.fieldType && result.fieldType.startsWith('sitelink_')) {
                continue; // Skip keyword này, Sitelink đã match
              }
              // Nếu chưa có result nhưng có số → skip để tránh match nhầm với Final URL RSA
              // Vì Final URL RSA không có số, nên "URL cuối cùng 1" chắc chắn là Sitelink URL
              continue; // Skip keyword này, để sitelink matching xử lý
            }
          }
          
          // Check xem có phải là Sitelink không (có "sitelink" hoặc "liên kết")
          const isSitelink = normalizedAriaLabel.includes('sitelink') ||
                             normalizedLabelText.includes('sitelink') ||
                             normalizedCombinedText.includes('sitelink') ||
                             normalizedAriaLabel.includes('lien ket') ||
                             normalizedAriaLabel.includes('liên kết') ||
                             normalizedLabelText.includes('lien ket') ||
                             normalizedLabelText.includes('liên kết');
          if (isSitelink) {
            // Nếu đã có result từ Sitelink check ở trên, skip hoàn toàn
            if (result.fieldType && result.fieldType.startsWith('sitelink_')) {
              continue; // Skip keyword này, Sitelink đã match
            }
            // Nếu chưa có result nhưng là Sitelink → skip để tránh match nhầm
            continue; // Skip keyword này, để sitelink matching xử lý
          }
        }
        
        let ariaMatches = false;
        let labelMatches = false;
        let combinedMatches = false;
        
        if (normalizedAriaLabel && normalizedKeyword) {
          ariaMatches = normalizedAriaLabel === normalizedKeyword ||
                       normalizedAriaLabel.includes(normalizedKeyword) ||
                       normalizedKeyword.includes(normalizedAriaLabel);
        }
        
        if (normalizedLabelText && normalizedKeyword) {
          labelMatches = normalizedLabelText === normalizedKeyword ||
                        normalizedLabelText.includes(normalizedKeyword) ||
                        normalizedKeyword.includes(normalizedLabelText);
        }
        
        if (normalizedCombinedText && normalizedKeyword) {
          combinedMatches = normalizedCombinedText.includes(normalizedKeyword) ||
                           normalizedKeyword.includes(normalizedCombinedText);
        }
        
        if (ariaMatches || labelMatches || combinedMatches) {
          // Boost score cho exact match hoặc significant substring match
          // Keywords dài hơn (như "trang web doanh nghiệp") có score cao hơn keywords ngắn (như "trang web")
          let score = 1.0;
          if (normalizedKeyword.length < 10 && (normalizedAriaLabel.length > normalizedKeyword.length * 2 || normalizedLabelText.length > normalizedKeyword.length * 2)) {
            score = 0.95;
          }
          // Boost score cho keywords dài hơn, cụ thể hơn
          if (normalizedKeyword.length >= 15) {
            score = 1.0; // Exact match cho keywords dài
          }
          if (score > urlMaxScore) {
            urlMaxScore = score;
            urlMatchedType = fieldType;
            urlMatchedKeyword = keyword;
            urlMatched = true;
          }
        }
        // Check fuzzy match
        else {
          const scores = [
            this.similarity(normalizedCombinedText, normalizedKeyword),
            normalizedAriaLabel ? this.similarity(normalizedAriaLabel, normalizedKeyword) : 0,
            normalizedLabelText ? this.similarity(normalizedLabelText, normalizedKeyword) : 0
          ];
          const maxSimilarity = Math.max(...scores);
          const threshold = 0.65;
          if (maxSimilarity > urlMaxScore && maxSimilarity >= threshold) {
            urlMaxScore = maxSimilarity;
            urlMatchedType = fieldType;
            urlMatchedKeyword = keyword;
            urlMatched = true;
          }
        }
      }
    }
    
    // Nếu match URL field → set result ngay và skip business_name matching
    // ✅ QUAN TRỌNG: Nếu đã có Path result (path_1, path_2) hoặc Sitelink result (sitelink_*), ưu tiên chúng hơn URL
    if (urlMatched && urlMaxScore >= 0.7) {
      // Nếu đã có Path result và URL match là display_url → giữ Path result
      if (result.fieldType && result.fieldType.startsWith('path_') && urlMatchedType === 'display_url') {
        console.log(`[Matcher] ✅ Keeping Path result "${result.fieldType}" over display_url match`);
        // Không return, để tiếp tục với Path result
      }
      // Nếu đã có Sitelink result và URL match là final_url/final_url_rsa → giữ Sitelink result
      else if (result.fieldType && result.fieldType.startsWith('sitelink_') && 
               (urlMatchedType === 'final_url' || urlMatchedType === 'final_url_rsa')) {
        console.log(`[Matcher] ✅ Keeping Sitelink result "${result.fieldType}" over ${urlMatchedType} match`);
        // Không return, để tiếp tục với Sitelink result
      } else {
        result.fieldType = urlMatchedType;
        result.score = urlMaxScore;
        result.reason = `url_field_match_${urlMatchedKeyword}`;
        console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
        return result;
      }
    }

    // Check với từng field type (đã skip URL fields ở trên)
    for (const [fieldType, keywords] of Object.entries(this.fieldKeywords)) {
      // ✅ Skip URL fields vì đã check ở trên
      if (urlFieldTypes.includes(fieldType)) {
        continue;
      }
      let maxScore = 0;
      let matchedKeyword = null;

      for (const keyword of keywords) {
        const normalizedKeyword = this.normalizeFieldName(keyword);
        
        // SPECIAL: Cho budget keywords dài, check substring match
        // Ví dụ: "đặt ngân sách trung bình hằng ngày" chứa "ngân sách trung bình hằng ngày"
        let ariaMatches = false;
        let labelMatches = false;
        let combinedMatches = false;
        
        if (normalizedAriaLabel && normalizedKeyword) {
          ariaMatches = normalizedAriaLabel === normalizedKeyword ||
                       normalizedAriaLabel.includes(normalizedKeyword) ||
                       normalizedKeyword.includes(normalizedAriaLabel);
        }
        
        if (normalizedLabelText && normalizedKeyword) {
          labelMatches = normalizedLabelText === normalizedKeyword ||
                        normalizedLabelText.includes(normalizedKeyword) ||
                        normalizedKeyword.includes(normalizedLabelText);
        }
        
        if (normalizedCombinedText && normalizedKeyword) {
          combinedMatches = normalizedCombinedText.includes(normalizedKeyword) ||
                           normalizedKeyword.includes(normalizedCombinedText);
        }
        
        if (ariaMatches || labelMatches || combinedMatches) {
          // Boost score cho exact match hoặc significant substring match
          let score = 1.0;
          // Nếu keyword dài và được tìm thấy trong text dài hơn → có thể là partial match, giảm score một chút
          if (normalizedKeyword.length < 10 && (normalizedAriaLabel.length > normalizedKeyword.length * 2 || normalizedLabelText.length > normalizedKeyword.length * 2)) {
            score = 0.95; // Slightly lower score for partial matches
          }
          if (score > maxScore) {
            maxScore = score;
            matchedKeyword = keyword;
          }
        }
        // Check fuzzy match (sử dụng normalized text)
        else {
          const scores = [
            this.similarity(normalizedCombinedText, normalizedKeyword),
            normalizedAriaLabel ? this.similarity(normalizedAriaLabel, normalizedKeyword) : 0,
            normalizedLabelText ? this.similarity(normalizedLabelText, normalizedKeyword) : 0
          ];
          const maxSimilarity = Math.max(...scores);
          // Lower threshold cho fuzzy match để match được "tên doanh nghiệp" với "ten doanh nghiep"
          // Đặc biệt cho budget: threshold thấp hơn (0.6) vì có nhiều từ dài
          const threshold = fieldType === 'budget' ? 0.6 : 0.65;
          if (maxSimilarity > maxScore && maxSimilarity >= threshold) {
            maxScore = maxSimilarity;
            matchedKeyword = keyword;
          }
        }
      }

      // ✅ Budget phrases đã được check TRƯỚC vòng lặp, không cần check lại ở đây

      // Check indexed fields (Headline 1-25, Description 1-11, Path 1-2, Sitelink 1-6, SN Types 1-3) - ưu tiên cao hơn
      if (fieldType === 'headline' || fieldType === 'description') {
        const pattern = fieldType === 'headline' ? 
          /headline|tiêu đề|tieu de|dòng tiêu đề/i : 
          /description|mô tả|mo ta|nội dung/i;
        
        if (pattern.test(combinedText)) {
          // Extract number (Headline 1, 2, 3...)
          const numberMatch = combinedText.match(/(\d+)/);
          if (numberMatch) {
            const index = parseInt(numberMatch[1]);
            const fieldName = `${fieldType}_${index}`;
            // Indexed fields có priority cao hơn
            if (maxScore >= 0.7) {
              result.fieldType = fieldName;
              result.score = Math.max(maxScore, 0.9); // Boost score cho indexed fields
              result.reason = `indexed_${fieldType}_${index}`;
              continue; // Skip update ở dưới
            }
          } else if (maxScore >= 0.7) {
            // Không có số, có thể là Headline 1 (mặc định)
            result.fieldType = `${fieldType}_1`;
            result.score = Math.max(maxScore, 0.85);
            result.reason = `indexed_${fieldType}_default`;
            continue; // Skip update ở dưới
          }
        }
      }
      
      // ✅ THÊM MỚI: Check Path indexed fields (Path 1, Path 2)
      if (fieldType === 'path') {
        const pattern = /path|đường dẫn|duong dan/i;
        if (pattern.test(combinedText)) {
          const numberMatch = combinedText.match(/(\d+)/);
          if (numberMatch) {
            const index = parseInt(numberMatch[1]);
            const fieldName = `path_${index}`;
            if (maxScore >= 0.7) {
              result.fieldType = fieldName;
              result.score = Math.max(maxScore, 0.9);
              result.reason = `indexed_path_${index}`;
              continue;
            }
          }
        }
      }
      
      // ✅ QUAN TRỌNG: Check Sitelink indexed fields (Title, Desc1, Desc2, URL)
    // ⚠️ KHÔNG extract index từ label text vì số trong label (vd: "Dòng mô tả 2") là phần của tên field, KHÔNG phải section index
    // Index sẽ được xác định từ section index (từ map) trong autofill.js
    if (fieldType === 'sitelink_title' || fieldType === 'sitelink_desc1' || 
        fieldType === 'sitelink_desc2' || fieldType === 'sitelink_url') {
      const baseType = fieldType.replace('sitelink_', '');
      const pattern = baseType === 'title' ? 
        /sitelink.*title|văn bản liên kết trang web|van ban lien ket trang web|tiêu đề sitelink/i :
        baseType === 'desc1' ? 
        /sitelink.*desc1|dòng mô tả 1|dong mo ta 1|mô tả 1 sitelink/i :
        baseType === 'desc2' ? 
        /sitelink.*desc2|dòng mô tả 2|dong mo ta 2|mô tả 2 sitelink/i :
        /sitelink.*url|url sitelink|url cuối cùng sitelink/i;
      
      if (pattern.test(combinedText) || pattern.test(normalizedLabelText) || pattern.test(normalizedAriaLabel)) {
        // ✅ QUAN TRỌNG: CHỈ identify base type (sitelink_desc2), KHÔNG extract index từ label
        // Index sẽ được xác định từ section index trong autofill.js
        // Chỉ extract index nếu có format rõ ràng như "Sitelink 1 Title" hoặc "Đường liên kết trang web 1 - Title"
        const sectionIndexPattern = /(?:sitelink|đường\s+liên\s+kết\s+trang\s+web|duong\s+lien\s+ket\s+trang\s+web)\s+(\d+)/i;
        const sectionIndexMatch = normalizedAriaLabel.match(sectionIndexPattern) || 
                                   normalizedLabelText.match(sectionIndexPattern) || 
                                   combinedText.match(sectionIndexPattern);
        
        if (sectionIndexMatch) {
          // Có section index rõ ràng trong label (ví dụ: "Đường liên kết trang web 1")
          const index = parseInt(sectionIndexMatch[1]);
          if (index >= 1 && index <= 6) {
            const fieldName = `${fieldType}_${index}`;
            if (maxScore >= 0.7) {
              result.fieldType = fieldName;
              result.score = Math.max(maxScore, 0.98);
              result.reason = `indexed_${fieldType}_${index}_from_section_label`;
              continue;
            }
          }
        } else if (maxScore >= 0.7) {
          // KHÔNG có section index trong label → chỉ identify base type, index sẽ được xác định từ section
          // Không thêm số vào fieldType, để autofill.js xác định index từ section
          result.fieldType = fieldType; // sitelink_desc2 (không có số)
          result.score = Math.max(maxScore, 0.9);
          result.reason = `indexed_${fieldType}_base_only`;
          continue;
        }
      }
    }
      
      // ✅ SPECIAL: Check max_cpc TRƯỚC cpc_bid
      // Vì "Giới hạn giá thầu CPC tối đa" nên match với "max_cpc" thay vì "cpc_bid"
      if (fieldType === 'max_cpc') {
        const maxCpcKeywords = ['max cpc', 'giá thầu tối đa', 'gia thau toi da', 'cpc tối đa', 'cpc toi da', 'giới hạn giá thầu cpc tối đa', 'gioi han gia thau cpc toi da', 'max bid', 'giá thầu max', 'gia thau max'];
        for (const keyword of maxCpcKeywords) {
          const normalizedKeyword = this.normalizeFieldName(keyword);
          if (normalizedAriaLabel && (normalizedAriaLabel.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedAriaLabel))) {
            if (maxScore >= 0.7) {
              result.fieldType = 'max_cpc';
              result.score = Math.max(maxScore, 0.95);
              result.reason = `max_cpc_match_${keyword}`;
              console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
              return result;
            }
          }
          if (normalizedLabelText && (normalizedLabelText.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedLabelText))) {
            if (maxScore >= 0.7) {
              result.fieldType = 'max_cpc';
              result.score = Math.max(maxScore, 0.95);
              result.reason = `max_cpc_match_${keyword}`;
              console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
              return result;
            }
          }
          if (normalizedCombinedText && (normalizedCombinedText.includes(normalizedKeyword) || normalizedKeyword.includes(normalizedCombinedText))) {
            if (maxScore >= 0.7) {
              result.fieldType = 'max_cpc';
              result.score = Math.max(maxScore, 0.9);
              result.reason = `max_cpc_match_${keyword}`;
              console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
              return result;
            }
          }
        }
      }

      // ✅ THÊM MỚI: Check SN Types indexed fields (SN Types 1-3)
      if (fieldType === 'sn_types') {
        const pattern = /sn.*type|loại sn|loai sn|structured snippet|đoạn thông tin có cấu trúc|doan thong tin co cau truc|tạo đoạn thông tin có cấu trúc|tao doan thong tin co cau truc|giá trị|gia tri|values|types/i;
        if (pattern.test(combinedText) || pattern.test(normalizedLabelText) || pattern.test(normalizedAriaLabel)) {
          // Tìm số trong ariaLabel, labelText, hoặc combinedText
          const numberMatch = normalizedAriaLabel.match(/(\d+)/) || 
                              normalizedLabelText.match(/(\d+)/) || 
                              combinedText.match(/(\d+)/);
          if (numberMatch) {
            const index = parseInt(numberMatch[1]);
            if (index >= 1 && index <= 3) {
              const fieldName = `sn_types_${index}`;
              if (maxScore >= 0.7) {
                result.fieldType = fieldName;
                result.score = Math.max(maxScore, 0.9);
                result.reason = `indexed_sn_types_${index}`;
                continue;
              }
            }
          } else if (maxScore >= 0.7) {
            // Không có số, có thể là SN Types 1 (mặc định)
            // Index sẽ được xác định dựa trên thứ tự click trong autofill.js
            result.fieldType = `sn_types_1`;
            result.score = Math.max(maxScore, 0.85);
            result.reason = `indexed_sn_types_default`;
            continue;
          }
        }
      }

      // Update result nếu score cao hơn (chỉ cho non-indexed fields)
      // Budget và daily_budget fields có threshold thấp hơn (0.6) vì có nhiều từ dài
      const threshold = (fieldType === 'budget' || fieldType === 'daily_budget') ? 0.6 : 0.7;
      if (maxScore > result.score && maxScore >= threshold && !result.fieldType) {
        result.fieldType = fieldType;
        result.score = maxScore;
        result.reason = matchedKeyword ? `keyword_${matchedKeyword}` : 'fuzzy_match';
      }
    }

    // Special handling cho các field có suffix (_name, _url, etc.)
    if (result.fieldType) {
      // campaign → campaign_name
      if (result.fieldType === 'campaign') {
        result.fieldType = 'campaign_name';
      }
      // business_name giữ nguyên
      // ad_group → ad_group_name
      else if (result.fieldType === 'ad_group') {
        result.fieldType = 'ad_group_name';
      }
      // final_url, final_url_rsa, display_url giữ nguyên
      // keyword giữ nguyên
      // match_type giữ nguyên
      // cpc_bid, max_cpc giữ nguyên
      // daily_budget giữ nguyên
    }
    
    // Debug logging kết quả
    if (result.fieldType) {
      console.log(`[Matcher] ✅ Identified as: "${result.fieldType}" (score: ${result.score.toFixed(2)}, reason: ${result.reason})`);
    } else {
      console.log(`[Matcher] ❌ Could not identify field type from element`);
      console.log(`[Matcher]    Label text: "${elementInfo.labelText || '(none)'}"`);
      console.log(`[Matcher]    Aria label: "${elementInfo.ariaLabel || '(none)'}"`);
    }

    return result.fieldType ? result : null;
  }

  /**
   * Match element với field data
   * Return: { matched: boolean, score: number, reason: string }
   */
  matchElement(elementInfo, fieldName, fieldValue, fieldType = null) {
    const result = {
      matched: false,
      score: 0,
      reason: ''
    };

    // Debug logging (chỉ log khi cần debug)
    // console.log(`[Matcher] 🔍 Matching field "${fieldName}" with element:`, {
    //   ariaLabel: elementInfo.ariaLabel,
    //   labelText: elementInfo.labelText,
    //   name: elementInfo.name,
    //   placeholder: elementInfo.placeholder
    // });

    // 1. Match tuyệt đối - khớp tên
    const normalizedField = this.normalizeFieldName(fieldName);
    const normalizedLabel = this.normalizeFieldName(elementInfo.labelText || '');
    const normalizedAriaLabel = this.normalizeFieldName(elementInfo.ariaLabel || '');
    const normalizedPlaceholder = this.normalizeFieldName(elementInfo.placeholder || '');
    const normalizedName = this.normalizeFieldName(elementInfo.name || '');
    const normalizedId = this.normalizeFieldName(elementInfo.id || '');
    
    // console.log(`[Matcher] Normalized: field="${normalizedField}", ariaLabel="${normalizedAriaLabel}", label="${normalizedLabel}"`);

    // Exact match
    if (normalizedField === normalizedLabel || 
        normalizedField === normalizedAriaLabel ||
        normalizedField === normalizedPlaceholder ||
        normalizedField === normalizedName ||
        normalizedField === normalizedId) {
      result.matched = true;
      result.score = 1.0;
      result.reason = 'exact_match';
      return result;
    }

    // 2. Keyword matching
    const keywordMatch = this.findMatchingKeywords(fieldName);
    if (keywordMatch) {
      for (const keyword of keywordMatch.keywords) {
        const normalizedKeyword = this.normalizeFieldName(keyword);
        
        // Check both directions: keyword in label and label in keyword
        if (normalizedLabel.includes(normalizedKeyword) ||
            normalizedAriaLabel.includes(normalizedKeyword) ||
            normalizedPlaceholder.includes(normalizedKeyword) ||
            normalizedName.includes(normalizedKeyword) ||
            normalizedKeyword.includes(normalizedLabel) ||
            normalizedKeyword.includes(normalizedAriaLabel)) {
          result.matched = true;
          result.score = 0.9;
          result.reason = 'keyword_match';
          // console.log(`[Matcher] ✅ Keyword match: "${fieldName}" → "${normalizedKeyword}" found in "${normalizedAriaLabel || normalizedLabel}"`);
          return result;
        }
      }
    }

    // 3. Fuzzy match (70-90%)
    const similarityScores = [
      this.similarity(normalizedField, normalizedLabel),
      this.similarity(normalizedField, normalizedAriaLabel),
      this.similarity(normalizedField, normalizedPlaceholder),
      this.similarity(normalizedField, normalizedName)
    ];

    const maxSimilarity = Math.max(...similarityScores);
    if (maxSimilarity >= 0.7) {
      result.matched = true;
      result.score = maxSimilarity;
      result.reason = 'fuzzy_match';
      return result;
    }

    // 4. Match theo phân loại element
    if (fieldType) {
      // Number field
      if (fieldType === 'number' && elementInfo.type === 'number') {
        if (this.findMatchingKeywords(fieldName)) {
          result.matched = true;
          result.score = 0.8;
          result.reason = 'type_match';
          return result;
        }
      }

      // URL field
      if (fieldType === 'url' && 
          (elementInfo.type === 'url' || 
           (fieldValue && typeof fieldValue === 'string' && fieldValue.startsWith('http')))) {
        if (normalizedField.includes('url') || normalizedLabel.includes('url')) {
          result.matched = true;
          result.score = 0.85;
          result.reason = 'url_match';
          return result;
        }
      }

      // Checkbox field
      if (fieldType === 'boolean' && elementInfo.type === 'checkbox') {
        result.matched = true;
        result.score = 0.8;
        result.reason = 'checkbox_match';
        return result;
      }
    }

    // 5. Indexed fields matching (Headline 1, 2, 3...)
    for (const [fieldType, config] of Object.entries(this.indexedFields)) {
      if (config.pattern.test(fieldName)) {
        // Extract number from field name (e.g., "Headline 1" -> 1)
        const numberMatch = fieldName.match(/(\d+)/);
        if (numberMatch) {
          const index = parseInt(numberMatch[1]) - 1;
          
          // Check if this element matches the index
          if (config.pattern.test(elementInfo.ariaLabel || elementInfo.labelText || '')) {
            // We'll need to check index separately
            result.matched = true;
            result.score = 0.9;
            result.reason = 'indexed_field_match';
            result.expectedIndex = index;
            return result;
          }
        }
      }
    }

    return result;
  }

  /**
   * Kiểm tra giá trị có phù hợp với element type không
   */
  validateValueForElement(elementInfo, value) {
    if (!value || value === '') return true;

    // Number validation
    if (elementInfo.type === 'number') {
      return !isNaN(Number(value));
    }

    // URL validation
    if (elementInfo.type === 'url' || 
        (elementInfo.name && elementInfo.name.toLowerCase().includes('url'))) {
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    }

    // Email validation
    if (elementInfo.type === 'email') {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    }

    return true;
  }

  /**
   * Tạo selector từ element info
   */
  generateSelector(elementInfo) {
    const selectors = [];

    if (elementInfo.id) {
      selectors.push(`#${elementInfo.id}`);
    }

    if (elementInfo.name) {
      selectors.push(`[name="${elementInfo.name}"]`);
    }

    if (elementInfo.ariaLabel) {
      selectors.push(`[aria-label="${elementInfo.ariaLabel}"]`);
    }

    if (elementInfo.className && typeof elementInfo.className === 'string') {
      const classes = elementInfo.className.split(' ').filter(c => c);
      if (classes.length > 0) {
        selectors.push(`.${classes[0]}`);
      }
    }

    return selectors.join(', ');
  }
}

// Export cho ES6 modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Matcher;
} else {
  window.Matcher = Matcher;
}

