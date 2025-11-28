// layout.js
// Shared layout components (header, navigation, footer) for all pages

const NAV_LINKS = [
  { href: 'index.html', key: 'menu', label: '메뉴' },
  { href: 'map.html', key: 'map', label: '지도' },
  { href: 'together.html', key: 'together', label: '함께먹기' },
  { href: 'cafe.html', key: 'cafe', label: '카페' },
  { href: 'about.html', key: 'about', label: '소개' }
];

function getCurrentNavKey() {
  const path = window.location.pathname.split('/').pop() || 'index.html';
  if (path === '' || path === 'index.html') return 'menu';
  const match = NAV_LINKS.find(link => link.href === path);
  return match ? match.key : null;
}

function createHeader() {
  const currentKey = getCurrentNavKey();

  return `
    <nav class="top-nav" id="top-nav">
      <div class="nav-container">
        <div class="nav-brand">
          <a href="home.html" class="brand-link" id="logo-home-link" aria-label="찾아가람 홈으로 이동">
            <div class="brand-mark">찾</div>
            <div class="brand-text">
              <span class="brand-title">찾아가람</span>
              <span class="brand-subtitle">빛가람동</span>
            </div>
          </a>
        </div>
        <div class="nav-center">
          <ul class="nav-menu">
            ${NAV_LINKS.map(link => `
              <li class="nav-menu-item">
                <a href="${link.href}" class="nav-menu-link ${currentKey === link.key ? 'active' : ''}">
                  ${link.label}
                </a>
              </li>
            `).join('')}
          </ul>
        </div>
        <div class="nav-auth" id="nav-auth">
          <div class="nav-auth-logged-out">
            <button id="login-button" class="nav-btn nav-btn-text">로그인</button>
            <button id="signup-button" class="nav-btn nav-btn-primary">회원가입</button>
          </div>
          <div class="nav-auth-logged-in" style="display: none;">
            <div class="user-profile">
              <span class="user-email" id="user-email-nav"></span>
              <button id="logout-button" class="nav-btn nav-btn-text">로그아웃</button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  `;
}

function createFooter() {
  const year = new Date().getFullYear();
  return `
    <footer class="footer-modern">
      <div class="container footer-inner">
        <div class="footer-left">
          <p class="footer-logo">찾아가람</p>
          <p class="footer-text">빛가람동 주민 및 학생을 위한 로컬 카페·메뉴 탐색 서비스</p>
        </div>
        <div class="footer-right">
          <p class="footer-meta">© ${year} Chaja-Garam. Prototype project.</p>
        </div>
      </div>
    </footer>
  `;
}

function injectLayout() {
  // Header
  const headerMount = document.getElementById('site-header');
  if (headerMount) {
    headerMount.innerHTML = createHeader();
  } else {
    document.body.insertAdjacentHTML('afterbegin', createHeader());
  }

  // Footer
  const footerMount = document.getElementById('site-footer');
  if (footerMount) {
    footerMount.innerHTML = createFooter();
  } else {
    document.body.insertAdjacentHTML('beforeend', createFooter());
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectLayout);
} else {
  injectLayout();
}


