import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword,
         createUserWithEmailAndPassword, signOut, updateProfile, deleteUser,
         signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, addDoc, getDocs, query,
         orderBy, deleteDoc, doc, setDoc, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey:"AIzaSyDrEvSlZiRj0Zahx-bOQZbkUTzkMO06Nrc",
  authDomain:"aro-docmind.firebaseapp.com",projectId:"aro-docmind",
  storageBucket:"aro-docmind.firebasestorage.app",
  messagingSenderId:"32990423337",appId:"1:32990423337:web:ac09253d1b610ce1ccaf38"
};
const app=initializeApp(firebaseConfig), auth=getAuth(app);
window._fbSignIn        = (e,p) => signInWithEmailAndPassword(auth,e,p);
window._fbSignUp        = (e,p) => createUserWithEmailAndPassword(auth,e,p);
window._fbUpdateProfile = (u,d) => updateProfile(u,d);
window._fbSignOut       = ()    => signOut(auth);
window._fbDeleteUser    = (u)   => deleteUser(u);
window._fbGoogleSignIn  = ()    => signInWithPopup(auth, new GoogleAuthProvider());
window._fbResetPassword = (e)   => sendPasswordResetEmail(auth, e);

// Firestore-only helpers (no Storage needed — free Spark plan)
// Structure: users/{uid}/sessions/{sessionId}          — metadata
//            users/{uid}/sessions/{sessionId}/messages — chat messages
//            users/{uid}/sessions/{sessionId}/chunks   — document text chunks
// Each chunk stores up to 700KB of text (Firestore 1MB doc limit safe).
const db = getFirestore(app);
const CHUNK_SIZE = 700000; // 700k chars per chunk — safely under 1MB

// Save document text as chunks under the session
window._fbSaveDocChunks = async (uid, sessionId, text) => {
  if(!text || !sessionId) return;
  try {
    const chunks = [];
    for(let i = 0; i < text.length; i += CHUNK_SIZE){
      chunks.push(text.substring(i, i + CHUNK_SIZE));
    }
    // Store each chunk as a numbered doc
    await Promise.all(chunks.map((chunk, idx) =>
      setDoc(doc(db, 'users', uid, 'sessions', sessionId, 'chunks', String(idx).padStart(4,'0')), {
        idx, text: chunk
      })
    ));
  } catch(e) { console.warn('saveDocChunks error:', e.code, e.message); }
};

// Load document text by reassembling chunks in order
window._fbLoadDocChunks = async (uid, sessionId) => {
  if(!sessionId) return '';
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'sessions', sessionId, 'chunks'), orderBy('idx', 'asc'))
    );
    if(snap.empty) return '';
    return snap.docs.map(d => d.data().text).join('');
  } catch(e) { console.warn('loadDocChunks error:', e.code, e.message); return ''; }
};

// Delete all chunks for a session
const _deleteChunks = async (uid, sessionId) => {
  const snap = await getDocs(collection(db, 'users', uid, 'sessions', sessionId, 'chunks'));
  await Promise.all(snap.docs.map(d => deleteDoc(doc(db, 'users', uid, 'sessions', sessionId, 'chunks', d.id))));
};

// Create a new session and save document text as chunks
window._fbCreateSession = async (uid, docName, provider, docText) => {
  try {
    const sessionRef = await addDoc(collection(db, 'users', uid, 'sessions'), {
      docName: docName || 'Chat',
      provider: provider || 'claude',
      hasDoc: !!(docText),
      chunkCount: docText ? Math.ceil(docText.length / CHUNK_SIZE) : 0,
      startedAt: serverTimestamp()
    });
    const sessionId = sessionRef.id;
    // Save document text as chunks (runs in background — no await block)
    if(docText) window._fbSaveDocChunks(uid, sessionId, docText);
    return sessionId;
  } catch(e) { console.warn('createSession error:', e.code, e.message); return null; }
};

// Save a single message to the current session
window._fbSaveMsg = async (uid, sessionId, role, text) => {
  if(!sessionId) return;
  try {
    await addDoc(collection(db, 'users', uid, 'sessions', sessionId, 'messages'), {
      role, text, ts: serverTimestamp()
    });
  } catch(e) { console.warn('saveMsg error:', e.code, e.message); }
};

// Load all sessions with their messages (for history drawer)
window._fbLoadHistory = async (uid) => {
  try {
    const sessSnap = await getDocs(
      query(collection(db, 'users', uid, 'sessions'), orderBy('startedAt', 'desc'))
    );
    const sessions = [];
    for(const sessDoc of sessSnap.docs){
      const msgSnap = await getDocs(
        query(collection(db, 'users', uid, 'sessions', sessDoc.id, 'messages'), orderBy('ts', 'asc'))
      );
      sessions.push({
        id: sessDoc.id,
        docName: sessDoc.data().docName || 'Chat',
        provider: sessDoc.data().provider || 'claude',
        hasDoc: sessDoc.data().hasDoc || false,
        startedAt: sessDoc.data().startedAt,
        messages: msgSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      });
    }
    return sessions;
  } catch(e) { console.warn('loadHistory error:', e.code, e.message); return []; }
};

// Load messages for the most recent session
window._fbLoadLastSession = async (uid) => {
  try {
    const sessSnap = await getDocs(
      query(collection(db, 'users', uid, 'sessions'), orderBy('startedAt', 'desc'))
    );
    if(sessSnap.empty) return null;
    const latest = sessSnap.docs[0];
    const msgSnap = await getDocs(
      query(collection(db, 'users', uid, 'sessions', latest.id, 'messages'), orderBy('ts', 'asc'))
    );
    return {
      id: latest.id,
      docName: latest.data().docName || 'Chat',
      hasDoc: latest.data().hasDoc || false,
      messages: msgSnap.docs.map(d => ({ id: d.id, ...d.data() }))
    };
  } catch(e) { console.warn('loadLastSession error:', e.code, e.message); return null; }
};

// Delete all sessions for this user (full clear)
window._fbClearHistory = async (uid) => {
  try {
    const sessSnap = await getDocs(collection(db, 'users', uid, 'sessions'));
    for(const sessDoc of sessSnap.docs){
      await _deleteChunks(uid, sessDoc.id);
      const msgSnap = await getDocs(collection(db, 'users', uid, 'sessions', sessDoc.id, 'messages'));
      await Promise.all(msgSnap.docs.map(d => deleteDoc(doc(db, 'users', uid, 'sessions', sessDoc.id, 'messages', d.id))));
      await deleteDoc(doc(db, 'users', uid, 'sessions', sessDoc.id));
    }
  } catch(e) { console.warn('clearHistory error:', e.code, e.message); }
};

// Delete a single session + its chunks
window._fbDeleteSession = async (uid, sessionId) => {
  try {
    await _deleteChunks(uid, sessionId);
    const msgSnap = await getDocs(collection(db, 'users', uid, 'sessions', sessionId, 'messages'));
    await Promise.all(msgSnap.docs.map(d => deleteDoc(doc(db, 'users', uid, 'sessions', sessionId, 'messages', d.id))));
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch(e) { console.warn('deleteSession error:', e.code, e.message); }
};

onAuthStateChanged(auth, user => {
  window._fbCurrentUser = user || null;
  window._fbAuthReady = true;
  if (window._fbOnAuthChange) window._fbOnAuthChange(user);
});
