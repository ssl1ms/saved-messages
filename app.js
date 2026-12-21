// === НАСТРОЙКИ ПОДКЛЮЧЕНИЯ К SUPABASE ===
const SUPABASE_URL = 'https://khcbqltoxdsmmwlqkjsh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Oye_U6uSCsrXR8E-zm9YVw_1oOyQ1uR';
const DRAFT_KEY = 'saved_messages_draft_v1';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// === ЭЛЕМЕНТЫ ИНТЕРФЕЙСА ===
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email-input');
const passwordInput = document.getElementById('password-input');
const togglePasswordBtn = document.getElementById('toggle-password-btn');
const authError = document.getElementById('auth-error');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');

const searchToggleBtn = document.getElementById('search-toggle-btn');
const searchBarWrap = document.getElementById('search-bar-wrap');
const searchInput = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear-btn');
const filterChips = document.getElementById('filter-chips');

const pinnedBarWrap = document.getElementById('pinned-bar-wrap');
const pinnedBar = document.getElementById('pinned-bar');
const pinSegments = document.getElementById('pin-segments');
const pinnedPreview = document.getElementById('pinned-preview');
const pinnedListBtn = document.getElementById('pinned-list-btn');

const pinnedModal = document.getElementById('pinned-modal');
const pinnedModalCount = document.getElementById('pinned-modal-count');
const pinnedModalList = document.getElementById('pinned-modal-list');
const pinnedModalClose = document.getElementById('pinned-modal-close');
const pinnedModalFooter = document.getElementById('pinned-modal-footer');
const unpinAllBtn = document.getElementById('unpin-all-btn');

const messagesContainer = document.getElementById('messages-container');
const messagesList = document.getElementById('messages-list');
const emptyState = document.getElementById('empty-state');
const searchEmptyState = document.getElementById('search-empty-state');
const scrollBottomBtn = document.getElementById('scroll-bottom-btn');

const editBanner = document.getElementById('edit-banner');
const editPreviewText = document.getElementById('edit-preview-text');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

const composerForm = document.getElementById('composer-form');
const messageInput = document.getElementById('message-input');
const attachBtn = document.getElementById('attach-btn');
const fileInput = document.getElementById('file-input');
const uploadStatus = document.getElementById('upload-status');
const dropOverlay = document.getElementById('drop-overlay');

const realtimeDot = document.getElementById('realtime-dot');
const realtimeText = document.getElementById('realtime-text');

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCaption = document.getElementById('lightbox-caption');
const lightboxDownloadBtn = document.getElementById('lightbox-download-btn');
const lightboxCloseBtn = document.getElementById('lightbox-close-btn');

const confirmModal = document.getElementById('confirm-modal');
const confirmText = document.getElementById('confirm-text');
const confirmCancelBtn = document.getElementById('confirm-cancel-btn');
const confirmOkBtn = document.getElementById('confirm-ok-btn');
const toastContainer = document.getElementById('toast-container');

// === СОСТОЯНИЕ ===
let currentUser = null;
let realtimeChannel = null;
let dragCounter = 0;
let allMessages = [];
let searchQuery = '';
let activeFilter = 'all';
let editingMessageId = null;
let pendingDeleteMsg = null;
let lightboxMsg = null;
let activePinIndex = 0;

const signedUrlCache = new Map();

// === УТИЛИТЫ ===
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 2600);
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTextWithLinks(text) {
  const safeText = escapeHtml(text);
  const urlRegex = /(https?:\/\/[^\s<]+)/g;

  return safeText.replace(urlRegex, (rawUrl) => {
    let cleanUrl = rawUrl;
    let trailing = '';

    while (/[.,!?;:)\]]$/.test(cleanUrl)) {
      if (
        cleanUrl.endsWith(')') &&
        (cleanUrl.match(/\(/g) || []).length >= (cleanUrl.match(/\)/g) || []).length
      ) {
        break;
      }
      trailing = cleanUrl.slice(-1) + trailing;
      cleanUrl = cleanUrl.slice(0, -1);
    }

    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${cleanUrl}</a>${trailing}`;
  });
}

function formatTime(isoString) {
  return new Date(isoString).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getDateKey(isoString) {
  const d = new Date(isoString);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today - date) / 86400000);

  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';

  const options = { day: 'numeric', month: 'long' };
  if (y !== now.getFullYear()) options.year = 'numeric';
  return date.toLocaleDateString('ru-RU', options);
}

function getMessagePreview(msg) {
  if (msg.content) return msg.content.replace(/\s+/g, ' ').trim();
  if (msg.mime_type?.startsWith('image/')) return `Фото${msg.file_name ? `: ${msg.file_name}` : ''}`;
  if (msg.file_name) return `Файл: ${msg.file_name}`;
  return 'Сообщение';
}

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return bytes + ' Б';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
  return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
}

function sanitizeFileName(fileName) {
  const dotIndex = fileName.lastIndexOf('.');
  const namePart = dotIndex !== -1 ? fileName.slice(0, dotIndex) : fileName;
  const extPart = dotIndex !== -1 ? fileName.slice(dotIndex) : '';
  const safeName = namePart.replace(/[^a-zA-Z0-9_-]/g, '_') || 'file';
  const safeExt = extPart.replace(/[^a-zA-Z0-9.]/g, '');
  return `${safeName}${safeExt}`;
}

function isNearBottom() {
  const threshold = 150;
  return (
    messagesContainer.scrollHeight -
      messagesContainer.scrollTop -
      messagesContainer.clientHeight <=
    threshold
  );
}

function scrollToBottom(instant = false) {
  messagesContainer.scrollTo({
    top: messagesContainer.scrollHeight,
    behavior: instant ? 'auto' : 'smooth'
  });
}

function updateScrollButton() {
  if (isNearBottom() || messagesList.children.length === 0) {
    scrollBottomBtn.classList.add('hidden');
  } else {
    scrollBottomBtn.classList.remove('hidden');
  }
}

function autoResizeTextarea() {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + 'px';
}

function updateFilterGlider() {
  const glider = filterChips.querySelector('.filter-glider');
  const activeBtn = filterChips.querySelector('.filter-chip.active');
  if (!glider || !activeBtn) return;

  const width = activeBtn.offsetWidth;
  if (width === 0) return;

  glider.style.width = `${width}px`;
  glider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
}

function showAuthError(message) {
  authError.textContent = message;
  authError.classList.remove('hidden');
}

function hideAuthError() {
  authError.textContent = '';
  authError.classList.add('hidden');
}

async function getSignedFileUrl(filePath) {
  const cached = signedUrlCache.get(filePath);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.url;
  }

  const { data, error } = await supabaseClient.storage
    .from('files')
    .createSignedUrl(filePath, 3600);

  if (!error && data?.signedUrl) {
    signedUrlCache.set(filePath, {
      url: data.signedUrl,
      expiresAt: Date.now() + 50 * 60 * 1000
    });
    return data.signedUrl;
  }
  return null;
}

// === АВТОРИЗАЦИЯ ===
async function initAuth() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  handleSession(session);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleSession(session);
  });
}

function handleSession(session) {
  if (session && session.user) {
    const isSameUser = currentUser && currentUser.id === session.user.id;
    currentUser = session.user;

    authScreen.classList.add('hidden');
    appScreen.classList.remove('hidden');

    restoreDraft();

    if (!isSameUser) {
      loadMessages();
      subscribeToRealtime();
    }
  } else {
    currentUser = null;
    allMessages = [];
    activePinIndex = 0;
    signedUrlCache.clear();
    cancelEdit();
    closePinnedModal();
    updatePinnedUI();
    unsubscribeFromRealtime();
    appScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
    messagesList.innerHTML = '';
    realtimeDot.classList.remove('online');
    realtimeText.textContent = 'не в сети';
  }
}

togglePasswordBtn.addEventListener('click', () => {
  const isPassword = passwordInput.type === 'password';
  passwordInput.type = isPassword ? 'text' : 'password';
  togglePasswordBtn.classList.toggle('active', isPassword);
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAuthError();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  loginBtn.disabled = true;
  loginBtn.textContent = 'Входим...';

  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  loginBtn.disabled = false;
  loginBtn.textContent = 'Войти';

  if (error) {
    showAuthError('Неверный email или пароль. Проверьте данные.');
  } else {
    passwordInput.value = '';
  }
});

logoutBtn.addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});

// === REALTIME ===
function subscribeToRealtime() {
  unsubscribeFromRealtime();

  realtimeDot.classList.remove('online');
  realtimeText.textContent = 'подключение...';

  realtimeChannel = supabaseClient
    .channel('saved-messages-realtime')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => {
        const newMsg = payload.new;
        if (currentUser && newMsg.user_id === currentUser.id) {
          upsertMessageInState(newMsg);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages' },
      (payload) => {
        const updatedMsg = payload.new;
        if (currentUser && updatedMsg.user_id === currentUser.id) {
          upsertMessageInState(updatedMsg, true);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'messages' },
      (payload) => {
        const deletedId = payload.old?.id;
        if (deletedId) {
          removeMessageById(deletedId);
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        realtimeDot.classList.add('online');
        realtimeText.textContent = 'в сети (Realtime)';
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        realtimeDot.classList.remove('online');
        realtimeText.textContent = 'ошибка соединения';
      }
    });
}

function unsubscribeFromRealtime() {
  if (realtimeChannel) {
    supabaseClient.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

// === ЗАКРЕПЛЁННЫЕ СООБЩЕНИЯ ===
function getPinnedMessages() {
  // Сортируем от самого свежего (индекс 0) к более ранним
  return allMessages
    .filter((m) => Boolean(m.is_pinned))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function renderPinSegments(total, activeIdx) {
  pinSegments.innerHTML = '';
  const visibleCount = Math.min(total, 5);
  const mappedActiveSlot =
    total <= 1
      ? 0
      : total <= 5
        ? activeIdx
        : Math.round((activeIdx / (total - 1)) * (visibleCount - 1));

  // Рисуем сверху вниз: верхний сегмент — самый старый закреп, нижний — самый свежий
  for (let slot = visibleCount - 1; slot >= 0; slot--) {
    const seg = document.createElement('span');
    seg.className = 'pin-segment' + (slot === mappedActiveSlot ? ' active' : '');
    pinSegments.appendChild(seg);
  }
}

function updatePinnedUI() {
  const pinned = getPinnedMessages();

  if (pinned.length === 0) {
    activePinIndex = 0;
    pinnedBarWrap.classList.remove('open');
    pinnedBarWrap.setAttribute('aria-hidden', 'true');
    appScreen.classList.remove('has-pinned');

    if (pinnedModal.classList.contains('is-open')) {
      closePinnedModal();
    }
    return;
  }

  if (activePinIndex >= pinned.length) {
    activePinIndex = 0;
  }

  const currentPinned = pinned[activePinIndex];
  pinnedPreview.textContent = getMessagePreview(currentPinned);
  renderPinSegments(pinned.length, activePinIndex);

  pinnedBarWrap.classList.add('open');
  pinnedBarWrap.setAttribute('aria-hidden', 'false');
  appScreen.classList.add('has-pinned');

  if (pinnedModal.classList.contains('is-open')) {
    renderPinnedModalList();
  }
}

function jumpToMessage(msgId) {
  const targetMsg = allMessages.find((m) => m.id === msgId);
  if (!targetMsg) return;

  // Если сообщение скрыто активным поиском или фильтром — сбрасываем, чтобы показать
  if (!matchesFilter(targetMsg)) {
    searchQuery = '';
    activeFilter = 'all';
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
    filterChips.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === 'all');
    });
    updateFilterGlider();
    renderAllMessages();
  }

  const el = document.getElementById(`msg-${msgId}`);
  if (!el) return;

  el.scrollIntoView({ behavior: 'smooth', block: 'center' });

  el.classList.remove('pin-target-highlight');
  void el.offsetWidth; // перезапуск анимации
  el.classList.add('pin-target-highlight');

  setTimeout(() => {
    el.classList.remove('pin-target-highlight');
  }, 1500);
}

pinnedBar.addEventListener('click', () => {
  const pinned = getPinnedMessages();
  if (pinned.length === 0) return;

  const target = pinned[activePinIndex];
  jumpToMessage(target.id);

  if (pinned.length > 1) {
    activePinIndex = (activePinIndex + 1) % pinned.length;
    updatePinnedUI();
  }
});

pinnedBar.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pinnedBar.click();
  }
});

function openPinnedModal() {
  renderPinnedModalList();
  pinnedModal.classList.add('is-open');
  pinnedModal.setAttribute('aria-hidden', 'false');
}

function closePinnedModal() {
  pinnedModal.classList.remove('is-open');
  pinnedModal.setAttribute('aria-hidden', 'true');
}

function renderPinnedModalList() {
  const pinned = getPinnedMessages();
  pinnedModalCount.textContent = String(pinned.length);
  pinnedModalList.innerHTML = '';

  pinnedModalFooter.classList.toggle('hidden', pinned.length <= 1);

  pinned.forEach((msg, index) => {
    const item = document.createElement('div');
    item.className = 'pinned-item';

    const body = document.createElement('div');
    body.className = 'pinned-item-body';

    const textEl = document.createElement('div');
    textEl.className = 'pinned-item-text';
    textEl.textContent = getMessagePreview(msg);

    const metaEl = document.createElement('div');
    metaEl.className = 'pinned-item-meta';
    metaEl.textContent = `${formatDateLabel(getDateKey(msg.created_at))}, ${formatTime(msg.created_at)}`;

    body.appendChild(textEl);
    body.appendChild(metaEl);

    const unpinBtn = document.createElement('button');
    unpinBtn.type = 'button';
    unpinBtn.className = 'pinned-item-unpin';
    unpinBtn.title = 'Открепить';
    unpinBtn.innerHTML = '×';
    unpinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePinMessage(msg, false);
    });

    item.appendChild(body);
    item.appendChild(unpinBtn);

    item.addEventListener('click', () => {
      activePinIndex = index;
      updatePinnedUI();
      closePinnedModal();
      setTimeout(() => jumpToMessage(msg.id), 140);
    });

    pinnedModalList.appendChild(item);
  });
}

pinnedListBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openPinnedModal();
});

pinnedModalClose.addEventListener('click', closePinnedModal);
pinnedModal.addEventListener('click', (e) => {
  if (e.target === pinnedModal) closePinnedModal();
});

unpinAllBtn.addEventListener('click', async () => {
  const pinnedIds = getPinnedMessages().map((m) => m.id);
  if (pinnedIds.length === 0) return;

  const { error } = await supabaseClient
    .from('messages')
    .update({ is_pinned: false, pinned_at: null })
    .in('id', pinnedIds);

  if (error) {
    showToast('Не удалось открепить: ' + error.message, 'error');
    return;
  }

  allMessages = allMessages.map((m) =>
    m.is_pinned ? { ...m, is_pinned: false, pinned_at: null } : m
  );
  renderAllMessages();
  updatePinnedUI();
  closePinnedModal();
  showToast('Все сообщения откреплены');
});

async function togglePinMessage(msg, forceState = null) {
  const nextPinned = forceState !== null ? forceState : !msg.is_pinned;

  const { data, error } = await supabaseClient
    .from('messages')
    .update({
      is_pinned: nextPinned,
      pinned_at: nextPinned ? new Date().toISOString() : null
    })
    .eq('id', msg.id)
    .select()
    .single();

  if (error) {
    if (error.message.includes('is_pinned')) {
      showToast('Добавьте колонку is_pinned в Supabase (SQL)', 'error');
    } else {
      showToast('Ошибка закрепления: ' + error.message, 'error');
    }
    return;
  }

  if (data) {
    if (nextPinned) activePinIndex = 0;
    upsertMessageInState(data, true);
    showToast(nextPinned ? 'Закреплено' : 'Откреплено', nextPinned ? 'success' : 'info');
  }
}

// === ФИЛЬТРАЦИЯ И ОТРИСОВКА ===
function matchesFilter(msg) {
  const isImage = Boolean(msg.file_path && msg.mime_type?.startsWith('image/'));
  const isFile = Boolean(msg.file_path && !isImage);
  const hasLink = Boolean(msg.content && /https?:\/\/[^\s<]+/.test(msg.content));

  if (activeFilter === 'image' && !isImage) return false;
  if (activeFilter === 'file' && !isFile) return false;
  if (activeFilter === 'link' && !hasLink) return false;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    const inText = (msg.content || '').toLowerCase().includes(q);
    const inFile = (msg.file_name || '').toLowerCase().includes(q);
    if (!inText && !inFile) return false;
  }

  return true;
}

async function loadMessages() {
  const { data, error } = await supabaseClient
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    showToast('Ошибка загрузки: ' + error.message, 'error');
    return;
  }

  allMessages = data || [];
  renderAllMessages();
  updatePinnedUI();
  scrollToBottom(true);
}

function renderAllMessages() {
  messagesList.innerHTML = '';

  if (allMessages.length === 0) {
    emptyState.classList.remove('hidden');
    searchEmptyState.classList.add('hidden');
    updateScrollButton();
    return;
  }

  emptyState.classList.add('hidden');
  const filtered = allMessages.filter(matchesFilter);

  if (filtered.length === 0) {
    searchEmptyState.classList.remove('hidden');
    updateScrollButton();
    return;
  }

  searchEmptyState.classList.add('hidden');

  let lastDateKey = null;
  filtered.forEach((msg) => {
    const dateKey = getDateKey(msg.created_at);
    if (dateKey !== lastDateKey) {
      appendDateDivider(dateKey);
      lastDateKey = dateKey;
    }
    messagesList.appendChild(createMessageElement(msg));
  });

  updateScrollButton();
}

function appendDateDivider(dateKey) {
  const divider = document.createElement('div');
  divider.className = 'date-divider';
  divider.dataset.date = dateKey;
  divider.textContent = formatDateLabel(dateKey);
  messagesList.appendChild(divider);
}

function createPinIconSvg() {
  return `
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 17v5"></path>
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path>
    </svg>
  `;
}

function createMessageElement(msg) {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.id = `msg-${msg.id}`;
  bubble.dataset.date = getDateKey(msg.created_at);

  if (msg.file_path) {
    const isImage = msg.mime_type && msg.mime_type.startsWith('image/');

    if (isImage) {
      const imageWrap = document.createElement('div');
      imageWrap.className = 'image-wrap';

      const img = document.createElement('img');
      img.className = 'message-image';
      img.loading = 'lazy';
      img.alt = msg.file_name || 'Изображение';
      imageWrap.appendChild(img);

      const dlPill = document.createElement('button');
      dlPill.type = 'button';
      dlPill.className = 'image-download-pill';
      dlPill.textContent = '↓';
      dlPill.title = `Скачать ${msg.file_name || 'фото'}`;
      dlPill.addEventListener('click', (e) => {
        e.stopPropagation();
        downloadFile(msg, dlPill);
      });
      imageWrap.appendChild(dlPill);

      bubble.appendChild(imageWrap);

      const wasAtBottom = isNearBottom();
      getSignedFileUrl(msg.file_path).then((url) => {
        if (!url) return;
        img.src = url;
        img.onload = () => {
          if (wasAtBottom) scrollToBottom(true);
        };
        img.addEventListener('click', () => openLightbox(url, msg));
      });
    } else {
      const fileCard = document.createElement('div');
      fileCard.className = 'file-card';

      const fileIcon = document.createElement('div');
      fileIcon.className = 'file-icon';
      fileIcon.innerHTML = `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
          <polyline points="13 2 13 9 20 9"></polyline>
        </svg>
      `;

      const fileInfo = document.createElement('div');
      fileInfo.className = 'file-info';

      const fileNameEl = document.createElement('div');
      fileNameEl.className = 'file-name';
      fileNameEl.textContent = msg.file_name || 'Файл';
      fileNameEl.title = msg.file_name || 'Файл';

      const fileSizeEl = document.createElement('div');
      fileSizeEl.className = 'file-size';
      fileSizeEl.textContent = formatFileSize(msg.file_size);

      fileInfo.appendChild(fileNameEl);
      fileInfo.appendChild(fileSizeEl);

      const downloadBtn = document.createElement('button');
      downloadBtn.type = 'button';
      downloadBtn.className = 'file-download-btn';
      downloadBtn.textContent = 'Скачать';
      downloadBtn.addEventListener('click', () => downloadFile(msg, downloadBtn));

      fileCard.appendChild(fileIcon);
      fileCard.appendChild(fileInfo);
      fileCard.appendChild(downloadBtn);
      bubble.appendChild(fileCard);
    }
  }

  if (msg.content) {
    const textEl = document.createElement('div');
    textEl.className = 'message-text';
    textEl.innerHTML = formatTextWithLinks(msg.content);
    bubble.appendChild(textEl);
  }

  const meta = document.createElement('div');
  meta.className = 'message-meta';

  const actions = document.createElement('div');
  actions.className = 'msg-actions';

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'msg-action-btn' + (msg.is_pinned ? ' pinned' : '');
  pinBtn.title = msg.is_pinned ? 'Открепить' : 'Закрепить';
  pinBtn.innerHTML = createPinIconSvg();
  pinBtn.addEventListener('click', () => togglePinMessage(msg));
  actions.appendChild(pinBtn);

  if (msg.content) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'msg-action-btn';
    copyBtn.title = 'Копировать текст';
    copyBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
      </svg>
    `;
    copyBtn.addEventListener('click', () => copyText(msg.content));
    actions.appendChild(copyBtn);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'msg-action-btn';
  editBtn.title = msg.file_path ? 'Изменить подпись' : 'Редактировать';
  editBtn.innerHTML = `
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
    </svg>
  `;
  editBtn.addEventListener('click', () => startEdit(msg));
  actions.appendChild(editBtn);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'msg-action-btn delete';
  deleteBtn.title = 'Удалить';
  deleteBtn.innerHTML = `
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="3 6 5 6 21 6"></polyline>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
      <path d="M10 11v6"></path>
      <path d="M14 11v6"></path>
    </svg>
  `;
  deleteBtn.addEventListener('click', () => requestDeleteMessage(msg));
  actions.appendChild(deleteBtn);

  meta.appendChild(actions);

  if (msg.is_pinned) {
    const pinBadge = document.createElement('span');
    pinBadge.className = 'msg-pin-badge';
    pinBadge.title = 'Закреплено';
    pinBadge.innerHTML = createPinIconSvg();
    meta.appendChild(pinBadge);
  }

  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatTime(msg.created_at);
  meta.appendChild(timeSpan);

  bubble.appendChild(meta);

  return bubble;
}

function upsertMessageInState(msg, isUpdate = false) {
  const idx = allMessages.findIndex((m) => m.id === msg.id);
  const shouldAutoScroll = isNearBottom();

  if (idx !== -1) {
    allMessages[idx] = msg;
    const existingEl = document.getElementById(`msg-${msg.id}`);
    if (existingEl) {
      if (matchesFilter(msg)) {
        existingEl.replaceWith(createMessageElement(msg));
      } else {
        removeDomElementOnly(msg.id);
      }
    } else if (matchesFilter(msg)) {
      renderAllMessages();
    }
    updatePinnedUI();
    return;
  }

  allMessages.push(msg);

  if (isUpdate) {
    renderAllMessages();
    updatePinnedUI();
    return;
  }

  emptyState.classList.add('hidden');
  updatePinnedUI();

  if (!matchesFilter(msg)) return;

  searchEmptyState.classList.add('hidden');

  const dateKey = getDateKey(msg.created_at);
  const hasDivider = messagesList.querySelector(`.date-divider[data-date="${dateKey}"]`);
  if (!hasDivider) {
    appendDateDivider(dateKey);
  }

  messagesList.appendChild(createMessageElement(msg));

  if (shouldAutoScroll) {
    scrollToBottom();
  } else {
    updateScrollButton();
  }
}

function removeDomElementOnly(id) {
  const el = document.getElementById(`msg-${id}`);
  if (!el) return;

  const dateKey = el.dataset.date;
  el.remove();

  if (dateKey && !messagesList.querySelector(`.message-bubble[data-date="${dateKey}"]`)) {
    const divider = messagesList.querySelector(`.date-divider[data-date="${dateKey}"]`);
    if (divider) divider.remove();
  }
}

function removeMessageById(id) {
  allMessages = allMessages.filter((m) => m.id !== id);
  removeDomElementOnly(id);

  if (editingMessageId === id) {
    cancelEdit();
  }

  if (allMessages.length === 0) {
    emptyState.classList.remove('hidden');
    searchEmptyState.classList.add('hidden');
  } else if (messagesList.querySelectorAll('.message-bubble').length === 0) {
    searchEmptyState.classList.remove('hidden');
  }

  updatePinnedUI();
  updateScrollButton();
}

// === ДЕЙСТВИЯ С ЗАМЕТКАМИ ===
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Скопировано', 'success');
  } catch {
    showToast('Не удалось скопировать', 'error');
  }
}

function startEdit(msg) {
  editingMessageId = msg.id;
  editPreviewText.textContent = msg.content || msg.file_name || 'Файл';
  editBanner.classList.remove('hidden');
  appScreen.classList.add('editing-open');
  messageInput.value = msg.content || '';
  autoResizeTextarea();
  messageInput.focus();
}

function cancelEdit() {
  editingMessageId = null;
  editBanner.classList.add('hidden');
  appScreen.classList.remove('editing-open');
  editPreviewText.textContent = '';
  restoreDraft();
}

async function saveEditedMessage(newText) {
  const targetMsg = allMessages.find((m) => m.id === editingMessageId);
  if (!targetMsg) {
    cancelEdit();
    return;
  }

  const trimmed = newText.trim();
  if (!trimmed && !targetMsg.file_path) {
    showToast('Заметка не может быть пустой', 'error');
    return;
  }

  const { data, error } = await supabaseClient
    .from('messages')
    .update({ content: trimmed || null })
    .eq('id', editingMessageId)
    .select()
    .single();

  if (error) {
    showToast('Ошибка обновления: ' + error.message, 'error');
    return;
  }

  cancelEdit();
  messageInput.value = '';
  autoResizeTextarea();

  if (data) {
    upsertMessageInState(data, true);
    showToast('Обновлено', 'success');
  }
}

async function sendTextMessage(text) {
  if (!currentUser) return;

  const { data, error } = await supabaseClient
    .from('messages')
    .insert({
      content: text,
      user_id: currentUser.id
    })
    .select()
    .single();

  if (error) {
    showToast('Не удалось отправить: ' + error.message, 'error');
    messageInput.value = text;
    saveDraft(text);
    autoResizeTextarea();
    return;
  }

  if (data) {
    upsertMessageInState(data);
    scrollToBottom();
  }
}

// === ЗАГРУЗКА И СКАЧИВАНИЕ ФАЙЛОВ ===
async function handleFilesUpload(fileList) {
  if (!currentUser || !fileList || fileList.length === 0) return;

  const files = Array.from(fileList);
  let caption = !editingMessageId ? messageInput.value.trim() : '';

  if (caption) {
    messageInput.value = '';
    saveDraft('');
    autoResizeTextarea();
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    uploadStatus.textContent = `Загрузка (${i + 1}/${files.length}): ${file.name}...`;
    uploadStatus.classList.remove('hidden');

    const safeFileName = sanitizeFileName(file.name);
    const filePath = `${currentUser.id}/${Date.now()}_${safeFileName}`;

    const { error: uploadError } = await supabaseClient.storage
      .from('files')
      .upload(filePath, file, {
        contentType: file.type || 'application/octet-stream'
      });

    if (uploadError) {
      showToast(`Ошибка загрузки "${file.name}": ${uploadError.message}`, 'error');
      continue;
    }

    const fileCaption = i === 0 && caption ? caption : null;

    const { data, error: dbError } = await supabaseClient
      .from('messages')
      .insert({
        user_id: currentUser.id,
        content: fileCaption,
        file_path: filePath,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream'
      })
      .select()
      .single();

    if (dbError) {
      showToast(`Файл загружен, но не сохранился: ${dbError.message}`, 'error');
      continue;
    }

    if (data) {
      upsertMessageInState(data);
      scrollToBottom();
    }
  }

  uploadStatus.classList.add('hidden');
  uploadStatus.textContent = '';
}

async function downloadFile(msg, buttonEl) {
  if (!msg.file_path) return;

  const originalText = buttonEl.textContent;
  buttonEl.disabled = true;
  buttonEl.textContent = '...';

  const { data, error } = await supabaseClient.storage
    .from('files')
    .download(msg.file_path);

  buttonEl.disabled = false;
  buttonEl.textContent = originalText;

  if (error) {
    showToast('Не удалось скачать файл: ' + error.message, 'error');
    return;
  }

  const blobUrl = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = msg.file_name || 'file';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}

// === УДАЛЕНИЕ ===
function requestDeleteMessage(msg) {
  pendingDeleteMsg = msg;
  confirmText.textContent = msg.file_name
    ? `Файл «${msg.file_name}» будет удалён навсегда.`
    : 'Заметка будет удалена навсегда.';
  confirmModal.classList.remove('hidden');
}

function closeConfirmModal() {
  pendingDeleteMsg = null;
  confirmModal.classList.add('hidden');
}

async function executeDeleteMessage() {
  const msg = pendingDeleteMsg;
  closeConfirmModal();
  if (!msg) return;

  if (msg.file_path) {
    signedUrlCache.delete(msg.file_path);
    const { error: storageError } = await supabaseClient.storage
      .from('files')
      .remove([msg.file_path]);

    if (storageError) {
      console.warn('Не удалось удалить файл из Storage:', storageError.message);
    }
  }

  const { error } = await supabaseClient
    .from('messages')
    .delete()
    .eq('id', msg.id);

  if (error) {
    showToast('Не удалось удалить: ' + error.message, 'error');
    return;
  }

  removeMessageById(msg.id);
  showToast('Удалено');
}

confirmCancelBtn.addEventListener('click', closeConfirmModal);
confirmOkBtn.addEventListener('click', executeDeleteMessage);
confirmModal.addEventListener('click', (e) => {
  if (e.target === confirmModal) closeConfirmModal();
});

// === LIGHTBOX ===
function openLightbox(url, msg) {
  lightboxMsg = msg;
  lightboxImg.src = url;
  lightboxCaption.textContent = msg.file_name || 'Изображение';
  lightbox.classList.remove('hidden');
}

function closeLightbox() {
  lightbox.classList.add('hidden');
  lightboxImg.src = '';
  lightboxMsg = null;
}

lightboxCloseBtn.addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeLightbox();
});
lightboxDownloadBtn.addEventListener('click', () => {
  if (lightboxMsg) downloadFile(lightboxMsg, lightboxDownloadBtn);
});

// === ЧЕРНОВИК ===
function saveDraft(text) {
  if (editingMessageId) return;
  if (text) {
    localStorage.setItem(DRAFT_KEY, text);
  } else {
    localStorage.removeItem(DRAFT_KEY);
  }
}

function restoreDraft() {
  if (editingMessageId) return;
  const draft = localStorage.getItem(DRAFT_KEY) || '';
  messageInput.value = draft;
  autoResizeTextarea();
}

// === ПОИСК И ФИЛЬТРЫ ===
searchToggleBtn.addEventListener('click', () => {
  const isOpen = searchBarWrap.classList.contains('open');
  searchBarWrap.classList.toggle('open', !isOpen);
  searchBarWrap.setAttribute('aria-hidden', String(isOpen));
  searchToggleBtn.classList.toggle('active', !isOpen);
  appScreen.classList.toggle('search-open', !isOpen);

  if (!isOpen) {
    requestAnimationFrame(updateFilterGlider);
    setTimeout(() => searchInput.focus(), 80);
  } else if (searchQuery || activeFilter !== 'all') {
    searchQuery = '';
    activeFilter = 'all';
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
    filterChips.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === 'all');
    });
    updateFilterGlider();
    renderAllMessages();
  }
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value.trim();
  searchClearBtn.classList.toggle('hidden', !searchQuery);
  renderAllMessages();
});

searchClearBtn.addEventListener('click', () => {
  searchQuery = '';
  searchInput.value = '';
  searchClearBtn.classList.add('hidden');
  renderAllMessages();
  searchInput.focus();
});

filterChips.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-chip');
  if (!btn) return;
  activeFilter = btn.dataset.filter;
  filterChips.querySelectorAll('.filter-chip').forEach((el) => {
    el.classList.toggle('active', el === btn);
  });
  updateFilterGlider();
  renderAllMessages();
});

window.addEventListener('resize', updateFilterGlider);

// === КОМПОЗЕР, СКРОЛЛ И ГОРЯЧИЕ КЛАВИШИ ===
messagesContainer.addEventListener('scroll', updateScrollButton);
scrollBottomBtn.addEventListener('click', () => scrollToBottom());

cancelEditBtn.addEventListener('click', () => {
  cancelEdit();
  messageInput.focus();
});

messageInput.addEventListener('input', () => {
  autoResizeTextarea();
  saveDraft(messageInput.value);
});

messageInput.addEventListener('keydown', (e) => {
  const isDesktop = window.matchMedia('(pointer: fine)').matches;
  if (isDesktop && e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    composerForm.requestSubmit();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!lightbox.classList.contains('hidden')) {
      closeLightbox();
    } else if (pinnedModal.classList.contains('is-open')) {
      closePinnedModal();
    } else if (!confirmModal.classList.contains('hidden')) {
      closeConfirmModal();
    } else if (editingMessageId) {
      cancelEdit();
    }
  }
});

composerForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (editingMessageId) {
    await saveEditedMessage(messageInput.value);
    return;
  }

  const text = messageInput.value.trim();
  if (!text) return;

  messageInput.value = '';
  saveDraft('');
  autoResizeTextarea();

  await sendTextMessage(text);
});

attachBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async () => {
  if (fileInput.files.length > 0) {
    await handleFilesUpload(fileInput.files);
    fileInput.value = '';
  }
});

// Drag-and-Drop
appScreen.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
  dragCounter++;
  dropOverlay.classList.remove('hidden');
});

appScreen.addEventListener('dragover', (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
});

appScreen.addEventListener('dragleave', (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
  dragCounter--;
  if (dragCounter <= 0) {
    dragCounter = 0;
    dropOverlay.classList.add('hidden');
  }
});

appScreen.addEventListener('drop', async (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
  dragCounter = 0;
  dropOverlay.classList.add('hidden');

  if (e.dataTransfer.files.length > 0) {
    await handleFilesUpload(e.dataTransfer.files);
  }
});

window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// Вставка скриншотов по Ctrl+V
document.addEventListener('paste', async (e) => {
  if (!currentUser || appScreen.classList.contains('hidden')) return;

  const clipboardData = e.clipboardData;
  if (!clipboardData) return;

  let pastedFiles = Array.from(clipboardData.files || []);
  if (pastedFiles.length === 0 && clipboardData.items) {
    for (const item of clipboardData.items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
  }

  const hasPlainText = Boolean(clipboardData.getData('text/plain'));
  if (pastedFiles.length > 0 && !hasPlainText) {
    e.preventDefault();

    const preparedFiles = pastedFiles.map((file) => {
      if (!file.name || file.name === 'image.png') {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
        const ext = file.type === 'image/jpeg' ? 'jpg' : 'png';
        return new File([file], `screenshot_${stamp}.${ext}`, {
          type: file.type || 'image/png'
        });
      }
      return file;
    });

    await handleFilesUpload(preparedFiles);
  }
});

initAuth();