/* ==========================================================================
   1CSD Digital Scrapbook – University of Santo Tomas
   script.js — All LocalStorage logic, canvas interactions, drag/drop/
               resize/rotate, autosave, and page renderers.
   ========================================================================== */

/* ---------- Data Model (documented) ----------
 *
 * LocalStorage key: "scrapbook_entries_v1"
 * Value: JSON array of entry objects.
 *
 * Entry schema:
 * {
 *   id:          string  – unique ID (uuid-like)
 *   title:       string  – entry title
 *   date:        string  – ISO YYYY-MM-DD
 *   description: string  – free text
 *   elements:    array   – canvas elements (see below)
 *   createdAt:   string  – ISO datetime
 *   updatedAt:   string  – ISO datetime
 * }
 *
 * Element schema (each item in entry.elements):
 * {
 *   id:       string  – unique within entry
 *   type:     string  – "photo" | "sticker" | "text" | "tape" | "frame" | "doodle"
 *   x:        number  – left position (px)
 *   y:        number  – top position  (px)
 *   width:    number  – element width  (px)
 *   height:   number  – element height (px)
 *   rotation: number  – degrees
 *   zIndex:   number  – stacking order
 *   src:      string  – Data URL for photos / asset path for stickers
 *   text:     string  – text content (type "text")
 *   meta:     object  – additional type-specific data (e.g. doodle path)
 * }
 *
 * Images are stored as Data URLs inside element.src.
 * A friendly warning is shown if LocalStorage usage exceeds ~4 MB.
 * ---------- */

'use strict';

/* ============================
   Constants & Helpers
   ============================ */
var STORAGE_KEY = 'scrapbook_entries_v1';
var EDITOR_STATE_KEY = 'scrapbook_editor_state_v1';
var WARN_BYTES = 4 * 1024 * 1024; // 4 MB soft warning

var STICKERS = [
  { name: 'Star',      src: 'assets/stickers/star.svg' },
  { name: 'Heart',     src: 'assets/stickers/heart.svg' },
  { name: 'Smile',     src: 'assets/stickers/smile.svg' },
  { name: 'Flower',    src: 'assets/stickers/flower.svg' },
  { name: 'Butterfly', src: 'assets/stickers/butterfly.svg' },
  { name: 'Camera',    src: 'assets/stickers/camera.svg' }
];

/* Generate a simple unique ID (timestamp + counter + random for collision safety) */
var _uidCounter = 0;
function uid() {
  _uidCounter++;
  return Date.now().toString(36) + '-' + _uidCounter.toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

/* ---------- LocalStorage helpers ---------- */

function loadEntries() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_e) { return []; }
}

function saveEntries(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    checkStorageSize();
  } catch (e) {
    if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22) {
      showSizeWarning();
    }
  }
}

function getEntryById(id) {
  return loadEntries().find(function (e) { return e.id === id; }) || null;
}

function upsertEntry(entry) {
  var entries = loadEntries();
  var idx = entries.findIndex(function (e) { return e.id === entry.id; });
  if (idx >= 0) {
    entry.updatedAt = new Date().toISOString();
    entries[idx] = entry;
  } else {
    entry.createdAt = entry.createdAt || new Date().toISOString();
    entry.updatedAt = new Date().toISOString();
    entries.push(entry);
  }
  saveEntries(entries);
}

function deleteEntry(id) {
  var entries = loadEntries().filter(function (e) { return e.id !== id; });
  saveEntries(entries);
}

/* Estimate current LocalStorage size and show warning if large */
function checkStorageSize() {
  var total = 0;
  for (var i = 0; i < localStorage.length; i++) {
    var key = localStorage.key(i);
    total += (localStorage.getItem(key) || '').length * 2; // UTF-16
  }
  if (total > WARN_BYTES) { showSizeWarning(); }
}

function showSizeWarning() {
  var el = document.getElementById('size-warning');
  if (el) { el.classList.add('visible'); }
}

/* ---------- Editor state autosave ---------- */

function saveEditorState(state) {
  try {
    localStorage.setItem(EDITOR_STATE_KEY, JSON.stringify(state));
  } catch (_e) { /* ignore */ }
}

function loadEditorState() {
  try {
    var raw = localStorage.getItem(EDITOR_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_e) { return null; }
}

function clearEditorState() {
  localStorage.removeItem(EDITOR_STATE_KEY);
}

/* ============================
   Navigation (shared)
   ============================ */

function initNav(currentPage) {
  /* Hamburger toggle */
  var burger = document.querySelector('.hamburger');
  var links = document.querySelector('.nav-links');
  if (burger && links) {
    burger.addEventListener('click', function () {
      var isOpen = links.classList.toggle('open');
      burger.setAttribute('aria-expanded', isOpen);
    });
  }

  /* Highlight active link */
  var anchors = document.querySelectorAll('.nav-links a');
  anchors.forEach(function (a) {
    a.classList.toggle('active', a.getAttribute('href') === currentPage);
  });
}

/* ============================
   Home Page
   ============================ */

function renderHomeLatest() {
  var entries = loadEntries()
    .sort(function (a, b) { return new Date(b.updatedAt) - new Date(a.updatedAt); })
    .slice(0, 3);

  var grid = document.getElementById('latest-entries');
  var empty = document.getElementById('home-empty');
  if (!grid) return;

  if (entries.length === 0) {
    grid.style.display = 'none';
    if (empty) empty.style.display = '';
    return;
  }

  if (empty) empty.style.display = 'none';
  grid.innerHTML = entries.map(function (e) { return buildCardHTML(e); }).join('');
}

/* Build a mini scrapbook card HTML for an entry */
function buildCardHTML(entry) {
  /* Find first photo element for thumbnail */
  var thumb = '';
  var photoEl = (entry.elements || []).find(function (el) { return el.type === 'photo' && el.src; });
  if (photoEl) {
    thumb = '<img class="card-thumb" src="' + escapeAttr(photoEl.src) + '" alt="' + escapeAttr(entry.title) + '">';
  } else {
    thumb = '<div class="card-placeholder">📷</div>';
  }

  return '<div class="scrapbook-card anim-fade">' +
    thumb +
    '<h3>' + escapeHTML(entry.title || 'Untitled') + '</h3>' +
    '<div class="card-date">' + escapeHTML(entry.date || '') + '</div>' +
    '<div class="card-desc">' + escapeHTML(entry.description || '') + '</div>' +
    '<div class="card-actions">' +
      '<a href="editor.html?id=' + entry.id + '" class="btn btn-small">✏️ Edit</a>' +
    '</div>' +
  '</div>';
}

/* ============================
   Timeline Page
   ============================ */

function renderTimeline() {
  /* Newest first */
  var entries = loadEntries()
    .sort(function (a, b) { return new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt); });

  var list = document.getElementById('timeline-list');
  var empty = document.getElementById('timeline-empty');
  if (!list) return;

  if (entries.length === 0) {
    list.style.display = 'none';
    if (empty) empty.style.display = '';
    return;
  }

  if (empty) empty.style.display = 'none';
  list.innerHTML = entries.map(function (e, i) {
    return '<div class="timeline-entry" style="animation-delay:' + (i * 0.1) + 's">' +
      buildCardHTML(e) +
    '</div>';
  }).join('');

  /* Click card to open in editor */
  list.querySelectorAll('.scrapbook-card').forEach(function (card) {
    card.style.cursor = 'pointer';
    card.addEventListener('click', function (ev) {
      if (ev.target.closest('a')) return; // let links work
      var link = card.querySelector('a[href*="editor.html"]');
      if (link) window.location.href = link.href;
    });
  });
}

/* ============================
   Gallery Page
   ============================ */

function renderGallery() {
  var entries = loadEntries();
  var images = [];

  entries.forEach(function (entry) {
    (entry.elements || []).forEach(function (el) {
      if (el.type === 'photo' && el.src) {
        images.push({ src: el.src, title: entry.title, date: entry.date });
      }
    });
  });

  var grid = document.getElementById('gallery-grid');
  var empty = document.getElementById('gallery-empty');
  if (!grid) return;

  if (images.length === 0) {
    grid.style.display = 'none';
    if (empty) empty.style.display = '';
    return;
  }

  if (empty) empty.style.display = 'none';
  grid.innerHTML = images.map(function (img) {
    return '<div class="polaroid-item" data-src="' + escapeAttr(img.src) + '" data-title="' + escapeAttr(img.title || '') + '" data-date="' + escapeAttr(img.date || '') + '">' +
      '<img src="' + escapeAttr(img.src) + '" alt="' + escapeAttr(img.title || 'Scrapbook photo') + '">' +
      '<div class="polaroid-caption">' + escapeHTML(img.title || '') + '</div>' +
    '</div>';
  }).join('');

  /* Lightbox */
  grid.querySelectorAll('.polaroid-item').forEach(function (item) {
    item.addEventListener('click', function () {
      openLightbox(item.dataset.src, item.dataset.title, item.dataset.date);
    });
  });
}

function openLightbox(src, title, date) {
  var overlay = document.getElementById('lightbox');
  var img = document.getElementById('lightbox-img');
  var t = document.getElementById('lightbox-title');
  var d = document.getElementById('lightbox-date');
  if (!overlay) return;
  img.src = src;
  img.alt = title || 'Full size photo';
  t.textContent = title || '';
  d.textContent = date || '';
  overlay.classList.add('active');

  /* Close handlers */
  var close = document.getElementById('lightbox-close');
  function closeLB() {
    overlay.classList.remove('active');
    close.removeEventListener('click', closeLB);
    overlay.removeEventListener('click', bgClick);
    document.removeEventListener('keydown', escKey);
  }
  function bgClick(e) { if (e.target === overlay) closeLB(); }
  function escKey(e)   { if (e.key === 'Escape') closeLB(); }

  close.addEventListener('click', closeLB);
  overlay.addEventListener('click', bgClick);
  document.addEventListener('keydown', escKey);
}

/* ============================
   Scrapbook Editor
   ============================ */

/* Editor state */
var currentEntry = null;
var selectedElementId = null;
var maxZ = 10;
var autosaveTimer = null;

function initEditor() {
  /* Check URL for entry id */
  var params = new URLSearchParams(window.location.search);
  var entryId = params.get('id');

  if (entryId) {
    currentEntry = getEntryById(entryId);
  }

  /* Restore from autosave if no explicit entry */
  if (!currentEntry) {
    var saved = loadEditorState();
    if (saved && saved.id) {
      currentEntry = saved;
    }
  }

  /* Default new entry */
  if (!currentEntry) {
    currentEntry = createBlankEntry();
  }

  populateEditorFields();
  renderCanvasElements();
  setupStickerPalette();
  setupDecoButtons();
  setupPhotoUpload();
  setupSaveButtons();
  setupElementControls();
  setupCanvasClickDeselect();
  scheduleAutosave();
}

function createBlankEntry() {
  return {
    id: uid(),
    title: '',
    date: new Date().toISOString().slice(0, 10),
    description: '',
    elements: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function populateEditorFields() {
  var titleInput = document.getElementById('entry-title');
  var dateInput = document.getElementById('entry-date');
  var descInput = document.getElementById('entry-desc');
  if (titleInput) titleInput.value = currentEntry.title || '';
  if (dateInput)  dateInput.value  = currentEntry.date || '';
  if (descInput)  descInput.value  = currentEntry.description || '';

  /* Listen for changes */
  [titleInput, dateInput, descInput].forEach(function (inp) {
    if (inp) {
      inp.addEventListener('input', function () {
        currentEntry.title = titleInput.value;
        currentEntry.date = dateInput.value;
        currentEntry.description = descInput.value;
        scheduleAutosave();
      });
    }
  });
}

/* ---------- Canvas rendering ---------- */

function renderCanvasElements() {
  var canvas = document.getElementById('editor-canvas');
  if (!canvas) return;

  /* Clear existing */
  canvas.querySelectorAll('.canvas-element').forEach(function (el) { el.remove(); });

  (currentEntry.elements || []).forEach(function (elData) {
    addCanvasElementDOM(elData);
  });
}

function addCanvasElementDOM(elData) {
  var canvas = document.getElementById('editor-canvas');
  if (!canvas) return;

  var div = document.createElement('div');
  div.className = 'canvas-element type-' + elData.type;
  div.dataset.elementId = elData.id;
  div.style.left   = elData.x + 'px';
  div.style.top    = elData.y + 'px';
  div.style.width  = elData.width + 'px';
  div.style.height = elData.height + 'px';
  div.style.zIndex = elData.zIndex || 1;
  div.style.transform = 'rotate(' + (elData.rotation || 0) + 'deg)';

  /* Content based on type */
  switch (elData.type) {
    case 'photo':
      var img = document.createElement('img');
      img.src = elData.src;
      img.alt = 'Scrapbook photo';
      img.draggable = false;
      div.appendChild(img);
      div.classList.add('anim-drop');
      break;
    case 'sticker':
      var sImg = document.createElement('img');
      sImg.src = elData.src;
      sImg.alt = 'Sticker';
      sImg.draggable = false;
      div.appendChild(sImg);
      div.classList.add('anim-pop');
      break;
    case 'text':
      var span = document.createElement('div');
      span.className = 'text-content';
      span.contentEditable = true;
      span.setAttribute('role', 'textbox');
      span.setAttribute('aria-label', 'Editable text note');
      span.textContent = elData.text || 'Click to edit';
      span.addEventListener('input', function () {
        elData.text = span.textContent;
        updateElementData(elData.id, { text: span.textContent });
        scheduleAutosave();
      });
      div.appendChild(span);
      div.classList.add('anim-pop');
      break;
    case 'tape':
      div.classList.add('anim-pop');
      break;
    case 'frame':
      div.classList.add('anim-pop');
      break;
    case 'doodle':
      div.innerHTML = getDoodleSVG();
      div.classList.add('anim-pop');
      break;
  }

  /* Interaction handlers */
  setupDrag(div, elData);
  setupResize(div, elData);
  setupRotate(div, elData);
  setupSelect(div, elData);

  canvas.appendChild(div);
  if ((elData.zIndex || 1) > maxZ) maxZ = elData.zIndex;
}

/* Select */
function setupSelect(div, elData) {
  div.addEventListener('mousedown', function (e) { selectElement(elData.id, e); });
  div.addEventListener('touchstart', function (e) { selectElement(elData.id, e); }, { passive: true });
}

function selectElement(id, _e) {
  /* Deselect previous */
  document.querySelectorAll('.canvas-element.selected').forEach(function (el) {
    el.classList.remove('selected');
    removeHandles(el);
  });

  selectedElementId = id;
  var dom = document.querySelector('[data-element-id="' + id + '"]');
  if (dom) {
    dom.classList.add('selected');
    addHandles(dom);
  }

  /* Show controls */
  var ctrl = document.getElementById('element-controls');
  if (ctrl) ctrl.classList.add('visible');
}

function deselectAll() {
  document.querySelectorAll('.canvas-element.selected').forEach(function (el) {
    el.classList.remove('selected');
    removeHandles(el);
  });
  selectedElementId = null;
  var ctrl = document.getElementById('element-controls');
  if (ctrl) ctrl.classList.remove('visible');
}

function setupCanvasClickDeselect() {
  var canvas = document.getElementById('editor-canvas');
  if (!canvas) return;
  canvas.addEventListener('mousedown', function (e) {
    if (e.target === canvas) deselectAll();
  });
}

/* Add resize + rotate handles */
function addHandles(dom) {
  if (dom.querySelector('.resize-handle')) return;
  ['tl', 'tr', 'bl', 'br'].forEach(function (pos) {
    var h = document.createElement('div');
    h.className = 'resize-handle ' + pos;
    dom.appendChild(h);
  });
  var rot = document.createElement('div');
  rot.className = 'rotate-handle';
  dom.appendChild(rot);
}

function removeHandles(dom) {
  dom.querySelectorAll('.resize-handle, .rotate-handle').forEach(function (h) { h.remove(); });
}

/* ---------- Drag ---------- */
function setupDrag(div, elData) {
  var startX, startY, origX, origY, dragging = false;

  function onStart(e) {
    /* Don't drag if interacting with handles or text editing */
    if (e.target.classList.contains('resize-handle') ||
        e.target.classList.contains('rotate-handle') ||
        e.target.classList.contains('text-content')) return;
    e.preventDefault();
    dragging = true;
    var point = getPointer(e);
    startX = point.x;
    startY = point.y;
    origX = elData.x;
    origY = elData.y;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
  }

  function onMove(e) {
    if (!dragging) return;
    e.preventDefault();
    var point = getPointer(e);
    var dx = point.x - startX;
    var dy = point.y - startY;
    elData.x = Math.max(0, origX + dx);
    elData.y = Math.max(0, origY + dy);
    div.style.left = elData.x + 'px';
    div.style.top  = elData.y + 'px';
  }

  function onEnd() {
    dragging = false;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onEnd);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    updateElementData(elData.id, { x: elData.x, y: elData.y });
    scheduleAutosave();
  }

  div.addEventListener('mousedown', onStart);
  div.addEventListener('touchstart', onStart, { passive: false });
}

/* ---------- Resize (corner handles) ---------- */
function setupResize(div, elData) {
  div.addEventListener('mousedown', function (e) {
    if (!e.target.classList.contains('resize-handle')) return;
    e.stopPropagation();
    e.preventDefault();

    var startX = e.clientX, startY = e.clientY;
    var origW = elData.width, origH = elData.height;
    var isLeft = e.target.classList.contains('tl') || e.target.classList.contains('bl');
    var isTop  = e.target.classList.contains('tl') || e.target.classList.contains('tr');
    var origX = elData.x, origY = elData.y;

    function onMove(ev) {
      var dx = ev.clientX - startX;
      var dy = ev.clientY - startY;
      var newW = isLeft ? Math.max(30, origW - dx) : Math.max(30, origW + dx);
      var newH = isTop  ? Math.max(30, origH - dy) : Math.max(30, origH + dy);
      if (isLeft) { elData.x = origX + (origW - newW); div.style.left = elData.x + 'px'; }
      if (isTop)  { elData.y = origY + (origH - newH); div.style.top  = elData.y + 'px'; }
      elData.width  = newW;
      elData.height = newH;
      div.style.width  = newW + 'px';
      div.style.height = newH + 'px';
    }

    function onEnd() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      updateElementData(elData.id, { x: elData.x, y: elData.y, width: elData.width, height: elData.height });
      scheduleAutosave();
    }

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
  });
}

/* ---------- Rotate (rotation handle) ---------- */
function setupRotate(div, elData) {
  div.addEventListener('mousedown', function (e) {
    if (!e.target.classList.contains('rotate-handle')) return;
    e.stopPropagation();
    e.preventDefault();

    var rect = div.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;

    function onMove(ev) {
      var angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI) + 90;
      elData.rotation = Math.round(angle);
      div.style.transform = 'rotate(' + elData.rotation + 'deg)';
    }

    function onEnd() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      updateElementData(elData.id, { rotation: elData.rotation });
      scheduleAutosave();
    }

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
  });
}

/* ---------- Update element data in currentEntry ---------- */
function updateElementData(id, changes) {
  if (!currentEntry) return;
  var el = currentEntry.elements.find(function (e) { return e.id === id; });
  if (el) Object.assign(el, changes);
}

/* ---------- Add elements to canvas ---------- */

function addElement(data) {
  maxZ++;
  var elData = Object.assign({
    id: uid(),
    x: 40 + Math.random() * 100,
    y: 40 + Math.random() * 100,
    width: 120,
    height: 120,
    rotation: Math.round(Math.random() * 10 - 5),
    zIndex: maxZ
  }, data);

  currentEntry.elements.push(elData);
  addCanvasElementDOM(elData);
  selectElement(elData.id);
  scheduleAutosave();
}

/* ---------- Photo upload ---------- */
function setupPhotoUpload() {
  var input = document.getElementById('photo-upload');
  if (!input) return;
  input.addEventListener('change', function () {
    Array.from(input.files).forEach(function (file) {
      var reader = new FileReader();
      reader.onload = function (e) {
        addElement({ type: 'photo', src: e.target.result, width: 200, height: 180 });
      };
      reader.readAsDataURL(file);
    });
    input.value = '';
  });
}

/* ---------- Sticker palette ---------- */
function setupStickerPalette() {
  var palette = document.getElementById('sticker-palette');
  if (!palette) return;
  palette.innerHTML = STICKERS.map(function (s) {
    return '<button class="sticker-btn" data-src="' + s.src + '" title="Add ' + s.name + ' sticker">' +
      '<img src="' + s.src + '" alt="' + s.name + '">' +
    '</button>';
  }).join('');

  palette.querySelectorAll('.sticker-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      addElement({ type: 'sticker', src: btn.dataset.src, width: 80, height: 80 });
    });
  });
}

/* ---------- Decoration buttons ---------- */
function setupDecoButtons() {
  document.querySelectorAll('.deco-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var type = btn.dataset.deco;
      switch (type) {
        case 'tape':
          addElement({ type: 'tape', width: 120, height: 28 });
          break;
        case 'frame':
          addElement({ type: 'frame', width: 180, height: 140 });
          break;
        case 'doodle':
          addElement({ type: 'doodle', width: 100, height: 100, meta: { variant: Math.floor(Math.random() * 3) } });
          break;
        case 'text':
          addElement({ type: 'text', text: 'Click to edit', width: 160, height: 60 });
          break;
      }
    });
  });
}

/* Random doodle SVGs */
function getDoodleSVG() {
  var doodles = [
    '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M10,90 Q30,10 50,50 T90,10" fill="none" stroke="#C9A96E" stroke-width="3" stroke-linecap="round"/></svg>',
    '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="35" fill="none" stroke="#E8836B" stroke-width="3" stroke-dasharray="8 5"/></svg>',
    '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M20,80 C20,20 80,20 80,80" fill="none" stroke="#FFB6C1" stroke-width="3"/><path d="M30,75 C30,35 70,35 70,75" fill="none" stroke="#FFB6C1" stroke-width="2"/></svg>'
  ];
  return doodles[Math.floor(Math.random() * doodles.length)];
}

/* ---------- Element controls (forward/backward/delete) ---------- */
function setupElementControls() {
  var fwd = document.getElementById('ctrl-forward');
  var bwd = document.getElementById('ctrl-backward');
  var del = document.getElementById('ctrl-delete');

  if (fwd) fwd.addEventListener('click', function () {
    if (!selectedElementId) return;
    maxZ++;
    updateElementData(selectedElementId, { zIndex: maxZ });
    var dom = document.querySelector('[data-element-id="' + selectedElementId + '"]');
    if (dom) dom.style.zIndex = maxZ;
    scheduleAutosave();
  });

  if (bwd) bwd.addEventListener('click', function () {
    if (!selectedElementId) return;
    var el = currentEntry.elements.find(function (e) { return e.id === selectedElementId; });
    if (el && el.zIndex > 1) {
      el.zIndex--;
      updateElementData(selectedElementId, { zIndex: el.zIndex });
      var dom = document.querySelector('[data-element-id="' + selectedElementId + '"]');
      if (dom) dom.style.zIndex = el.zIndex;
      scheduleAutosave();
    }
  });

  if (del) del.addEventListener('click', function () {
    if (!selectedElementId) return;
    currentEntry.elements = currentEntry.elements.filter(function (e) { return e.id !== selectedElementId; });
    var dom = document.querySelector('[data-element-id="' + selectedElementId + '"]');
    if (dom) dom.remove();
    deselectAll();
    scheduleAutosave();
  });
}

/* ---------- Save / New buttons ---------- */
function setupSaveButtons() {
  var saveBtn = document.getElementById('btn-save');
  var newBtn  = document.getElementById('btn-new');

  if (saveBtn) saveBtn.addEventListener('click', function () {
    /* Read fields */
    currentEntry.title = (document.getElementById('entry-title') || {}).value || '';
    currentEntry.date  = (document.getElementById('entry-date')  || {}).value || '';
    currentEntry.description = (document.getElementById('entry-desc') || {}).value || '';

    upsertEntry(currentEntry);
    clearEditorState();
    flashSaveStatus();
  });

  if (newBtn) newBtn.addEventListener('click', function () {
    /* Save current first if it has content */
    if (currentEntry.elements.length > 0 || currentEntry.title) {
      currentEntry.title = (document.getElementById('entry-title') || {}).value || '';
      currentEntry.date  = (document.getElementById('entry-date')  || {}).value || '';
      currentEntry.description = (document.getElementById('entry-desc') || {}).value || '';
      upsertEntry(currentEntry);
    }
    clearEditorState();
    currentEntry = createBlankEntry();
    populateEditorFields();
    renderCanvasElements();
    deselectAll();

    /* Update URL without reload */
    window.history.replaceState({}, '', 'editor.html');
  });
}

/* ---------- Autosave ---------- */
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(function () {
    /* Read latest field values */
    currentEntry.title = (document.getElementById('entry-title') || {}).value || currentEntry.title;
    currentEntry.date  = (document.getElementById('entry-date')  || {}).value || currentEntry.date;
    currentEntry.description = (document.getElementById('entry-desc') || {}).value || currentEntry.description;
    saveEditorState(currentEntry);
  }, 1000);
}

/* Flash "Saved" indicator */
function flashSaveStatus() {
  var el = document.getElementById('save-status');
  if (!el) return;
  el.classList.add('show');
  setTimeout(function () { el.classList.remove('show'); }, 2000);
}

/* ---------- Pointer helper (mouse + touch) ---------- */
function getPointer(e) {
  if (e.touches && e.touches.length) {
    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  return { x: e.clientX, y: e.clientY };
}

/* ---------- HTML/Attr escaping ---------- */
function escapeHTML(str) {
  var div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

function escapeAttr(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
