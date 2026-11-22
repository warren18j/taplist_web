/**
 * Hoppy Journey Brewing — Admin Application
 * Simple, reliable tap list editor with image upload.
 * Loads from beers.json as the source of truth.
 */

(function() {
  'use strict';

  // State
  let taps = [];
  const CONFIG = {
    storageKey: 'hoppy-journey-taps',
    defaultDataUrl: 'beers.json',
    imageUploadEndpoint: null // Client-side only, no server endpoint
  };

  // DOM Elements
  const tapList = document.getElementById('tap-list');
  const btnAddTap = document.getElementById('btn-add-tap');
  const btnDownload = document.getElementById('btn-download');
  const btnSaveLocal = document.getElementById('btn-save-local');

  function generateId() { return `tap-${Date.now()}`; }

  // Load beers.json as the primary source of truth
  async function loadData() {
    try {
      const resp = await fetch(CONFIG.defaultDataUrl, { cache: 'no-cache' });
      if (!resp.ok) throw new Error('Failed to load beers.json');
      taps = await resp.json();

      // Merge any unsaved local changes
      const stored = localStorage.getItem(CONFIG.storageKey);
      if (stored) {
        const localTaps = JSON.parse(stored);
        localTaps.forEach(localTap => {
          const match = taps.find(t => t.tap === localTap.tap);
          if (match) Object.assign(match, localTap);
        });
      }

      renderAll();
    } catch(e) {
      console.error('Failed to load tap data:', e);
      tapList.innerHTML = '<p style="color: red;">Could not load beers.json. Check console.</p>';
    }
  }

  function renderAll() {
    tapList.innerHTML = '';
    if (!taps.length) {
      tapList.innerHTML = '<p style="color: #888;">No taps found in beers.json</p>';
      return;
    }
    taps.forEach((beer, index) => {
      const div = document.createElement('div');
      div.className = 'tap';

      const hasImage = beer.image && beer.image.trim();
      const imagePreview = hasImage
        ? `<img src="assets/images/${escapeHtml(beer.image)}" alt="${escapeHtml(beer.name)}" class="tap-image-preview" style="max-width: 150px; margin-bottom: 10px;">`
        : '<p class="no-image" style="color: #888; font-size: 0.9em;">No image</p>';

      div.innerHTML = `
        <h2>Tap ${beer.tap || index + 1}</h2>
        ${imagePreview}
        <input type="file" name="image-upload" accept="image/*" data-tap="${beer.tap || index + 1}" style="margin-bottom: 10px;">
        Beer Name: <input name="name" value="${escapeHtml(beer.name || '')}" data-tap="${beer.tap || index + 1}">
        Style: <input name="style" value="${escapeHtml(beer.style || '')}" data-tap="${beer.tap || index + 1}">
        ABV: <input name="abv" value="${escapeHtml(beer.abv || '')}" data-tap="${beer.tap || index + 1}">
        Description: <textarea name="description" data-tap="${beer.tap || index + 1}">${escapeHtml(beer.description || '')}</textarea>
        <button type="button" class="btn-delete" data-tap="${beer.tap || index + 1}">Delete Tap</button>
      `;
      tapList.appendChild(div);
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Handle image upload - creates a data URL preview and stores filename
  function handleImageUpload(input) {
    const file = input.files[0];
    if (!file) return;

    const tapNum = Number(input.dataset.tap);
    const tap = taps.find(t => t.tap === tapNum);
    if (!tap) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file.');
      input.value = '';
      return;
    }

    // Create object URL for preview
    const url = URL.createObjectURL(file);

    // Update preview immediately
    const tapDiv = input.closest('.tap');
    if (tapDiv) {
      const existingPreview = tapDiv.querySelector('.tap-image-preview, .no-image');
      if (existingPreview) existingPreview.remove();

      const img = document.createElement('img');
      img.src = url;
      img.alt = tap.name || 'Beer';
      img.className = 'tap-image-preview';
      img.style.maxWidth = '150px';
      img.style.marginBottom = '10px';
      tapDiv.insertBefore(img, tapDiv.querySelector('input[name="image-upload"]').nextSibling);
    }

    // Store file info in tap object for later download
    tap._imageFile = file;
    tap.image = file.name; // Use original filename

    showToast(`Image "${file.name}" selected for Tap ${tapNum}. Download beers.json and add this file to assets/images/`, 'info');
  }

  function showToast(message, type = 'info') {
    // Remove existing toasts
    document.querySelectorAll('.toast').forEach(t => t.remove());

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed; bottom: 20px; right: 20px; z-index: 1000;
      padding: 12px 20px; border-radius: 4px; color: white;
      background: ${type === 'error' ? '#c00' : '#333'};
      box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 5000);
  }

  // Event Handlers
  tapList.addEventListener('input', (e) => {
    const tapNum = Number(e.target.dataset.tap);
    const tap = taps.find(t => t.tap === tapNum);
    if (tap && e.target.name !== 'image-upload') {
      tap[e.target.name] = e.target.value;
    }
  });

  tapList.addEventListener('change', (e) => {
    if (e.target.name === 'image-upload') {
      handleImageUpload(e.target);
    }
  });

  btnAddTap.addEventListener('click', () => {
    const nextTap = Math.max(0, ...taps.map(t => t.tap || 0)) + 1;
    taps.push({ tap: nextTap, name: '', style: '', abv: '', description: '', image: '' });
    renderAll();
  });

  tapList.addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-delete')) {
      const tapNum = Number(e.target.dataset.tap);
      taps = taps.filter(t => t.tap !== tapNum);
      taps.sort((a,b) => a.tap - b.tap).forEach((t, i) => t.tap = i + 1);
      renderAll();
    }
  });

  btnSaveLocal.addEventListener('click', () => {
    // Save current state (without file objects) to localStorage
    const saveData = taps.map(t => {
      const { _imageFile, ...rest } = t;
      return rest;
    });
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(saveData));
    showToast('Saved to browser!', 'success');
  });

  btnDownload.addEventListener('click', () => {
    // Export only taps that have a name
    const exportData = taps.filter(t => t.name && t.name.trim()).map(t => ({
      tap: t.tap,
      type: t.type || 'beer',
      name: t.name,
      style: t.style,
      abv: t.abv,
      ibu: t.ibu || '',
      description: t.description,
      image: t.image || '',
      handle: t.handle || ''
    }));

    if (!exportData.length) {
      alert('No taps with names to export!');
      return;
    }

    // Download beers.json
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'beers.json';
    a.click();
    URL.revokeObjectURL(url);

    // Also trigger download of any new images
    let imagesDownloaded = 0;
    taps.forEach(t => {
      if (t._imageFile) {
        const imgUrl = URL.createObjectURL(t._imageFile);
        const imgA = document.createElement('a');
        imgA.href = imgUrl;
        imgA.download = t.image;
        imgA.click();
        imagesDownloaded++;
      }
    });

    // Clear localStorage after successful download
    localStorage.removeItem(CONFIG.storageKey);

    const msg = imagesDownloaded
      ? `Downloaded beers.json + ${imagesDownloaded} image(s)! Add the image files to assets/images/ and push to publish.`
      : 'Downloaded beers.json! Replace the file in your repo and push to publish.';
    showToast(msg, 'success');
  });

  // Password Logic
  const SAVED_PASSWORD_KEY = 'hoppy-admin-password-v1';
  window.AdminHelper = {
    changePassword: () => {
      const pwd = prompt('Enter new password (leave blank to remove):');
      if (pwd === null) return;
      if (pwd === '') localStorage.removeItem(SAVED_PASSWORD_KEY);
      else localStorage.setItem(SAVED_PASSWORD_KEY, pwd);
      alert('Password updated.');
    }
  };

  loadData();
})();