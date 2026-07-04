// --- MESSAGING & SETUP ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "capture_pin") {
    capturePin();
  }
});

// Setup Cross-Tab Sync for the Dashboard
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.pins) {
    const newPins = changes.pins.newValue || [];
    if (newPins.length > 0) {
      if (!dashboardHost) initDashboard();
      dashboardHost.style.display = 'block';
      renderDashboard(newPins);
    } else if (dashboardHost) {
      dashboardHost.style.display = 'none';
    }
  }
});

// Check if there are active pins on load to show dashboard
chrome.storage.local.get({ pins: [] }, (result) => {
  if (result.pins && result.pins.length > 0) {
    initDashboard();
    renderDashboard(result.pins);
  }
});

// --- CORE LOGIC ---
function capturePin() {
  const selection = window.getSelection();
  const selectedText = selection.toString().trim();

  if (!selectedText) {
    showToast("No text selected!", "error");
    return;
  }

  const context = getContext(selection);
  const parsedNumber = parseNumber(selectedText, context);
  
  if (isNaN(parsedNumber)) {
    showToast("Selected text is not a valid number.", "error");
    return;
  }

  const pin = {
    id: Date.now().toString(),
    rawText: selectedText,
    parsedValue: parsedNumber,
    context: context,
    url: window.location.href,
    title: document.title,
    timestamp: Date.now()
  };

  chrome.storage.local.get({ pins: [] }, (result) => {
    const updatedPins = [...result.pins, pin];
    chrome.storage.local.set({ pins: updatedPins });
  });
}

function parseNumber(str, contextStr = "") {
  let lowerStr = str.toLowerCase().trim();
  let valStr = lowerStr;

  let isNegative = false;
  if (valStr.startsWith('(') && valStr.endsWith(')')) {
    isNegative = true;
    valStr = valStr.substring(1, valStr.length - 1);
  } else if (valStr.startsWith('-')) {
    isNegative = true;
  }

  let isPercentage = false;
  if (valStr.includes('%')) {
    isPercentage = true;
  }

  valStr = valStr.replace(/,/g, '');
  valStr = valStr.replace(/[^\d.-]/g, '');

  let val = parseFloat(valStr);
  if (isNaN(val)) return NaN;

  if (isNegative) val = -Math.abs(val);

  let multiplier = 1;
  if (lowerStr.match(/t(rillion)?$/)) multiplier = 1e12;
  else if (lowerStr.match(/b(illion|n)?$/)) multiplier = 1e9;
  else if (lowerStr.match(/m(illion)?$/)) multiplier = 1e6;
  else if (lowerStr.match(/k$/) || lowerStr.includes('thousand')) multiplier = 1e3;
  else {
    const idx = contextStr.toLowerCase().indexOf(lowerStr);
    if (idx !== -1) {
      const nextWords = contextStr.substring(idx + lowerStr.length).trim().toLowerCase();
      if (nextWords.startsWith('trillion')) multiplier = 1e12;
      else if (nextWords.startsWith('billion') || nextWords.startsWith('bn')) multiplier = 1e9;
      else if (nextWords.startsWith('million')) multiplier = 1e6;
      else if (nextWords.startsWith('thousand')) multiplier = 1e3;
    }
  }

  val *= multiplier;
  if (isPercentage && multiplier === 1) val /= 100;
  return val;
}

function getContext(selection) {
  if (!selection.anchorNode) return "";
  let node = selection.anchorNode;
  while (node && node.nodeType !== 1) node = node.parentNode;
  if (!node) node = selection.anchorNode.parentNode;
  
  let attempts = 0;
  while (node && node.textContent.length < 150 && node.parentElement && attempts < 3) {
    node = node.parentElement;
    attempts++;
  }

  let fullText = (node.textContent || "").replace(/\s+/g, ' ').trim();
  let selectedStr = selection.toString().replace(/\s+/g, ' ').trim();
  let idx = fullText.indexOf(selectedStr);
  
  if (idx !== -1) {
    let start = Math.max(0, idx - 150);
    let end = Math.min(fullText.length, idx + selectedStr.length + 150);
    let preContext = fullText.substring(start, idx);
    let postContext = fullText.substring(idx + selectedStr.length, end);
    let lastPunct = Math.max(preContext.lastIndexOf('. '), preContext.lastIndexOf('! '), preContext.lastIndexOf('? '));
    if (lastPunct !== -1) preContext = preContext.substring(lastPunct + 2);
    let nextPunct = Math.min(
      postContext.indexOf('. ') === -1 ? Infinity : postContext.indexOf('. '),
      postContext.indexOf('! ') === -1 ? Infinity : postContext.indexOf('! '),
      postContext.indexOf('? ') === -1 ? Infinity : postContext.indexOf('? ')
    );
    if (nextPunct !== Infinity) postContext = postContext.substring(0, nextPunct + 1);
    return (preContext + selectedStr + postContext).trim();
  }
  return fullText.substring(0, 300).trim();
}

function showToast(message, type = "success") {
  const existing = document.getElementById("numbertrace-toast");
  if (existing) existing.remove();
  const toast = document.createElement("div");
  toast.id = "numbertrace-toast";
  toast.textContent = message;
  Object.assign(toast.style, {
    position: "fixed", bottom: "20px", right: "20px", padding: "12px 20px",
    backgroundColor: type === "success" ? "#2ecc71" : "#e74c3c", color: "white",
    borderRadius: "8px", fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: "14px", fontWeight: "500", boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
    zIndex: "9999999", opacity: "0", transform: "translateY(10px)",
    transition: "opacity 0.3s ease, transform 0.3s ease", pointerEvents: "none"
  });
  document.body.appendChild(toast);
  requestAnimationFrame(() => { toast.style.opacity = "1"; toast.style.transform = "translateY(0)"; });
  setTimeout(() => {
    toast.style.opacity = "0"; toast.style.transform = "translateY(10px)";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// --- FLOATING DASHBOARD LOGIC ---
let dashboardHost = null;
let shadowRoot = null;
let currentPins = [];

let isDragging = false;
let currentX, currentY, initialX, initialY, xOffset = 0, yOffset = 0;

function initDashboard() {
  if (dashboardHost) return;
  dashboardHost = document.createElement('div');
  dashboardHost.id = 'numbertrace-dashboard-host';
  Object.assign(dashboardHost.style, {
    position: 'fixed', top: '20px', right: '20px',
    zIndex: '2147483647', pointerEvents: 'auto',
    transform: 'translate3d(0, 0, 0)'
  });
  
  shadowRoot = dashboardHost.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    .nt-dashboard {
      width: 340px; background: rgba(26, 29, 32, 0.7); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; color: #f8f9fa;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4); display: flex; flex-direction: column; overflow: hidden;
    }
    .nt-header {
      padding: 14px 16px; background: rgba(255,255,255,0.03); border-bottom: 1px solid rgba(255,255,255,0.05);
      cursor: grab; display: flex; justify-content: space-between; align-items: center; user-select: none;
    }
    .nt-header:active { cursor: grabbing; }
    .nt-title { font-weight: 700; font-size: 15px; letter-spacing: -0.3px; display: flex; align-items: center; gap: 6px; }
    .nt-close { background: none; border: none; color: #adb5bd; cursor: pointer; font-size: 18px; padding: 0; line-height: 1; }
    .nt-close:hover { color: #fff; }
    .nt-body { padding: 16px; max-height: 400px; overflow-y: auto; }
    .nt-reconciliation { text-align: center; margin-bottom: 16px; padding: 20px 16px; background: rgba(0,0,0,0.25); border-radius: 12px; border: 1px solid rgba(255,255,255,0.05); }
    .nt-diff { font-size: 32px; font-weight: 800; letter-spacing: -0.5px; }
    .nt-diff-percent { font-size: 13px; margin-top: 6px; font-weight: 600; opacity: 0.9; }
    .nt-success { color: #2ecc71; text-shadow: 0 0 12px rgba(46, 204, 113, 0.4); }
    .nt-warning { color: #f1c40f; text-shadow: 0 0 12px rgba(241, 196, 15, 0.4); }
    .nt-danger { color: #e74c3c; text-shadow: 0 0 12px rgba(231, 76, 60, 0.4); }
    .nt-hint, .nt-formula { margin-top: 12px; padding: 10px 12px; border-radius: 8px; font-size: 12px; font-weight: 500; text-align: left; line-height: 1.4; }
    .nt-hint { background: rgba(52, 152, 219, 0.15); color: #89d1ec; border: 1px solid rgba(52, 152, 219, 0.2); }
    .nt-formula { background: rgba(155, 89, 182, 0.15); color: #d288d6; border: 1px solid rgba(155, 89, 182, 0.2); font-weight: 600; }
    .nt-pins { display: flex; flex-direction: column; gap: 10px; perspective: 800px; }
    .nt-pin { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.04); padding: 12px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); transform-style: preserve-3d; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
    .nt-pin:hover { background: rgba(255,255,255,0.08); transform: translateY(-3px) rotateX(4deg) rotateY(-2deg) translateZ(15px); box-shadow: -4px 12px 24px rgba(0,0,0,0.4), inset 0 1px 1px rgba(255,255,255,0.2); border-color: rgba(255,255,255,0.15); }
    .nt-pin-val { font-size: 16px; font-weight: 700; }
    .nt-pin-ctx { font-size: 11px; color: #adb5bd; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
    .nt-del-btn { background: none; border: none; color: #adb5bd; cursor: pointer; font-size: 16px; opacity: 0.3; transition: opacity 0.2s, color 0.2s; padding: 4px; line-height: 1; border-radius: 4px; }
    .nt-pin:hover .nt-del-btn { opacity: 1; }
    .nt-del-btn:hover { color: #e74c3c; background: rgba(231, 76, 60, 0.1); }
    .nt-actions { display: flex; gap: 8px; padding: 14px 16px; background: rgba(255,255,255,0.02); border-top: 1px solid rgba(255,255,255,0.05); }
    .nt-btn { flex: 1; padding: 10px; border: none; border-radius: 6px; font-size: 13px; font-weight: 600; cursor: pointer; color: #fff; transition: opacity 0.2s; }
    .nt-btn-primary { background: #3498db; }
    .nt-btn-danger { background: rgba(231, 76, 60, 0.15); color: #e74c3c; }
    .nt-btn:hover { opacity: 0.9; }
  `;
  shadowRoot.appendChild(style);
  
  const container = document.createElement('div');
  container.className = 'nt-dashboard';
  container.innerHTML = `
    <div class="nt-header" id="nt-drag">
      <div class="nt-title">✨ NumberTrace</div>
      <button class="nt-close" id="nt-close">&times;</button>
    </div>
    <div class="nt-body" id="nt-content"></div>
    <div class="nt-actions">
      <button class="nt-btn nt-btn-primary" id="nt-copy">Copy Summary</button>
      <button class="nt-btn nt-btn-danger" id="nt-clear">Clear</button>
    </div>
  `;
  shadowRoot.appendChild(container);
  document.body.appendChild(dashboardHost);
  
  // Drag logic
  const dragHeader = shadowRoot.getElementById('nt-drag');
  dragHeader.addEventListener('mousedown', dragStart);
  window.addEventListener('mouseup', dragEnd);
  window.addEventListener('mousemove', drag);
  
  shadowRoot.getElementById('nt-close').addEventListener('click', () => { dashboardHost.style.display = 'none'; });
  shadowRoot.getElementById('nt-clear').addEventListener('click', () => { chrome.storage.local.set({ pins: [] }); });
  shadowRoot.getElementById('nt-copy').addEventListener('click', copySummary);
}

function dragStart(e) {
  initialX = e.clientX - xOffset;
  initialY = e.clientY - yOffset;
  if (e.target.closest('#nt-drag')) {
    isDragging = true;
  }
}

function dragEnd(e) {
  initialX = currentX;
  initialY = currentY;
  isDragging = false;
}

function drag(e) {
  if (isDragging) {
    e.preventDefault();
    currentX = e.clientX - initialX;
    currentY = e.clientY - initialY;
    xOffset = currentX;
    yOffset = currentY;
    dashboardHost.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
  }
}

function renderDashboard(pins) {
  currentPins = pins;
  const content = shadowRoot.getElementById('nt-content');
  if (pins.length === 0) {
    content.innerHTML = '<div style="text-align: center; color: #adb5bd; font-size: 13px; padding: 20px 0;">No active pins.<br><br>Highlight a number and press <strong>Alt+Shift+P</strong>.</div>';
    return;
  }

  const reversedPins = [...pins].reverse();
  let reconHtml = '';
  let magicFormulaHtml = '';

  if (pins.length >= 2) {
    const p1 = reversedPins[0];
    const p2 = reversedPins[1];
    const v1 = p1.parsedValue, v2 = p2.parsedValue;
    const diff = Math.abs(v1 - v2);
    const avg = (v1 + v2) / 2;
    const pctDiff = avg === 0 ? (diff === 0 ? 0 : 100) : (diff / Math.abs(avg)) * 100;

    let statusClass = 'nt-success';
    if (pctDiff > 0 && pctDiff <= 5) statusClass = 'nt-warning';
    else if (pctDiff > 5) statusClass = 'nt-danger';

    let statusText = 'Exact Match';
    if (pctDiff > 0 && pctDiff <= 5) statusText = 'Minor Variance (<5%)';
    else if (pctDiff > 5) statusText = 'Mismatch (>5%)';

    const hints = [];
    if (v1 > 0 && v2 > 0) {
      const ratio = Math.max(v1, v2) / Math.min(v1, v2);
      if (ratio >= 900 && ratio <= 1100) hints.push('Possible Scale Mismatch (1000x off).');
      else if (ratio >= 900000 && ratio <= 1100000) hints.push('Possible Scale Mismatch (1,000,000x off).');
    }
    
    // Check Magic Formula for 3 pins
    if (pins.length >= 3) {
      const p3 = reversedPins[2];
      const v3 = p3.parsedValue;
      // Check if any two sum to the third
      const vals = [v1, v2, v3];
      const sorted = [...vals].sort((a,b)=>a-b);
      if (Math.abs((sorted[0] + sorted[1]) - sorted[2]) < 0.01) {
         magicFormulaHtml = `<div class="nt-formula">💡 Magic Formula Detected:<br>${sorted[0].toLocaleString(undefined, {maximumFractionDigits:2})} + ${sorted[1].toLocaleString(undefined, {maximumFractionDigits:2})} = ${sorted[2].toLocaleString(undefined, {maximumFractionDigits:2})}</div>`;
      }
    }

    let hintsHtml = hints.length > 0 ? `<div class="nt-hint">💡 ${hints.join('<br>')}</div>` : '';

    reconHtml = `
      <div class="nt-reconciliation">
        <div class="nt-diff ${statusClass}">${diff.toLocaleString(undefined, {maximumFractionDigits:2})}</div>
        <div class="nt-diff-percent ${statusClass}">${pctDiff.toFixed(2)}% Difference (${statusText})</div>
        ${hintsHtml}
        ${magicFormulaHtml}
      </div>
    `;
  }

  let pinsHtml = '<div class="nt-pins">';
  reversedPins.forEach(p => {
    pinsHtml += `
      <div class="nt-pin">
        <div>
          <div class="nt-pin-val">${p.rawText}</div>
          <div class="nt-pin-ctx" title="${p.context}">"...${p.context}..."</div>
        </div>
        <button class="nt-del-btn" data-id="${p.id}" title="Remove">&times;</button>
      </div>
    `;
  });
  pinsHtml += '</div>';

  content.innerHTML = reconHtml + pinsHtml;

  // Add delete listeners
  const delBtns = shadowRoot.querySelectorAll('.nt-del-btn');
  delBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.target.getAttribute('data-id');
      const updatedPins = currentPins.filter(p => p.id !== id);
      chrome.storage.local.set({ pins: updatedPins });
    });
  });
}

function copySummary() {
  if (currentPins.length < 2) {
    showToast("Need at least 2 pins to copy summary.", "error");
    return;
  }
  const reversed = [...currentPins].reverse();
  const v1 = reversed[0].parsedValue, v2 = reversed[1].parsedValue;
  const diff = Math.abs(v1 - v2);
  const avg = (v1 + v2) / 2;
  const pctDiff = avg === 0 ? (diff === 0 ? 0 : 100) : (diff / Math.abs(avg)) * 100;
  
  let text = `NumberTrace Reconciliation Summary\n`;
  text += `----------------------------------\n`;
  text += `Difference: ${diff.toLocaleString(undefined, {maximumFractionDigits:2})} (${pctDiff.toFixed(2)}%)\n\n`;
  text += `Value 1: ${reversed[0].rawText} (${reversed[0].title})\n`;
  text += `Value 2: ${reversed[1].rawText} (${reversed[1].title})\n`;
  
  navigator.clipboard.writeText(text).then(() => {
    const copyBtn = shadowRoot.getElementById('nt-copy');
    const originalText = copyBtn.textContent;
    copyBtn.textContent = 'Copied! ✓';
    copyBtn.style.background = '#2ecc71';
    setTimeout(() => {
      copyBtn.textContent = originalText;
      copyBtn.style.background = '#3498db';
    }, 2000);
  });
}
