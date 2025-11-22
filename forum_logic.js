// public/js/forum_logic.js - Forum client-side logic

const firebaseConfig = { /* Same as above */ };
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();
let socket = io();

function initForum() {
  loadBoards();
  setupPostForm();
  db.collection('posts').onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
      if (change.type === 'added') renderPost(change.doc.data(), change.doc.id);
    });
  });
}

function loadBoards() {
  const boards = ['Announcements', 'Study Help', 'Campus Life', 'School History'];
  const boardList = document.getElementById('board-list');
  boards.forEach(board => {
    const li = document.createElement('li');
    li.textContent = board;
    li.onclick = () => loadPosts(board);
    boardList.appendChild(li);
  });
}

async function loadPosts(board) {
  const postsContainer = document.getElementById('posts-container');
  postsContainer.innerHTML = '';
  const snapshot = await db.collection('posts').where('board', '==', board).get();
  snapshot.forEach(doc => renderPost(doc.data(), doc.id));
}

function renderPost(post, id) {
  const postsContainer = document.getElementById('posts-container');
  const postCard = document.createElement('div');
  postCard.className = 'post-card';
  postCard.innerHTML = `
    <h5>${post.title}</h5>
    <p>${post.content}</p>
    <small>By ${post.userId} - Likes: ${post.likes}</small>
    <button onclick="likePost('${id}')">Like</button>
    <button class="report-btn" onclick="report('post', '${id}', prompt('Reason'), prompt('Severity: mild/severe'))">Report</button>
  `;
  postsContainer.appendChild(postCard);
}

function setupPostForm() {
  document.getElementById('new-post-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('post-title').value;
    const content = document.getElementById('post-content').value;
    const board = 'Announcements'; // Default or select
    const user = auth.currentUser;
    await fetch('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, content, board, userId: user.email })
    });
  });
}

function likePost(postId) {
  socket.emit('like-post', postId);
}

auth.onAuthStateChanged(user => {
  if (user) initForum();
});