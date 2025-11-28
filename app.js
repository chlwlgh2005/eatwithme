// 찾아가람 - Main Application Logic
// Handles search, sorting, auth, map, cafe details

import { fetchMenusWithCafesLocal, addLikeLocal, getLikeCountLocal } from './api.js';

// ==============================
// Global State
// ==============================
let allMenus = [];
let allCafes = [];
let filteredItems = []; // Renamed from filteredMenus for clarity
let userLocation = null;
let currentSort = 'distance';
let currentView = 'list'; // 'list' | 'cafe-detail' | 'map'
let selectedCafeId = null;

// ==============================
// DOM Elements (initialized after layout loads)
// ==============================
let elements = {};

// ==============================
// Initialize App
// ==============================
async function init() {
  // Wait for layout to inject header/footer
  await new Promise(resolve => {
    if (document.getElementById('site-header')?.innerHTML) {
      resolve();
    } else {
      setTimeout(resolve, 100);
    }
  });

  initializeElements();
  
  // Check for stored search query from home page
  const storedQuery = localStorage.getItem('chaja_last_search_query');
  if (storedQuery && elements.searchInput) {
    elements.searchInput.value = storedQuery;
    localStorage.removeItem('chaja_last_search_query');
  }

  // Show loading state
  if (elements.resultsContainer) {
    elements.resultsContainer.innerHTML = `
      <div class="no-results-modern">
        <div class="no-results-icon">⏳</div>
        <p class="no-results-text">메뉴 데이터를 불러오는 중입니다</p>
        <p class="no-results-subtext">잠시만 기다려주세요...</p>
      </div>
    `;
  }

  try {
    // Load data
    allMenus = await fetchMenusWithCafesLocal();
    
    // Load cafes separately for detail view
    const cafesResponse = await fetch('./data/cafes.json');
    allCafes = await cafesResponse.json();
    
    console.log(`Loaded ${allMenus.length} menu items, ${allCafes.length} cafes`);
  } catch (error) {
    console.error('Error loading data:', error);
    if (elements.resultsContainer) {
      elements.resultsContainer.innerHTML = `
        <div class="no-results-modern">
          <div class="no-results-icon">⚠️</div>
          <p class="no-results-text">데이터를 불러오지 못했습니다</p>
          <p class="no-results-subtext">페이지를 새로고침해주세요</p>
        </div>
      `;
    }
    return;
  }

  // Get user location
  requestUserLocation();

  // Initialize auth UI
  initAuth();

  // Initialize event listeners
  initializeEventListeners();

  // Initial render
  performSearch(elements.searchInput?.value || '');
}

// ==============================
// Initialize DOM Elements
// ==============================
function initializeElements() {
  elements = {
    searchInput: document.getElementById('search-input'),
    searchButton: document.getElementById('search-button'),
    sortSelect: document.getElementById('sort-select'),
    resultsContainer: document.getElementById('results-container'),
    loginButton: document.getElementById('login-button'),
    signupButton: document.getElementById('signup-button'),
    logoutButton: document.getElementById('logout-button'),
    authModal: document.getElementById('auth-modal'),
    authEmail: document.getElementById('auth-email'),
    authPassword: document.getElementById('auth-password'),
    authSubmitButton: document.getElementById('auth-submit-button'),
    authToggleMode: document.getElementById('auth-toggle-mode'),
    authModeText: document.getElementById('auth-mode-text'),
    authError: document.getElementById('auth-error'),
    userEmail: document.getElementById('user-email-nav'),
    navAuth: document.getElementById('nav-auth'),
    authModalClose: document.querySelector('.auth-modal-close')
  };
}

// ==============================
// Search Functionality
// ==============================
function performSearch(query) {
  const searchTerm = (query || '').trim().toLowerCase();
  
  // If query is empty, reset filteredItems to empty array
  if (!searchTerm) {
    filteredItems = [];
    renderResults();
    return;
  }

  // Search across menu_name, cafe_name, and address
  const menuMatches = allMenus.filter(item => 
    item.menu_name?.toLowerCase().includes(searchTerm)
  );
  
  const cafeMatches = allMenus.filter(item => 
    item.cafe_name?.toLowerCase().includes(searchTerm)
  );
  
  const addressMatches = allMenus.filter(item => 
    item.address?.toLowerCase().includes(searchTerm)
  );

  // Combine all results
  const combinedResults = [...menuMatches, ...cafeMatches, ...addressMatches];

  // Remove duplicates by menu_id
  const uniqueMap = new Map();
  combinedResults.forEach(item => {
    if (!uniqueMap.has(item.menu_id)) {
      uniqueMap.set(item.menu_id, item);
    }
  });

  // Convert map values to array
  filteredItems = Array.from(uniqueMap.values());

  // Apply current sort
  applySort();
  
  // Render results
  renderResults();
}

// ==============================
// Sorting
// ==============================
function applySort() {
  if (!userLocation && currentSort === 'distance') {
    // Can't sort by distance without location, fallback to alphabetical
    filteredItems.sort((a, b) => a.menu_name.localeCompare(b.menu_name));
    return;
  }

  filteredItems.sort((a, b) => {
    switch (currentSort) {
      case 'distance':
        const distA = getItemDistance(a);
        const distB = getItemDistance(b);
        if (distA === null && distB === null) return 0;
        if (distA === null) return 1;
        if (distB === null) return -1;
        return distA - distB;
        
      case 'price':
        return (a.price || 0) - (b.price || 0);
        
      case 'popularity':
        return (b.like_count || 0) - (a.like_count || 0);
        
      case 'alphabetical':
        return a.menu_name.localeCompare(b.menu_name);
        
      default:
        return 0;
    }
  });
}

// ==============================
// Distance Calculation
// ==============================
function calculateDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
}

function getItemDistance(item) {
  if (!userLocation) return null;
  if (item.lat == null || item.lng == null || 
      Number.isNaN(item.lat) || Number.isNaN(item.lng)) {
    return null;
  }
  return calculateDistance(userLocation.lat, userLocation.lng, item.lat, item.lng);
}

// ==============================
// Geolocation
// ==============================
function requestUserLocation() {
  if (!navigator.geolocation) {
    console.log('Geolocation not supported');
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      userLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      };
      console.log('User location obtained:', userLocation);
      // Re-render with distances
      applySort();
      renderResults();
    },
    (error) => {
      console.log('Geolocation error:', error.message);
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }
  );
}

// ==============================
// Render Results
// ==============================
function renderResults() {
  if (!elements.resultsContainer) return;

  if (filteredItems.length === 0) {
    elements.resultsContainer.innerHTML = `
      <div class="no-results-modern">
        <div class="no-results-icon">🔍</div>
        <p class="no-results-text">검색 결과가 없습니다</p>
        <p class="no-results-subtext">다른 검색어를 시도해보세요</p>
      </div>
    `;
    return;
  }

  elements.resultsContainer.innerHTML = filteredItems.map(item => {
    const distance = getItemDistance(item);
    const distanceText = distance !== null ? `${distance.toFixed(1)}km` : '거리 정보 없음';
    const likeCount = getLikeCountLocal(item.menu_id) || item.like_count || 0;
    
    const badges = [];
    if (item.accepts_local_gift_card) {
      badges.push('<span class="badge-modern badge-gift"><span class="badge-icon">🎫</span>지역상품권</span>');
    }
    if (item.has_discount) {
      badges.push('<span class="badge-modern badge-discount"><span class="badge-icon">💰</span>할인</span>');
    }

    return `
      <div class="result-card-modern" data-cafe-id="${escapeHtml(item.cafe_id)}">
        <div class="card-top">
          <div class="card-title-row">
            <h3 class="card-menu-name">${escapeHtml(item.menu_name || '메뉴 정보 없음')}</h3>
            <span class="card-price">₩${(item.price || 0).toLocaleString('ko-KR')}</span>
          </div>
        </div>
        <div class="card-middle">
          <div class="card-store-info">
            <p class="card-store-name">${escapeHtml(item.cafe_name)}</p>
            <p class="card-store-address">📍 ${escapeHtml(item.address)}</p>
          </div>
          ${badges.length > 0 ? `<div class="card-badges">${badges.join('')}</div>` : ''}
        </div>
        <div class="card-bottom">
          <div class="card-actions">
            <button 
              class="like-btn-modern" 
              data-menu-id="${item.menu_id}"
              aria-label="좋아요"
            >
              <span class="like-icon">🤍</span>
              <span class="like-count-text">${likeCount}</span>
            </button>
            <div class="card-distance">
              <span class="distance-icon">📍</span>
              <span class="distance-text">${distanceText}</span>
            </div>
          </div>
          <button class="btn-modern btn-modern-secondary btn-small" style="margin-top: 8px; width: 100%;" onclick="showCafeDetail('${item.cafe_id}')">
            카페 상세보기
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach like button handlers
  elements.resultsContainer.querySelectorAll('.like-btn-modern').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const menuId = btn.getAttribute('data-menu-id');
      handleLike(menuId);
    });
  });
}

// ==============================
// Like System
// ==============================
function handleLike(menuId) {
  addLikeLocal(menuId);
  
  // Update UI
  const btn = elements.resultsContainer?.querySelector(`[data-menu-id="${menuId}"]`);
  if (btn) {
    const countEl = btn.querySelector('.like-count-text');
    const iconEl = btn.querySelector('.like-icon');
    const currentCount = parseInt(countEl?.textContent || '0');
    countEl.textContent = currentCount + 1;
    iconEl.textContent = '❤️';
    btn.classList.add('liked');
  }
  
  // Update in-memory data
  const menu = allMenus.find(m => m.menu_id === menuId);
  if (menu) {
    menu.like_count = (menu.like_count || 0) + 1;
  }
}

// ==============================
// Cafe Detail View
// ==============================
function showCafeDetail(cafeId) {
  selectedCafeId = cafeId;
  currentView = 'cafe-detail';
  
  const cafe = allCafes.find(c => c.id === cafeId);
  if (!cafe) {
    alert('카페 정보를 찾을 수 없습니다.');
    return;
  }

  const cafeMenus = allMenus.filter(m => m.cafe_id === cafeId);
  const cheapestAmericano = cafeMenus
    .filter(m => m.menu_name?.toLowerCase().includes('아메리카노') && m.price > 0)
    .sort((a, b) => a.price - b.price)[0];

  let detailHTML = `
    <div class="cafe-detail-view">
      <button class="btn-modern btn-modern-secondary" onclick="goBackToList()" style="margin-bottom: 16px;">
        ← 목록으로
      </button>
      
      <div class="result-card-modern" style="max-width: 800px; margin: 0 auto;">
        <div class="card-top">
          <h2 class="card-menu-name" style="font-size: 24px;">${escapeHtml(cafe.name)}</h2>
        </div>
        <div class="card-middle">
          <div class="card-store-info">
            <p class="card-store-address">📍 ${escapeHtml(cafe.address)}</p>
          </div>
          <div class="card-badges" style="margin-top: 12px;">
            ${cafe.accepts_local_gift_card ? '<span class="badge-modern badge-gift"><span class="badge-icon">🎫</span>지역상품권</span>' : ''}
            ${cafe.has_discount ? '<span class="badge-modern badge-discount"><span class="badge-icon">💰</span>할인</span>' : ''}
          </div>
          ${cafe.lat && cafe.lng ? `
            <div style="margin-top: 16px;">
              <button class="btn-modern btn-modern-primary btn-small" onclick="showCafeOnMap('${cafeId}')">
                지도에서 보기
              </button>
            </div>
          ` : `
            <p style="margin-top: 16px; color: var(--text-tertiary); font-size: 14px;">
              지도 정보가 준비되지 않았습니다.
            </p>
          `}
        </div>
      </div>

      ${cheapestAmericano ? `
        <div class="result-card-modern" style="max-width: 800px; margin: 16px auto 0;">
          <div class="card-top">
            <h3 style="font-size: 18px; font-weight: 600;">아메리카노 기준 최저가</h3>
          </div>
          <div class="card-middle">
            <p style="font-size: 20px; color: var(--primary); font-weight: 700;">
              ${cheapestAmericano.menu_name}: ₩${cheapestAmericano.price.toLocaleString('ko-KR')}
            </p>
          </div>
        </div>
      ` : ''}

      <div class="result-card-modern" style="max-width: 800px; margin: 16px auto 0;">
        <div class="card-top">
          <h3 style="font-size: 18px; font-weight: 600;">메뉴 목록</h3>
        </div>
        <div class="card-middle">
          ${cafeMenus.length > 0 ? `
            <ul style="list-style: none; padding: 0; margin: 0;">
              ${cafeMenus.map(menu => `
                <li style="padding: 8px 0; border-bottom: 1px solid var(--gray-200); display: flex; justify-content: space-between;">
                  <span>${escapeHtml(menu.menu_name || '메뉴 정보 없음')}</span>
                  <span style="color: var(--primary); font-weight: 600;">
                    ${menu.price && !Number.isNaN(menu.price) ? `₩${menu.price.toLocaleString('ko-KR')}` : '가격 정보 없음'}
                  </span>
                </li>
              `).join('')}
            </ul>
          ` : `
            <p style="color: var(--text-secondary);">메뉴 정보가 아직 등록되지 않았습니다.</p>
          `}
        </div>
      </div>
    </div>
  `;

  if (elements.resultsContainer) {
    elements.resultsContainer.innerHTML = detailHTML;
  }
}

function goBackToList() {
  currentView = 'list';
  selectedCafeId = null;
  performSearch(elements.searchInput?.value || '');
}

function showCafeOnMap(cafeId) {
  // Redirect to map page with cafe ID
  window.location.href = `map.html?cafe=${cafeId}`;
}

// Make functions global for onclick handlers
window.showCafeDetail = showCafeDetail;
window.goBackToList = goBackToList;
window.showCafeOnMap = showCafeOnMap;

// ==============================
// Auth System (Mock)
// ==============================
function initAuth() {
  // Check if user is logged in
  const isLoggedIn = localStorage.getItem('cafeUser') !== null;
  updateAuthUI(isLoggedIn);

  // Attach event listeners
  if (elements.loginButton) {
    elements.loginButton.addEventListener('click', () => showAuthModal('login'));
  }
  if (elements.signupButton) {
    elements.signupButton.addEventListener('click', () => showAuthModal('signup'));
  }
  if (elements.logoutButton) {
    elements.logoutButton.addEventListener('click', handleLogout);
  }
  if (elements.authSubmitButton) {
    elements.authSubmitButton.addEventListener('click', handleAuthSubmit);
  }
  if (elements.authToggleMode) {
    elements.authToggleMode.addEventListener('click', () => {
      const newMode = elements.authToggleMode.dataset.mode;
      showAuthModal(newMode);
    });
  }
  if (elements.authModalClose) {
    elements.authModalClose.addEventListener('click', hideAuthModal);
  }
  if (elements.authModal) {
    elements.authModal.addEventListener('click', (e) => {
      if (e.target === elements.authModal || e.target.classList.contains('auth-modal-backdrop')) {
        hideAuthModal();
      }
    });
  }
}

function showAuthModal(mode = 'login') {
  if (!elements.authModal) return;
  
  elements.authModal.classList.add('active');
  elements.authModal.setAttribute('aria-hidden', 'false');
  if (elements.authEmail) elements.authEmail.value = '';
  if (elements.authPassword) elements.authPassword.value = '';
  if (elements.authError) elements.authError.textContent = '';

  const isSignup = mode === 'signup';
  if (elements.authModeText) {
    elements.authModeText.textContent = isSignup ? '회원가입' : '로그인';
  }
  if (elements.authSubmitButton) {
    elements.authSubmitButton.textContent = isSignup ? '회원가입' : '로그인';
  }
  if (elements.authToggleMode) {
    elements.authToggleMode.innerHTML = isSignup 
      ? '이미 계정이 있으신가요? <strong>로그인</strong>'
      : '계정이 없으신가요? <strong>회원가입</strong>';
    elements.authToggleMode.dataset.mode = isSignup ? 'login' : 'signup';
  }
  
  if (elements.authEmail) elements.authEmail.focus();
}

function hideAuthModal() {
  if (!elements.authModal) return;
  elements.authModal.classList.remove('active');
  elements.authModal.setAttribute('aria-hidden', 'true');
}

function handleAuthSubmit() {
  const email = elements.authEmail?.value.trim();
  const password = elements.authPassword?.value;
  const isSignup = elements.authSubmitButton?.textContent === '회원가입';

  if (!email || !password) {
    if (elements.authError) {
      elements.authError.textContent = '이메일과 비밀번호를 모두 입력해주세요';
    }
    return;
  }

  if (elements.authError) elements.authError.textContent = '';

  if (isSignup) {
    // Signup: save to localStorage
    const user = { email, nickname: email.split('@')[0] };
    localStorage.setItem('cafeUser', JSON.stringify(user));
    localStorage.setItem('isLoggedIn', 'true');
    updateAuthUI(true);
    hideAuthModal();
  } else {
    // Login: check localStorage
    const storedUser = localStorage.getItem('cafeUser');
    if (storedUser) {
      const user = JSON.parse(storedUser);
      if (user.email === email) {
        localStorage.setItem('isLoggedIn', 'true');
        updateAuthUI(true);
        hideAuthModal();
      } else {
        if (elements.authError) {
          elements.authError.textContent = '가입된 사용자가 없습니다';
        }
      }
    } else {
      if (elements.authError) {
        elements.authError.textContent = '가입된 사용자가 없습니다';
      }
    }
  }
}

function handleLogout() {
  localStorage.removeItem('isLoggedIn');
  localStorage.removeItem('cafeUser');
  updateAuthUI(false);
}

function updateAuthUI(isLoggedIn) {
  if (!elements.navAuth) return;

  const loggedOut = elements.navAuth.querySelector('.nav-auth-logged-out');
  const loggedIn = elements.navAuth.querySelector('.nav-auth-logged-in');

  if (isLoggedIn) {
    if (loggedOut) loggedOut.style.display = 'none';
    if (loggedIn) loggedIn.style.display = 'flex';
    
    const user = JSON.parse(localStorage.getItem('cafeUser') || '{}');
    if (elements.userEmail) {
      elements.userEmail.textContent = user.nickname || user.email || '사용자';
    }
  } else {
    if (loggedOut) loggedOut.style.display = 'flex';
    if (loggedIn) loggedIn.style.display = 'none';
  }
}

// ==============================
// Event Listeners
// ==============================
function initializeEventListeners() {
  // Search
  if (elements.searchButton) {
    elements.searchButton.addEventListener('click', () => {
      performSearch(elements.searchInput?.value || '');
    });
  }
  
  if (elements.searchInput) {
    elements.searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        performSearch(elements.searchInput.value);
      }
    });

    // Live search with debounce
    let searchTimeout;
    elements.searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        performSearch(e.target.value);
      }, 300);
    });
  }

  // Sort
  if (elements.sortSelect) {
    elements.sortSelect.addEventListener('change', (e) => {
      currentSort = e.target.value;
      applySort();
      renderResults();
    });
  }

  // Close modal on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && elements.authModal?.classList.contains('active')) {
      hideAuthModal();
    }
  });
}

// ==============================
// Utility Functions
// ==============================
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ==============================
// Initialize on DOM Ready
// ==============================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
