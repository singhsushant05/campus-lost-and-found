const state = {
  token: localStorage.getItem('clf_token') || '',
  user: null,
  authMode: 'login',
  onlyMine: false,
};

const els = {
  cloudStatus: document.getElementById('cloudStatus'),
  myPostsBtn: document.getElementById('myPostsBtn'),
  reportBtn: document.getElementById('reportBtn'),
  loginOpenBtn: document.getElementById('loginOpenBtn'),
  registerOpenBtn: document.getElementById('registerOpenBtn'),
  userMenu: document.getElementById('userMenu'),
  userNameLabel: document.getElementById('userNameLabel'),
  logoutBtn: document.getElementById('logoutBtn'),
  searchInput: document.getElementById('searchInput'),
  typeFilter: document.getElementById('typeFilter'),
  categoryFilter: document.getElementById('categoryFilter'),
  statusFilter: document.getElementById('statusFilter'),
  clearFiltersBtn: document.getElementById('clearFiltersBtn'),
  resultsCount: document.getElementById('resultsCount'),
  activeScopeLabel: document.getElementById('activeScopeLabel'),
  itemsGrid: document.getElementById('itemsGrid'),
  authDialog: document.getElementById('authDialog'),
  authForm: document.getElementById('authForm'),
  authTitle: document.getElementById('authTitle'),
  authError: document.getElementById('authError'),
  registerFields: document.getElementById('registerFields'),
  authName: document.getElementById('authName'),
  authRollNo: document.getElementById('authRollNo'),
  authPhone: document.getElementById('authPhone'),
  authEmail: document.getElementById('authEmail'),
  authPassword: document.getElementById('authPassword'),
  toggleAuthModeBtn: document.getElementById('toggleAuthModeBtn'),
  authSubmitBtn: document.getElementById('authSubmitBtn'),
  reportDialog: document.getElementById('reportDialog'),
  reportForm: document.getElementById('reportForm'),
  reportError: document.getElementById('reportError'),
  reportSubmitBtn: document.getElementById('reportSubmitBtn'),
  itemDate: document.getElementById('itemDate'),
  detailDialog: document.getElementById('detailDialog'),
  detailContent: document.getElementById('detailContent'),
};

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function loadHealth() {
  try {
    const data = await apiFetch('/api/health');
    if (data.mode === 'cloud') {
      const label =
        data.storageProvider === 's3' || data.dbProvider === 'postgres'
          ? 'Cloud: AWS'
          : 'Cloud: Supabase';
      els.cloudStatus.textContent = label;
      els.cloudStatus.classList.add('cloud');
    } else {
      els.cloudStatus.textContent = 'Local Mode';
      els.cloudStatus.classList.remove('cloud');
    }
  } catch {
    els.cloudStatus.textContent = 'Offline';
  }
}

async function loadCurrentUser() {
  if (!state.token) {
    state.user = null;
    renderAuthUI();
    return;
  }
  try {
    const data = await apiFetch('/api/auth/me');
    state.user = data.user;
  } catch {
    state.token = '';
    state.user = null;
    localStorage.removeItem('clf_token');
  }
  renderAuthUI();
}

function renderAuthUI() {
  const loggedIn = Boolean(state.user);
  els.loginOpenBtn.classList.toggle('hidden', loggedIn);
  els.registerOpenBtn.classList.toggle('hidden', loggedIn);
  els.userMenu.classList.toggle('hidden', !loggedIn);
  els.myPostsBtn.classList.toggle('hidden', !loggedIn);

  if (loggedIn) {
    els.userNameLabel.textContent = state.user.name;
    els.myPostsBtn.textContent = state.onlyMine ? 'All Posts' : 'My Posts';
    els.activeScopeLabel.textContent = state.onlyMine ? 'Showing your reported items' : '';
  } else {
    state.onlyMine = false;
    els.activeScopeLabel.textContent = '';
  }
}

function openAuthModal(mode) {
  state.authMode = mode;
  els.authError.classList.add('hidden');
  els.authForm.reset();

  const isRegister = mode === 'register';
  els.authTitle.textContent = isRegister ? 'Create Account' : 'Log In';
  els.authSubmitBtn.textContent = isRegister ? 'Register' : 'Log In';
  els.registerFields.classList.toggle('hidden', !isRegister);
  els.authName.required = isRegister;
  els.toggleAuthModeBtn.textContent = isRegister
    ? 'Already have an account? Log In'
    : 'Need an account? Register';

  els.authDialog.showModal();
}

async function loadItems() {
  const params = new URLSearchParams();
  if (els.searchInput.value.trim()) params.set('q', els.searchInput.value.trim());
  if (els.typeFilter.value) params.set('type', els.typeFilter.value);
  if (els.categoryFilter.value) params.set('category', els.categoryFilter.value);
  if (els.statusFilter.value) params.set('status', els.statusFilter.value);
  if (state.onlyMine && state.user) params.set('userId', state.user.id);

  try {
    const data = await apiFetch(`/api/items?${params.toString()}`);
    renderItems(data.items || []);
  } catch (err) {
    els.itemsGrid.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function renderItems(items) {
  els.resultsCount.textContent = `${items.length} item${items.length === 1 ? '' : 's'} found`;

  if (!items.length) {
    els.itemsGrid.innerHTML = `
      <div class="empty-state">
        No matching items found. Try adjusting your search or report a new item.
      </div>
    `;
    return;
  }

  els.itemsGrid.innerHTML = items
    .map((item) => {
      const thumb = item.image_url
        ? `<img class="item-thumb" src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
        : `<div class="item-placeholder">No image uploaded</div>`;

      return `
        <article class="item-card">
          ${thumb}
          <div class="item-body">
            <div class="badges">
              <span class="badge badge-${escapeHtml(item.type)}">${escapeHtml(item.type)}</span>
              <span class="badge badge-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
            </div>
            <h3 class="item-title">${escapeHtml(item.title)}</h3>
            <p class="item-meta">${escapeHtml(item.category)} &bull; ${escapeHtml(item.location)} &bull; ${escapeHtml(item.item_date)}</p>
            <p class="item-desc">${escapeHtml(item.description)}</p>
            <div class="item-actions">
              <button class="btn btn-secondary btn-sm" type="button" data-view-id="${escapeHtml(item.id)}">
                View Details
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

async function openItemDetails(id) {
  try {
    const { item } = await apiFetch(`/api/items/${encodeURIComponent(id)}`);
    const isOwner = state.user && state.user.id === item.user_id;

    const imageBlock = item.image_url
      ? `<img class="detail-image" src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" />`
      : '';

    const ownerBlock = isOwner
      ? `
        <div class="owner-actions">
          ${item.status !== 'recovered' ? `<button class="btn btn-primary btn-sm" data-status-id="${escapeHtml(item.id)}" data-next-status="recovered" type="button">Mark as Recovered</button>` : ''}
          ${item.status !== 'closed' ? `<button class="btn btn-secondary btn-sm" data-status-id="${escapeHtml(item.id)}" data-next-status="closed" type="button">Close Listing</button>` : ''}
          ${item.status !== 'open' ? `<button class="btn btn-secondary btn-sm" data-status-id="${escapeHtml(item.id)}" data-next-status="open" type="button">Reopen</button>` : ''}
          <button class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(item.id)}" type="button">Delete</button>
        </div>
      `
      : '';

    els.detailContent.innerHTML = `
      <div class="modal-header">
        <h2>${escapeHtml(item.title)}</h2>
        <button type="button" class="close-btn" data-close="detailDialog" aria-label="Close">&times;</button>
      </div>
      <div class="badges">
        <span class="badge badge-${escapeHtml(item.type)}">${escapeHtml(item.type)}</span>
        <span class="badge badge-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
      </div>
      ${imageBlock}
      <p class="item-meta">
        <strong>Category:</strong> ${escapeHtml(item.category)} &bull;
        <strong>Location:</strong> ${escapeHtml(item.location)} &bull;
        <strong>Date:</strong> ${escapeHtml(item.item_date)}
      </p>
      <p>${escapeHtml(item.description)}</p>
      <div class="contact-box">
        <h3>Contact Poster</h3>
        <div><strong>Name:</strong> ${escapeHtml(item.poster.name)} ${item.poster.roll_no ? `(${escapeHtml(item.poster.roll_no)})` : ''}</div>
        ${item.poster.email ? `<div><strong>Email:</strong> <a href="mailto:${escapeHtml(item.poster.email)}">${escapeHtml(item.poster.email)}</a></div>` : ''}
        ${item.poster.phone ? `<div><strong>Phone:</strong> <a href="tel:${escapeHtml(item.poster.phone)}">${escapeHtml(item.poster.phone)}</a></div>` : ''}
        ${item.contact_info ? `<div><strong>Note:</strong> ${escapeHtml(item.contact_info)}</div>` : ''}
      </div>
      ${ownerBlock}
    `;

    els.detailDialog.showModal();
  } catch (err) {
    alert(err.message);
  }
}

// Event listeners
els.loginOpenBtn.addEventListener('click', () => openAuthModal('login'));
els.registerOpenBtn.addEventListener('click', () => openAuthModal('register'));
els.toggleAuthModeBtn.addEventListener('click', () => {
  openAuthModal(state.authMode === 'login' ? 'register' : 'login');
});

els.logoutBtn.addEventListener('click', () => {
  state.token = '';
  state.user = null;
  localStorage.removeItem('clf_token');
  renderAuthUI();
  loadItems();
});

els.myPostsBtn.addEventListener('click', () => {
  state.onlyMine = !state.onlyMine;
  renderAuthUI();
  loadItems();
});

els.reportBtn.addEventListener('click', () => {
  if (!state.user) {
    openAuthModal('login');
    return;
  }
  els.reportError.classList.add('hidden');
  els.reportForm.reset();
  els.itemDate.value = new Date().toISOString().slice(0, 10);
  els.reportDialog.showModal();
});

els.authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.authError.classList.add('hidden');
  const isRegister = state.authMode === 'register';

  const payload = {
    email: els.authEmail.value.trim(),
    password: els.authPassword.value,
  };
  if (isRegister) {
    payload.name = els.authName.value.trim();
    payload.rollNo = els.authRollNo.value.trim();
    payload.phone = els.authPhone.value.trim();
  }

  try {
    const data = await apiFetch(`/api/auth/${isRegister ? 'register' : 'login'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('clf_token', state.token);
    els.authDialog.close();
    renderAuthUI();
    loadItems();
  } catch (err) {
    els.authError.textContent = err.message;
    els.authError.classList.remove('hidden');
  }
});

els.reportForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.reportError.classList.add('hidden');
  els.reportSubmitBtn.disabled = true;

  try {
    const formData = new FormData();
    formData.append('type', document.getElementById('itemType').value);
    formData.append('category', document.getElementById('itemCategory').value);
    formData.append('title', document.getElementById('itemTitle').value.trim());
    formData.append('location', document.getElementById('itemLocation').value.trim());
    formData.append('itemDate', els.itemDate.value);
    formData.append('description', document.getElementById('itemDescription').value.trim());
    formData.append('contactInfo', document.getElementById('itemContact').value.trim());

    const imageInput = document.getElementById('itemImage');
    if (imageInput.files[0]) {
      formData.append('image', imageInput.files[0]);
    }

    await apiFetch('/api/items', {
      method: 'POST',
      body: formData,
    });

    els.reportDialog.close();
    loadItems();
  } catch (err) {
    els.reportError.textContent = err.message;
    els.reportError.classList.remove('hidden');
  } finally {
    els.reportSubmitBtn.disabled = false;
  }
});

let searchTimer;
els.searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadItems, 250);
});
els.typeFilter.addEventListener('change', loadItems);
els.categoryFilter.addEventListener('change', loadItems);
els.statusFilter.addEventListener('change', loadItems);
els.clearFiltersBtn.addEventListener('click', () => {
  els.searchInput.value = '';
  els.typeFilter.value = '';
  els.categoryFilter.value = '';
  els.statusFilter.value = 'open';
  state.onlyMine = false;
  renderAuthUI();
  loadItems();
});

document.addEventListener('click', async (e) => {
  const closeId = e.target.getAttribute('data-close');
  if (closeId) {
    document.getElementById(closeId).close();
    return;
  }

  const viewId = e.target.getAttribute('data-view-id');
  if (viewId) {
    openItemDetails(viewId);
    return;
  }

  const statusId = e.target.getAttribute('data-status-id');
  const nextStatus = e.target.getAttribute('data-next-status');
  if (statusId && nextStatus) {
    try {
      await apiFetch(`/api/items/${encodeURIComponent(statusId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      els.detailDialog.close();
      loadItems();
    } catch (err) {
      alert(err.message);
    }
    return;
  }

  const deleteId = e.target.getAttribute('data-delete-id');
  if (deleteId) {
    if (!confirm('Delete this item listing permanently?')) return;
    try {
      await apiFetch(`/api/items/${encodeURIComponent(deleteId)}`, {
        method: 'DELETE',
      });
      els.detailDialog.close();
      loadItems();
    } catch (err) {
      alert(err.message);
    }
  }
});

// Initialize
(async function init() {
  await loadHealth();
  await loadCurrentUser();
  await loadItems();
})();

