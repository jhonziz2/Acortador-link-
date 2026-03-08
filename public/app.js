'use strict';

// ─── DOM References ───────────────────────────────────────────────────────────
const form          = document.getElementById('shorten-form');
const urlInput      = document.getElementById('url-input');
const shortenBtn    = document.getElementById('shorten-btn');
const errorMsg      = document.getElementById('error-msg');
const resultPanel   = document.getElementById('result-panel');
const shortLink     = document.getElementById('short-link');
const originalPrev  = document.getElementById('original-preview');
const resultBadge   = document.getElementById('result-badge');
const copyBtn       = document.getElementById('copy-btn');
const copyLabel     = document.getElementById('copy-label');
const historySection = document.getElementById('history-section');
const historyBody   = document.getElementById('history-body');

// ─── State ────────────────────────────────────────────────────────────────────
let currentShortUrl = '';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function setLoading(isLoading) {
  shortenBtn.disabled = isLoading;
  shortenBtn.classList.toggle('loading', isLoading);
  urlInput.disabled = isLoading;
}

function showError(msg) {
  errorMsg.textContent = msg;
  urlInput.classList.add('is-error');
}

function clearError() {
  errorMsg.textContent = '';
  urlInput.classList.remove('is-error');
}

function showResult(data) {
  currentShortUrl = data.shortUrl;

  shortLink.href        = data.shortUrl;
  shortLink.textContent = data.shortUrl;
  originalPrev.textContent = data.originalUrl;

  resultBadge.textContent = data.reused ? 'Ya existía' : 'Nuevo';
  resultBadge.classList.toggle('reused', data.reused);

  resultPanel.hidden = false;
  resultPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Copy-to-clipboard with visual feedback
function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    copyBtn.classList.add('copied');
    copyLabel.textContent = '¡Copiado!';
    setTimeout(() => {
      copyBtn.classList.remove('copied');
      copyLabel.textContent = 'Copiar';
    }, 2000);
  }).catch(() => {
    // Fallback for older browsers
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    copyLabel.textContent = '¡Copiado!';
    setTimeout(() => { copyLabel.textContent = 'Copiar'; }, 2000);
  });
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function truncate(str, max = 48) {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

// ─── History Refresh ──────────────────────────────────────────────────────────
async function refreshHistory() {
  try {
    const res  = await fetch('/api/stats');
    const data = await res.json();

    if (!data.total) return;

    historySection.hidden = false;
    historyBody.innerHTML = data.urls.map((item) => {
      const shortUrl = `${window.location.origin}/${item.code}`;
      return `
        <tr>
          <td class="code-cell"><a href="${shortUrl}" target="_blank" rel="noopener">${item.code}</a></td>
          <td title="${item.originalUrl}">${truncate(item.originalUrl)}</td>
          <td class="visits-cell">${item.visits}</td>
          <td class="date-cell">${formatDate(item.createdAt)}</td>
        </tr>`;
    }).join('');
  } catch {
    // silently fail — history is a nice-to-have
  }
}

// ─── Event Listeners ──────────────────────────────────────────────────────────

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const rawUrl = urlInput.value.trim();

  // Client-side pre-validation
  if (!rawUrl) {
    showError('Por favor ingresa una URL.');
    urlInput.focus();
    return;
  }

  if (!/^https?:\/\//i.test(rawUrl)) {
    showError('La URL debe comenzar con http:// o https://');
    urlInput.classList.add('is-error');
    urlInput.focus();
    return;
  }

  setLoading(true);
  resultPanel.hidden = true;

  try {
    const res = await fetch('/api/shorten', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ url: rawUrl }),
    });

    const data = await res.json();

    if (!res.ok) {
      showError(data.error || 'Error al acortar la URL. Intenta de nuevo.');
      return;
    }

    showResult(data);
    await refreshHistory();
  } catch (err) {
    showError('No se pudo conectar con el servidor. Verifica tu conexión.');
  } finally {
    setLoading(false);
  }
});

copyBtn.addEventListener('click', () => {
  if (currentShortUrl) copyToClipboard(currentShortUrl);
});

// Allow pressing Enter on the input naturally via form submit
urlInput.addEventListener('input', () => {
  if (urlInput.value) clearError();
});

// ─── Init ─────────────────────────────────────────────────────────────────────
// On load, populate history if any URLs already exist
refreshHistory();
