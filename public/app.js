const promptInput = document.querySelector('#prompt');
const charCount = document.querySelector('#char-count');
const generateButton = document.querySelector('#generate-btn');
const generateLabel = document.querySelector('#generate-label');
const errorMessage = document.querySelector('#error-message');
const previewFrame = document.querySelector('#site-preview');
const emptyPreview = document.querySelector('#empty-preview');
const previewStage = document.querySelector('#preview-stage');
const previewStatus = document.querySelector('#preview-status');
const downloadButton = document.querySelector('#download-btn');
const desktopButton = document.querySelector('#desktop-view');
const mobileButton = document.querySelector('#mobile-view');
const openPreviewButton = document.querySelector('#open-preview');
let generatedHtml = '';

promptInput.addEventListener('input', () => {
  charCount.textContent = `${promptInput.value.length} / 2500`;
});

document.querySelectorAll('.suggestion').forEach((button) => {
  button.addEventListener('click', () => {
    promptInput.value = button.dataset.prompt;
    promptInput.dispatchEvent(new Event('input'));
    promptInput.focus();
  });
});

function setLoading(isLoading) {
  generateButton.disabled = isLoading;
  generateLabel.textContent = isLoading ? 'Creating your website...' : 'Generate my website';
  previewStatus.innerHTML = isLoading ? '<i></i> AI is designing your website…' : '<i></i> Waiting for your first generation';
  if (isLoading) previewStatus.classList.remove('ready');
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function showPreview(html) {
  generatedHtml = html;
  emptyPreview.hidden = true;
  previewFrame.hidden = false;
  // srcdoc is isolated by the iframe sandbox; the generated page gets no same-origin access.
  previewFrame.srcdoc = html;
  previewStatus.innerHTML = '<i></i> Website generated successfully';
  previewStatus.classList.add('ready');
  downloadButton.disabled = false;
}

async function generateWebsite() {
  const prompt = promptInput.value.trim();
  errorMessage.hidden = true;
  if (prompt.length < 12) {
    showError('Please add a little more detail (at least 12 characters) so the AI knows what to build.');
    promptInput.focus();
    return;
  }

  setLoading(true);
  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    if (typeof data.html !== 'string' || !data.html.trim()) throw new Error('The AI returned an empty website. Please try again.');
    showPreview(data.html);
  } catch (error) {
    showError(error.message || 'Could not reach WebGenius. Make sure the server is running.');
    previewStatus.innerHTML = '<i></i> Generation failed';
  } finally {
    setLoading(false);
  }
}

generateButton.addEventListener('click', generateWebsite);
promptInput.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') generateWebsite();
});

downloadButton.addEventListener('click', () => {
  if (!generatedHtml) return;
  const blob = new Blob([generatedHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'my-webgenius-website.html';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

desktopButton.addEventListener('click', () => {
  previewStage.classList.remove('mobile');
  desktopButton.classList.add('active');
  mobileButton.classList.remove('active');
});
mobileButton.addEventListener('click', () => {
  previewStage.classList.add('mobile');
  mobileButton.classList.add('active');
  desktopButton.classList.remove('active');
});
openPreviewButton.addEventListener('click', () => {
  if (!generatedHtml) return;
  const blob = new Blob([generatedHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
});

document.querySelector('#year').textContent = new Date().getFullYear();
