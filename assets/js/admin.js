/**
 * Hoppy Journey Brewing — Admin Application
 * Browser-based tap list editor with localStorage persistence and JSON export
 */

(function() {
  'use strict';

  // ============================================================
  // Configuration & Constants
  // ============================================================
  const CONFIG = {
    storageKey: 'hoppy-journey-taps',
    defaultDataUrl: 'beers.json',
    maxTaps: 20,
    validTypes: ['beer', 'soda', 'sparkling_water'],
    imageExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
  };

  const TYPE_LABELS = {
    beer: 'Beer',
    soda: 'Soda',
    sparkling_water: 'Sparkling Water',
  };

  const TYPE_COLORS = {
    beer: 'var(--color-amber)',
    soda: 'var(--color-copper-accent)',
    sparkling_water: '#4aa3ff',
  };

  // ============================================================
  // State
  // ============================================================
  let taps = [];
  let nextTapId = 1;
  let draggedElement = null;

  // ============================================================
  // DOM Elements
  // ============================================================
  const tapList = document.getElementById('tap-list');
  const emptyTaps = document.getElementById('empty-taps');
  const tapForm = document.getElementById('tap-form');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const tapCount = document.getElementById('tap-count');
  const btnAddTap = document.getElementById('btn-add-tap');
  const btnDownload = document.getElementById('btn-download');
  const btnSaveLocal = document.getElementById('btn-save-local');
  const fileImport = document.getElementById('file-import');
  const btnReset = document.getElementById('btn-reset');
  const confirmModal = document.getElementById('confirm-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalDescription = document.getElementById('modal-description');
  const modalCancel = document.querySelector('.modal-cancel');
  const modalConfirm = document.querySelector('.modal-confirm');
  const toastContainer = document.getElementById('toast-container');

  let modalResolve = null;

  // ============================================================
  // Utility Functions
  // ============================================================
  function generateId() {
    return `tap-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.innerHTML = `
      <span class="toast-message">${message}</span>
      <button class="toast-close" aria-label="Dismiss">&times;</button>
    `;

    toast.querySelector('.toast-close').addEventListener('click', () => {
      toast.classList.add('hiding');
      setTimeout(() => toast.remove(), 300);
    });

    toastContainer.appendChild(toast);

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 300);
      }
    }, 5000);
  }

  function updateStatus(ready, message) {
    if (statusDot) {
      statusDot.className = 'status-dot ' + (ready ? 'ready' : 'warning');
    }
    if (statusText) statusText.textContent = message;
  }

  function updateTapCount() {
    const count = taps.filter(t => t.name && t.name.trim()).length;
    if (tapCount) tapCount.textContent = `${count} tap${count !== 1 ? 's' : ''} configured`;
  }

  function toggleEmptyState() {
    const hasTaps = taps.length > 0;
    if (emptyTaps) emptyTaps.style.display = hasTaps ? 'none' : 'block';
    if (tapList) tapList.style.display = hasTaps ? 'flex' : 'none';
  }

  // ============================================================
  // Data Loading & Persistence
  // ============================================================
  async function loadDefaultData() {
    try {
      const response = await fetch(CONFIG.defaultDataUrl, { cache: 'no-cache' });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) return data;
      }
    } catch (e) {
      console.warn('Could not load default data:', e);
    }
    return getDefaultTemplate();
  }

  function getDefaultTemplate() {
    return [
      { id: generateId(), tap: 1, type: 'beer', name: '', style: '', abv: '', ibu: '', description: '', image: '', handle: '' },
      { id: generateId(), tap: 2, type: 'beer', name: '', style: '', abv: '', ibu: '', description: '', image: '', handle: '' },
      { id: generateId(), tap: 3, type: 'beer', name: '', style: '', abv: '', ibu: '', description: '', image: '', handle: '' },
      { id: generateId(), tap: 4, type: 'beer', name: '', style: '', abv: '', ibu: '', description: '', image: '', handle: '' },
      { id: generateId(), tap: 5, type: 'soda', name: '', style: '', abv: '0.0%', ibu: '', description: '', image: '', handle: '' },
      { id: generateId(), tap: 6, type: 'sparkling_water', name: '', style: '', abv: '0.0%', ibu: '', description: '', image: '', handle: '' },
    ];
  }

  function loadFromStorage() {
    try {
      const stored = localStorage.getItem(CONFIG.storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure all taps have IDs
          return parsed.map(t => ({
            ...t,
            id: t.id || generateId(),
            tap: Number(t.tap) || taps.length + 1,
          }));
        }
      }
    } catch (e) {
      console.warn('Failed to load from localStorage:', e);
    }
    return null;
  }

  function saveToStorage() {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(taps));
      showToast('Saved to browser storage', 'success');
      updateStatus(true, 'Saved locally');
    } catch (e) {
      console.error('Failed to save to localStorage:', e);
      showToast('Failed to save to browser', 'error');
      updateStatus(false, 'Save failed');
    }
  }

  async function loadInitialData() {
    updateStatus(false, 'Loading…');

    // Try localStorage first
    const stored = loadFromStorage();
    if (stored) {
      taps = stored;
      renderAll();
      updateStatus(true, 'Loaded from browser');
      showToast('Loaded saved tap list', 'info');
      return;
    }

    // Fall back to default data
    try {
      const defaults = await loadDefaultData();
      taps = defaults.map((t, i) => ({
        ...t,
        id: t.id || generateId(),
        tap: t.tap || i + 1,
      }));
      renderAll();
      updateStatus(true, 'Loaded defaults');
    } catch (e) {
      console.error('Failed to load initial data:', e);
      taps = getDefaultTemplate();
      renderAll();
      updateStatus(false, 'Using empty template');
    }
  }

  // ============================================================
  // Rendering
  // ============================================================
  function createTapElement(tap) {
    const template = document.getElementById('tap-row-template');
    const clone = template.content.cloneNode(true);
    const article = clone.querySelector('.tap-row');
    article.dataset.tap = tap.id;

    // Set tap number
    const tapNum = clone.querySelector('.tap-num');
    tapNum.textContent = tap.tap;

    // Set type badge
    const typeBadge = clone.querySelector('.tap-row-type');
    typeBadge.dataset.type = tap.type;
    typeBadge.textContent = TYPE_LABELS[tap.type] || tap.type;

    // Populate fields
    const fields = [
      { name: 'name', selector: 'input[name="name"]', value: tap.name || '' },
      { name: 'style', selector: 'input[name="style"]', value: tap.style || '' },
      { name: 'type', selector: 'select[name="type"]', value: tap.type || 'beer' },
      { name: 'abv', selector: 'input[name="abv"]', value: tap.abv || '' },
      { name: 'ibu', selector: 'input[name="ibu"]', value: tap.ibu || '' },
      { name: 'tap', selector: 'input[name="tap"]', value: tap.tap || '' },
      { name: 'image', selector: 'input[name="image"]', value: tap.image || '' },
      { name: 'handle', selector: 'input[name="handle"]', value: tap.handle || '' },
      { name: 'description', selector: 'textarea[name="description"]', value: tap.description || '' },
    ];

    fields.forEach(f => {
      const el = clone.querySelector(f.selector);
      if (el) {
        // Replace {index} in IDs with unique ID
        el.id = el.id.replace('{index}', tap.id);
        const label = clone.querySelector(`label[for="${el.id.replace(tap.id, '{index')}"]`);
        if (label) label.htmlFor = el.id;
        el.value = f.value;
        // Add data attribute for easy lookup
        el.dataset.field = f.name;
        el.dataset.tapId = tap.id;
      }
    });

    // Event listeners
    article.querySelector('.btn-delete').addEventListener('click', () => confirmDelete(tap.id));
    article.querySelector('.btn-duplicate').addEventListener('click', () => duplicateTap(tap.id));

    // Drag handle
    const handle = article.querySelector('.tap-row-handle');
    handle.addEventListener('mousedown', (e) => startDrag(e, tap.id));
    handle.addEventListener('touchstart', (e) => startDrag(e, tap.id), { passive: true });

    // Input change handlers
    article.querySelectorAll('input, select, textarea').forEach(input => {
      input.addEventListener('change', debounce(() => onFieldChange(tap.id), 150));
      input.addEventListener('input', debounce(() => onFieldChange(tap.id), 150));
    });

    // Tap number change -> reorder
    const tapNumInput = article.querySelector('input[name="tap"]');
    tapNumInput.addEventListener('change', () => reorderTaps());

    // Type change -> update badge
    const typeSelect = article.querySelector('select[name="type"]');
    typeSelect.addEventListener('change', () => {
      const badge = article.querySelector('.tap-row-type');
      badge.dataset.type = typeSelect.value;
      badge.textContent = TYPE_LABELS[typeSelect.value] || typeSelect.value;
    });

    return article;
  }

  function renderAll() {
    // Sort by tap number
    taps.sort((a, b) => (a.tap || 0) - (b.tap || 0));

    // Clear and re-render
    tapList.innerHTML = '';
    taps.forEach(tap => {
      const el = createTapElement(tap);
      tapList.appendChild(el);
    });

    toggleEmptyState();
    updateTapCount();
    updateNextTapNumber();
  }

  function updateNextTapNumber() {
    const used = new Set(taps.map(t => t.tap).filter(n => n > 0));
    let next = 1;
    while (used.has(next)) next++;
    nextTapId = next;
  }

  function onFieldChange(tapId) {
    const article = tapList.querySelector(`[data-tap="${tapId}"]`);
    if (!article) return;

    const tap = taps.find(t => t.id === tapId);
    if (!tap) return;

    // Update tap object from form
    article.querySelectorAll('input, select, textarea').forEach(input => {
      const field = input.dataset.field;
      if (field) {
        let value = input.value;
        if (input.type === 'number') value = value ? Number(value) : '';
        tap[field] = value;
      }
    });

    // Update tap number display
    const tapNum = article.querySelector('.tap-num');
    if (tapNum) tapNum.textContent = tap.tap || '—';

    updateNextTapNumber();
    updateStatus(true, 'Unsaved changes');
  }

  // ============================================================
  // Tap Management
  // ============================================================
  function addTap() {
    if (taps.length >= CONFIG.maxTaps) {
      showToast(`Maximum ${CONFIG.maxTaps} taps reached`, 'warning');
      return;
    }

    const newTap = {
      id: generateId(),
      tap: nextTapId,
      type: 'beer',
      name: '',
      style: '',
      abv: '',
      ibu: '',
      description: '',
      image: '',
      handle: '',
    };

    taps.push(newTap);
    const el = createTapElement(newTap);
    tapList.appendChild(el);

    // Scroll to new tap
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Focus name field
    setTimeout(() => {
      const nameInput = el.querySelector('input[name="name"]');
      if (nameInput) nameInput.focus();
    }, 100);

    toggleEmptyState();
    updateTapCount();
    updateNextTapNumber();
    updateStatus(true, 'Unsaved changes');
    showToast('Tap added', 'success');
  }

  function duplicateTap(tapId) {
    if (taps.length >= CONFIG.maxTaps) {
      showToast(`Maximum ${CONFIG.maxTaps} taps reached`, 'warning');
      return;
    }

    const index = taps.findIndex(t => t.id === tapId);
    if (index === -1) return;

    const original = taps[index];
    const duplicate = {
      ...original,
      id: generateId(),
      tap: nextTapId,
      name: original.name ? `${original.name} (copy)` : '',
    };

    taps.splice(index + 1, 0, duplicate);
    renderAll();

    // Scroll to duplicate
    const newEl = tapList.querySelector(`[data-tap="${duplicate.id}"]`);
    if (newEl) newEl.scrollIntoView({ behavior: 'smooth', block: 'center' });

    updateStatus(true, 'Unsaved changes');
    showToast('Tap duplicated', 'success');
  }

  function confirmDelete(tapId) {
    const tap = taps.find(t => t.id === tapId);
    if (!tap) return;

    modalTitle.textContent = 'Delete Tap?';
    modalDescription.textContent = tap.name
      ? `Remove "${tap.name}" (Tap ${tap.tap})? This cannot be undone.`
      : `Remove empty Tap ${tap.tap}?`;

    modalConfirm.onclick = () => {
      deleteTap(tapId);
      confirmModal.close();
    };

    confirmModal.showModal();
  }

  function deleteTap(tapId) {
    taps = taps.filter(t => t.id !== tapId);
    renderAll();
    updateStatus(true, 'Unsaved changes');
    showToast('Tap deleted', 'success');
  }

  function reorderTaps() {
    // Re-sort by tap number
    taps.sort((a, b) => (a.tap || 0) - (b.tap || 0));
    renderAll();
    updateStatus(true, 'Unsaved changes');
  }

  // ============================================================
  // Drag and Drop Reordering
  // ============================================================
  function startDrag(e, tapId) {
    draggedElement = tapId;
    const article = tapList.querySelector(`[data-tap="${tapId}"]`);
    if (article) {
      article.classList.add('dragging');
      article.style.opacity = '0.5';
    }
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
    document.addEventListener('touchmove', onDragMove, { passive: true });
    document.addEventListener('touchend', onDragEnd);
  }

  function onDragMove(e) {
    if (!draggedElement) return;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const articles = [...tapList.querySelectorAll('.tap-row:not(.dragging)')];

    for (const article of articles) {
      const rect = article.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        tapList.insertBefore(tapList.querySelector('.dragging'), article);
        break;
      }
    }
  }

  function onDragEnd() {
    if (!draggedElement) return;

    const article = tapList.querySelector('.dragging');
    if (article) {
      article.classList.remove('dragging');
      article.style.opacity = '';
    }

    // Update tap numbers based on new order
    const newOrder = [...tapList.querySelectorAll('.tap-row')].map(el => el.dataset.tap);
    taps = newOrder.map(id => taps.find(t => t.id === id)).filter(Boolean);
    taps.forEach((tap, i) => { tap.tap = i + 1; });

    renderAll();
    updateStatus(true, 'Unsaved changes');

    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
    document.removeEventListener('touchmove', onDragMove);
    document.removeEventListener('touchend', onDragEnd);
    draggedElement = null;
  }

  // ============================================================
  // Import / Export
  // ============================================================
  function downloadJSON() {
    // Prepare clean data for export (no internal IDs)
    const exportData = taps.map(t => ({
      tap: t.tap,
      type: t.type,
      name: t.name,
      style: t.style,
      abv: t.abv,
      ibu: t.ibu,
      description: t.description,
      image: t.image,
      handle: t.handle,
    })).filter(t => t.name && t.name.trim()); // Only export taps with names

    if (exportData.length === 0) {
      showToast('No taps with names to export', 'warning');
      return;
    }

    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'beers.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`Downloaded ${exportData.length} tap${exportData.length !== 1 ? 's' : ''} as beers.json`, 'success');
  }

  function handleFileImport(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (!Array.isArray(data)) throw new Error('Expected array');

        // Validate and normalize
        const imported = data.map((item, i) => ({
          id: generateId(),
          tap: Number(item.tap) || i + 1,
          type: CONFIG.validTypes.includes(item.type) ? item.type : 'beer',
          name: item.name || '',
          style: item.style || '',
          abv: item.abv || '',
          ibu: item.ibu || '',
          description: item.description || '',
          image: item.image || '',
          handle: item.handle || '',
        }));

        // Confirm if replacing existing
        if (taps.some(t => t.name && t.name.trim())) {
          modalTitle.textContent = 'Replace Current Taps?';
          modalDescription.textContent = `Import ${imported.length} tap${imported.length !== 1 ? 's' : ''} from ${file.name}? This will replace your current tap list.`;
          modalConfirm.onclick = () => {
            taps = imported;
            renderAll();
            updateStatus(true, 'Unsaved changes');
            showToast(`Imported ${imported.length} tap${imported.length !== 1 ? 's' : ''}`, 'success');
            confirmModal.close();
          };
          confirmModal.showModal();
        } else {
          taps = imported;
          renderAll();
          updateStatus(true, 'Unsaved changes');
          showToast(`Imported ${imported.length} tap${imported.length !== 1 ? 's' : ''}`, 'success');
        }
      } catch (err) {
        console.error('Import error:', err);
        showToast(`Invalid JSON file: ${err.message}`, 'error');
      } finally {
        e.target.value = ''; // Reset for future imports
      }
    };
    reader.readAsText(file);
  }

  function resetToDefaults() {
    modalTitle.textContent = 'Reset to Defaults?';
    modalDescription.textContent = 'This will replace your current tap list with the default 6-tap template. Any unsaved changes will be lost.';
    modalConfirm.onclick = async () => {
      const defaults = await loadDefaultData();
      taps = defaults.map((t, i) => ({
        ...t,
        id: generateId(),
        tap: t.tap || i + 1,
      }));
      renderAll();
      updateStatus(true, 'Unsaved changes');
      showToast('Reset to default template', 'info');
      confirmModal.close();
    };
    confirmModal.showModal();
  }

  // ============================================================
  // Modal Handling
  // ============================================================
  function setupModal() {
    modalCancel.addEventListener('click', () => confirmModal.close());
    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) confirmModal.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && confirmModal.open) confirmModal.close();
    });
  }

  // ============================================================
  // Event Listeners
  // ============================================================
  function setupEventListeners() {
    // Add tap
    btnAddTap.addEventListener('click', addTap);

    // Download
    btnDownload.addEventListener('click', downloadJSON);

    // Save to localStorage
    btnSaveLocal.addEventListener('click', saveToStorage);

    // Import
    fileImport.addEventListener('change', handleFileImport);

    // Reset
    btnReset.addEventListener('click', resetToDefaults);

    // Auto-save on change (debounced)
    const autoSave = debounce(() => {
      if (taps.some(t => t.name && t.name.trim())) {
        saveToStorage();
      }
    }, 2000);

    // We'll attach this in onFieldChange
    window.addEventListener('tap-changed', autoSave);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Ctrl/Cmd + S to save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveToStorage();
      }
      // Ctrl/Cmd + Enter to download
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        downloadJSON();
      }
      // 'a' key to add tap (when not in input)
      if (e.key === 'a' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        addTap();
      }
    });
  }

  // ============================================================
  // Initialize
  // ============================================================
  function init() {
    setupModal();
    setupEventListeners();
    loadInitialData();

    // Handle beforeunload warning
    window.addEventListener('beforeunload', (e) => {
      const hasUnsaved = taps.some(t => t.name && t.name.trim()) &&
        JSON.stringify(taps) !== localStorage.getItem(CONFIG.storageKey);
      if (hasUnsaved) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // Expose for debugging
    window.AdminApp = {
      getTaps: () => taps,
      addTap,
      downloadJSON,
      saveToStorage,
      resetToDefaults,
    };
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();