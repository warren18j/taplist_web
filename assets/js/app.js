/**
 * Hoppy Journey Brewing — Taplist Application
 * Client-side rendering of beers.json for GitHub Pages
 */

(function() {
  'use strict';

  // Configuration
  const CONFIG = {
    dataUrl: 'beers.json',
    maxTaps: 6,
    refreshInterval: 30000, // 30 seconds
  };

  // State
  let beers = [];
  let refreshTimer = null;

  // DOM Elements
  const tapGrid = document.getElementById('tap-grid');
  const lastUpdatedEl = document.getElementById('last-updated');
  const loadingEl = document.getElementById('loading');
  const errorEl = document.getElementById('error-state');

  /**
   * Format date for display
   */
  function formatLastUpdated(date) {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }

  /**
   * Update last updated timestamp
   */
  function updateTimestamp() {
    if (lastUpdatedEl) {
      lastUpdatedEl.textContent = `Last updated: ${formatLastUpdated(new Date())}`;
    }
  }

  /**
   * Show/hide loading state
   */
  function setLoading(show) {
    if (loadingEl) loadingEl.style.display = show ? 'flex' : 'none';
    if (tapGrid) tapGrid.style.display = show ? 'none' : 'grid';
  }

  /**
   * Show error state
   */
  function showError(message) {
    setLoading(false);
    if (errorEl) {
      errorEl.querySelector('p').textContent = message;
      errorEl.style.display = 'block';
    }
  }

  /**
   * Create tap badge element
   */
  function createTapBadge(tapNumber) {
    const badge = document.createElement('div');
    badge.className = 'tap-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = tapNumber;
    return badge;
  }

  /**
   * Create beer image element
   */
  function createBeerImage(beer) {
    const wrapper = document.createElement('div');
    wrapper.className = 'tap-image-wrapper';

    const img = document.createElement('img');
    img.className = 'tap-image';
    img.src = `assets/images/${beer.image}`;
    img.alt = `${beer.name} — ${beer.style}`;
    img.loading = 'lazy';
    img.width = 400;
    img.height = 400;

    // Handle image load error
    img.onerror = () => {
      img.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"%3E%3Crect fill="%232e2e2b" width="400" height="400"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%237a756b" font-family="Georgia" font-size="16"%3ENo Image%3C/text%3E%3C/svg%3E';
    };

    wrapper.appendChild(img);
    return wrapper;
  }

  /**
   * Create details row (ABV, IBU, etc.)
   */
  function createDetails(beer) {
    const details = document.createElement('div');
    details.className = 'tap-details';

    const items = [];

    if (beer.type === 'beer') {
      if (beer.abv) {
        const abv = document.createElement('span');
        abv.className = 'detail-item detail-abv';
        abv.textContent = beer.abv.replace('%', '') + '% ABV';
        items.push(abv);
      }
      if (beer.ibu) {
        const ibu = document.createElement('span');
        ibu.className = 'detail-item detail-ibu';
        ibu.textContent = beer.ibu + ' IBU';
        items.push(ibu);
      }
    } else if (beer.type === 'soda' || beer.type === 'sparkling_water') {
      const zero = document.createElement('span');
      zero.className = 'detail-item detail-zero';
      zero.textContent = '0.0% Alcohol';
      items.push(zero);

      if (beer.type === 'soda') {
        const style = document.createElement('span');
        style.className = 'detail-item';
        style.style.color = 'var(--color-copper-accent)';
        style.textContent = 'Soda';
        items.push(style);
      } else {
        const style = document.createElement('span');
        style.className = 'detail-item';
        style.style.color = '#4aa3ff';
        style.textContent = 'Sparkling Water';
        items.push(style);
      }
    }

    items.forEach(item => details.appendChild(item));
    return details;
  }

  /**
   * Create a single tap card
   */
  function createTapCard(beer, index) {
    const card = document.createElement('article');
    card.className = 'tap-card';
    card.dataset.type = beer.type;
    card.dataset.tap = beer.tap;

    // Empty tap handling
    if (!beer.name || beer.name.trim() === '') {
      card.classList.add('empty');
      card.innerHTML = '';
      return card;
    }

    // Beer image wrapper
    const imageWrapper = createBeerImage(beer);

    // Tap number label (above the beer image, in the card header)
    const tapLabel = document.createElement('div');
    tapLabel.className = 'tap-label';
    tapLabel.textContent = `TAP ${beer.tap}`;
    tapLabel.setAttribute('aria-hidden', 'true');

    // Append tap label before image so it sits above the image card section
    card.appendChild(tapLabel);

    // Beer image
    card.appendChild(imageWrapper);

    // Content wrapper
    const content = document.createElement('div');
    content.className = 'tap-content';

    // Name
    const name = document.createElement('h2');
    name.className = 'tap-name';

    // Check for NITRO prefix
    if (beer.name && beer.name.startsWith('NITRO-')) {
      const nitroPrefix = document.createElement('span');
      nitroPrefix.className = 'nitro-prefix';
      nitroPrefix.textContent = 'NITRO';
      name.appendChild(nitroPrefix);

      const beerName = document.createElement('span');
      beerName.textContent = beer.name.replace('NITRO-', '').trim();
      name.appendChild(beerName);
    } else {
      name.textContent = beer.name;
    }

    content.appendChild(name);

    // Style
    const style = document.createElement('p');
    style.className = 'tap-style';
    style.textContent = beer.style;
    content.appendChild(style);

    // Details (ABV, IBU, etc.)
    content.appendChild(createDetails(beer));

    // Description
    if (beer.description) {
      const desc = document.createElement('p');
      desc.className = 'tap-description';
      desc.textContent = beer.description;
      content.appendChild(desc);
    }

    card.appendChild(content);
    return card;
  }

  /**
   * Render all taps to the grid
   */
  function renderTaplist() {
    if (!tapGrid) return;

    // Clear grid
    tapGrid.innerHTML = '';

    // Sort by tap number
    const sorted = [...beers].sort((a, b) => (a.tap || 0) - (b.tap || 0));

    // Ensure we have exactly maxTaps entries (pad with empty if needed)
    while (sorted.length < CONFIG.maxTaps) {
      sorted.push({ tap: sorted.length + 1, type: 'beer', name: '', style: '', abv: '', ibu: '', description: '', image: '', handle: '' });
    }

    // Render each tap
    sorted.slice(0, CONFIG.maxTaps).forEach((beer, index) => {
      const card = createTapCard(beer, index);
      tapGrid.appendChild(card);
    });

    updateTimestamp();
    setLoading(false);
  }

  /**
   * Fetch beer data from JSON
   */
  async function fetchBeers() {
    setLoading(true);
    if (errorEl) errorEl.style.display = 'none';

    try {
      const response = await fetch(CONFIG.dataUrl, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error('Invalid data format: expected array');
      }

      beers = data;
      renderTaplist();
    } catch (error) {
      console.error('Failed to load taplist:', error);
      showError(`Failed to load taplist: ${error.message}. Please check that beers.json exists and is valid JSON.`);
    }
  }

  /**
   * Start auto-refresh timer
   */
  function startAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(fetchBeers, CONFIG.refreshInterval);
  }

  /**
   * Stop auto-refresh timer
   */
  function stopAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  /**
   * Handle visibility change (pause refresh when tab hidden)
   */
  function onVisibilityChange() {
    if (document.hidden) {
      stopAutoRefresh();
    } else {
      fetchBeers(); // Refresh immediately on return
      startAutoRefresh();
    }
  }

  /**
   * Initialize the application
   */
  function init() {
    // Initial load
    fetchBeers();

    // Start auto-refresh
    startAutoRefresh();

    // Pause when tab not visible
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Handle page unload
    window.addEventListener('beforeunload', stopAutoRefresh);

    // Expose for debugging
    window.TaplistApp = {
      refresh: fetchBeers,
      getBeers: () => beers,
      config: CONFIG,
    };
  }

  // Start when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();