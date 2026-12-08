// ── HISTORY DRAWER ───────────────────────────────────────────────────
async function showHistory(){
  document.getElementById('userDropdownMenu').classList.remove('open');
  const overlay = document.getElementById('historyOverlay');
  overlay.classList.add('open');
  _pushPanelState('history');
  // Load and render
  const body = document.getElementById('historyBody');
  body.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--muted);"><i class="bi bi-hourglass-split" style="font-size:1.5rem;"></i><p style="margin-top:0.5rem;font-size:0.85rem;">Loading history…</p></div>';
  if(!window._fbCurrentUser || !window._fbLoadHistory){
    body.innerHTML = '<div class="history-empty"><i class="bi bi-lock"></i><p>Please log in to view history.</p></div>';
    return;
  }
  const allSessions = await window._fbLoadHistory(window._fbCurrentUser.uid);
  // Filter: only show sessions for the currently active provider
  const sessions = allSessions.filter(s => (s.provider || 'claude') === activeProvider);
  renderHistoryDrawer(sessions, activeProvider);
}

function renderHistoryDrawer(sessions, provider){
  const body = document.getElementById('historyBody');
  if(!sessions.length){
    const _pNames={claude:'Claude',gpt:'ChatGPT',custom:'Custom AI'};
    const _pName=_pNames[provider]||'AI';
    body.innerHTML=`<div class="history-empty"><i class="bi bi-chat-dots"></i><p>No ${_pName} history yet.<br>Start a ${_pName} conversation and it will appear here.</p></div>`;
    return;
  }
  const _pNames={claude:'Claude',gpt:'ChatGPT',custom:'Custom AI'};
  const _pName=_pNames[provider]||'AI';
  let html = '';
  sessions.forEach(session => {
    const messages = session.messages || [];
    if(!messages.length) return;
    const timeStr = session.startedAt?.toDate
      ? session.startedAt.toDate().toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
      : '';
    const msgCount = messages.length;
    html += `<div class="history-doc-group">
      <div style="display:flex;align-items:center;gap:0.6rem;padding:0.85rem 0.75rem 0.6rem;">
        <i class="bi bi-file-earmark-text" style="color:var(--t-color);font-size:1.1rem;flex-shrink:0;"></i>
        <div style="flex:1;min-width:0;">
          <div style="font-size:0.88rem;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(session.docName)}</div>
          <div style="font-size:0.72rem;color:var(--muted);margin-top:2px;">${timeStr}${timeStr && msgCount ? ' · ' : ''}${msgCount} message${msgCount!==1?'s':''}</div>
        </div>
      </div>
      <div style="padding:0 0.75rem 0.85rem;">
        <button class="history-load-btn" onclick="loadSessionFromHistory('${session.id}')">
          <i class="bi bi-arrow-counterclockwise"></i> Reload this session
        </button>
      </div>
    </div>`;
  });
  if(!html){
    body.innerHTML = '<div class="history-empty"><i class="bi bi-chat-dots"></i><p>No history yet.</p></div>';
    return;
  }
  body.innerHTML = html;
}

async function loadSessionFromHistory(sessionId){
  closeHistory();
  if(!window._fbCurrentUser || !window._fbLoadHistory) return;
  const sessions = await window._fbLoadHistory(window._fbCurrentUser.uid);
  const session = sessions.find(s => s.id === sessionId);
  if(!session || !session.messages.length){ showToast('Session not found.','error'); return; }
  // Clear current document state first so provider switching is never blocked
  documentContent = '';
  documentText = '';
  sessionOnlyMode = true;
  if(session.provider && session.provider !== activeProvider){
    switchProvider(session.provider);
  }
  // Clear current chat view and reload this session
  document.getElementById('chatMessages').innerHTML='';
  document.getElementById('emptyState').style.display='none';
  document.getElementById('chatMessages').style.display='flex';
  documentName = session.docName;
  currentSessionId = session.id; // re-attach so new messages go into this session
  // Restore document text from Firestore chunks
  if(session.hasDoc && window._fbLoadDocChunks && window._fbCurrentUser){
    document.getElementById('questionInput').placeholder = 'Restoring document…';
    const text = await window._fbLoadDocChunks(window._fbCurrentUser.uid, session.id);
    if(text){
      documentText = text;
      documentContent = text;
      sessionOnlyMode = false; // full doc restored — AI can answer questions
      setDocCard(session.docName, 'Restored from history', 100, `✓ Ready · ${text.length.toLocaleString()} chars`);
    } else {
      document.getElementById('docCardSticky').style.display='none';
    }
  } else {
    document.getElementById('docCardSticky').style.display='none';
  }
  unlockAllSettings();
  appendMessage._restoring = true;
  session.messages.forEach(m => { if(m.role && m.text) appendMessage(m.role, m.text); });
  appendMessage._restoring = false;
  enableChat(); // allow asking follow-up questions
  document.getElementById('questionInput').placeholder='Continue the conversation…';
  document.getElementById('newChatBtn').style.display='flex';
  const hasDoc = !!(session.hasDoc) && !!documentContent;
  showToast(hasDoc
    ? 'Session restored with document — ready to continue.'
    : 'Session restored (no document saved — you can still chat).',
    'success');
}

function closeHistory(){
  document.getElementById('historyOverlay').classList.remove('open');
}

function handleHistoryOverlayClick(e){
  if(e.target === document.getElementById('historyOverlay')) closeHistory();
}

async function doClearHistoryFromDrawer(){
  if(!window._fbCurrentUser || !window._fbClearHistory) return;
  const btn = document.querySelector('.history-clear-btn');
  // Show spinner on button instantly
  if(btn){ btn.disabled=true; btn.innerHTML='<span class="spinner-border spinner-border-sm me-2" style="width:14px;height:14px;border-width:2px;"></span>Clearing…'; }
  // Instant full UI & session reset
  deleteDocument(true);
  closeHistory();
  showToast('Chat history cleared.','success');
  // Delete from Firestore in the background
  window._fbClearHistory(window._fbCurrentUser.uid).finally(()=>{
    if(btn){ btn.disabled=false; btn.innerHTML='<i class="bi bi-trash3"></i> Clear All History'; }
  });
}

