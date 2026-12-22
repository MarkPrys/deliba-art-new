import {displayArtwork} from '../artwork-crop.js';

const $ = selector => document.querySelector(selector);
const login = $('#login');
const loginForm = $('#login-form');
const manage = $('#manage');
const editor = $('#editor');
const form = $('#artwork-form');
const imageInput = $('#artwork-image');
const preview = $('#artwork-preview');
const list = $('#artwork-list');
const logout = $('#logout');
const saveButton = $('#save-artwork');
const removeButton = $('#delete-artwork');
const deleteDialog = $('#delete-dialog');
const confirmDelete = $('#confirm-delete');
const priceFormat = new Intl.NumberFormat('ru', {style: 'currency', currency: 'EUR', maximumFractionDigits: 2});
let artworks = [];
let selected = null;
let previewUrl;
let busy = false;

function message(selector, text = '', error = false) {
  const element = $(selector);
  element.textContent = text;
  element.dataset.error = String(error);
}

async function request(path, {method = 'GET', body} = {}) {
  const response = await fetch(path, {
    method,
    ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'Запрос не выполнен. Проверьте соединение и попробуйте ещё раз.'), {status: response.status});
  }
  return data;
}

function showLogin() {
  login.hidden = false;
  manage.hidden = true;
  logout.hidden = true;
  $('#password').focus();
}

function renderList() {
  list.replaceChildren(...artworks.map(artwork => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'artwork-row';
    if (selected?.id === artwork.id) button.setAttribute('aria-current', 'true');
    const thumbnail = document.createElement('img');
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    const details = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = artwork.title;
    const price = document.createElement('small');
    price.textContent = artwork.price == null ? 'Цена не указана' : priceFormat.format(artwork.price);
    details.append(name, price);
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    button.append(thumbnail, details, arrow);
    displayArtwork(thumbnail, artwork.thumbnail);
    button.addEventListener('click', () => edit(artwork, {focus: true}));
    row.append(button);
    return row;
  }));
  $('#empty-catalog').hidden = artworks.length > 0;
  $('#catalog-count').textContent = `Работ в каталоге: ${artworks.length}`;
}

function updatePreview(src) {
  preview.hidden = !src;
  $('#preview-placeholder').hidden = !!src;
  displayArtwork(preview, src);
}

function clearPreviewUrl() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
}

function edit(artwork, {focus = false} = {}) {
  if (busy) return;
  selected = artwork;
  form.reset();
  clearPreviewUrl();
  message('#form-status');
  imageInput.required = !artwork;
  updatePreview(artwork?.image);
  $('#editor-heading').textContent = artwork?.title || 'Новая картина';
  for (const field of ['title', 'width', 'height', 'price', 'description']) {
    form.elements.namedItem(field).value = artwork?.[field] ?? '';
  }
  form.elements.namedItem('category').value = artwork?.category || 'figurative';
  removeButton.hidden = !artwork;
  editor.hidden = false;
  renderList();
  if (focus) {
    $('#editor-heading').scrollIntoView({block: 'nearest'});
    $('#title').focus({preventScroll: true});
  }
}

async function openAdmin() {
  artworks = await request('/api/artworks');
  login.hidden = true;
  manage.hidden = false;
  logout.hidden = false;
  edit(artworks[0] || null);
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = loginForm.querySelector('button');
  button.disabled = true;
  message('#login-error');
  try {
    await request('/api/admin/session', {method: 'POST', body: {password: $('#password').value}});
    loginForm.reset();
    await openAdmin();
  } catch (error) {
    message('#login-error', error.message, true);
    $('#password').select();
  } finally {
    button.disabled = false;
  }
});
logout.addEventListener('click', async () => {
  try {
    await request('/api/admin/session', {method: 'DELETE'});
    showLogin();
  } catch (error) {
    message('#notice', error.message, true);
  }
});
$('#new-artwork').addEventListener('click', () => edit(null, {focus: true}));
imageInput.addEventListener('change', () => {
  clearPreviewUrl();
  message('#form-status');
  const image = imageInput.files[0];
  if (image) previewUrl = URL.createObjectURL(image);
  updatePreview(previewUrl || selected?.image);
});

function encodeImage(image) {
  if (image.size > 8 * 1024 * 1024) throw new Error('Максимальный размер изображения — 8 МБ.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',', 2)[1]);
    reader.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
    reader.readAsDataURL(image);
  });
}

function setBusy(active) {
  busy = active;
  saveButton.disabled = removeButton.disabled = confirmDelete.disabled = active;
  form.setAttribute('aria-busy', String(active));
}

function showError(error) {
  if (error.status === 401) {
    showLogin();
    message('#login-error', 'Сеанс истёк. Войдите снова.', true);
  } else {
    message('#form-status', error.message, true);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const current = selected;
  const values = new FormData(form);
  const fields = {
    title: values.get('title'), description: values.get('description'), category: values.get('category'),
  };
  for (const field of ['width', 'height', 'price']) {
    fields[field] = values.get(field) === '' ? null : Number(values.get(field));
  }
  if ((fields.width === null) !== (fields.height === null)) {
    message('#form-status', 'Укажите и ширину, и высоту картины.', true);
    return;
  }
  let saved;
  setBusy(true);
  message('#form-status', 'Сохраняю…');
  try {
    if (imageInput.files[0]) fields.imageBase64 = await encodeImage(imageInput.files[0]);
    saved = await request(`/api/admin/artworks${current ? `/${current.id}` : ''}`, {
      method: current ? 'PUT' : 'POST', body: fields,
    });
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
  if (saved) {
    artworks = current ? artworks.map(item => item.id === saved.id ? saved : item) : [saved, ...artworks];
    edit(saved);
    message('#form-status', 'Изменения сохранены.');
  }
});

removeButton.addEventListener('click', () => {
  if (!selected) return;
  $('#delete-description').textContent = `«${selected.title}» будет удалена из каталога.`;
  deleteDialog.showModal();
});
confirmDelete.addEventListener('click', async () => {
  const current = selected;
  if (!current || busy) return;
  deleteDialog.close();
  setBusy(true);
  message('#form-status', 'Удаляю…');
  try {
    await request(`/api/admin/artworks/${current.id}`, {method: 'DELETE'});
    artworks = artworks.filter(item => item.id !== current.id);
    setBusy(false);
    edit(artworks[0] || null);
    message('#notice', `«${current.title}» удалена.`);
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
});

try {
  const session = await request('/api/admin/session');
  if (session.authenticated) await openAdmin();
  else showLogin();
  $('#startup-status').hidden = true;
} catch (error) {
  showLogin();
  $('#startup-status').hidden = true;
  message('#login-error', 'Админка недоступна. Запустите сайт через npm run dev.', true);
}
