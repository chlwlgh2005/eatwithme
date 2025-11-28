// map.js - Map integration for Bitgaram-dong cafes

// Bitgaram-dong approximate center coordinates (Naju, Jeollanam-do)
const BITGARAM_CENTER = [35.0167, 126.7167];

let map = null;
let cafes = [];
let markers = [];

// Initialize map
async function initMap() {
  // Create map
  map = L.map('map').setView(BITGARAM_CENTER, 14);

  // Add OpenStreetMap tiles
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);

  // Load cafes data
  try {
    const response = await fetch('./data/cafes.json');
    cafes = await response.json();
    
    // Add markers for cafes with coordinates
    cafes.forEach(cafe => {
      if (cafe.lat && cafe.lng && !Number.isNaN(cafe.lat) && !Number.isNaN(cafe.lng)) {
        addCafeMarker(cafe);
      }
    });

    // Check if URL has cafe parameter to center on specific cafe
    const urlParams = new URLSearchParams(window.location.search);
    const cafeId = urlParams.get('cafe');
    if (cafeId) {
      const targetCafe = cafes.find(c => c.id === cafeId);
      if (targetCafe && targetCafe.lat && targetCafe.lng) {
        map.setView([targetCafe.lat, targetCafe.lng], 16);
        // Highlight the marker
        const marker = markers.find(m => m.cafeId === cafeId);
        if (marker) {
          marker.openPopup();
        }
      }
    }
  } catch (error) {
    console.error('Error loading cafes:', error);
  }

  // Setup search
  const searchInput = document.querySelector('.map-search-bar input');
  if (searchInput) {
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        filterMapMarkers(e.target.value);
      }, 300);
    });
  }
}

function addCafeMarker(cafe) {
  const marker = L.marker([cafe.lat, cafe.lng])
    .addTo(map)
    .bindPopup(`
      <div style="min-width: 200px;">
        <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 700;">${escapeHtml(cafe.name)}</h3>
        <p style="margin: 0 0 8px 0; font-size: 14px; color: #666;">${escapeHtml(cafe.address)}</p>
        <div style="margin-bottom: 8px;">
          ${cafe.accepts_local_gift_card ? '<span style="display: inline-block; padding: 2px 8px; background: #E3F2FD; color: #1976D2; border-radius: 4px; font-size: 12px; margin-right: 4px;">🎫 지역상품권</span>' : ''}
          ${cafe.has_discount ? '<span style="display: inline-block; padding: 2px 8px; background: #FFF3E0; color: #F57C00; border-radius: 4px; font-size: 12px;">💰 할인</span>' : ''}
        </div>
        <a href="index.html?cafe=${cafe.id}" style="display: inline-block; padding: 6px 12px; background: #03C75A; color: white; text-decoration: none; border-radius: 6px; font-size: 14px; margin-top: 8px;">
          자세히 보기
        </a>
      </div>
    `);

  marker.cafeId = cafe.id;
  markers.push(marker);
}

function filterMapMarkers(query) {
  const searchTerm = (query || '').trim().toLowerCase();
  
  markers.forEach(marker => {
    const cafe = cafes.find(c => c.id === marker.cafeId);
    if (!cafe) return;

    const matches = !searchTerm || 
      cafe.name.toLowerCase().includes(searchTerm) ||
      cafe.address.toLowerCase().includes(searchTerm);

    if (matches) {
      map.addLayer(marker);
    } else {
      map.removeLayer(marker);
    }
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMap);
} else {
  initMap();
}

