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

const authOverlay = document.querySelector('#auth-overlay');
const authForm = document.querySelector('#auth-form');
const authEmail = document.querySelector('#auth-email');
const authPassword = document.querySelector('#auth-password');
const authSubmit = document.querySelector('#auth-submit');
const authMessage = document.querySelector('#auth-message');
const authTitle = document.querySelector('#auth-title');
const authDescription = document.querySelector('#auth-description');
const authToggle = document.querySelector('#auth-toggle');
const authSwitch = document.querySelector('#auth-switch');
const accountLabel = document.querySelector('#account-label');
const authOpen = document.querySelector('#auth-open');
const authLogout = document.querySelector('#auth-logout');
const quotaLabel = document.querySelector('#quota-label');

let generatedHtml = '';
let supabaseConfig = null;
let session = null;
let isSignup = false;

function showAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle('is-error', isError);
}
function openAuth() {
  authOverlay.hidden = false;
  authEmail.focus();
}
function closeAuth() {
  authOverlay.hidden = true;
  showAuthMessage('');
}
function saveSession(nextSession) {
  session = nextSession;
  if (session?.access_token) localStorage.setItem('webgenius_session', JSON.stringify(session));
  else localStorage.removeItem('webgenius_session');
  updateAccountUI();
}
function updateAccountUI(profile = null) {
  const loggedIn = Boolean(session?.access_token);
  accountLabel.textContent = loggedIn ? (session.user?.email || 'Signed in') : 'Not signed in';
  authOpen.hidden = loggedIn;
  authLogout.hidden = !loggedIn;
  quotaLabel.textContent = loggedIn
    ? (profile?.paid ? 'Lifetime or active plan · Unlimited generations' :
      profile ? `${profile.freeGenerationsRemaining} of 5 free generations remaining` : 'Loading your account…')
    : 'Log in to get 5 free website generations.';
  generateButton.disabled = !loggedIn;
  if (!loggedIn) generateLabel.textContent = 'Log in to generate';
  else if (generateLabel.textContent === 'Log in to generate') generateLabel.textContent = 'Generate my website';
}
async function refreshProfile() {
  if (!session?.access_token) return;
  try {
    const response = await fetch('/api/me', { headers: { Authorization: `Bearer ${session.access_token}` } });
    const data = await response.json();
    if (response.ok) updateAccountUI(data);
    else if (response.status === 401) saveSession(null);
  } catch { quotaLabel.textContent = 'Could not load account details.'; }
}
async function authRequest(endpoint, body) {
  const response = await fetch(`${supabaseConfig.supabaseUrl}/auth/v1/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: supabaseConfig.supabaseAnonKey },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || 'Authentication failed.');
  return data;
}

authOpen.addEventListener('click', openAuth);
document.querySelector('#auth-close').addEventListener('click', closeAuth);
authOverlay.addEventListener('click', (event) => { if (event.target === authOverlay) closeAuth(); });
authToggle.addEventListener('click', () => {
  isSignup = !isSignup;
  authTitle.textContent = isSignup ? 'Create your account.' : 'Welcome back.';
  authDescription.textContent = isSignup ? 'Sign up to get 5 free website generations.' : 'Log in to continue building your websites.';
  authSubmit.textContent = isSignup ? 'Create account' : 'Log in';
  authSwitch.innerHTML = isSignup
    ? 'Already have an account? <button type="button" id="auth-toggle">Log in</button>'
    : 'New to WebGenius? <button type="button" id="auth-toggle">Create an account</button>';
  authSwitch.querySelector('button').addEventListener('click', () => authToggle.click());
  authPassword.autocomplete = isSignup ? 'new-password' : 'current-password';
  showAuthMessage('');
});
authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authSubmit.textContent = isSignup ? 'Creating account…' : 'Logging in…';
  showAuthMessage('');
  try {
    if (!supabaseConfig?.supabaseUrl || !supabaseConfig?.supabaseAnonKey) throw new Error('Supabase is not configured. Please contact the site owner.');
    const email = authEmail.value.trim();
    const password = authPassword.value;
    if (isSignup) {
      const data = await authRequest('signup', { email, password });
      if (data.access_token) {
        saveSession(data);
        closeAuth();
        await refreshProfile();
      } else {
        showAuthMessage('Account created. Check your email for a confirmation link, then log in here.');
      }
    } else {
      const data = await authRequest('token?grant_type=password', { email, password });
      saveSession(data);
      closeAuth();
      await refreshProfile();
    }
  } catch (error) {
    showAuthMessage(error.message, true);
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = isSignup ? 'Create account' : 'Log in';
  }
});
authLogout.addEventListener('click', async () => {
  try {
    if (session?.access_token && supabaseConfig) {
      await fetch(`${supabaseConfig.supabaseUrl}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: supabaseConfig.supabaseAnonKey, Authorization: `Bearer ${session.access_token}` }
      });
    }
  } finally {
    saveSession(null);
    quotaLabel.textContent = 'Log in to get 5 free website generations.';
  }
});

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
  generateButton.disabled = isLoading || !session?.access_token;
  generateLabel.textContent = isLoading ? 'Creating your website...' : (session?.access_token ? 'Generate my website' : 'Log in to generate');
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
  previewFrame.srcdoc = html;
  previewStatus.innerHTML = '<i></i> Website generated and saved successfully';
  previewStatus.classList.add('ready');
  downloadButton.disabled = false;
}
async function generateWebsite() {
  if (!session?.access_token) { openAuth(); return; }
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
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ prompt })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    if (typeof data.html !== 'string' || !data.html.trim()) throw new Error('The AI returned an empty website. Please try again.');
    showPreview(data.html);
    await refreshProfile();
  } catch (error) {
    showError(error.message || 'Could not reach WebGenius. Please try again.');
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

(async function initialize() {
  try {
    const configResponse = await fetch('/api/config');
    supabaseConfig = await configResponse.json();
    const saved = localStorage.getItem('webgenius_session');
    if (saved) {
      try { saveSession(JSON.parse(saved)); } catch { saveSession(null); }
    } else updateAccountUI();
    if (session?.access_token) await refreshProfile();
  } catch {
    quotaLabel.textContent = 'Could not connect to the account service.';
  }
})();
