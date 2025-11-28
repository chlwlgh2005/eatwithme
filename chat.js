const POST_STORAGE_KEY = 'chaja_together_posts_v1';
const CHAT_STORAGE_KEY = 'chaja_together_chats_v1';

let posts = [];
let chatRooms = [];
let currentRoom = null;
let pollingTimer = null;

const elements = {
  roomTitle: null,
  roomMeta: null,
  roomBadge: null,
  roomAlert: null,
  messages: null,
  form: null,
  input: null,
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
  initChatPage();
});

async function initChatPage() {
  await waitForLayout();
  cacheElements();
  initAuthUI();
  loadState();
  resolveRoom();
  bindForm();
  renderRoom();
  startPolling();
}

function waitForLayout() {
  return new Promise(resolve => {
    const loop = () => {
      const header = document.getElementById('site-header');
      if (header && header.innerHTML.trim()) {
        resolve();
      } else {
        setTimeout(loop, 60);
      }
    };
    loop();
  });
}

function cacheElements() {
  elements.roomTitle = document.getElementById('chat-room-title');
  elements.roomMeta = document.getElementById('chat-room-meta');
  elements.roomBadge = document.getElementById('chat-room-badge');
  elements.roomAlert = document.getElementById('chat-room-alert');
  elements.messages = document.getElementById('chat-messages');
  elements.form = document.getElementById('chat-form');
  elements.input = document.getElementById('chat-input');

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

function loadState() {
  posts = safeParse(localStorage.getItem(POST_STORAGE_KEY)) || [];
  chatRooms = safeParse(localStorage.getItem(CHAT_STORAGE_KEY)) || [];
}

function resolveRoom() {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get('room');
  if (!roomId) {
    showAlert('채팅방 정보를 찾을 수 없습니다.', true);
    disableForm();
    return;
  }

  currentRoom = chatRooms.find(room => room.id === roomId) || null;
  if (!currentRoom) {
    showAlert('존재하지 않는 채팅방입니다.', true);
    disableForm();
  }
}

function bindForm() {
  elements.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });
}

function renderRoom() {
  if (!currentRoom) return;

  loadState();
  currentRoom = chatRooms.find(room => room.id === currentRoom.id) || currentRoom;
  const post = posts.find(p => p.id === currentRoom.postId);

  const title = post ? `${post.menuName} · ${post.cafeName}` : currentRoom.title;
  const participantCount = currentRoom.members?.length || 0;
  const createdAtText = currentRoom.createdAt
    ? new Date(currentRoom.createdAt).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';

  if (elements.roomTitle) elements.roomTitle.textContent = title;
  if (elements.roomMeta) {
    elements.roomMeta.textContent = `참여자 ${participantCount}명 · 생성 ${createdAtText}`;
  }

  const user = getCurrentUser();
  if (!user) {
    showAlert('로그인 후 채팅에 참여할 수 있습니다.', false);
    disableForm();
    return;
  }

  const isParticipant = post ? post.participants.includes(user.email) : currentRoom.members.includes(user.email);
  if (!isParticipant) {
    showAlert('이 채팅방은 모집글 참여자만 이용할 수 있습니다.', true);
    disableForm();
    return;
  }

  if (!currentRoom.members.includes(user.email)) {
    currentRoom.members.push(user.email);
    saveChatRooms();
  }

  hideAlert();
  enableForm();
  renderMessages(user.email);
}

function renderMessages(currentEmail) {
  if (!elements.messages) return;

  if (!currentRoom || !currentRoom.messages.length) {
    elements.messages.innerHTML = `<p class="chat-placeholder">첫 메시지를 남겨보세요.</p>`;
    return;
  }

  const items = currentRoom.messages
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map(message => {
      const isMine = message.userEmail === currentEmail;
      return `
        <div class="chat-message ${isMine ? 'mine' : ''}">
          <div class="chat-message-bubble">
            <p>${escapeHtml(message.text)}</p>
          </div>
          <div class="chat-message-meta">
            <span>${escapeHtml(message.userName)}</span>
            <time datetime="${message.createdAt}">${formatRelative(message.createdAt)}</time>
          </div>
        </div>
      `;
    }).join('');

  elements.messages.innerHTML = items;
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function sendMessage() {
  if (!currentRoom) return;
  if (!ensureLoggedIn()) return;

  const text = (elements.input?.value || '').trim();
  if (!text) return;

  const user = getCurrentUser();
  if (!currentRoom.members.includes(user.email)) {
    showAlert('이 채팅방에 참여할 권한이 없습니다.', true);
    disableForm();
    return;
  }

  const message = {
    id: generateId('msg'),
    userEmail: user.email,
    userName: user.nickname || user.email.split('@')[0],
    text,
    createdAt: new Date().toISOString(),
  };

  currentRoom.messages.push(message);
  saveChatRooms();
  elements.input.value = '';
  renderMessages(user.email);
}

function startPolling() {
  if (pollingTimer) clearInterval(pollingTimer);
  pollingTimer = setInterval(() => {
    if (!currentRoom) return;
    loadState();
    const updatedRoom = chatRooms.find(room => room.id === currentRoom.id);
    if (updatedRoom) {
      const previousLength = currentRoom.messages.length;
      currentRoom = updatedRoom;
      if (previousLength !== currentRoom.messages.length) {
        renderMessages(getCurrentUser()?.email || '');
      }
    }
  }, 4000);
}

function disableForm() {
  elements.form?.setAttribute('aria-disabled', 'true');
  elements.input?.setAttribute('disabled', 'true');
  elements.form?.querySelector('button')?.setAttribute('disabled', 'true');
}

function enableForm() {
  elements.form?.setAttribute('aria-disabled', 'false');
  elements.input?.removeAttribute('disabled');
  elements.form?.querySelector('button')?.removeAttribute('disabled');
}

function showAlert(message, isBlocking) {
  if (!elements.roomAlert) return;
  elements.roomAlert.hidden = false;
  elements.roomAlert.textContent = message;
  elements.roomAlert.classList.toggle('alert-blocking', Boolean(isBlocking));
}

function hideAlert() {
  if (!elements.roomAlert) return;
  elements.roomAlert.hidden = true;
  elements.roomAlert.textContent = '';
  elements.roomAlert.classList.remove('alert-blocking');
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
    renderRoom();
  } else {
    const storedUser = localStorage.getItem('cafeUser');
    if (storedUser) {
      const user = JSON.parse(storedUser);
      if (user.email === email) {
        localStorage.setItem('isLoggedIn', 'true');
        updateAuthUI(true);
        hideAuthModal();
        renderRoom();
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
  renderRoom();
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

function saveChatRooms() {
  localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatRooms));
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

function formatRelative(isoDate) {
  const date = new Date(isoDate);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / (1000 * 60));
  if (minutes < 1) return '방금 전';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return `${days}일 전`;
}

function generateId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now()}`;
}

