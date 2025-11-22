// public/js/chat_logic.js - Chat functionality with role/title display

const firebaseConfig = {
  apiKey: "AIzaSyB-6bmJJDWvOuL9t8-r8x3-rzQoo3iAR0w",
  authDomain: "wangzhan-75b55.firebaseapp.com",
  projectId: "wangzhan-75b55",
  storageBucket: "wangzhan-75b55.firebasestorage.app",
  messagingSenderId: "699750488004",
  appId: "1:699750488004:web:f698b27eb3656f52d1b691",
  measurementId: "G-GF3GCR7LC2"
};

const app = firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(); 
const db = firebase.firestore(); // For roles

let currentUsername = "加载中..."; 
let currentGroupId = 'GroupA'; 
let currentGroupName = '高一（1）班'; 
let socket; 

auth.onAuthStateChanged((user) => {
  if (user) {
    currentUsername = user.email;
    
    if (document.getElementById('chat-main-container')) {
         document.getElementById('user-display-name').textContent = currentUsername;
         document.getElementById('user-display-id').textContent = user.uid.substring(0, 8); 
         document.getElementById('current-group-name').textContent = currentGroupName;
         document.getElementById('current-chat-title').textContent = currentGroupName;
         
         initializeSocketConnection(currentGroupId);
         setupEventListeners();
    }

  } else {
    if (window.location.pathname.endsWith('chat_main.html')) {
         window.location.href = 'login_register.html';
    }
  }
});

// Logout
async function logout() {
  try {
    await auth.signOut();
  } catch (error) {
    console.error("Logout failed:", error);
    alert("Logout failed.");
  }
}

function initializeSocketConnection(groupId) {
  if (socket) {
    socket.disconnect();
  }
  
  socket = io(); 

  socket.on('connect', () => {
    console.log('Connected to server');
    socket.emit('joinGroup', groupId);
  });

  socket.on('groupMessage', async function(msg) {
    if (msg.groupId === currentGroupId) {
      const userDoc = await db.collection('users').where('email', '==', msg.user).get();
      const userData = userDoc.docs[0]?.data() || {};
      appendMessage(msg.user, msg.text, msg.timestamp, msg.user === currentUsername, userData.role, userData.customTitle);
      
      const lastMsgElement = document.getElementById(`last-msg-${currentGroupId}`);
      if (lastMsgElement) {
        lastMsgElement.textContent = `${msg.user}: ${msg.text.substring(0, 15)}${msg.text.length > 15 ? '...' : ''}`;
      }
    }
  });
}

function setupEventListeners() {
  document.getElementById('send-button').addEventListener('click', sendMessage);
  document.getElementById('input-message').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendMessage();
    }
  });

  document.getElementById('logout-button').addEventListener('click', logout);

  document.querySelectorAll('#group-list a').forEach(groupLink => {
    groupLink.addEventListener('click', function(e) {
      e.preventDefault();
      
      const newGroupId = this.dataset.groupId;
      const newGroupName = this.querySelector('h6').textContent;
      
      if (newGroupId && newGroupId !== currentGroupId) {
        document.querySelectorAll('#group-list a').forEach(link => link.classList.remove('active'));
        this.classList.add('active');

        const messagesDisplay = document.getElementById('messages-display');
        messagesDisplay.innerHTML = '<div class="text-center text-muted mt-5">正在连接新群组...</div>';
        
        currentGroupId = newGroupId;
        currentGroupName = newGroupName;
        document.getElementById('current-chat-title').textContent = newGroupName;
        
        initializeSocketConnection(newGroupId); 
      }
    });
  });
}

function sendMessage() {
  const input = document.getElementById('input-message');
  const messageText = input.value.trim();
  
  if (messageText && socket) {
    socket.emit('sendMessage', {
      groupId: currentGroupId,
      userId: currentUsername,
      messageText: messageText
    });
    
    input.value = ''; 
  }
}

function appendMessage(user, text, time, isSentByMe, role = 'student', customTitle = '') {
  const messagesDisplay = document.getElementById('messages-display');
  const msgWrapper = document.createElement('div');
  msgWrapper.className = `d-flex mb-3 ${isSentByMe ? 'justify-content-end' : ''} message-bubble-wrapper`; 
  
  const avatar = `<img src="${isSentByMe ? 'avatar.png' : 'avatar-other.png'}" class="rounded-circle ${isSentByMe ? 'ms-2' : 'me-2'}" style="width: 35px; height: 35px; background-color: #f0f0f0;">`;
  
  const content = `
      <div>
          <small class="text-muted ${isSentByMe ? 'text-end d-block' : ''}">${user} <span class="role-badge role-${role}">${role}</span> ${customTitle ? `(${customTitle})` : ''} ${time}</small>
          <div class="message-bubble p-2 rounded shadow-sm ${isSentByMe ? 'sent' : 'received'}">
              <p class="mb-0">${text}</p>
          </div>
      </div>
  `;

  msgWrapper.innerHTML = isSentByMe ? content + avatar : avatar + content;
  
  messagesDisplay.appendChild(msgWrapper);
  messagesDisplay.scrollTop = messagesDisplay.scrollHeight;
}