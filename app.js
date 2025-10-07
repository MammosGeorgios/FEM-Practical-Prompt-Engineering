// Prompt Library - LocalStorage Powered
// Data schema: Array<{ id:string, title:string, content:string, created:number }>

(function() {
  const STORAGE_KEY = 'prompt-library:v1';
  const RATINGS_KEY = 'prompt-ratings:v1'; // { [promptId]: { rating:number, sum:number, count:number } future-proof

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

  // Ratings persistence (per-user simple rating stored separately)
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
      const delBtn = node.querySelector('.delete-btn');
      delBtn.addEventListener('click', () => deletePrompt(prompt.id));
      // rating region
      const ratingRegion = node.querySelector('.rating-region');
      if (ratingRegion) {
        renderRatingInto(ratingRegion, prompt);
      }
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
