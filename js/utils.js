// ── THEME DEFINITIONS ────────────────────────────────────────────────
const THEMES = {
  claude: {
    color:   '#D97757',
    light:   '#fce9df',
    btnBg:   '#D97757',
    btnSh:   'rgba(217,119,87,0.35)',
    ray1:    'rgba(217,119,87,0.08)',
    ray2:    'rgba(217,119,87,0.04)',
  },
  gpt: {
    color:   '#10a37f',
    light:   '#d0f5ea',
    btnBg:   '#10a37f',
    btnSh:   'rgba(16,163,127,0.3)',
    ray1:    'rgba(16,163,127,0.08)',
    ray2:    'rgba(16,163,127,0.04)',
  },
  custom: {
    color:   '#111111',
    light:   '#e8e8e8',
    btnBg:   '#111111',
    btnSh:   'rgba(0,0,0,0.25)',
    ray1:    'rgba(0,0,0,0.04)',
    ray2:    'rgba(0,0,0,0.02)',
  },
};

function applyTheme(p) {
  const t = THEMES[p];
  const r = document.documentElement.style;
  r.setProperty('--t-color',   t.color);
  r.setProperty('--t-light',   t.light);
  r.setProperty('--t-btn-bg',  t.btnBg);
  r.setProperty('--t-btn-sh',  t.btnSh);
  r.setProperty('--t-bg-ray1', t.ray1);
  r.setProperty('--t-bg-ray2', t.ray2);
}

// ── STATE ─────────────────────────────────────────────────────────────
let documentContent = '';
let documentText    = ''; // extracted plain text (used for GPT/Custom)
let documentName    = '';
let isLoading       = false;
let activeProvider  = 'claude';
let currentSessionId = null; // Firestore session ID for the current chat
let sessionOnlyMode = false; // true when a history session is loaded without a document
let sessionId       = null; // server session token — keys never leave server after registration

// ── HELPERS ───────────────────────────────────────────────────────────
// Raw key from input — only used to REGISTER session, never sent to provider directly
function getRawKey(provider) {
  return {
    claude: () => document.getElementById('claudeApiKey').value.trim(),
    gpt:    () => document.getElementById('gptApiKey').value.trim(),
    custom: () => document.getElementById('customApiKey').value.trim(),
  }[provider]();
}
function getRawCustomUrl() { return document.getElementById('customApiUrl').value.trim().replace(/\/$/, ''); }
function getModel() {
  return document.getElementById({claude:'claudeModelSelect',gpt:'gptModelSelect',custom:'customModelSelect'}[activeProvider]).value;
}

function showToast(msg, type='info') {
  const c=document.getElementById('toastContainer'), t=document.createElement('div');
  t.className=`toast-msg ${type}`;
  const icons={info:'bi-info-circle',error:'bi-exclamation-circle',success:'bi-check-circle'};
  t.innerHTML=DOMPurify.sanitize(`<i class="bi ${icons[type]||'bi-info-circle'}"></i> ${msg}`);
  c.appendChild(t); setTimeout(()=>t.remove(),3500);
}
function formatBytes(b){if(b<1024)return b+' B';if(b<1048576)return(b/1024).toFixed(1)+' KB';return(b/1048576).toFixed(1)+' MB';}
function now(){return new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}


function readAsText(file){return new Promise((r,j)=>{const f=new FileReader();f.onload=e=>r(e.target.result);f.onerror=j;f.readAsText(file);});}
function readAsBase64(file){return new Promise((r,j)=>{const f=new FileReader();f.onload=e=>r(e.target.result.split(',')[1]);f.onerror=j;f.readAsDataURL(file);});}

async function extractPdfText(file){
  try{
    const arrayBuffer=await file.arrayBuffer();
    const loadingTask=pdfjsLib.getDocument({data:new Uint8Array(arrayBuffer)});
    const pdf=await loadingTask.promise;
    let fullText='';
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i);
      const textContent=await page.getTextContent({normalizeWhitespace:true});
      let pageText='';
      let lastY=null;
      for(const item of textContent.items){
        if(!item.str) continue;
        // Add newline when Y position changes significantly (new line in PDF)
        if(lastY!==null && Math.abs(item.transform[5]-lastY)>5){
          pageText+='\n';
        }
        pageText+=item.str;
        // Add space if item doesn't end with space and next won't start with space
        if(!item.str.endsWith(' ') && item.hasEOL===false) pageText+=' ';
        lastY=item.transform[5];
      }
      fullText+=pageText.trim()+'\n\n';
    }
    const result=fullText.trim();
    console.log('[PDF.js] Extracted',result.length,'chars from',pdf.numPages,'pages');
    return result||'[No text content found in PDF]';
  }catch(e){
    console.warn('[PDF.js] Extraction failed:',e);
    // Fallback: send a note so AI knows it's a PDF
    return '[PDF text extraction failed. This may be a scanned/image PDF.]';
  }
}


function escapeHTML(t){return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

function renderMarkdown(text){
  const codeBlocks = [];
  let out = escapeHTML(text).replace(/```([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code>${code.replace(/^\n/, '')}</code></pre>`);
    return `\u0000CODEBLOCK_${idx}\u0000`;
  });
  out = out
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>')
    .replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>')
    .replace(/^\| (.+)$/gm,(_,r)=>{if(r.includes('---'))return'';const c=r.split('|').map(x=>x.trim()).filter(Boolean);return'<tr>'+c.map(x=>`<td>${x}</td>`).join('')+'</tr>';})
    .replace(/(<tr>.*<\/tr>\n?)+/g,m=>`<table>${m}</table>`)
    .replace(/^- (.+)$/gm,'<li data-list="ul">$1</li>')
    .replace(/^\d+\. (.+)$/gm,'<li data-list="ol">$1</li>')
    .replace(/(<li data-list="ul">.*<\/li>\n?)+/g,m=>`<ul>${m.replace(/\n/g,'').replace(/ data-list="ul"/g,'')}</ul>`)
    .replace(/(<li data-list="ol">.*<\/li>\n?)+/g,m=>`<ol>${m.replace(/\n/g,'').replace(/ data-list="ol"/g,'')}</ol>`)
    .replace(/\n\n/g,'<br><br>').replace(/\n/g,'<br>')
    .replace(/<br>(<\/?(?:ul|ol|li|table|h[1-3]))/g,'$1')
    .replace(/(<\/(?:ul|ol|li|table|h[1-3])>)<br>/g,'$1');
  return out.replace(/\u0000CODEBLOCK_(\d+)\u0000/g, (_, idx) => codeBlocks[Number(idx)]);
}


// ── SMART DOCUMENT CHUNKING ──────────────────────────────────────────
// For long documents: find the most relevant ~12k char window for the question.
// Splits doc into overlapping chunks, scores each by keyword match, returns best.
function extractRelevantChunk(text, question, maxChars) {
  maxChars = maxChars || 12000;
  if(!text || text.length <= maxChars) return text; // short enough — use all

  const qLower = question.toLowerCase();
  const wantsStart = /\b(introduc\w*|overview|summary|abstract|begin\w*|start\w*|first|chapter 1)\b/i.test(qLower);
  const wantsEnd   = /\b(conclusion|final\w*|last|end\w*|appendix|reference\w*)\b/i.test(qLower);
  if(wantsStart) return text.substring(0, maxChars);
  if(wantsEnd)   return text.substring(Math.max(0, text.length - maxChars));

  // Extract keywords from the question (words > 3 chars, ignore common words)
  const stopWords = new Set(['what','when','where','which','who','whom','whose',
    'how','why','does','did','the','and','for','are','but','not','you','all',
    'this','that','with','from','have','more','also','been','has','was','were',
    'can','will','would','could','should','may','might','shall','than','then',
    'they','them','their','there','about','into','over','after','just','like']);
  const keywords = question.toLowerCase()
    .replace(/[^a-z0-9\s]/g,' ')
    .split(/\s+/)
    .filter(w => w.length > 3 && !stopWords.has(w));

  if(!keywords.length) return text.substring(0, maxChars); // no keywords — use start

  // Split into overlapping chunks
  const chunkSize = maxChars;
  const overlap   = Math.floor(chunkSize * 0.2); // 20% overlap
  const step      = chunkSize - overlap;
  const chunks    = [];
  for(let i = 0; i < text.length; i += step){
    chunks.push({ start: i, text: text.substring(i, i + chunkSize) });
    if(i + chunkSize >= text.length) break;
  }

  // Score each chunk by keyword frequency
  let bestScore = -1, bestChunk = chunks[0];
  chunks.forEach(chunk => {
    const lower = chunk.text.toLowerCase();
    const score = keywords.reduce((s, kw) => {
      // Count occurrences
      let count = 0, pos = 0;
      while((pos = lower.indexOf(kw, pos)) !== -1){ count++; pos++; }
      return s + count;
    }, 0);
    if(score > bestScore){ bestScore = score; bestChunk = chunk; }
  });

  const totalChunks = chunks.length;
  const usedChunk   = chunks.indexOf(bestChunk) + 1;
  if(totalChunks > 1){
    console.log(`[DocMind] Long doc (${text.length.toLocaleString()} chars) — using chunk ${usedChunk}/${totalChunks} (score: ${bestScore})`);
  }
  return bestChunk.text;
}

