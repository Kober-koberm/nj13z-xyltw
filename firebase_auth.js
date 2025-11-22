// public/js/firebase_auth.js - Refined auth with roles and titles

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
const db = firebase.firestore(); 
const storage = firebase.storage();

async function registerUser(email, password) {
  try {
    const userCredential = await auth.createUserWithEmailAndPassword(email, password);
    const user = userCredential.user;
    
    await user.sendEmailVerification();

    await db.collection('users').doc(user.uid).set({
      email, role: 'student', verified: false, customTitle: ''
    });

    alert("注册成功！我们已发送一封验证邮件到您的邮箱，请点击链接完成验证后再登录。");
    
    await auth.signOut();
    
    document.getElementById('login-tab').click(); 

  } catch (error) {
    console.error("注册失败:", error.code, error.message);
    
    let errorMessage = "注册失败，请检查输入。";
    if (error.code === 'auth/email-already-in-use') {
      errorMessage = "该邮箱已被注册。";
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = "邮箱格式不正确。";
    } else if (error.code === 'auth/weak-password') {
      errorMessage = "密码强度太弱（至少6位）。";
    } else if (error.code === 'auth/internal-error') { 
      errorMessage = "系统错误：Firebase API 密钥可能无效。";
    }
    alert("注册失败: " + errorMessage);
  }
}

async function loginUser(email, password) {
  try {
    const userCredential = await auth.signInWithEmailAndPassword(email, password);
    const user = userCredential.user;
    
    if (!user.emailVerified) {
      alert("登录失败：您的邮箱尚未验证。请检查邮箱，并点击验证链接。");
      await auth.signOut();
      return;
    }

    const userDoc = await db.collection('users').doc(user.uid).get();
    const data = userDoc.data();
    if (data.role === 'banned') {
      alert(`Account banned ${data.banDuration === 'temp' ? 'temporarily' : 'permanently'}`);
      await auth.signOut();
      return;
    }

    alert(`欢迎 ${user.email} 登录！正在跳转...`);
    window.location.href = 'chat_main.html';

  } catch (error) {
    console.error("登录失败:", error.code, error.message);
    let errorMessage = "登录失败，请检查邮箱和密码是否正确。";
    if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
      errorMessage = "邮箱或密码错误。";
    } else if (error.code === 'auth/internal-error') { 
      errorMessage = "系统错误：Firebase API 密钥可能无效。";
    }
    alert("登录失败: " + errorMessage);
  }
}

async function setCustomTitle(title) {
  const user = auth.currentUser;
  await fetch(`/api/users/${user.uid}/title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, userId: user.uid })
  });
}

async function updateProfile(bio, avatarFile) {
  const user = auth.currentUser;
  if (avatarFile) {
    const ref = storage.ref(`avatars/${user.uid}`);
    await ref.put(avatarFile);
    const url = await ref.getDownloadURL();
    await db.collection('users').doc(user.uid).update({ bio, avatar: url });
  } else {
    await db.collection('users').doc(user.uid).update({ bio });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('register-form') || !document.getElementById('login-form')) {
    return; 
  }
  
  document.getElementById('register-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('register-email').value;
    const password = document.getElementById('register-password').value;
    
    registerUser(email, password);
  });

  document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('login-id').value;
    const password = document.getElementById('login-password').value;
    
    loginUser(email, password);
  });
});

auth.onAuthStateChanged(async (user) => {
  if (user && user.email === '520kober@gmail.com') {
    await db.collection('users').doc(user.uid).update({ role: 'super_admin' });
  }
});