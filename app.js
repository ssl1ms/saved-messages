// === НАСТРОЙКИ ПОДКЛЮЧЕНИЯ К SUPABASE ===
// Вставьте сюда ваши ключи из Шага 1.5 (кавычки не удаляйте, URL без /rest/v1!)
const SUPABASE_URL = 'https://khcbqltoxdsmmwlqkjsh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Oye_U6uSCsrXR8E-zm9YVw_1oOyQ1uR';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// === ЭЛЕМЕНТЫ ИНТЕРФЕЙСА ===
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email-input');
const passwordInput = document.getElementById('password-input');
const authError = document.getElementById('auth-error');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');

const messagesContainer = document.getElementById('messages-container');
const messagesList = document.getElementById('messages-list');
const emptyState = document.getElementById('empty-state');

const composerForm = document.getElementById('composer-form');
const messageInput = document.getElementById('message-input');
const attachBtn = document.getElementById('attach-btn');
const fileInput = document.getElementById('file-input');
const uploadStatus = document.getElementById('upload-status');
const dropOverlay = document.getElementById('drop-overlay');

const realtimeDot = document.getElementById('realtime-dot');
const realtimeText = document.getElementById('realtime-text');

let currentUser = null;
let realtimeChannel = null;
let dragCounter = 0;

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatTextWithLinks(text) {
  const safeText = escapeHtml(text);
  const urlRegex = /(https?:\/\/[^\s<]+)/g;
  return safeText.replace(
    urlRegex,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
  );
}

function formatTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit'
  });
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

function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function showAuthError(message) {
  authError.textContent = message;
  authError.classList.remove('hidden');
}

function hideAuthError() {
  authError.textContent = '';
  authError.classList.add('hidden');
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

    if (!isSameUser) {
      loadMessages();
      subscribeToRealtime();
    }
  } else {
    currentUser = null;
    unsubscribeFromRealtime();
    appScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
    messagesList.innerHTML = '';
    realtimeDot.classList.remove('online');
    realtimeText.textContent = 'не в сети';
  }
}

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
    console.error('Ошибка входа:', error.message);
  } else {
    passwordInput.value = '';
  }
});

logoutBtn.addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});

// === REALTIME (WEBSOCKETS) ===
function subscribeToRealtime() {
  unsubscribeFromRealtime();

  realtimeDot.classList.remove('online');
  realtimeText.textContent = 'подключение...';

  realtimeChannel = supabaseClient
    .channel('saved-messages-realtime')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      },
      (payload) => {
        const newMsg = payload.new;
        if (currentUser && newMsg.user_id === currentUser.id) {
          renderMessage(newMsg);
          scrollToBottom();
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'messages'
      },
      (payload) => {
        const deletedId = payload.old?.id;
        if (deletedId) {
          removeMessageFromDom(deletedId);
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

// === ЧТЕНИЕ И ОТРИСОВКА СООБЩЕНИЙ ===
async function loadMessages() {
  const { data, error } = await supabaseClient
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Ошибка загрузки сообщений:', error.message);
    return;
  }

  messagesList.innerHTML = '';

  if (!data || data.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  data.forEach((msg) => renderMessage(msg));
  scrollToBottom();
}

function renderMessage(msg) {
  if (document.getElementById(`msg-${msg.id}`)) {
    return;
  }

  emptyState.classList.add('hidden');

  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.id = `msg-${msg.id}`;

  if (msg.file_path) {
    if (msg.mime_type && msg.mime_type.startsWith('image/')) {
      const img = document.createElement('img');
      img.className = 'message-image';
      img.alt = msg.file_name || 'Изображение';
      bubble.appendChild(img);

      supabaseClient.storage
        .from('files')
        .createSignedUrl(msg.file_path, 3600)
        .then(({ data, error }) => {
          if (!error && data?.signedUrl) {
            img.src = data.signedUrl;
            img.onload = scrollToBottom;
          }
        });
    }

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

  if (msg.content) {
    const textEl = document.createElement('div');
    textEl.className = 'message-text';
    textEl.innerHTML = formatTextWithLinks(msg.content);
    bubble.appendChild(textEl);
  }

  const meta = document.createElement('div');
  meta.className = 'message-meta';

  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatTime(msg.created_at);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'delete-msg-btn';
  deleteBtn.title = 'Удалить';
  deleteBtn.textContent = '×';
  deleteBtn.addEventListener('click', () => deleteMessage(msg));

  meta.appendChild(timeSpan);
  meta.appendChild(deleteBtn);
  bubble.appendChild(meta);

  messagesList.appendChild(bubble);
}

function removeMessageFromDom(id) {
  const el = document.getElementById(`msg-${id}`);
  if (el) el.remove();

  if (messagesList.children.length === 0) {
    emptyState.classList.remove('hidden');
  }
}

// === ОТПРАВКА ТЕКСТА ===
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
    alert('Не удалось отправить заметку: ' + error.message);
    return;
  }

  if (data) {
    renderMessage(data);
    scrollToBottom();
  }
}

// === ЗАГРУЗКА И СКАЧИВАНИЕ ФАЙЛОВ ===
async function handleFilesUpload(fileList) {
  if (!currentUser || !fileList || fileList.length === 0) return;

  const files = Array.from(fileList);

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
      alert(`Ошибка загрузки файла "${file.name}": ${uploadError.message}`);
      continue;
    }

    const { data, error: dbError } = await supabaseClient
      .from('messages')
      .insert({
        user_id: currentUser.id,
        content: null,
        file_path: filePath,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream'
      })
      .select()
      .single();

    if (dbError) {
      alert(`Файл загружен, но не сохранился в ленту: ${dbError.message}`);
      continue;
    }

    if (data) {
      renderMessage(data);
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
    alert('Не удалось скачать файл: ' + error.message);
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

// === УДАЛЕНИЕ СООБЩЕНИЯ (И ФАЙЛА ИЗ STORAGE) ===
async function deleteMessage(msg) {
  if (msg.file_path) {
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
    alert('Не удалось удалить: ' + error.message);
    return;
  }

  removeMessageFromDom(msg.id);
}

// === ОБРАБОТЧИКИ СОБЫТИЙ ИНТЕРФЕЙСА ===
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + 'px';
});

messageInput.addEventListener('keydown', (e) => {
  const isDesktop = window.matchMedia('(pointer: fine)').matches;
  if (isDesktop && e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    composerForm.requestSubmit();
  }
});

composerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  messageInput.value = '';
  messageInput.style.height = 'auto';

  await sendTextMessage(text);
});

// Кнопка «Скрепка»
attachBtn.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', async () => {
  if (fileInput.files.length > 0) {
    await handleFilesUpload(fileInput.files);
    fileInput.value = '';
  }
});

// Перетаскивание файлов (Drag-and-Drop)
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

// Запрещаем браузеру открывать файл, если его случайно бросили мимо области
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// Вставка скриншотов (Win + Shift + S) и файлов из буфера обмена по Ctrl + V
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

// Запуск приложения
initAuth();