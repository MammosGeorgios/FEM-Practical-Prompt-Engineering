// Prompt Library - LocalStorage Powered
// Data schema: Array<{ id:string, title:string, content:string, created:number, metadata?: MetadataObject }>

(function() {
  const STORAGE_KEY = 'prompt-library:v1';
  const RATINGS_KEY = 'prompt-ratings:v1'; // { [promptId]: { rating:number, sum:number, count:number } future-proof
  const NOTES_KEY = 'prompt-notes:v1'; // { [promptId]: [ { id, content, updatedAt } ] }
  const EXPORT_VERSION = 1;

  /** @type {HTMLFormElement} */
  const form = document.getElementById('prompt-form');
  const modelInput = document.getElementById('model');
  const titleInput = document.getElementById('title');
  const contentInput = document.getElementById('content');
  const promptsContainer = document.getElementById('prompts');
  const emptyState = document.getElementById('empty-state');
  const countBadge = document.getElementById('count-badge');
  const cardTemplate = document.getElementById('prompt-card-template');
  const exportBtn = document.getElementById('export-btn');
  const importBtn = document.getElementById('import-btn');
  const importFileInput = document.getElementById('import-file');
  const msgArea = document.getElementById('import-export-messages');

  function loadPrompts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      return [];
    } catch(e) {
      console.warn('Failed to load prompts', e);
      return [];
    }
  }

  function savePrompts(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch(e) {
      console.warn('Failed to save prompts', e);
    }
  }
  function loadRatings() {
    try {
      const raw = localStorage.getItem(RATINGS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
      return {};
    } catch(e) {
      console.warn('Failed to load ratings', e);
      return {};
    }
  }
  function saveRatings(obj) {
    try { localStorage.setItem(RATINGS_KEY, JSON.stringify(obj)); }
    catch(e) { console.warn('Failed to save ratings', e); }
  }
  function loadAllNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
      return {};
    } catch(e) {
      console.warn('Failed to load notes', e); return {}; }
  }
  function saveAllNotes(obj) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(obj)); }
    catch(e) { console.warn('Failed to save notes', e); }
  }

  function uuid() {
    // Basic UUID-ish generator sufficient for local keys
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function validate() {
    let valid = true;
    if (!modelInput.value.trim()) {
      showFieldError('model', true);
      valid = false;
    } else {
      showFieldError('model', false);
    }

    if (!titleInput.value.trim()) {
      showFieldError('title', true);
      valid = false;
    } else {
      showFieldError('title', false);
    }

    if (!contentInput.value.trim()) {
      showFieldError('content', true);
      valid = false;
    } else {
      showFieldError('content', false);
    }
    return valid;
  }

  function showFieldError(fieldName, show) {
    const el = document.querySelector(`[data-error-for="${fieldName}"]`);
  const input = fieldName === 'title' ? titleInput : (fieldName === 'model' ? modelInput : contentInput);
    if (!el) return;
    el.hidden = !show;
    if (show) {
      input.setAttribute('field-invalid','true');
    } else {
      input.removeAttribute('field-invalid');
    }
  }

  // Ratings persistence (per-user simple rating stored separately)

  let ratingsCache = loadRatings(); // shape: { [id]: number }

  function getPromptRatingData(prompt) {
    // For now we only store user rating; derive average from it (single user scenario)
    const userRating = ratingsCache[prompt.id] || 0;
    return { userRating, average: userRating, count: userRating ? 1 : 0 };
  }

  function setPromptRating(id, value) {
    if (value < 1 || value > 5) return;
    ratingsCache[id] = value;
    saveRatings(ratingsCache);
    // Re-render only the rating region for this card
    const card = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (card) {
      const region = card.querySelector('.rating-region');
      if (region) renderRatingInto(region, { id });
    }
  }

  function renderRatingInto(container, prompt) {
    const data = getPromptRatingData(prompt);
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'rating-stars';
    wrapper.setAttribute('role','radiogroup');
    wrapper.setAttribute('aria-label', `Rate prompt ${prompt.title || ''}`.trim());
    for (let i=1;i<=5;i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '★';
      btn.setAttribute('data-value', i);
      btn.setAttribute('role','radio');
      btn.setAttribute('aria-checked', data.userRating === i ? 'true':'false');
      if (i <= data.userRating) btn.classList.add('is-active');
      btn.addEventListener('mouseenter', () => preview(i));
      btn.addEventListener('mouseleave', () => preview(data.userRating));
      btn.addEventListener('click', () => setPromptRating(prompt.id, i));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          const next = Math.min(5, (data.userRating || 0) + 1);
          setPromptRating(prompt.id, next);
          focusStar(next);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
            const next = Math.max(1, (data.userRating || 1) - 1);
            setPromptRating(prompt.id, next);
            focusStar(next);
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          const val = Number(btn.getAttribute('data-value'));
          setPromptRating(prompt.id, val);
        }
      });
      wrapper.appendChild(btn);
    }
    const meta = document.createElement('span');
    meta.className = 'rating-meta';
    meta.textContent = data.userRating ? `${data.average.toFixed(1)} (${data.count})` : 'Not rated';
    container.appendChild(wrapper);
    container.appendChild(meta);

    function preview(val) {
      [...wrapper.children].forEach(child => {
        const v = Number(child.getAttribute('data-value'));
        child.classList.toggle('is-hover', v <= val);
      });
    }
    function focusStar(val) {
      const star = wrapper.querySelector(`[data-value="${val}"]`);
      if (star) star.focus();
    }
  }

  function render() {
    const prompts = loadPrompts();
    promptsContainer.innerHTML = '';
    countBadge.textContent = prompts.length.toString();

    if (!prompts.length) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const fragment = document.createDocumentFragment();

    for (const prompt of prompts.sort((a,b) => b.created - a.created)) {
      const node = cardTemplate.content.firstElementChild.cloneNode(true);
      node.dataset.id = prompt.id;
      node.querySelector('.card-title').textContent = prompt.title;
      node.querySelector('.card-preview').textContent = preview(prompt.content);
      try { ensureMetadata(prompt); renderMetadata(node, prompt); } catch(e) { console.warn('Metadata issue', e); }
      const delBtn = node.querySelector('.delete-btn');
      delBtn.addEventListener('click', () => deletePrompt(prompt.id));
      // rating region
      const ratingRegion = node.querySelector('.rating-region');
      if (ratingRegion) {
        renderRatingInto(ratingRegion, prompt);
      }
      // notes section bootstrap (will render after card is in DOM)
      const notesSection = node.querySelector('[data-notes-section]');
      if (notesSection) {
        // attach prompt id to section for delegation
        notesSection.dataset.promptId = prompt.id;
      }
      fragment.appendChild(node);
    }

    promptsContainer.appendChild(fragment);
    // render notes after DOM insertion
    for (const prompt of prompts) {
      const section = promptsContainer.querySelector(`[data-notes-section][data-prompt-id="${CSS.escape(prompt.id)}"]`);
      if (section) renderNotes(prompt.id);
    }
  }

  function preview(content) {
    const trimmed = content.trim().replace(/\s+/g,' ');
    const words = trimmed.split(' ');
    const limited = words.slice(0, 12).join(' ');
    return words.length > 12 ? limited + '…' : limited;
  }

  function deletePrompt(id) {
    const prompts = loadPrompts();
    const next = prompts.filter(p => p.id !== id);
    savePrompts(next);
    if (ratingsCache[id]) { // clean orphan rating
      delete ratingsCache[id];
      saveRatings(ratingsCache);
    }
    render();
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    const prompts = loadPrompts();
    let metadata;
    try {
      metadata = window.MetadataTracker.trackModel(modelInput.value.trim(), contentInput.value.trim());
    } catch(err) {
      alert(err.message);
      return;
    }
    const record = {
      id: uuid(),
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      created: Date.now(),
      metadata
    };
    prompts.push(record);
    savePrompts(prompts);
    form.reset();
    render();
    titleInput.focus();
  }

  form.addEventListener('submit', handleSubmit);
  form.addEventListener('reset', () => {
    showFieldError('model', false);
    showFieldError('title', false);
    showFieldError('content', false);
  });

  // Input blur validation (gentle)
  modelInput.addEventListener('blur', () => { if (modelInput.value.trim()) showFieldError('model', false); });
  titleInput.addEventListener('blur', () => { if (titleInput.value.trim()) showFieldError('title', false); });
  contentInput.addEventListener('blur', () => { if (contentInput.value.trim()) showFieldError('content', false); });

  // Initial render
  render();

  /* ================= NOTES FEATURE ================= */
  function getNotes(promptId) { const store = loadAllNotes(); return Array.isArray(store[promptId]) ? store[promptId] : []; }
  function addNote(promptId, content) {
    const trimmed = content.trim(); if (!trimmed) return null;
    const store = loadAllNotes();
    const list = Array.isArray(store[promptId]) ? store[promptId] : [];
    const note = { id: 'note-' + Date.now() + '-' + Math.random().toString(16).slice(2,7), content: trimmed, updatedAt: Date.now() };
    list.push(note); // newest later; we'll sort when rendering newest first
    store[promptId] = list; saveAllNotes(store); return note;
  }
  function updateNote(promptId, noteId, newContent) {
    const store = loadAllNotes(); const list = Array.isArray(store[promptId]) ? store[promptId] : [];
    const idx = list.findIndex(n => n.id === noteId); if (idx === -1) return false;
    const trimmed = newContent.trim(); if (!trimmed) return false;
    list[idx].content = trimmed; list[idx].updatedAt = Date.now(); store[promptId] = list; saveAllNotes(store); return true;
  }
  function deleteNote(promptId, noteId) {
    const store = loadAllNotes(); const list = Array.isArray(store[promptId]) ? store[promptId] : [];
    const next = list.filter(n => n.id !== noteId); store[promptId] = next; saveAllNotes(store); return next.length !== list.length;
  }
  function formatTime(ts) {
    try { return new Date(ts).toLocaleString(undefined, { hour12:false, hour:'2-digit', minute:'2-digit', month:'short', day:'2-digit'}); } catch { return ''; }
  }
  function renderNotes(promptId) {
    const section = promptsContainer.querySelector(`[data-notes-section][data-prompt-id="${CSS.escape(promptId)}"]`);
    if (!section) return;
    const listEl = section.querySelector('[data-notes-list]');
    if (!listEl) return;
    const notes = getNotes(promptId).slice().sort((a,b)=> b.updatedAt - a.updatedAt);
    listEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const note of notes) {
      const li = document.createElement('li');
      li.className = 'note';
      li.dataset.noteId = note.id;
      li.innerHTML = `\n        <div class="note__content" data-note-content></div>\n        <div class="note__meta"><span data-note-updated title="Updated ${formatTime(note.updatedAt)}">${formatTime(note.updatedAt)}</span></div>\n        <div class="note__actions">\n          <button type="button" class="note__btn edit" data-note-edit aria-label="Edit note">Edit</button>\n          <button type="button" class="note__btn save" data-note-save hidden aria-label="Save note">Save</button>\n          <button type="button" class="note__btn cancel" data-note-cancel hidden aria-label="Cancel edit">Cancel</button>\n          <button type="button" class="note__btn delete" data-note-delete aria-label="Delete note">Delete</button>\n        </div>`;
      li.querySelector('[data-note-content]').textContent = note.content;
      frag.appendChild(li);
    }
    listEl.appendChild(frag);
  }
  // Event Delegation for notes
  promptsContainer.addEventListener('submit', (e) => {
    const formEl = e.target.closest('[data-note-form]');
    if (!formEl) return;
    e.preventDefault();
    const section = formEl.closest('[data-notes-section]');
    if (!section) return;
    const promptId = section.dataset.promptId;
    const input = formEl.querySelector('[data-note-input]');
    const error = formEl.querySelector('[data-note-error]');
    if (!input) return;
    const val = input.value.trim();
    if (!val) { if (error) { error.textContent = 'Note cannot be empty.'; error.hidden = false; } return; }
    if (error) error.hidden = true;
    const note = addNote(promptId, val);
    if (!note) return; // failed save
    input.value = '';
    renderNotes(promptId);
    highlightNewest(promptId, note.id);
  });
  function highlightNewest(promptId, noteId) {
    const section = promptsContainer.querySelector(`[data-notes-section][data-prompt-id="${CSS.escape(promptId)}"]`);
    if (!section) return;
    const listEl = section.querySelector('[data-notes-list]');
    const li = listEl && listEl.querySelector(`[data-note-id="${CSS.escape(noteId)}"]`);
    if (li) {
      li.classList.add('note--highlight');
      li.addEventListener('animationend', () => li.classList.remove('note--highlight'), { once:true });
    }
  }
  promptsContainer.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    // Edit
    if (target.matches('[data-note-edit]')) {
      const li = target.closest('.note'); if (!li) return;
      startEdit(li);
    } else if (target.matches('[data-note-cancel]')) {
      const li = target.closest('.note'); if (!li) return; cancelEdit(li);
    } else if (target.matches('[data-note-save]')) {
      const li = target.closest('.note'); if (!li) return; commitEdit(li);
    } else if (target.matches('[data-note-delete]')) {
      const li = target.closest('.note'); if (!li) return; handleDelete(li);
    }
  });
  function startEdit(li) {
    const contentEl = li.querySelector('[data-note-content]'); if (!contentEl) return;
    const original = contentEl.textContent;
    const textarea = document.createElement('textarea');
    textarea.value = original;
    textarea.rows = Math.min(6, Math.max(2, original.split(/\n/).length));
    contentEl.replaceWith(textarea); textarea.focus();
    toggleButtons(li, 'editing');
    li.dataset.originalContent = original || '';
    textarea.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cancelEdit(li); textarea.blur(); } });
  }
  function cancelEdit(li) {
    const textarea = li.querySelector('textarea'); if (!textarea) return;
    const div = document.createElement('div'); div.className = 'note__content'; div.setAttribute('data-note-content','');
    div.textContent = li.dataset.originalContent || '';
    textarea.replaceWith(div);
    toggleButtons(li, 'view');
  }
  function commitEdit(li) {
    const textarea = li.querySelector('textarea'); if (!textarea) return;
    const newVal = textarea.value.trim(); if (!newVal) { cancelEdit(li); return; }
    const promptId = li.closest('[data-notes-section]')?.dataset.promptId; if (!promptId) return;
    const noteId = li.dataset.noteId;
    const ok = updateNote(promptId, noteId, newVal);
    if (ok) {
      renderNotes(promptId);
      highlightNewest(promptId, noteId); // highlight updated note
    }
  }
  function handleDelete(li) {
    if (!confirm('Delete this note?')) return;
    const promptId = li.closest('[data-notes-section]')?.dataset.promptId; if (!promptId) return;
    const noteId = li.dataset.noteId;
    li.classList.add('note--removing');
    li.addEventListener('animationend', () => {
      deleteNote(promptId, noteId);
      renderNotes(promptId);
    }, { once:true });
  }
  function toggleButtons(li, mode) {
    const editBtn = li.querySelector('[data-note-edit]');
    const saveBtn = li.querySelector('[data-note-save]');
    const cancelBtn = li.querySelector('[data-note-cancel]');
    if (!editBtn || !saveBtn || !cancelBtn) return;
    if (mode === 'editing') {
      editBtn.hidden = true; saveBtn.hidden = false; cancelBtn.hidden = false;
    } else {
      editBtn.hidden = false; saveBtn.hidden = true; cancelBtn.hidden = true;
    }
  }

  /* ================= METADATA SUPPORT ================= */
  function ensureMetadata(prompt) {
    if (!prompt.metadata) {
      try {
        prompt.metadata = window.MetadataTracker.trackModel('unknown', prompt.content || '');
        const updated = loadPrompts().map(p => p.id === prompt.id ? prompt : p);
        savePrompts(updated);
      } catch(e) {
        const baseISO = new Date(prompt.created || Date.now()).toISOString();
        prompt.metadata = { model:'unknown', createdAt:baseISO, updatedAt:baseISO, tokenEstimate:{ min:0, max:0, confidence:'low'} };
      }
    }
  }
  function fmtHuman(iso) {
    try { return new Date(iso).toLocaleString(undefined,{ hour12:false, month:'short', day:'2-digit', hour:'2-digit', minute:'2-digit'}); } catch { return ''; }
  }
  function renderMetadata(cardNode, prompt) {
    const metaRoot = cardNode.querySelector('[data-metadata]');
    if (!metaRoot) return;
    const meta = prompt.metadata; if (!meta) return;
    const modelEl = metaRoot.querySelector('[data-meta-model]');
    const createdEl = metaRoot.querySelector('[data-meta-created]');
    const updatedRow = metaRoot.querySelector('[data-meta-updated-row]');
    const updatedEl = metaRoot.querySelector('[data-meta-updated]');
    const tokensEl = metaRoot.querySelector('[data-meta-tokens]');
    if (modelEl) modelEl.textContent = meta.model;
    if (createdEl) createdEl.textContent = fmtHuman(meta.createdAt);
    if (updatedEl && updatedRow) {
      if (meta.updatedAt && meta.updatedAt !== meta.createdAt) {
        updatedEl.textContent = fmtHuman(meta.updatedAt);
        updatedRow.hidden = false;
      } else {
        updatedRow.hidden = true;
      }
    }
    if (tokensEl) {
      const te = meta.tokenEstimate || { min:0, max:0, confidence:'low' };
      tokensEl.innerHTML = `<span class="token-confidence-${te.confidence}">${te.min}-${te.max} <abbr title="Estimated tokens">tok</abbr></span>`;
    }
  }

  /* ================= EXPORT / IMPORT SYSTEM ================= */
  function computeStats(prompts) {
    const total = prompts.length;
    const ratings = loadRatings();
    const modelUsage = {};
    let ratingSum = 0; let ratingCount = 0;
    for (const p of prompts) {
      if (p.metadata && p.metadata.model) {
        modelUsage[p.metadata.model] = (modelUsage[p.metadata.model]||0) + 1;
      }
      if (ratings[p.id]) { ratingSum += ratings[p.id]; ratingCount++; }
    }
    const averageRating = ratingCount ? ratingSum / ratingCount : 0;
    const mostUsedModel = Object.entries(modelUsage).sort((a,b)=> b[1]-a[1])[0]?.[0] || null;
    return {
      totalPrompts: total,
      averageRating: Number(averageRating.toFixed(2)),
      mostUsedModel,
      ratingSampleSize: ratingCount
    };
  }
  function validatePromptRecord(rec) {
    if (!rec || typeof rec !== 'object') return false;
    if (typeof rec.id !== 'string' || !rec.id) return false;
    if (typeof rec.title !== 'string') return false;
    if (typeof rec.content !== 'string') return false;
    if (!Number.isFinite(rec.created)) return false;
    // metadata optional but if present basic checks
    if (rec.metadata) {
      const m = rec.metadata;
      if (typeof m !== 'object') return false;
      if (typeof m.model !== 'string') return false;
      if (typeof m.createdAt !== 'string') return false;
      if (typeof m.updatedAt !== 'string') return false;
      if (!m.tokenEstimate || typeof m.tokenEstimate !== 'object') return false;
    }
    return true;
  }
  function buildExportObject() {
    const prompts = loadPrompts();
    // ensure metadata for all before export
    for (const p of prompts) { try { ensureMetadata(p); } catch(_){} }
    const ratings = loadRatings();
    const notes = loadAllNotes();
    const stats = computeStats(prompts);
    return {
      type: 'prompt-library-export',
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      stats,
      data: { prompts, ratings, notes }
    };
  }
  function exportData() {
    try {
      const obj = buildExportObject();
      // integrity pass
      if (!Array.isArray(obj.data.prompts)) throw new Error('Prompts missing');
      if (!obj.data.prompts.every(validatePromptRecord)) throw new Error('Invalid prompt record detected');
      const json = JSON.stringify(obj, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const ts = obj.exportedAt.replace(/[:.]/g,'-');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `prompt-library-export-${ts}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(a.href);
      announce('Export complete.');
    } catch(e) {
      console.error(e);
      announce('Export failed: ' + e.message, true);
    }
  }
  function announce(message, isError) {
    if (!msgArea) return;
    msgArea.textContent = message;
    msgArea.style.color = isError ? 'var(--danger,#ff6b6b)' : 'var(--text-subtle,#ccc)';
  }
  function backupCurrentData() {
    return {
      prompts: loadPrompts(),
      ratings: loadRatings(),
      notes: loadAllNotes()
    };
  }
  function restoreBackup(b) {
    try { savePrompts(b.prompts); saveRatings(b.ratings); saveAllNotes(b.notes); }
    catch(e) { console.warn('Restore backup failed', e); }
  }
  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => announce('Failed to read file', true);
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const parsed = JSON.parse(text);
        importData(parsed);
      } catch(e) {
        announce('Import failed: invalid JSON - ' + e.message, true);
      }
    };
    reader.readAsText(file);
  }
  function importData(obj) {
    // structural validation
    if (!obj || typeof obj !== 'object' || obj.type !== 'prompt-library-export') { announce('Import file type mismatch', true); return; }
    if (typeof obj.version !== 'number' || obj.version > EXPORT_VERSION) { announce('Unsupported export version', true); return; }
    if (!obj.data || typeof obj.data !== 'object') { announce('Malformed export data', true); return; }
    const { prompts, ratings, notes } = obj.data;
    if (!Array.isArray(prompts)) { announce('Prompts array missing', true); return; }
    if (!prompts.every(validatePromptRecord)) { announce('One or more prompt records invalid', true); return; }
    const existing = loadPrompts();
    const existingIds = new Set(existing.map(p=>p.id));
    const importIds = new Set(prompts.map(p=>p.id));
    // Duplicate detection (internal duplicates)
    if (importIds.size !== prompts.length) { announce('Import aborted: duplicate IDs inside file', true); return; }
    const conflicts = prompts.filter(p => existingIds.has(p.id));
    let strategy = 'merge';
    if (conflicts.length) {
      // ask user strategy
      const answer = prompt(`${conflicts.length} ID conflicts detected. Type R to replace conflicting, A to replace ALL existing, or M to merge (keep existing).`, 'M');
      if (!answer) { announce('Import cancelled.', true); return; }
      const c = answer.trim().toUpperCase();
      if (c === 'R') strategy = 'replace-conflicts';
      else if (c === 'A') strategy = 'replace-all';
      else strategy = 'merge';
    } else {
      // ask if they want replace all optionally
      const answer = prompt('Import with no conflicts. Type A to replace all existing data, or M to merge.', 'M');
      if (answer && answer.trim().toUpperCase() === 'A') strategy = 'replace-all';
    }
    const backup = backupCurrentData();
    try {
      let finalPrompts;
      if (strategy === 'replace-all') {
        finalPrompts = prompts;
      } else if (strategy === 'replace-conflicts') {
        const map = new Map(existing.map(p=>[p.id,p]));
        for (const p of prompts) { map.set(p.id, p); }
        finalPrompts = [...map.values()];
      } else { // merge (skip conflicts)
        const existingMap = new Map(existing.map(p=>[p.id,p]));
        for (const p of prompts) { if (!existingMap.has(p.id)) existingMap.set(p.id,p); }
        finalPrompts = [...existingMap.values()];
      }
      // Ensure metadata exists
      for (const p of finalPrompts) { try { ensureMetadata(p); } catch(_){} }
      savePrompts(finalPrompts);
      if (ratings && typeof ratings === 'object') {
        const currentRatings = loadRatings();
        const mergedRatings = { ...currentRatings };
        for (const [k,v] of Object.entries(ratings)) {
          if (strategy === 'replace-all') mergedRatings[k] = v; else if (!mergedRatings[k]) mergedRatings[k] = v; else if (strategy === 'replace-conflicts' && existingIds.has(k)) mergedRatings[k] = v;
        }
        saveRatings(mergedRatings);
      }
      if (notes && typeof notes === 'object') {
        const currentNotes = loadAllNotes();
        let finalNotes;
        if (strategy === 'replace-all') finalNotes = notes; else {
          finalNotes = { ...currentNotes };
          for (const [pid,list] of Object.entries(notes)) {
            if (!Array.isArray(list)) continue;
            if (strategy === 'replace-conflicts' && existingIds.has(pid)) {
              finalNotes[pid] = list;
            } else if (!finalNotes[pid]) {
              finalNotes[pid] = list;
            } else if (strategy === 'merge') {
              // merge non duplicate note IDs
              const existingNoteIds = new Set((finalNotes[pid]||[]).map(n=>n.id));
              const toAdd = list.filter(n=> !existingNoteIds.has(n.id));
              finalNotes[pid] = (finalNotes[pid]||[]).concat(toAdd);
            }
          }
        }
        saveAllNotes(finalNotes);
      }
      render();
      announce(`Import successful (${prompts.length} prompts). Strategy: ${strategy}.`);
    } catch(e) {
      restoreBackup(backup);
      announce('Import failed, rolled back: ' + e.message, true);
    }
  }
  if (exportBtn) exportBtn.addEventListener('click', exportData);
  if (importBtn) importBtn.addEventListener('click', () => importFileInput && importFileInput.click());
  if (importFileInput) importFileInput.addEventListener('change', (e) => {
    const file = importFileInput.files && importFileInput.files[0];
    handleImportFile(file);
    importFileInput.value = '';
  });
})();
