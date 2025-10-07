// Prompt Library - LocalStorage Powered
// Data schema: Array<{ id:string, title:string, content:string, created:number }>

(function() {
  const STORAGE_KEY = 'prompt-library:v1';

  /** @type {HTMLFormElement} */
  const form = document.getElementById('prompt-form');
  const titleInput = document.getElementById('title');
  const contentInput = document.getElementById('content');
  const promptsContainer = document.getElementById('prompts');
  const emptyState = document.getElementById('empty-state');
  const countBadge = document.getElementById('count-badge');
  const cardTemplate = document.getElementById('prompt-card-template');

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
    const input = fieldName === 'title' ? titleInput : contentInput;
    if (!el) return;
    el.hidden = !show;
    if (show) {
      input.setAttribute('field-invalid','true');
    } else {
      input.removeAttribute('field-invalid');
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
      const delBtn = node.querySelector('.delete-btn');
      delBtn.addEventListener('click', () => deletePrompt(prompt.id));
      fragment.appendChild(node);
    }

    promptsContainer.appendChild(fragment);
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
    render();
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    const prompts = loadPrompts();
    const record = {
      id: uuid(),
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      created: Date.now()
    };
    prompts.push(record);
    savePrompts(prompts);
    form.reset();
    render();
    titleInput.focus();
  }

  form.addEventListener('submit', handleSubmit);
  form.addEventListener('reset', () => {
    showFieldError('title', false);
    showFieldError('content', false);
  });

  // Input blur validation (gentle)
  titleInput.addEventListener('blur', () => { if (titleInput.value.trim()) showFieldError('title', false); });
  contentInput.addEventListener('blur', () => { if (contentInput.value.trim()) showFieldError('content', false); });

  // Initial render
  render();
})();
