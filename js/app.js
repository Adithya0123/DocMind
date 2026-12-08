// ── FILE UPLOAD ───────────────────────────────────────────────────────
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const uploadZone=document.getElementById('uploadZone'), fileInput=document.getElementById('fileInput');
uploadZone.addEventListener('dragover',e=>{if(uploadZone.classList.contains('locked'))return;e.preventDefault();uploadZone.classList.add('drag-over');});
uploadZone.addEventListener('dragleave',()=>uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop',e=>{if(uploadZone.classList.contains('locked'))return;e.preventDefault();uploadZone.classList.remove('drag-over');const f=e.dataTransfer.files[0];if(f)processFile(f);});
fileInput.addEventListener('change',()=>{if(fileInput.files[0])processFile(fileInput.files[0]);});

async function processFile(file){
  const ext=file.name.split('.').pop().toLowerCase();
  if(!['txt','md','csv','html','json','pdf'].includes(ext)){showToast('Unsupported file type.','error');return;}
  if(file.size > MAX_FILE_BYTES){showToast('File exceeds the 10 MB limit.','error');return;}
  documentName=file.name;
  setDocCard(file.name,formatBytes(file.size),30,'Reading file…',ext==='pdf'?'bi-file-earmark-pdf':'bi-file-earmark-text');
  try{
    if(ext==='pdf'){
      setDocCard(file.name,formatBytes(file.size),50,'Extracting text…','bi-file-earmark-pdf');
      const b64=await readAsBase64(file);
      documentContent=`[PDF_BASE64:${b64}]`;
      // Extract plain text via PDF.js for GPT/Custom providers
      documentText=await extractPdfText(file);
      const chars=documentText.length;
      setDocCard(file.name,formatBytes(file.size),100,`✓ PDF ready · ${chars.toLocaleString()} chars extracted`);
      if(chars<50) showToast('Warning: very little text extracted — may be a scanned PDF','error');
      else showToast(`PDF text extracted: ${chars.toLocaleString()} chars`,'success');
    } else {
      const text=await readAsText(file);documentContent=text;documentText=text;
      setDocCard(file.name,formatBytes(file.size),100,`✓ Ready · ${text.length.toLocaleString()} chars`);
    }
    enableChat();await showChatReady();showToast('Document loaded!','success');
  }catch(e){showToast('Failed to read file.','error');}
}

// ── DOC CARD ──────────────────────────────────────────────────────────
function setDocCard(name,meta,progress,status,iconClass='bi-file-earmark-text'){
  document.getElementById('docCardSticky').style.display='block';
  document.getElementById('docName').textContent=name;document.getElementById('docMeta').textContent=meta;
  document.getElementById('docProgress').style.width=progress+'%';document.getElementById('docStatus').textContent=status;
  document.getElementById('docIconEl').className=`bi ${iconClass}`;
}
function enableChat(){document.getElementById('questionInput').disabled=false;document.getElementById('sendBtn').disabled=false;document.getElementById('questionInput').placeholder='Ask a question about your document…';}

async function showChatReady(){
  document.getElementById('emptyState').style.display='none';
  document.getElementById('chatMessages').style.display='flex';
  lockAllSettings();
  // Create a new Firestore session for this document
  document.getElementById('newChatBtn').style.display='flex';
  if(window._fbCurrentUser && window._fbCreateSession){
    // Save provider and document text so it can be restored later
    const textToSave = documentText || (documentContent && !documentContent.startsWith('[PDF_BASE64:') ? documentContent : '');
    currentSessionId = await window._fbCreateSession(window._fbCurrentUser.uid, documentName, activeProvider, textToSave);
  }
  appendMessage('ai',`I've loaded **${documentName}**. Ask me anything about it! 🎉`);
}

// ── CHAT ──────────────────────────────────────────────────────────────
function appendMessage(role,text){
  const container=document.getElementById('chatMessages');
  const row=document.createElement('div');row.className=`msg-row ${role==='user'?'user':''}`;
  const avatar=document.createElement('div');avatar.className=`msg-avatar ${role==='ai'?'ai':'usr'}`;
  avatar.innerHTML=role==='ai'?{claude:'<i class="bi bi-stars"></i>',gpt:'<i class="bi bi-chat-dots-fill"></i>',custom:'<i class="bi bi-plug-fill"></i>'}[activeProvider]:'<i class="bi bi-person-fill"></i>';
  const bubble=document.createElement('div');bubble.className=`msg-bubble ${role==='ai'?'ai':'user'}`;
  if(role==='ai'){
    const label={claude:'Claude',gpt:'ChatGPT',custom:'Custom AI'}[activeProvider];
    const icon={claude:'bi-stars',gpt:'bi-chat-dots-fill',custom:'bi-plug-fill'}[activeProvider];
    const badge=`<div class="provider-badge" style="margin-bottom:0.6rem;"><i class="bi ${icon}"></i> ${label}</div><br>`;
    bubble.innerHTML=DOMPurify.sanitize(badge+renderMarkdown(text));
  } else {
    bubble.innerHTML=escapeHTML(text);
  }
  const timeEl=document.createElement('div');timeEl.className='msg-time';timeEl.textContent=now();
  const inner=document.createElement('div');
  inner.appendChild(bubble);
  inner.appendChild(timeEl);
  if(role==='user'){
    // Bubble+time column aligned right, then avatar to the right of it
    inner.style.cssText='display:flex;flex-direction:column;align-items:flex-end;max-width:75%;';
    row.style.cssText='display:flex;flex-direction:row;justify-content:flex-end;align-items:flex-end;gap:0.75rem;';
    row.appendChild(inner);
    row.appendChild(avatar);
  } else {
    row.appendChild(avatar);
    row.appendChild(inner);
  }
  container.appendChild(row);scrollToBottom();
  // Save to Firestore if logged in (skipSave flag used for history restore)
  if(!appendMessage._restoring && window._fbCurrentUser && window._fbSaveMsg && currentSessionId){
    window._fbSaveMsg(window._fbCurrentUser.uid, currentSessionId, role, text);
  }
}

function showTyping(){
  const container=document.getElementById('chatMessages');
  const row=document.createElement('div');row.className='msg-row';row.id='typingRow';
  const avatar=document.createElement('div');avatar.className='msg-avatar ai';
  avatar.innerHTML={claude:'<i class="bi bi-stars"></i>',gpt:'<i class="bi bi-chat-dots-fill"></i>',custom:'<i class="bi bi-plug-fill"></i>'}[activeProvider];
  const ind=document.createElement('div');ind.className='typing-indicator';
  ind.innerHTML='<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
  row.appendChild(avatar);row.appendChild(ind);container.appendChild(row);scrollToBottom();
}
function removeTyping(){const t=document.getElementById('typingRow');if(t)t.remove();}
function scrollToBottom(){document.getElementById('chatArea').scrollTop=document.getElementById('chatArea').scrollHeight;}

// ── SEND ──────────────────────────────────────────────────────────────
async function sendMessage(){
  if(isLoading)return;
  if(!getRawKey(activeProvider)){showToast('Enter your API key first.','error');return;}
  if(!documentContent && !sessionOnlyMode){showToast('Load a document first.','error');return;}
  const input=document.getElementById('questionInput'),question=input.value.trim();if(!question)return;
  input.value='';input.style.height='auto';isLoading=true;document.getElementById('sendBtn').disabled=true;
  appendMessage('user',question);showTyping();
  try{
    const aiText=activeProvider==='claude'?await sendClaude(question):await sendOpenAICompat(question);
    removeTyping();appendMessage('ai',aiText);
  }catch(err){removeTyping();appendMessage('ai',`⚠️ Error: ${err.message}`);showToast(err.message,'error');}
  isLoading=false;document.getElementById('sendBtn').disabled=false;document.getElementById('questionInput').focus();
}

document.getElementById('sendBtn').addEventListener('click',()=>sendMessage());
document.getElementById('questionInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage();}});
document.getElementById('questionInput').addEventListener('input',function(){this.style.height='auto';this.style.height=Math.min(this.scrollHeight,140)+'px';});

// ── DELETE ────────────────────────────────────────────────────────────
function deleteDocument(silent=false){
  documentContent='';documentText='';documentName='';
  currentSessionId=null; // session stays in Firestore — just detach locally
  sessionOnlyMode=false;
  document.getElementById('docCardSticky').style.display='none';
  document.getElementById('docProgress').style.width='0%';
  document.getElementById('fileInput').value='';
  const input=document.getElementById('questionInput');input.disabled=true;input.placeholder='Upload a document to start…';
  document.getElementById('sendBtn').disabled=true;
  document.getElementById('chatMessages').style.display='none';document.getElementById('chatMessages').innerHTML='';
  document.getElementById('emptyState').style.display='flex';
  unlockAllSettings();if(!silent)showToast('Document removed.','info');
  document.getElementById('newChatBtn').style.display='none';
}


// ══ MOBILE NAV ══════════════════════════════════════════════════════
function isMobile() { return window.innerWidth <= 600; }

// ── BACK BUTTON HANDLING (Android / PWA) ─────────────────────────────
// Push a state whenever a panel/modal opens so the back button closes it
// instead of navigating away from the app.
function _pushPanelState(id) {
  history.pushState({ panel: id }, '');
}
function _isPanelOpen() {
  return document.querySelector('.left-panel.mobile-open') ||
         document.getElementById('historyOverlay')?.classList.contains('open') ||
         document.getElementById('helpOverlay')?.classList.contains('open') ||
         document.getElementById('deleteModal')?.style.display === 'flex' ||
         document.getElementById('userDropdownMenu')?.classList.contains('open');
}
window.addEventListener('popstate', function(e) {
  // If any panel/modal is open, close it and re-push state if another is still open
  if (document.getElementById('historyOverlay')?.classList.contains('open')) {
    closeHistory();
    return;
  }
  if (document.querySelector('.left-panel.mobile-open')) {
    closeMobilePanel();
    return;
  }
  if (document.getElementById('helpOverlay')?.classList.contains('open')) {
    closeHelp();
    return;
  }
  if (document.getElementById('deleteModal')?.style.display === 'flex') {
    closeDeleteConfirm();
    return;
  }
  if (document.getElementById('userDropdownMenu')?.classList.contains('open')) {
    document.getElementById('userDropdownMenu').classList.remove('open');
    return;
  }
  // Nothing open — let the browser handle normally (goes to prev page / exits)
});

function mobileShowChat() {
  if (!isMobile()) return;
  document.getElementById('mobileNavChat').classList.add('active');
  document.getElementById('mobileNavSettings').classList.remove('active');
  closeMobilePanel();
}

function mobileShowSettings() {
  if (!isMobile()) return;
  const panel = document.querySelector('.left-panel');
  const backdrop = document.getElementById('mobileBackdrop');
  panel.classList.add('mobile-open');
  backdrop.classList.add('show');
  document.getElementById('mobileNavSettings').classList.add('active');
  document.getElementById('mobileNavChat').classList.remove('active');
  _pushPanelState('settings'); // back button will close this
}

function closeMobilePanel() {
  document.querySelector('.left-panel')?.classList.remove('mobile-open');
  document.getElementById('mobileBackdrop')?.classList.remove('show');
  document.getElementById('mobileNavSettings')?.classList.remove('active');
  document.getElementById('mobileNavChat')?.classList.add('active');
}

// Register PWA service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js')
      .then(() => console.log('[PWA] Service worker registered'))
      .catch(e => console.log('[PWA] SW registration failed:', e));
  });
}


// ══ HELP ════════════════════════════════════════════════════════════
function showHelp() {
  document.getElementById('userDropdownMenu').classList.remove('open');
  document.getElementById('helpOverlay').classList.add('open');
  document.getElementById('helpSearch').focus();
  _pushPanelState('help');
}

function closeHelp() {
  document.getElementById('helpOverlay').classList.remove('open');
  // Reset search
  document.getElementById('helpSearch').value = '';
  filterHelp('');
}

function handleHelpOverlayClick(e) {
  if (e.target === document.getElementById('helpOverlay')) closeHelp();
}

function toggleHelp(btn) {
  const item = btn.closest('.help-item');
  const isOpen = item.classList.contains('open');
  // Close all
  document.querySelectorAll('.help-item.open').forEach(el => el.classList.remove('open'));
  // Open clicked if it was closed
  if (!isOpen) item.classList.add('open');
}

function filterHelp(query) {
  const q = query.toLowerCase().trim();
  const items = document.querySelectorAll('.help-item');
  const sectionTitles = document.querySelectorAll('.help-section-title');
  let totalVisible = 0;

  items.forEach(item => {
    const text = (item.querySelector('.help-q').textContent + ' ' + item.dataset.tags + ' ' + item.querySelector('.help-a').textContent).toLowerCase();
    const match = !q || text.includes(q);
    item.classList.toggle('hidden', !match);
    if (match) totalVisible++;
  });

  // Hide section titles if no items visible below them
  sectionTitles.forEach(title => {
    let next = title.nextElementSibling;
    let hasVisible = false;
    while (next && !next.classList.contains('help-section-title')) {
      if (next.classList.contains('help-item') && !next.classList.contains('hidden')) {
        hasVisible = true; break;
      }
      next = next.nextElementSibling;
    }
    title.style.display = hasVisible ? '' : 'none';
  });

  // Auto-open single result
  const visible = document.querySelectorAll('.help-item:not(.hidden)');
  if (visible.length === 1) visible[0].classList.add('open');
  else if (q === '') document.querySelectorAll('.help-item.open').forEach(el => el.classList.remove('open'));

  document.getElementById('helpEmpty').style.display = totalVisible === 0 ? 'block' : 'none';
}

// Close help on Escape key
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeHistory();
    closeHelp();
    closeDeleteConfirm();
  }
});


// ── INIT ──────────────────────────────────────────────────────────────
// Pre-fill remembered email
const rememberedEmail = localStorage.getItem('docmind_remembered_email');
if (rememberedEmail) {
  document.getElementById('loginEmail').value = rememberedEmail;
  document.getElementById('rememberMe').checked = true;
}
applyTheme('claude');
checkUploadReady();

// ── BLOCK NATIVE BROWSER BEHAVIOURS ON MOBILE ────────────────────────
// Block right-click / long-press context menu everywhere except inputs & textareas
document.addEventListener('contextmenu', function(e) {
  const tag = e.target.tagName.toLowerCase();
  const editable = e.target.isContentEditable;
  if (tag !== 'input' && tag !== 'textarea' && !editable) {
    e.preventDefault();
  }
});

// Block Ctrl/Cmd+C, Ctrl/Cmd+A (select all) outside of inputs & textareas
document.addEventListener('keydown', function(e) {
  const tag = document.activeElement?.tagName.toLowerCase();
  const editable = document.activeElement?.isContentEditable;
  const inInput = tag === 'input' || tag === 'textarea' || editable;
  if (!inInput && (e.ctrlKey || e.metaKey) && ['c','a','x'].includes(e.key.toLowerCase())) {
    e.preventDefault();
  }
});

// Block pull-to-refresh on all surfaces including nested scrollable panels
let _touchStartY = 0;
document.addEventListener('touchstart', function(e) {
  _touchStartY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchmove', function(e) {
  const dy = e.touches[0].clientY - _touchStartY;
  if (dy <= 0) return; // scrolling up — always fine

  // Walk up from touch target to find nearest scrollable ancestor
  let el = e.target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    const ov = style.overflowY;
    const scrollable = (ov === 'auto' || ov === 'scroll') && el.scrollHeight > el.clientHeight;
    if (scrollable) {
      // Only allow if the container still has content above (scrollTop > 0)
      if (el.scrollTop > 0) return;
      // At top and pulling down — block refresh
      e.preventDefault();
      return;
    }
    el = el.parentElement;
  }
  // No scrollable ancestor — block
  e.preventDefault();
}, { passive: false });
