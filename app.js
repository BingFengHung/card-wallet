// Card Wallet Pro - Core Application Logic

// State Management
let cards = [];
let activeCardId = null;
let wakeLock = null;

// DOM Elements
const elements = {
  cardsGrid: document.getElementById('cardsGrid'),
  emptyState: document.getElementById('emptyState'),
  cardCount: document.getElementById('cardCount'),
  
  // Refresh Header Button
  btnRefresh: document.getElementById('btnRefresh'),
  
  // Add Card Modal
  fabAdd: document.getElementById('fabAdd'),
  btnEmptyAdd: document.getElementById('btnEmptyAdd'),
  modalAddCard: document.getElementById('modalAddCard'),
  btnAddClose: document.getElementById('btnAddClose'),
  btnAddCancel: document.getElementById('btnAddCancel'),
  formAddCard: document.getElementById('formAddCard'),
  cardTitle: document.getElementById('cardTitle'),
  cardCode: document.getElementById('cardCode'),
  cardFormat: document.getElementById('cardFormat'),
  
  // Detail Modal
  modalDetail: document.getElementById('modalDetail'),
  btnDetailClose: document.getElementById('btnDetailClose'),
  btnDeleteCard: document.getElementById('btnDeleteCard'),
  detailCardTitle: document.getElementById('detailCardTitle'),
  detailCardName: document.getElementById('detailCardName'),
  detailCardFormatText: document.getElementById('detailCardFormatText'),
  detailCardNumberText: document.getElementById('detailCardNumberText'),
  detailCardPreview: document.getElementById('detailCardPreview'),
  canvasCodeRenderer: document.getElementById('canvasCodeRenderer'),
  imgCodeFallback: document.getElementById('imgCodeFallback'),
  wakeLockStatus: document.getElementById('wakeLockStatus'),
  wakeLockText: document.getElementById('wakeLockText'),
  
  // Toast
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toastMessage')
};

// Colors mapping for styles
const themeClasses = {
  aurora: 'theme-aurora',
  emerald: 'theme-emerald',
  sunset: 'theme-sunset',
  cyber: 'theme-cyber',
  lava: 'theme-lava'
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  loadCards();
  setupEventListeners();
  registerServiceWorker();
});

// Setup Event Listeners
function setupEventListeners() {
  // Opening forms
  elements.fabAdd.addEventListener('click', openAddModal);
  elements.btnEmptyAdd.addEventListener('click', openAddModal);
  
  // Closing forms
  elements.btnAddClose.addEventListener('click', closeAddModal);
  elements.btnAddCancel.addEventListener('click', closeAddModal);
  elements.btnDetailClose.addEventListener('click', closeDetailModal);
  
  // Form submission
  elements.formAddCard.addEventListener('submit', handleAddCardSubmit);
  
  // Delete action
  elements.btnDeleteCard.addEventListener('click', handleDeleteCard);
  
  // Cache reload trigger
  elements.btnRefresh.addEventListener('click', handleForceRefresh);
  
  // Close modals clicking on overlay background
  window.addEventListener('click', (e) => {
    if (e.target === elements.modalAddCard) closeAddModal();
    if (e.target === elements.modalDetail) closeDetailModal();
  });

  // Handle format dropdown help information
  elements.cardFormat.addEventListener('change', (e) => {
    const helpText = document.getElementById('formatHelp');
    const val = e.target.value;
    if (val === 'QR') {
      helpText.textContent = 'QR Codes are perfect for websites, emails, and complex text strings.';
    } else if (val === 'EAN13') {
      helpText.textContent = 'EAN-13 is a numeric-only format used worldwide for retail products. Must be exactly 12 or 13 digits.';
    } else {
      helpText.textContent = `Barcode ${val} supports standard alphanumeric codes. Ideal for membership/gym ID cards.`;
    }
  });

  // Re-acquire Wake Lock when window returns to focus
  document.addEventListener('visibilitychange', async () => {
    if (elements.modalDetail && !elements.modalDetail.classList.contains('hidden')) {
      if (document.visibilityState === 'visible') {
        await acquireWakeLock();
      } else {
        releaseWakeLock();
      }
    }
  });
}

// ----------------------------------------------------
// CARD DATA STORAGE MANAGEMENT (LocalStorage)
// ----------------------------------------------------

function loadCards() {
  try {
    const localData = localStorage.getItem('wallet_cards');
    cards = localData ? JSON.parse(localData) : [];
  } catch (err) {
    console.error('Error reading localStorage data:', err);
    cards = [];
    showToast('Failed to load local database.');
  }
  renderCardsGrid();
}

function saveCards() {
  try {
    localStorage.setItem('wallet_cards', JSON.stringify(cards));
    renderCardsGrid();
  } catch (err) {
    console.error('Error writing localStorage data:', err);
    showToast('Failed to save your card.');
  }
}

// Render list of cards on main dashboard
function renderCardsGrid() {
  elements.cardsGrid.innerHTML = '';
  elements.cardCount.textContent = `${cards.length} card${cards.length === 1 ? '' : 's'}`;
  
  if (cards.length === 0) {
    elements.emptyState.classList.remove('hidden');
    elements.cardsGrid.classList.add('hidden');
    return;
  }
  
  elements.emptyState.classList.add('hidden');
  elements.cardsGrid.classList.remove('hidden');
  
  cards.forEach(card => {
    const cardEl = document.createElement('div');
    cardEl.className = `wallet-card ${themeClasses[card.theme] || 'theme-aurora'}`;
    cardEl.dataset.id = card.id;
    
    // Nice formatting for displaying card number
    const formattedCode = formatCardNumberDisplay(card.code);
    const formatName = getFormatName(card.format);
    
    cardEl.innerHTML = `
      <div class="card-top">
        <span class="card-title-lbl">${escapeHTML(card.title)}</span>
        <span class="card-format-badge">${formatName}</span>
      </div>
      <div class="card-bottom">
        <span class="card-number-lbl">${escapeHTML(formattedCode)}</span>
        <div class="card-icon-svg">
          ${card.format === 'QR' ? getQRIcon() : getBarcodeIcon()}
        </div>
      </div>
    `;
    
    cardEl.addEventListener('click', () => openDetailModal(card.id));
    elements.cardsGrid.appendChild(cardEl);
  });
}

// Submit card creation
function handleAddCardSubmit(e) {
  e.preventDefault();
  
  const title = elements.cardTitle.value.trim();
  const code = elements.cardCode.value.trim();
  const format = elements.cardFormat.value;
  const theme = document.querySelector('input[name="cardTheme"]:checked')?.value || 'aurora';
  
  // Format check validation (especially for EAN13)
  if (format === 'EAN13') {
    const cleanDigits = code.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 12 || cleanDigits.length > 13) {
      showToast('EAN-13 barcodes require exactly 12 or 13 digits.');
      return;
    }
  }

  const newCard = {
    id: Date.now().toString(),
    title,
    code,
    format,
    theme,
    createdAt: new Date().toISOString()
  };
  
  cards.push(newCard);
  saveCards();
  closeAddModal();
  showToast(`Card "${title}" added successfully!`);
}

// Delete Card Functionality
function handleDeleteCard() {
  if (!activeCardId) return;
  
  const cardToDelete = cards.find(c => c.id === activeCardId);
  if (!cardToDelete) return;
  
  if (confirm(`Are you sure you want to delete "${cardToDelete.title}"?`)) {
    cards = cards.filter(c => c.id !== activeCardId);
    saveCards();
    closeDetailModal();
    showToast('Card deleted successfully.');
  }
}

// ----------------------------------------------------
// DETAIL MODAL & SCANNER CONTRAST MODE
// ----------------------------------------------------

async function openDetailModal(cardId) {
  const card = cards.find(c => c.id === cardId);
  if (!card) return;
  
  activeCardId = cardId;
  
  // Populate text fields
  elements.detailCardTitle.textContent = card.title;
  elements.detailCardName.textContent = card.title;
  elements.detailCardFormatText.textContent = getFormatName(card.format);
  elements.detailCardNumberText.textContent = formatCardNumberDisplay(card.code);
  
  // Set theme gradient matching the card
  elements.detailCardPreview.className = `card-preview ${themeClasses[card.theme] || 'theme-aurora'}`;
  
  // Toggle Visibility
  elements.modalDetail.classList.remove('hidden');
  
  // Attempt Wake Lock to maximize screen brightness and prevent dimming
  await acquireWakeLock();

  // Render Barcode / QR Code on canvas
  renderCodeImage(card.code, card.format);
}

function closeDetailModal() {
  elements.modalDetail.classList.add('hidden');
  activeCardId = null;
  releaseWakeLock();
}

// Draw code contents to White Canvas area
function renderCodeImage(code, format) {
  const canvas = elements.canvasCodeRenderer;
  const imgFallback = elements.imgCodeFallback;
  
  canvas.classList.remove('hidden');
  imgFallback.classList.add('hidden');
  
  // Set drawing dims
  const isQR = format === 'QR';
  canvas.width = isQR ? 256 : 320;
  canvas.height = isQR ? 256 : 140;
  
  if (isQR) {
    // Generate QR Code locally
    if (window.qrcode) {
      try {
        const qr = qrcode(0, 'M');
        qr.addData(code);
        qr.make();
        
        const ctx = canvas.getContext('2d');
        const modules = qr.getModuleCount();
        const size = Math.min(canvas.width, canvas.height);
        const cellSize = size / modules;
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000000';
        
        for (let row = 0; row < modules; row++) {
          for (let col = 0; col < modules; col++) {
            if (qr.isDark(row, col)) {
              ctx.fillRect(
                Math.round(col * cellSize),
                Math.round(row * cellSize),
                Math.ceil(cellSize),
                Math.ceil(cellSize)
              );
            }
          }
        }
      } catch (err) {
        console.error('Local QR rendering failed:', err);
        renderQRviaAPI(code);
      }
    } else {
      // Script failed fallback
      renderQRviaAPI(code);
    }
  } else {
    // Generate Barcode locally
    if (window.JsBarcode) {
      try {
        JsBarcode(canvas, code, {
          format: format,
          lineColor: "#000000",
          background: "#FFFFFF",
          width: format === 'EAN13' ? 2.2 : 1.8,
          height: 85,
          displayValue: true,
          font: "monospace",
          fontSize: 14,
          textMargin: 4,
          margin: 10
        });
      } catch (err) {
        console.error('Local Barcode rendering failed:', err);
        drawErrorText(canvas, `Format Error:\nInvalid value for ${getFormatName(format)}`);
      }
    } else {
      // Script library missing fallback
      drawCustom1DBarcodeFallback(canvas, code);
    }
  }
}

// Dynamic QR rendering helper via API (if offline/local script fails)
function renderQRviaAPI(code) {
  const canvas = elements.canvasCodeRenderer;
  const imgFallback = elements.imgCodeFallback;
  
  canvas.classList.add('hidden');
  imgFallback.classList.remove('hidden');
  
  // Use api.qrserver.com
  const sizeString = '250x250';
  imgFallback.src = `https://api.qrserver.com/v1/create-qr-code/?size=${sizeString}&data=${encodeURIComponent(code)}&ecc=M&color=000000&bgcolor=ffffff`;
  
  imgFallback.onerror = () => {
    imgFallback.classList.add('hidden');
    canvas.classList.remove('hidden');
    drawErrorText(canvas, "Offline fallback failed\nCould not fetch QR API");
  };
}

// Draw Error Details directly onto Canvas for user visual verification
function drawErrorText(canvas, text) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  ctx.fillStyle = '#ef4444';
  ctx.font = '14px Outfit';
  ctx.textAlign = 'center';
  
  const lines = text.split('\n');
  let startY = (canvas.height / 2) - ((lines.length - 1) * 10);
  lines.forEach((line, idx) => {
    ctx.fillText(line, canvas.width / 2, startY + (idx * 20));
  });
}

// Drawing simple visual bars fallback for barcode matching when script library fails offline
function drawCustom1DBarcodeFallback(canvas, text) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  ctx.fillStyle = '#000000';
  
  // Generate pseudo-unique barcode lines pattern based on content hash
  const hash = Array.from(text).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const startX = 25;
  const widthAvailable = canvas.width - 50;
  
  // Basic start guard lines
  ctx.fillRect(startX, 15, 2, 85);
  ctx.fillRect(startX + 3, 15, 2, 85);
  
  // Pseudo-pattern
  let x = startX + 8;
  let count = 0;
  while (x < startX + widthAvailable - 10) {
    const isWide = ((hash + count * 7) % 3) === 0;
    const barWidth = isWide ? 4 : 1.5;
    ctx.fillRect(x, 15, barWidth, 85);
    const spaceWidth = (((hash + count * 13) % 4) + 1) * 2;
    x += barWidth + spaceWidth;
    count++;
  }
  
  // End guard lines
  ctx.fillRect(startX + widthAvailable - 6, 15, 2, 85);
  ctx.fillRect(startX + widthAvailable - 3, 15, 2, 85);
  
  // Print Text
  ctx.fillStyle = '#374151';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text + " (offline visual)", canvas.width / 2, 120);
}

// ----------------------------------------------------
// BRIGHTNESS & SCREEN WAKE LOCK CONTROL
// ----------------------------------------------------

async function acquireWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      setWakeLockUIState(true);
      
      wakeLock.addEventListener('release', () => {
        setWakeLockUIState(false);
      });
    } catch (err) {
      console.warn('Wake Lock request failed:', err);
      setWakeLockUIState(false, 'Not Supported');
    }
  } else {
    setWakeLockUIState(false, 'Not Supported');
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    wakeLock.release()
      .then(() => {
        wakeLock = null;
      });
  }
}

function setWakeLockUIState(active, errorMsg = '') {
  const dot = elements.wakeLockStatus.querySelector('.status-dot');
  const text = elements.wakeLockText;
  
  if (active) {
    dot.className = 'status-dot pulsing';
    text.textContent = 'Keep-Screen-On active 🔆';
    elements.wakeLockStatus.style.borderColor = 'rgba(16, 185, 129, 0.2)';
  } else {
    dot.className = 'status-dot error';
    text.textContent = errorMsg ? `Dim Lock: ${errorMsg}` : 'Keep-Screen-On disabled';
    elements.wakeLockStatus.style.borderColor = 'rgba(239, 68, 68, 0.2)';
  }
}

// ----------------------------------------------------
// CACHE MANAGEMENT & FORCE REFRESH CONTROLS
// ----------------------------------------------------

async function handleForceRefresh() {
  elements.btnRefresh.classList.add('spinning');
  showToast('Purging cache & forcing application updates...');
  
  try {
    // 1. Delete all service worker caches
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(key => caches.delete(key)));
    }
    
    // 2. Unregister all service workers
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(reg => reg.unregister()));
    }
    
    // Simulate brief spin for user satisfaction
    setTimeout(() => {
      window.location.reload(true);
    }, 800);
    
  } catch (err) {
    console.error('Error clearing cache:', err);
    showToast('Failed to clear cache. Reloading window...');
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  }
}

// ----------------------------------------------------
// HELPER UTILITIES
// ----------------------------------------------------

function openAddModal() {
  elements.modalAddCard.classList.remove('hidden');
  elements.cardTitle.focus();
}

function closeAddModal() {
  elements.modalAddCard.classList.add('hidden');
  elements.formAddCard.reset();
  document.getElementById('formatHelp').textContent = 'QR Codes are perfect for websites and text. Barcodes work best for physical scanners.';
}

function formatCardNumberDisplay(code) {
  // Format string spacing for elegant display representation
  const clean = code.trim().replace(/\s+/g, '');
  if (clean.length > 8) {
    // Visual spacing grouping elements
    return clean.replace(/(.{4})/g, '$1 ').trim();
  }
  return code;
}

function getFormatName(format) {
  switch (format) {
    case 'QR': return 'QR Code';
    case 'CODE128': return 'Code 128';
    case 'CODE39': return 'Code 39';
    case 'EAN13': return 'EAN-13';
    default: return format;
  }
}

function escapeHTML(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(message) {
  elements.toastMessage.textContent = message;
  elements.toast.classList.remove('hidden');
  
  // Reset auto closing timers
  if (window.toastTimeout) clearTimeout(window.toastTimeout);
  
  window.toastTimeout = setTimeout(() => {
    elements.toast.classList.add('hidden');
  }, 3500);
}

// ----------------------------------------------------
// ASSETS - INLINE SVG GRAPHICS
// ----------------------------------------------------

function getQRIcon() {
  return `
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 15h6v6H3v-6zm2 2v2h2v-2H5zm10-2h2v2h-2v-2zm2 2h2v2h-2v-2zm-2 2h2v2h-2v-2zm-2-2h2v2h-2v-2zm0 4h2v2h-2v-2zm4 0h2v2h-2v-2zM10 5h2v2h-2V5zm0 4h2v2h-2V9zm2 2h2v2h-2v-2zm-2 2h2v2h-2v-2zm4 0h2v2h-2v-2zm-4 4h2v2h-2v-2z"/>
    </svg>
  `;
}

function getBarcodeIcon() {
  return `
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M2 4h2v16H2V4zm3 0h1v16H5V4zm3 0h2v16H8V4zm4 0h1v16h-1V4zm2 0h3v16h-3V4zm5 0h1v16h-1V4zm2 0h1v16h-1V4z"/>
    </svg>
  `;
}

// PWA Service Worker Registration
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(reg => {
          console.log('PWA Service Worker registered with scope: ', reg.scope);
          // Light up refresh button indicator if update is available
          reg.onupdatefound = () => {
            elements.refreshIndicator.style.opacity = '1';
          };
        })
        .catch(err => {
          console.error('Service Worker registration failed: ', err);
        });
    });
  }
}
