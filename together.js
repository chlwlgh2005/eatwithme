import { fetchMenusWithCafesLocal } from './api.js';

const POST_STORAGE_KEY = 'chaja_together_posts_v1';
const CHAT_STORAGE_KEY = 'chaja_together_chats_v1';
const MAX_DURATION_HOURS = 6;

let menus = [];
let menusById = new Map();
let menusByCafe = new Map();
let posts = [];
let chatRooms = [];
let selectedMenuId = null;
let currentFilter = 'active';
let countdownTimer = null;

const elements = {
  form: null,
  menuInput: null,
  suggestions: null,
  selectedPreview: null,
  noteInput: null,
  durationRange: null,
  durationValue: null,
  postsContainer: null,
  emptyState: null,
  tabs: null,
  authModal: null,
  authEmail: null,
  authPassword: null,
  authSubmit: null,
  authToggle: null,
  authModeText: null,
  authError: null,
  loginButton: null,
  signupButton: null,
  logoutButton: null,
  userEmail: null,
  navAuth: null,
  authModalClose: null,
};

document.addEventListener('DOMContentLoaded', () => {
  initTogetherPage();
});

async function initTogetherPage() {
  await waitForLayout();
  cacheElements();
  initAuthUI();
  attachGlobalHandlers();

  try {
    menus = await fetchMenusWithCafesLocal();
    buildMenuIndexes(menus);
  } catch (error) {
    console.error('메뉴 데이터를 불러오지 못했습니다.', error);
  }

  loadState();
  syncPostStatuses(true);
  bindComposer();
  bindTabs();
  renderPosts();
  startCountdown();
}

function waitForLayout() {
  return new Promise(resolve => {
    const check = () => {
      const header = document.getElementById('site-header');
      if (header && header.innerHTML.trim()) {
        resolve();
      } else {
        setTimeout(check, 60);
      }
    };
    check();
  });
}

function cacheElements() {
  elements.form = document.getElementById('together-form');
  elements.menuInput = document.getElementById('menu-input');
  elements.suggestions = document.getElementById('menu-suggestions');
  elements.selectedPreview = document.getElementById('selected-menu');
  elements.noteInput = document.getElementById('meeting-note');
  elements.durationRange = document.getElementById('duration-range');
  elements.durationValue = document.getElementById('duration-value');
  elements.postsContainer = document.getElementById('together-posts');
  elements.emptyState = document.getElementById('together-empty');
  elements.tabs = document.querySelectorAll('.together-tab');

  elements.authModal = document.getElementById('auth-modal');
  elements.authEmail = document.getElementById('auth-email');
  elements.authPassword = document.getElementById('auth-password');
  elements.authSubmit = document.getElementById('auth-submit-button');
  elements.authToggle = document.getElementById('auth-toggle-mode');
  elements.authModeText = document.getElementById('auth-mode-text');
  elements.authError = document.getElementById('auth-error');
  elements.loginButton = document.getElementById('login-button');
  elements.signupButton = document.getElementById('signup-button');
  elements.logoutButton = document.getElementById('logout-button');
  elements.userEmail = document.getElementById('user-email-nav');
  elements.navAuth = document.getElementById('nav-auth');
  elements.authModalClose = document.querySelector('.auth-modal-close');
}

function initAuthUI() {
  updateAuthUI(isLoggedIn());

  elements.loginButton?.addEventListener('click', () => showAuthModal('login'));
  elements.signupButton?.addEventListener('click', () => showAuthModal('signup'));
  elements.logoutButton?.addEventListener('click', handleLogout);
  elements.authSubmit?.addEventListener('click', handleAuthSubmit);
  elements.authToggle?.addEventListener('click', () => {
    const targetMode = elements.authToggle?.dataset.mode || 'signup';
    showAuthModal(targetMode);
  });
  elements.authModalClose?.addEventListener('click', hideAuthModal);
  elements.authModal?.addEventListener('click', (event) => {
    if (event.target === elements.authModal || event.target.classList.contains('auth-modal-backdrop')) {
      hideAuthModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && elements.authModal?.classList.contains('active')) {
      hideAuthModal();
    }
  });
}

function attachGlobalHandlers() {
  elements.suggestions?.addEventListener('mousedown', (event) => {
    const target = event.target.closest('[data-menu-id]');
    if (!target) return;
    event.preventDefault();
    selectMenu(target.dataset.menuId);
  });

  elements.menuInput?.addEventListener('input', (event) => {
    renderMenuSuggestions(event.target.value);
    selectedMenuId = null;
    updateSelectedPreview();
  });

  elements.menuInput?.addEventListener('focus', (event) => {
    renderMenuSuggestions(event.target.value);
  });

  elements.durationRange?.addEventListener('input', () => {
    updateDurationValue();
  });

  elements.postsContainer?.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.classList.contains('comment-form')) {
      event.preventDefault();
      const postId = form.dataset.postId;
      const textarea = form.querySelector('textarea');
      const select = form.querySelector('select');
      handleCommentSubmit(postId, textarea?.value || '', select?.value || '');
      form.reset();
    }
  });

  elements.postsContainer?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="open-chat"]');
    if (button) {
      const postId = button.dataset.postId;
      handleOpenChat(postId);
    }
  });
}

function buildMenuIndexes(data) {
  menusById = new Map();
  menusByCafe = new Map();

  data.forEach(menu => {
    menusById.set(menu.menu_id, menu);
    if (!menusByCafe.has(menu.cafe_id)) {
      menusByCafe.set(menu.cafe_id, []);
    }
    menusByCafe.get(menu.cafe_id).push(menu);
  });

  menusByCafe.forEach(list => list.sort((a, b) => a.menu_name.localeCompare(b.menu_name)));
}

function loadState() {
  posts = safeParse(localStorage.getItem(POST_STORAGE_KEY)) || [];
  chatRooms = safeParse(localStorage.getItem(CHAT_STORAGE_KEY)) || [];
}

function savePosts() {
  localStorage.setItem(POST_STORAGE_KEY, JSON.stringify(posts));
}

function saveChatRooms() {
  localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatRooms));
}

function bindComposer() {
  elements.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!ensureLoggedIn()) return;

    const menu = selectedMenuId ? menusById.get(selectedMenuId) : null;
    if (!menu) {
      alert('메뉴를 선택해 주세요.');
      elements.menuInput?.focus();
      return;
    }

    const note = (elements.noteInput?.value || '').trim();
    if (!note) {
      alert('모집 메시지를 입력해 주세요.');
      elements.noteInput?.focus();
      return;
    }

    const duration = Math.min(MAX_DURATION_HOURS, Math.max(1, Number(elements.durationRange?.value || 3)));
    const user = getCurrentUser();
    const now = new Date();

    const newPost = {
      id: generateId('post'),
      menuId: menu.menu_id,
      menuName: menu.menu_name,
      cafeName: menu.cafe_name,
      cafeId: menu.cafe_id,
      price: menu.price,
      address: menu.address,
      status: 'active',
      note,
      duration,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + duration * 60 * 60 * 1000).toISOString(),
      createdBy: user.email,
      creatorName: user.nickname || user.email.split('@')[0],
      comments: [],
      participants: [user.email],
      chatRoomId: null,
    };

    posts.unshift(newPost);
    savePosts();
    renderPosts();
    elements.form?.reset();
    selectedMenuId = null;
    updateSelectedPreview();
    updateDurationValue();
  });
}

function bindTabs() {
  elements.tabs?.forEach(tab => {
    tab.addEventListener('click', () => {
      elements.tabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      currentFilter = tab.dataset.filter || 'active';
      renderPosts();
    });
  });
}

function renderMenuSuggestions(inputValue) {
  if (!elements.suggestions) return;
  const query = (inputValue || '').trim().toLowerCase();
  if (!query) {
    elements.suggestions.innerHTML = '';
    return;
  }

  const matches = menus
    .filter(menu => menu.menu_name?.toLowerCase().includes(query))
    .slice(0, 6);

  if (matches.length === 0) {
    elements.suggestions.innerHTML = `<p class="menu-suggestion-empty">검색 결과가 없습니다.</p>`;
    return;
  }

  elements.suggestions.innerHTML = matches.map(menu => `
    <button type="button" class="menu-suggestion" data-menu-id="${menu.menu_id}" role="option">
      <div>
        <p class="menu-suggestion-name">${escapeHtml(menu.menu_name || '이름 없음')}</p>
        <p class="menu-suggestion-meta">${escapeHtml(menu.cafe_name || '')}</p>
      </div>
      <span class="menu-suggestion-price">₩${(menu.price || 0).toLocaleString('ko-KR')}</span>
    </button>
  `).join('');
}

function selectMenu(menuId) {
  const menu = menusById.get(menuId);
  if (!menu) return;
  selectedMenuId = menuId;
  elements.menuInput.value = menu.menu_name;
  elements.suggestions.innerHTML = '';
  updateSelectedPreview();
}

function updateSelectedPreview() {
  if (!elements.selectedPreview) return;
  if (!selectedMenuId) {
    elements.selectedPreview.hidden = true;
    elements.selectedPreview.innerHTML = '';
    return;
  }

  const menu = menusById.get(selectedMenuId);
  if (!menu) return;

  elements.selectedPreview.hidden = false;
  elements.selectedPreview.innerHTML = `
    <div class="selected-menu-card">
      <div>
        <p class="selected-menu-name">${escapeHtml(menu.menu_name)}</p>
        <p class="selected-menu-meta">${escapeHtml(menu.cafe_name)} · ₩${(menu.price || 0).toLocaleString('ko-KR')}</p>
      </div>
      <button type="button" class="btn-tag" id="clear-menu-selection">변경</button>
    </div>
  `;

  const clearButton = document.getElementById('clear-menu-selection');
  clearButton?.addEventListener('click', () => {
    selectedMenuId = null;
    elements.menuInput.value = '';
    elements.selectedPreview.hidden = true;
    elements.selectedPreview.innerHTML = '';
    elements.menuInput.focus();
  });
}

function updateDurationValue() {
  if (!elements.durationRange || !elements.durationValue) return;
  const hours = Number(elements.durationRange.value || 3);
  elements.durationValue.textContent = `${hours}시간`;
  elements.durationRange.setAttribute('aria-valuenow', String(hours));
}

function renderPosts() {
  if (!elements.postsContainer) return;

  syncPostStatuses();

  let visiblePosts = posts.slice();
  if (currentFilter === 'active' || currentFilter === 'expired') {
    visiblePosts = visiblePosts.filter(post => post.status === currentFilter);
  }

  visiblePosts.sort((a, b) => {
    if (a.status === 'active' && b.status === 'active') {
      return new Date(a.expiresAt) - new Date(b.expiresAt);
    }
    return new Date(b.expiresAt) - new Date(a.expiresAt);
  });

  elements.postsContainer.innerHTML = visiblePosts.map(renderPostCard).join('');
  if (elements.emptyState) {
    elements.emptyState.hidden = visiblePosts.length !== 0;
  }
}

function renderPostCard(post) {
  const menu = menusById.get(post.menuId);
  const menuBadge = menu ? `
    <div class="post-menu-meta">
      <span>${escapeHtml(post.cafeName)}</span>
      <span>₩${(post.price || 0).toLocaleString('ko-KR')}</span>
    </div>
  ` : '';

  const countdown = post.status === 'active' ? formatTimeRemaining(post.expiresAt) : '모집 종료';
  const countdownClass = post.status === 'active' ? 'countdown-active' : 'countdown-expired';
  const comments = renderComments(post);
  const actionArea = post.status === 'active' ? renderCommentForm(post) : renderChatSection(post);
  const statusLabel = post.status === 'active' ? '모집 중' : '종료됨';

  return `
    <article class="together-post-card ${post.status}" data-post-id="${post.id}">
      <header class="together-post-header">
        <div>
          <p class="post-menu-name">${escapeHtml(post.menuName)}</p>
          ${menuBadge}
        </div>
        <span class="post-status ${post.status}">${statusLabel}</span>
      </header>
      <p class="post-note">${escapeHtml(post.note)}</p>
      <dl class="post-meta-grid">
        <div>
          <dt>작성자</dt>
          <dd>${escapeHtml(post.creatorName)}</dd>
        </div>
        <div>
          <dt>참여자</dt>
          <dd>${post.participants.length}명</dd>
        </div>
        <div>
          <dt>남은 시간</dt>
          <dd><span class="countdown-chip ${countdownClass}">${countdown}</span></dd>
        </div>
      </dl>
      ${comments}
      ${actionArea}
    </article>
  `;
}

function renderComments(post) {
  if (!post.comments.length) {
    return `
      <div class="comment-list empty">
        <p>아직 댓글이 없습니다. 먼저 참여 의사를 남겨보세요!</p>
      </div>
    `;
  }

  const commentItems = post.comments.map(comment => {
    const attached = comment.attachedMenuId ? menusById.get(comment.attachedMenuId) : null;
    const attachment = attached ? `
      <div class="comment-attachment">
        🍽 ${escapeHtml(attached.menu_name)} · ₩${(attached.price || 0).toLocaleString('ko-KR')}
      </div>
    ` : '';

    return `
      <article class="comment-item">
        <header>
          <strong>${escapeHtml(comment.userName)}</strong>
          <time datetime="${comment.createdAt}">${formatRelative(comment.createdAt)}</time>
        </header>
        <p>${escapeHtml(comment.message)}</p>
        ${attachment}
      </article>
    `;
  }).join('');

  return `<div class="comment-list">${commentItems}</div>`;
}

function renderCommentForm(post) {
  const menuOptions = (menusByCafe.get(post.cafeId) || []).map(menu => `
    <option value="${menu.menu_id}">${menu.menu_name} · ₩${(menu.price || 0).toLocaleString('ko-KR')}</option>
  `).join('');

  return `
    <form class="comment-form" data-post-id="${post.id}">
      <label class="form-label">같이 먹고 싶다면 메시지를 남겨주세요</label>
      <textarea rows="3" placeholder="예: 오늘 저녁 6시에 가능해요!" required></textarea>
      <div class="comment-form-footer">
        <select class="comment-menu-select">
          <option value="">같은 가게 메뉴 첨부 (선택)</option>
          ${menuOptions}
        </select>
        <button type="submit" class="btn-modern btn-modern-secondary">참여하기</button>
      </div>
    </form>
  `;
}

function renderChatSection(post) {
  const room = getChatRoomForPost(post.id);
  const user = getCurrentUser();
  const canJoin = user && post.participants.includes(user.email);
  const message = !user
    ? '로그인하면 참여자 전용 채팅방을 이용할 수 있어요.'
    : (canJoin ? '채팅방에서 일정을 마무리해보세요.' : '참여자만 채팅방에 입장할 수 있습니다.');

  const button = (post.chatRoomId && canJoin) ? `
    <button type="button" class="btn-modern btn-modern-primary" data-action="open-chat" data-post-id="${post.id}">
      채팅방 입장
    </button>
  ` : '';

  return `
    <div class="chat-section">
      <p class="chat-section-message">${message}</p>
      ${room ? `<p class="chat-room-info">채팅방 생성 시간: ${formatDateTime(room.createdAt)}</p>` : ''}
      ${button}
    </div>
  `;
}

function handleCommentSubmit(postId, message, attachedMenuId) {
  if (!ensureLoggedIn()) return;
  const text = message.trim();
  if (!text) return;

  const post = posts.find(p => p.id === postId);
  if (!post || post.status !== 'active') {
    alert('이미 종료된 모집입니다.');
    return;
  }

  if (attachedMenuId) {
    const menu = menusById.get(attachedMenuId);
    if (!menu || menu.cafe_id !== post.cafeId) {
      alert('같은 가게의 메뉴만 첨부할 수 있습니다.');
      return;
    }
  }

  const user = getCurrentUser();
  const comment = {
    id: generateId('comment'),
    userEmail: user.email,
    userName: user.nickname || user.email.split('@')[0],
    message: text,
    attachedMenuId: attachedMenuId || null,
    createdAt: new Date().toISOString(),
  };

  post.comments.push(comment);
  if (!post.participants.includes(user.email)) {
    post.participants.push(user.email);
  }

  savePosts();
  renderPosts();
}

function handleOpenChat(postId) {
  if (!ensureLoggedIn()) return;
  const post = posts.find(p => p.id === postId);
  if (!post) return;

  if (!post.participants.includes(getCurrentUser().email)) {
    alert('참여자만 채팅방에 입장할 수 있습니다.');
    return;
  }

  if (!post.chatRoomId) {
    post.chatRoomId = ensureChatRoom(post);
    savePosts();
  }

  window.location.href = `chat.html?room=${post.chatRoomId}`;
}

function ensureChatRoom(post) {
  const existing = chatRooms.find(room => room.postId === post.id);
  if (existing) {
    post.chatRoomId = existing.id;
    return existing.id;
  }

  const room = {
    id: generateId('room'),
    postId: post.id,
    title: post.menuName,
    cafeName: post.cafeName,
    createdAt: new Date().toISOString(),
    members: [...new Set(post.participants)],
    messages: [],
  };

  chatRooms.push(room);
  saveChatRooms();
  post.chatRoomId = room.id;
  return room.id;
}

function getChatRoomForPost(postId) {
  return chatRooms.find(room => room.postId === postId) || null;
}

function syncPostStatuses(forceSave = false) {
  const now = Date.now();
  let changed = false;

  posts.forEach(post => {
    if (post.status === 'active' && new Date(post.expiresAt).getTime() <= now) {
      post.status = 'expired';
      ensureChatRoom(post);
      changed = true;
    }
  });

  if (changed || forceSave) {
    savePosts();
  }
}

function startCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
  }

  countdownTimer = setInterval(() => {
    const previousSnapshot = JSON.stringify(posts.map(post => post.status));
    syncPostStatuses();
    const currentSnapshot = JSON.stringify(posts.map(post => post.status));
    if (previousSnapshot !== currentSnapshot) {
      renderPosts();
    } else {
      const countdownNodes = document.querySelectorAll('.countdown-chip.countdown-active');
      countdownNodes.forEach(node => {
        const card = node.closest('.together-post-card');
        const postId = card?.dataset.postId;
        const post = posts.find(p => p.id === postId);
        if (post && post.status === 'active') {
          node.textContent = formatTimeRemaining(post.expiresAt);
        }
      });
    }
  }, 30000);
}

function showAuthModal(mode = 'login') {
  if (!elements.authModal) return;
  elements.authModal.classList.add('active');
  elements.authModal.setAttribute('aria-hidden', 'false');

  const isSignup = mode === 'signup';
  elements.authModeText.textContent = isSignup ? '회원가입' : '로그인';
  elements.authSubmit.textContent = isSignup ? '회원가입' : '로그인';
  elements.authToggle.innerHTML = isSignup
    ? '이미 계정이 있으신가요? <strong>로그인</strong>'
    : '계정이 없으신가요? <strong>회원가입</strong>';
  elements.authToggle.dataset.mode = isSignup ? 'login' : 'signup';
  elements.authError.textContent = '';
  elements.authEmail.value = '';
  elements.authPassword.value = '';
  elements.authEmail.focus();
}

function hideAuthModal() {
  if (!elements.authModal) return;
  elements.authModal.classList.remove('active');
  elements.authModal.setAttribute('aria-hidden', 'true');
}

function handleAuthSubmit() {
  const email = elements.authEmail?.value.trim();
  const password = elements.authPassword?.value;
  const isSignup = elements.authSubmit?.textContent === '회원가입';

  if (!email || !password) {
    elements.authError.textContent = '이메일과 비밀번호를 모두 입력해주세요.';
    return;
  }

  elements.authError.textContent = '';

  if (isSignup) {
    const user = { email, nickname: email.split('@')[0] };
    localStorage.setItem('cafeUser', JSON.stringify(user));
    localStorage.setItem('isLoggedIn', 'true');
    updateAuthUI(true);
    hideAuthModal();
  } else {
    const storedUser = localStorage.getItem('cafeUser');
    if (storedUser) {
      const user = JSON.parse(storedUser);
      if (user.email === email) {
        localStorage.setItem('isLoggedIn', 'true');
        updateAuthUI(true);
        hideAuthModal();
      } else {
        elements.authError.textContent = '가입된 사용자가 없습니다.';
      }
    } else {
      elements.authError.textContent = '가입된 사용자가 없습니다.';
    }
  }
}

function handleLogout() {
  localStorage.removeItem('isLoggedIn');
  localStorage.removeItem('cafeUser');
  updateAuthUI(false);
}

function updateAuthUI(isLoggedInFlag) {
  const loggedOut = elements.navAuth?.querySelector('.nav-auth-logged-out');
  const loggedIn = elements.navAuth?.querySelector('.nav-auth-logged-in');

  if (isLoggedInFlag) {
    loggedOut && (loggedOut.style.display = 'none');
    loggedIn && (loggedIn.style.display = 'flex');
    const user = getCurrentUser();
    if (user && elements.userEmail) {
      elements.userEmail.textContent = user.nickname || user.email;
    }
  } else {
    loggedOut && (loggedOut.style.display = 'flex');
    loggedIn && (loggedIn.style.display = 'none');
  }
}

function ensureLoggedIn() {
  if (isLoggedIn()) return true;
  showAuthModal('login');
  return false;
}

function isLoggedIn() {
  return localStorage.getItem('isLoggedIn') === 'true' && Boolean(localStorage.getItem('cafeUser'));
}

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('cafeUser')) || null;
  } catch {
    return null;
  }
}

function generateId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now()}`;
}

function safeParse(value) {
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function formatTimeRemaining(isoDate) {
  const diff = new Date(isoDate).getTime() - Date.now();
  if (diff <= 0) return '종료됨';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours <= 0) {
    return `${minutes}분 남음`;
  }
  return `${hours}시간 ${minutes}분 남음`;
}

function formatRelative(isoDate) {
  const date = new Date(isoDate);
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / (1000 * 60));
  if (minutes < 1) return '방금 전';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return `${days}일 전`;
}

function formatDateTime(isoDate) {
  try {
    return new Date(isoDate).toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
}

window.chajaTogether = {
  debugPosts: () => posts,
  debugChats: () => chatRooms,
};

