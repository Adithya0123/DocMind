// == AUTH (Firebase) =====================================================
let currentUser = null;

function dismissSplash(then) {
  const splash = document.getElementById('splashScreen');
  // Ensure bar hits 100% visually before fading
  const bar = document.getElementById('splashBar');
  if (bar) bar.style.width = '100%';
  setTimeout(() => {
    splash.classList.add('hidden');
    setTimeout(() => {
      splash.style.display = 'none';
      if (then) then();
    }, 400); // matches CSS transition duration
  }, 300);
}

window._fbOnAuthChange = function(user) {
  if (user) {
    currentUser = user;
    dismissSplash(() => _onAuthSuccess(user));
  } else {
    currentUser = null;
    dismissSplash(() => {
      document.getElementById('authOverlay').style.display = 'flex';
      document.getElementById('userChip').style.display = 'none';
    });
  }
};

function showAuthTab(tab) {
  document.getElementById('loginForm').style.display   = tab==='login'  ? 'block' : 'none';
  document.getElementById('signupForm').style.display  = tab==='signup' ? 'block' : 'none';
  document.getElementById('forgotForm').style.display  = 'none';
  document.getElementById('tabLogin').classList.toggle('active',  tab==='login');
  document.getElementById('tabSignup').classList.toggle('active', tab==='signup');
  clearAuthError();
}
function showAuthError(msg){const el=document.getElementById('authError');el.textContent=msg;el.classList.add('show');}
function clearAuthError(){document.getElementById('authError').classList.remove('show');}

function showForgotPassword() {
  document.getElementById('loginForm').style.display  = 'none';
  document.getElementById('signupForm').style.display = 'none';
  document.getElementById('forgotForm').style.display = 'block';
  document.getElementById('forgotEmail').value = document.getElementById('loginEmail').value || '';
  document.getElementById('forgotError').classList.remove('show');
  document.getElementById('forgotSuccess').style.display = 'none';
  clearAuthError();
}
function hideForgotPassword() {
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('loginForm').style.display  = 'block';
  clearAuthError();
}
async function doForgotPassword() {
  const email = document.getElementById('forgotEmail').value.trim();
  const errEl = document.getElementById('forgotError');
  const okEl  = document.getElementById('forgotSuccess');
  errEl.classList.remove('show'); okEl.style.display = 'none';
  if (!email) { errEl.textContent = 'Please enter your email.'; errEl.classList.add('show'); return; }
  const btn = document.getElementById('forgotBtn');
  btn.disabled = true; btn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Sending…';
  try {
    await window._fbResetPassword(email);
    okEl.style.display = 'block';
    btn.innerHTML = '<i class="bi bi-check-circle"></i> Email Sent!';
    setTimeout(() => hideForgotPassword(), 3000);
  } catch(e) {
    const m = {'auth/user-not-found':'No account with this email.','auth/invalid-email':'Enter a valid email.'};
    errEl.textContent = m[e.code] || e.message || 'Failed to send reset email.';
    errEl.classList.add('show');
    btn.disabled = false; btn.innerHTML = '<i class="bi bi-envelope"></i> Send Reset Link';
  }
}

async function doLogin(){
  const email=document.getElementById('loginEmail').value.trim(),
        password=document.getElementById('loginPassword').value,
        remember=document.getElementById('rememberMe').checked;
  if(!email||!password) return showAuthError('Please enter your email and password.');
  const btn=document.getElementById('loginBtn');
  btn.disabled=true; btn.innerHTML='<i class="bi bi-arrow-repeat"></i> Logging in...';
  try{
    await window._fbSignIn(email,password);
    if(remember) localStorage.setItem('docmind_remembered_email',email);
    else         localStorage.removeItem('docmind_remembered_email');
  }catch(e){
    const m={'auth/user-not-found':'No account with this email.','auth/wrong-password':'Incorrect password.',
             'auth/invalid-email':'Enter a valid email.','auth/invalid-credential':'Invalid email or password.',
             'auth/too-many-requests':'Too many attempts. Try later.','auth/user-disabled':'Account disabled.'};
    showAuthError(m[e.code]||e.message||'Login failed.');
  }finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-box-arrow-in-right"></i> Log In';}
}

async function doSignup(){
  const name=document.getElementById('signupName').value.trim(),
        email=document.getElementById('signupEmail').value.trim(),
        password=document.getElementById('signupPassword').value;
  if(!name||!email||!password) return showAuthError('All fields are required.');
  if(password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return showAuthError('Password must be at least 8 characters with an uppercase letter, a number, and a special character.');
  }
  const btn=document.getElementById('signupBtn');
  btn.disabled=true; btn.innerHTML='<i class="bi bi-arrow-repeat"></i> Creating account...';
  try{
    const cred=await window._fbSignUp(email,password);
    await window._fbUpdateProfile(cred.user,{displayName:name});
    cred.user.displayName=name;
    // _fbOnAuthChange fires automatically and calls _onAuthSuccess
  }catch(e){
    const m={'auth/email-already-in-use':'Email already in use.','auth/invalid-email':'Enter a valid email.',
             'auth/weak-password':'Password is too weak.'};
    showAuthError(m[e.code]||e.message||'Sign up failed.');
  }finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-person-plus"></i> Create Account';}
}

function _onAuthSuccess(user){
  document.getElementById('authOverlay').style.display='none';
  const dn=user.displayName||user.email.split('@')[0];
  const initials=dn.split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase();
  document.getElementById('userAvatar').textContent=initials;
  document.getElementById('userName').textContent=dn;
  document.getElementById('userEmail').textContent=user.email;
  document.getElementById('userChip').style.display='block';
  sessionId='firebase'; // truthy sentinel: upload gated on key+model
  checkUploadReady();
  showToast('Welcome, '+dn+'!','success');
}

function toggleUserDropdown(){
  const menu = document.getElementById('userDropdownMenu');
  menu.classList.toggle('open');
  if (menu.classList.contains('open')) _pushPanelState('dropdown');
}
document.addEventListener('click',function(e){
  const w=document.getElementById('userChip');
  if(w&&!w.contains(e.target)) document.getElementById('userDropdownMenu')?.classList.remove('open');
});


async function doLogout(){  try{await window._fbSignOut();}catch(e){}
  currentUser=null; sessionId=null;
  deleteDocument(true);
  document.getElementById('userChip').style.display='none';
  document.getElementById('newChatBtn').style.display='none';
  document.getElementById('authOverlay').style.display='flex';
  clearAuthError();
  ['loginPassword','signupName','signupEmail','signupPassword'].forEach(id=>{document.getElementById(id).value='';});
  document.getElementById('userDropdownMenu').classList.remove('open');
  showAuthTab('login');
  ['claudeApiKey','gptApiKey','customApiKey','customApiUrl'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  resetSel('claudeModelSelect','claudeModelHint','— Enter API key to load models —');
  resetSel('gptModelSelect','gptModelHint','— Enter API key to load models —');
  resetSel('customModelSelect','customModelHint','— Enter URL & key to load models —');
  showToast('Logged out successfully.','info');
}

async function doGoogleSignIn(){
  const btn=document.getElementById('googleBtn');
  btn.disabled=true; btn.innerHTML='<span class="spinner-border spinner-border-sm me-2" style="width:16px;height:16px;border-width:2px;"></span>Signing in...';
  try{
    await window._fbGoogleSignIn();
    // _fbOnAuthChange fires automatically and calls _onAuthSuccess
  }catch(e){
    if(e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request'){
      showAuthError(e.message||'Google sign-in failed. Please try again.');
    }
  }finally{
    btn.disabled=false;
    btn.innerHTML='<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg> Continue with Google';
  }
}


// Enter key support on auth forms
document.getElementById('loginPassword').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('loginEmail').addEventListener('keydown',   e=>{if(e.key==='Enter')doLogin();});
document.getElementById('signupPassword').addEventListener('keydown',e=>{if(e.key==='Enter')doSignup();});


// ══ DELETE ACCOUNT ══════════════════════════════════════════════════
function showDeleteConfirm() {
  document.getElementById('userDropdownMenu').classList.remove('open');
  const modal = document.getElementById('deleteModal');
  modal.style.display = 'flex';
  _pushPanelState('delete');
}

function closeDeleteConfirm() {
  document.getElementById('deleteModal').style.display = 'none';
}

async function doDeleteAccount() {
  const btn = document.getElementById('deleteConfirmBtn');
  btn.textContent = 'Deleting…'; btn.disabled = true;
  try {
    const user = window._fbCurrentUser;
    if (!user) throw new Error('No user session found.');
    // Delete user's Firestore sessions/messages/chunks first while still authenticated
    if (window._fbClearHistory) await window._fbClearHistory(user.uid);
    // Delete from Firebase Auth
    await window._fbDeleteUser(user);
    // Full client reset
    closeDeleteConfirm();
    currentUser = null; sessionId = null;
    deleteDocument(true);
    document.getElementById('userChip').style.display = 'none';
    document.getElementById('authOverlay').style.display = 'flex';
    clearAuthError();
    ['loginPassword','signupName','signupEmail','signupPassword'].forEach(id => {
      document.getElementById(id).value = '';
    });
    showAuthTab('login');
    showToast('Account deleted successfully.', 'success');
  } catch(e) {
    // Firebase requires recent login for deletion
    if (e.code === 'auth/requires-recent-login') {
      showToast('Please log out and log in again before deleting your account.', 'error');
    } else {
      showToast('Error: ' + (e.message || 'Delete failed.'), 'error');
    }
  } finally {
    btn.textContent = 'Delete'; btn.disabled = false;
  }
}

// Close modal on backdrop click
document.getElementById('deleteModal').addEventListener('click', function(e) {
  if (e.target === this) closeDeleteConfirm();
});


// ══ PASSWORD VISIBILITY TOGGLE ══════════════════════════════════════
function togglePwd(inputId, btn) {
  const input = document.getElementById(inputId);
  const icon  = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    icon.className = 'bi bi-eye-slash';
  } else {
    input.type = 'password';
    icon.className = 'bi bi-eye';
  }
}


if (window._fbAuthReady) window._fbOnAuthChange(window._fbCurrentUser);
