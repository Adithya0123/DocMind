// ── UPLOAD GATE ───────────────────────────────────────────────────────
function checkUploadReady() {
  const ready = !!getRawKey(activeProvider) && !!getModel();
  const z=document.getElementById('uploadZone'), fi=document.getElementById('fileInput');
  if (ready) { z.classList.remove('locked'); fi.disabled=false; }
  else       { z.classList.add('locked');    fi.disabled=true; }
}

// ── LOCK / UNLOCK ─────────────────────────────────────────────────────
const LOCKABLE = ['claudeApiKey','gptApiKey','customApiKey','customApiUrl',
  'claudeModelSelect','gptModelSelect','customModelSelect',
  'claudeRefreshBtn','gptRefreshBtn','customRefreshBtn','mobileRefreshBtn',
  'formatTextarea','toneSelect','lengthSlider'];

function _setProviderButtonsLocked(locked) {
  const activeMap = {claude:'Claude', gpt:'GPT', custom:'Custom'};
  const suffix = activeMap[activeProvider];
  ['btn','mBtn'].forEach(prefix => {
    ['Claude','GPT','Custom'].forEach(name => {
      const el = document.getElementById(prefix + name);
      if (!el) return;
      el.style.pointerEvents = locked ? 'none' : '';
      el.style.opacity = locked ? (name === suffix ? '1' : '0.35') : '';
    });
  });
}

function lockAllSettings() {
  LOCKABLE.forEach(id=>{const e=document.getElementById(id);if(e)e.disabled=true;});
  document.getElementById('uploadZone').classList.add('locked');
  document.getElementById('fileInput').disabled=true;
  _setProviderButtonsLocked(true);
  syncMobileModelMirror();
  document.getElementById('settingsLockedHint').classList.add('visible');
  const hintId={claude:'claudeModelHint',gpt:'gptModelHint',custom:'customModelHint'}[activeProvider];
  const h=document.getElementById(hintId);
  h.textContent='🔒 Locked — remove document to change.';
  h.style.color=THEMES[activeProvider].color;
}
function unlockAllSettings() {
  LOCKABLE.forEach(id=>{
    const e=document.getElementById(id);
    if (!e) return;
    // Keep model selects disabled if no models have been loaded yet
    if (['claudeModelSelect','gptModelSelect','customModelSelect'].includes(id)) {
      e.disabled = !e.options.length || !e.options[0].value;
    } else {
      e.disabled = false;
    }
  });
  _setProviderButtonsLocked(false);
  syncMobileModelMirror();
  document.getElementById('settingsLockedHint').classList.remove('visible');
  ['claude','gpt','custom'].forEach(updateModelHint);
  checkUploadReady();
}

// ── PROVIDER SWITCH ───────────────────────────────────────────────────
function switchProvider(p) {
  if (documentContent && !sessionOnlyMode){showToast('Remove document first to switch provider.','error');return;}
  activeProvider=p;
  applyTheme(p);
  document.getElementById('claudeApiSection').style.display = p==='claude'?'block':'none';
  document.getElementById('gptApiSection').style.display    = p==='gpt'   ?'block':'none';
  document.getElementById('customApiSection').style.display = p==='custom'?'block':'none';
  // Update ALL provider-btn elements (desktop header + mobile quick bar share same class)
  document.querySelectorAll('.provider-btn').forEach(b=>b.classList.remove('active'));
  // Activate the correct button in each group
  const desktopMap = {claude:'btnClaude', gpt:'btnGPT', custom:'btnCustom'};
  const mobileMap  = {claude:'mBtnClaude', gpt:'mBtnGPT', custom:'mBtnCustom'};
  document.getElementById(desktopMap[p])?.classList.add('active');
  document.getElementById(mobileMap[p])?.classList.add('active');
  syncMobileModelMirror();
  checkUploadReady();
}

// ── MOBILE MODEL MIRROR ───────────────────────────────────────────────
// Keeps the mobile quick-bar model selector in sync with the active desktop selector
function syncMobileModelMirror() {
  const srcId = {claude:'claudeModelSelect', gpt:'gptModelSelect', custom:'customModelSelect'}[activeProvider];
  const src = document.getElementById(srcId);
  const mirror = document.getElementById('mobileModelMirror');
  if (!mirror || !src) return;
  mirror.innerHTML = src.innerHTML;
  mirror.value = src.value;
  mirror.disabled = src.disabled;
}
function syncMobileModel(val) {
  const srcId = {claude:'claudeModelSelect', gpt:'gptModelSelect', custom:'customModelSelect'}[activeProvider];
  const src = document.getElementById(srcId);
  if (src) { src.value = val; updateModelHint(activeProvider); checkUploadReady(); }
}
function mobileRefreshModels() {
  ({claude: fetchClaudeModels, gpt: fetchGptModels, custom: fetchCustomModels}[activeProvider])();
}

// ── MODEL HINTS ───────────────────────────────────────────────────────
function updateModelHint(p) {
  const hints = {
    claude: id => id.includes('opus')?'Most intelligent — best for complex docs.':id.includes('sonnet')?'Balanced speed & intelligence.':id.includes('haiku')?'Fastest & affordable.':'Model selected.',
    gpt:    id => id==='gpt-4o'?'Most capable GPT model.':id.includes('4o-mini')?'Fast & affordable.':id.includes('4-turbo')?'Powerful with large context.':id.includes('3.5')?'Fastest & cheapest.':'Model selected.',
    custom: id => id?`Selected: ${id}`:'Enter URL & key to load models.',
  };
  const selId={claude:'claudeModelSelect',gpt:'gptModelSelect',custom:'customModelSelect'}[p];
  const hintId={claude:'claudeModelHint',gpt:'gptModelHint',custom:'customModelHint'}[p];
  const v=document.getElementById(selId)?.value||'';
  const el=document.getElementById(hintId); if(!el)return;
  el.textContent=hints[p](v); el.style.color='';
}

// ── FETCH HELPERS ─────────────────────────────────────────────────────
function populateSelect(sel, models, prefs) {
  const prev=sel.value; sel.innerHTML='';
  models.forEach(m=>{const o=document.createElement('option');o.value=m.id;o.textContent=m.label;sel.appendChild(o);});
  const match=models.find(m=>m.id===prev)||prefs.map(p=>models.find(m=>m.id.includes(p))).find(Boolean)||models[0];
  if(match)sel.value=match.id;
}
function formatModelName(id){return id.replace(/^claude-/,'Claude ').replace(/-(\d{8})$/,(_,d)=>` (${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)})`).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());}

// ── WATCHERS ──────────────────────────────────────────────────────────
let debClau, debGpt, debCust;
document.getElementById('claudeApiKey').addEventListener('input',function(){
  clearTimeout(debClau);
  if(!this.value.trim()){resetSel('claudeModelSelect','claudeModelHint','— Enter API key to load models —');checkUploadReady();return;}
  if(this.value.trim().startsWith('sk-ant-'))debClau=setTimeout(fetchClaudeModels,600);
  checkUploadReady();
});
document.getElementById('claudeModelSelect').addEventListener('change',()=>{updateModelHint('claude');checkUploadReady();syncMobileModelMirror();});

document.getElementById('gptApiKey').addEventListener('input',function(){
  clearTimeout(debGpt);
  if(!this.value.trim()){resetSel('gptModelSelect','gptModelHint','— Enter API key to load models —');checkUploadReady();return;}
  if(this.value.trim().startsWith('sk-'))debGpt=setTimeout(fetchGptModels,600);
  checkUploadReady();
});
document.getElementById('gptModelSelect').addEventListener('change',()=>{updateModelHint('gpt');checkUploadReady();syncMobileModelMirror();});

function triggerCustom(){
  clearTimeout(debCust);
  const url=getRawCustomUrl(), key=getRawKey('custom');
  if(!url||!key){resetSel('customModelSelect','customModelHint','— Enter URL & key to load models —');checkUploadReady();return;}
  debCust=setTimeout(fetchCustomModels,800);
}
document.getElementById('customApiUrl').addEventListener('input',triggerCustom);
document.getElementById('customApiKey').addEventListener('input',triggerCustom);
document.getElementById('customModelSelect').addEventListener('change',()=>{updateModelHint('custom');checkUploadReady();syncMobileModelMirror();});

function resetSel(selId,hintId,ph){
  const s=document.getElementById(selId); s.innerHTML=`<option value="">${ph}</option>`; s.disabled=true;
  const h=document.getElementById(hintId); h.textContent=ph.replace(/^— /,'').replace(/ —$/,''); h.style.color='';
  syncMobileModelMirror();
}


// ── SYSTEM PROMPT ─────────────────────────────────────────────────────
function buildSystemPrompt(){
  if(sessionOnlyMode && !documentContent){
    const fmt=document.getElementById('formatTextarea').value.trim()||'Clear, helpful answer.';
    const tone=document.getElementById('toneSelect').value;
    const len=['short (under 100 words)','medium (150–300 words)','long (comprehensive)'][parseInt(document.getElementById('lengthSlider').value)-1];
    const tones={professional:'Professional, formal.',casual:'Warm, friendly.',technical:'Precise technical.',simple:'Simple, no jargon.',academic:'Academic, structured.'};
    return `You are DocMind, a helpful AI assistant. Answer the user's questions helpfully.\nFormat: ${fmt}\nTone: ${tones[tone]||'Clear.'}\nLength: ${len}`;
  }
  const fmt=document.getElementById('formatTextarea').value.trim()||'Clear, well-structured answer.';
  const tone=document.getElementById('toneSelect').value;
  const len=['short (under 100 words)','medium (150–300 words)','long (comprehensive)'][parseInt(document.getElementById('lengthSlider').value)-1];
  const tones={professional:'Professional, formal.',casual:'Warm, friendly, conversational.',technical:'Precise technical.',simple:'Simple, no jargon.',academic:'Academic, structured.'};
  return `You are DocMind, a friendly and expert AI document assistant. Your primary job is to answer questions about the loaded document — base answers on the document and cite relevant parts. However, also handle casual conversation naturally (greetings, thanks, small talk) — respond warmly and briefly to those. If a document question cannot be answered from the document, say so clearly.\nFormat: ${fmt}\nTone: ${tones[tone]||'Clear.'}\nLength: ${len}`;
}


// -- MODEL FETCHERS (direct browser -> provider API) -----------------
async function fetchClaudeModels(){
  const key=getRawKey('claude');if(!key)return;
  const btn=document.getElementById('claudeRefreshBtn'),
        sel=document.getElementById('claudeModelSelect'),
        hint=document.getElementById('claudeModelHint');
  btn.classList.add('spinning');sel.disabled=true;hint.textContent='Fetching models...';
  try{
    const res=await fetch('https://api.anthropic.com/v1/models',{headers:{
      'x-api-key':key,'anthropic-version':'2023-06-01',
      'anthropic-dangerous-direct-browser-access':'true'}});
    if(!res.ok) throw new Error('Error '+res.status);
    const data=await res.json();
    const models=(data.models||data.data||[]).filter(m=>m.id.startsWith('claude'))
                 .sort((a,b)=>new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime());
    if(!models.length) throw new Error('No models found');
    populateSelect(sel,models.map(m=>({id:m.id,label:formatModelName(m.id)})),['sonnet','opus','haiku']);
    sel.disabled=false;updateModelHint('claude');checkUploadReady();syncMobileModelMirror();
    showToast(models.length+' Claude models loaded!','success');
  }catch(e){hint.textContent='Failed: '+e.message;sel.disabled=!sel.options.length||!sel.options[0].value;syncMobileModelMirror();showToast('Could not fetch Claude models.','error');}
  btn.classList.remove('spinning');
}

async function fetchGptModels(){
  const key=getRawKey('gpt');if(!key)return;
  const btn=document.getElementById('gptRefreshBtn'),
        sel=document.getElementById('gptModelSelect'),
        hint=document.getElementById('gptModelHint');
  btn.classList.add('spinning');sel.disabled=true;hint.textContent='Fetching models...';
  try{
    const res=await fetch('https://api.openai.com/v1/models',{headers:{'Authorization':'Bearer '+key}});
    if(!res.ok) throw new Error('Error '+res.status);
    const data=await res.json();
    const models=(data.data||[])
      .filter(m=>m.id.startsWith('gpt')&&!m.id.includes('instruct')&&!m.id.includes('realtime')&&!m.id.includes('audio'))
      .sort((a,b)=>b.id.localeCompare(a.id));
    if(!models.length) throw new Error('No models found');
    populateSelect(sel,models.map(m=>({id:m.id,label:m.id})),['gpt-4o-mini','gpt-4o','gpt-4-turbo']);
    sel.disabled=false;updateModelHint('gpt');checkUploadReady();syncMobileModelMirror();
    showToast(models.length+' GPT models loaded!','success');
  }catch(e){hint.textContent='Failed: '+e.message;sel.disabled=!sel.options.length||!sel.options[0].value;syncMobileModelMirror();showToast('Could not fetch GPT models.','error');}
  btn.classList.remove('spinning');
}

async function fetchCustomModels(){
  const key=getRawKey('custom'),url=getRawCustomUrl();
  if(!url||!key){showToast('Enter both API URL and key.','error');return;}
  const btn=document.getElementById('customRefreshBtn'),
        sel=document.getElementById('customModelSelect'),
        hint=document.getElementById('customModelHint');
  btn.classList.add('spinning');sel.disabled=true;hint.textContent='Fetching models...';
  try{
    const res=await fetch(url+'/models',{headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json'}});
    if(!res.ok) throw new Error('Error '+res.status+' - check URL & key');
    const data=await res.json();
    const raw=data.data||data.models||data.model_list||[];
    if(!raw.length) throw new Error('No models returned');
    const models=raw.map(m=>({id:m.id||m.name||String(m),label:m.id||m.name||String(m)}))
                    .filter(m=>!!m.id).sort((a,b)=>a.id.localeCompare(b.id));
    populateSelect(sel,models,[]);
    sel.disabled=false;updateModelHint('custom');checkUploadReady();syncMobileModelMirror();
    showToast(models.length+' models loaded!','success');
  }catch(e){hint.textContent='Failed: '+e.message;sel.disabled=!sel.options.length||!sel.options[0].value;syncMobileModelMirror();showToast('Custom API error: '+e.message,'error');}
  btn.classList.remove('spinning');
}


async function sendClaude(question){
  const key=getRawKey('claude'),model=getModel(); let uc=[];
  if(documentContent.startsWith('[PDF_BASE64:')){
    uc.push({type:'document',source:{type:'base64',media_type:'application/pdf',
      data:documentContent.replace('[PDF_BASE64:','').replace(/\]$/,'')}});
    uc.push({type:'text',text:question});
  } else if(documentContent){
    const claudeCtx = extractRelevantChunk(documentContent, question, 60000);
    uc.push({type:'text',text:'Document:\n\n'+claudeCtx+'\n\n---\n\nQuestion: '+question});
  } else {
    uc.push({type:'text',text:question});
  }
  const res=await fetch('https://api.anthropic.com/v1/messages',{
    method:'POST',
    headers:{'Content-Type':'application/json','x-api-key':key,
             'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model,max_tokens:4000,system:buildSystemPrompt(),messages:[{role:'user',content:uc}]})});
  if(!res.ok){
    let msg='API error '+res.status;
    try{const e=await res.json();msg=e.error?.message||msg;}catch(_){}
    throw new Error(msg);
  }
  return(await res.json()).content[0]?.text||'No response.';
}

async function sendOpenAICompat(question){
  const key=getRawKey(activeProvider),model=getModel();
  const baseUrl=activeProvider==='custom'?getRawCustomUrl():'https://api.openai.com/v1';
  const rawDocText = documentText || documentContent;
  const docText = extractRelevantChunk(rawDocText, question, 60000);
  const userContent = docText
    ? 'Document:\n\n'+docText+'\n\n---\n\nQuestion: '+question
    : question;
  const res=await fetch(baseUrl+'/chat/completions',{
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
    body:JSON.stringify({model,max_tokens:4000,messages:[
      {role:'system',content:buildSystemPrompt()},
      {role:'user',content:userContent}]})});
  if(!res.ok){
    let msg='API error '+res.status;
    try{const e=await res.json();msg=e.error?.message||msg;}catch(_){}
    throw new Error(msg);
  }
  return(await res.json()).choices[0]?.message?.content||'No response.';
}

