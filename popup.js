document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const tabActive = document.getElementById('tab-active');
  const tabHistory = document.getElementById('tab-history');
  const viewActive = document.getElementById('view-active');
  const viewHistory = document.getElementById('view-history');
  
  const activePinsContainer = document.getElementById('active-pins');
  const reconciliationPanel = document.getElementById('reconciliation-panel');
  const clearActiveBtn = document.getElementById('clear-active-btn');
  
  const historyPinsContainer = document.getElementById('history-pins');
  const searchHistory = document.getElementById('search-history');
  const exportBtn = document.getElementById('export-btn');
  const clearHistoryBtn = document.getElementById('clear-history-btn');

  let allPins = [];

  // Load pins
  function loadPins() {
    chrome.storage.local.get({ pins: [] }, (result) => {
      allPins = result.pins || [];
      renderActivePins();
      renderHistoryPins(allPins);
    });
  }

  // Tabs logic
  tabActive.addEventListener('click', () => {
    tabActive.classList.add('active');
    tabHistory.classList.remove('active');
    viewActive.classList.add('active');
    viewHistory.classList.remove('active');
  });

  tabHistory.addEventListener('click', () => {
    tabHistory.classList.add('active');
    tabActive.classList.remove('active');
    viewHistory.classList.add('active');
    viewActive.classList.remove('active');
  });

  function formatDate(timestamp) {
    return new Date(timestamp).toLocaleString();
  }

  function extractTags(pin) {
    const tags = [];
    const lowerCtx = pin.context.toLowerCase();
    
    // Currency
    if (pin.rawText.includes('$') || lowerCtx.includes('usd') || lowerCtx.includes('dollar')) tags.push('USD ($)');
    else if (pin.rawText.includes('€') || lowerCtx.includes('eur') || lowerCtx.includes('euro')) tags.push('EUR (€)');
    else if (pin.rawText.includes('£') || lowerCtx.includes('gbp') || lowerCtx.includes('pound')) tags.push('GBP (£)');
    
    // Scale
    const val = Math.abs(pin.parsedValue);
    if (val >= 1e12 || lowerCtx.includes('trillion')) tags.push('Trillions');
    else if (val >= 1e9 || lowerCtx.includes('billion') || lowerCtx.includes('bn')) tags.push('Billions');
    else if (val >= 1e6 || lowerCtx.includes('million')) tags.push('Millions');
    else if (val >= 1e3 || lowerCtx.includes('thousand')) tags.push('Thousands');
    
    // Type
    if (lowerCtx.includes('gaap') && !lowerCtx.includes('non-gaap')) tags.push('GAAP');
    if (lowerCtx.includes('non-gaap') || lowerCtx.includes('nongaap')) tags.push('Non-GAAP');
    if (lowerCtx.match(/\bnet\b/)) tags.push('Net');
    if (lowerCtx.match(/\bgross\b/)) tags.push('Gross');
    if (lowerCtx.match(/\byoy\b|\byear over year\b/)) tags.push('YoY');
    if (lowerCtx.match(/\bmom\b|\bmonth over month\b/)) tags.push('MoM');
    
    // Units
    if (lowerCtx.match(/\b(users|mau|dau|customers|subscribers)\b/)) tags.push('Users');
    if (lowerCtx.match(/\b(views|impressions|clicks)\b/)) tags.push('Traffic');

    return tags;
  }

  function createPinCard(pin, isActiveView = false) {
    const card = document.createElement('div');
    card.className = 'pin-card';
    
    const tags = extractTags(pin);
    const tagsHtml = tags.length > 0 ? `<div class="pin-tags">${tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>` : '';

    let dismissBtnHtml = '';
    if (isActiveView) {
      dismissBtnHtml = `<button class="pin-dismiss" data-id="${pin.id}" title="Dismiss Pin">&times;</button>`;
    }

    card.innerHTML = `
      <div class="pin-header">
        <div class="pin-val">${pin.rawText}</div>
        ${dismissBtnHtml}
      </div>
      ${tagsHtml}
      <a href="${pin.url}" class="pin-title" target="_blank" title="${pin.title}">${pin.title}</a>
      <div class="pin-context">"...${pin.context}..."</div>
      <div class="pin-time">${formatDate(pin.timestamp)}</div>
    `;

    if (isActiveView) {
      const dismissBtn = card.querySelector('.pin-dismiss');
      if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
          deletePin(pin.id);
        });
      }
    }

    return card;
  }

  function deletePin(id) {
    const updatedPins = allPins.filter(p => p.id !== id);
    chrome.storage.local.set({ pins: updatedPins }, () => {
      loadPins();
    });
  }

  // Active Pins and Reconciliation
  function renderActivePins() {
    activePinsContainer.innerHTML = '';
    reconciliationPanel.innerHTML = '';
    reconciliationPanel.className = '';
    
    if (allPins.length === 0) {
      activePinsContainer.innerHTML = '<p class="pin-context" style="text-align: center; margin-top: 20px;">No pins yet.<br><br>Select a number and press <strong>Alt+Shift+P</strong> or right-click to pin.</p>';
      clearActiveBtn.style.display = 'none';
      return;
    }

    clearActiveBtn.style.display = 'block';

    // Render cards (reverse order to show newest first)
    const reversedPins = [...allPins].reverse();
    reversedPins.forEach(pin => {
      activePinsContainer.appendChild(createPinCard(pin, true));
    });

    if (allPins.length >= 2) {
      // Compare the two most recent pins for standard diff
      const p1 = reversedPins[0];
      const p2 = reversedPins[1];
      
      const val1 = p1.parsedValue;
      const val2 = p2.parsedValue;
      
      const diff = Math.abs(val1 - val2);
      const avg = (val1 + val2) / 2;
      const pctDiff = avg === 0 ? (diff === 0 ? 0 : 100) : (diff / Math.abs(avg)) * 100;

      let statusClass = 'status-green';
      if (pctDiff > 0 && pctDiff <= 5) statusClass = 'status-yellow';
      else if (pctDiff > 5) statusClass = 'status-red';

      let statusText = 'Exact Match';
      if (pctDiff > 0 && pctDiff <= 5) statusText = 'Minor Variance (<5%)';
      else if (pctDiff > 5) statusText = 'Mismatch (>5%)';

      const hints = getSmartHints(p1, p2);
      let hintsHtml = '';
      if (hints.length > 0) {
        hintsHtml = '<div class="hints-container">' + 
          hints.map(h => `<div class="hint-chip">💡 ${h}</div>`).join('') +
          '</div>';
      }
      
      // If 3 or more pins, add an outlier analysis
      let outlierHtml = '';
      if (allPins.length >= 3) {
        const values = allPins.map(p => p.parsedValue).sort((a,b) => a-b);
        const median = values[Math.floor(values.length/2)];
        
        // Find furthest from median
        let maxDev = -1;
        let outlierPin = null;
        reversedPins.forEach(p => {
          const dev = Math.abs(p.parsedValue - median);
          if (dev > maxDev) {
            maxDev = dev;
            outlierPin = p;
          }
        });
        
        if (maxDev > 0 && (maxDev/Math.abs(median) > 0.05)) {
           outlierHtml = `<div class="hints-container" style="margin-top:8px;"><div class="hint-chip" style="background-color: var(--warning); color: #000;">⚠️ Outlier Detected: ${outlierPin.rawText} deviates heavily from group median.</div></div>`;
        }
      }

      reconciliationPanel.className = 'reconciliation-panel';
      reconciliationPanel.innerHTML = `
        <div class="diff-value ${statusClass}">${diff.toLocaleString(undefined, {maximumFractionDigits:2})}</div>
        <div class="diff-percent ${statusClass}">${pctDiff.toFixed(2)}% Difference (${statusText})</div>
        ${hintsHtml}
        ${outlierHtml}
      `;
    }
  }

  // Advanced Smart Semantic Analysis
  function getSmartHints(pin1, pin2) {
    const hints = [];
    const t1 = extractTags(pin1);
    const t2 = extractTags(pin2);
    
    // Scale Mismatches
    const val1 = Math.abs(pin1.parsedValue);
    const val2 = Math.abs(pin2.parsedValue);
    
    if (val1 > 0 && val2 > 0) {
      const ratio = Math.max(val1, val2) / Math.min(val1, val2);
      if (ratio >= 900 && ratio <= 1100) {
         hints.push('Possible Scale Mismatch (1000x off). Did you compare thousands to units?');
      } else if (ratio >= 900000 && ratio <= 1100000) {
         hints.push('Possible Scale Mismatch (1,000,000x off). Did you compare millions to units?');
      }
    }

    // Semantic Tags comparison
    const tagDiff = (group) => {
      const g1 = t1.filter(t => group.includes(t));
      const g2 = t2.filter(t => group.includes(t));
      if (g1.length > 0 && g2.length > 0 && g1[0] !== g2[0]) {
        hints.push(`Semantic Mismatch: Comparing <strong>${g1[0]}</strong> to <strong>${g2[0]}</strong>`);
      } else if ((g1.length > 0 && g2.length === 0) || (g1.length === 0 && g2.length > 0)) {
         let present = g1.length > 0 ? g1[0] : g2[0];
         hints.push(`Unbalanced Semantics: One value is explicitly <strong>${present}</strong>, the other is unspecified.`);
      }
    };

    tagDiff(['USD ($)', 'EUR (€)', 'GBP (£)']);
    tagDiff(['GAAP', 'Non-GAAP']);
    tagDiff(['Gross', 'Net']);
    tagDiff(['YoY', 'MoM']);
    tagDiff(['Users', 'Traffic']);

    // Sign Mismatch
    if ((pin1.parsedValue > 0 && pin2.parsedValue < 0) || (pin1.parsedValue < 0 && pin2.parsedValue > 0)) {
       hints.push('Sign Mismatch: One value is positive, the other is negative.');
    }

    // Approximations
    const approxRegex = /(rounded|approx|estimated|~|projected|forecast)/i;
    if (pin1.context.match(approxRegex) || pin2.context.match(approxRegex)) {
      hints.push('Values may be estimated or projected according to context.');
    }

    return hints;
  }

  // History functionality
  function renderHistoryPins(pinsToRender) {
    historyPinsContainer.innerHTML = '';
    [...pinsToRender].reverse().forEach(pin => {
      historyPinsContainer.appendChild(createPinCard(pin, false));
    });
  }

  searchHistory.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    const filtered = allPins.filter(p => 
      p.title.toLowerCase().includes(q) || 
      p.rawText.toLowerCase().includes(q) ||
      (p.parsedValue && p.parsedValue.toString().includes(q)) ||
      p.context.toLowerCase().includes(q)
    );
    renderHistoryPins(filtered);
  });

  clearActiveBtn.addEventListener('click', () => {
    chrome.storage.local.set({ pins: [] }, () => {
      loadPins();
    });
  });

  clearHistoryBtn.addEventListener('click', () => {
    chrome.storage.local.set({ pins: [] }, () => {
      searchHistory.value = '';
      loadPins();
    });
  });

  exportBtn.addEventListener('click', () => {
    if (allPins.length === 0) return;
    
    const headers = ['Timestamp', 'Value', 'Raw Text', 'Context', 'Title', 'URL', 'Extracted Tags'];
    const rows = allPins.map(p => [
      new Date(p.timestamp).toISOString(),
      p.parsedValue,
      `"${p.rawText.replace(/"/g, '""')}"`,
      `"${p.context.replace(/"/g, '""')}"`,
      `"${p.title.replace(/"/g, '""')}"`,
      `"${p.url.replace(/"/g, '""')}"`,
      `"${extractTags(p).join(', ')}"`
    ]);
    
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NumberTrace_Export_${new Date().getTime()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Init
  loadPins();
});
