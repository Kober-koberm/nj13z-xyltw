// server.js - Enhanced with refined roles, feedback email, reporting auto-ban

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer'); // NEW: For sending feedback emails
require('dotenv').config(); // Load .env

// Initialize Firebase Admin (use your serviceAccountKey.json)
const serviceAccount = require('./serviceAccountKey.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://wangzhan-75b55.firebaseio.com",
  storageBucket: "wangzhan-75b55.appspot.com"
});
const db = admin.firestore();
const bucket = admin.storage().bucket();

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// NEW: Nodemailer transporter (configure your SMTP, e.g., Gmail)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Home route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Refined Role Check Middleware (no teacher role)
async function checkRole(req, res, next, requiredRoles) {
  const { userId } = req.body;
  const userDoc = await db.collection('users').doc(userId).get();
  if (!userDoc.exists) return res.status(404).json({ error: 'User not found' });
  const userData = userDoc.data();
  const role = userData.role;
  let effectiveRoles = [role];
  if (role === 'super_admin') effectiveRoles = ['student', 'moderator', 'admin', 'super_admin']; // Cascade perms
  else if (role === 'admin') effectiveRoles = ['student', 'moderator', 'admin'];
  else if (role === 'moderator') effectiveRoles = ['student', 'moderator'];
  else effectiveRoles = ['student'];

  if (!requiredRoles.some(r => effectiveRoles.includes(r))) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  // SuperAdmin check for creator
  if (requiredRoles.includes('super_admin') && userData.email !== '520kober@gmail.com') {
    return res.status(403).json({ error: 'Only site creator can access' });
  }
  req.userData = userData; // Pass for later use
  next();
}

// Post APIs (open to student+; no restrictions)
app.post('/api/posts', (req, res, next) => checkRole(req, res, next, ['student']), async (req, res) => {
  try {
    const { title, content, board, userId } = req.body;
    const postRef = await db.collection('posts').add({
      title, content, board, userId, timestamp: admin.firestore.FieldValue.serverTimestamp(),
      likes: 0, replies: []
    });
    io.emit('new-post', { id: postRef.id, ...req.body }); // Real-time notify
    res.status(201).json({ id: postRef.id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create post' });
  }
});

// Update role (admin+)
app.post('/api/users/:id/role', (req, res, next) => checkRole(req, res, next, ['admin']), async (req, res) => {
  const { id } = req.params;
  const { newRole } = req.body;
  await db.collection('users').doc(id).update({ role: newRole });
  io.emit('role-updated', { userId: id, newRole });
  res.json({ success: true });
});

// Set custom title (student+)
app.post('/api/users/:id/title', (req, res, next) => checkRole(req, res, next, ['student']), async (req, res) => {
  const { id } = req.params;
  const { title } = req.body;
  if (title.length > 20) return res.status(400).json({ error: 'Title too long' });
  await db.collection('users').doc(id).update({ customTitle: title });
  io.emit('title-updated', { userId: id, title });
  res.json({ success: true });
});

// Ban user (moderator+)
app.post('/api/users/:id/ban', (req, res, next) => checkRole(req, res, next, ['moderator']), async (req, res) => {
  const { id } = req.params;
  const { duration } = req.body; // 'temp' or 'permanent'
  await db.collection('users').doc(id).update({ role: 'banned', banDuration: duration || 'permanent' });
  res.json({ success: true });
});

// NEW: Feedback to site owner
app.post('/api/feedback', (req, res, next) => checkRole(req, res, next, ['student']), async (req, res) => {
  const { message, userId } = req.body;
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: '520kober@gmail.com',
    subject: 'Site Feedback from User',
    text: `User ${userId}: ${message}`
  };
  try {
    await transporter.sendMail(mailOptions);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to send feedback' });
  }
});

// NEW: Report post/user
app.post('/api/report', (req, res, next) => checkRole(req, res, next, ['student']), async (req, res) => {
  const { targetId, type, reason, severity } = req.body; // targetId: user/post ID, type: 'user'/'post', severity: 'mild'/'severe'
  const points = severity === 'severe' ? 3 : 1;
  const reportRef = await db.collection('reports').add({
    targetId, type, reason, reporter: req.userData.email, points, timestamp: admin.firestore.FieldValue.serverTimestamp()
  });

  // Auto-ban logic
  const reports = await db.collection('reports').where('targetId', '==', targetId).get();
  const totalPoints = reports.docs.reduce((sum, doc) => sum + doc.data().points, 0);
  if (type === 'user') {
    if (totalPoints >= 5) { // Severe threshold
      await db.collection('users').doc(targetId).update({ role: 'banned', banDuration: 'permanent' });
    } else if (totalPoints >= 3) { // Mild
      await db.collection('users').doc(targetId).update({ role: 'banned', banDuration: 'temp' });
    }
  } else if (type === 'post') {
    if (totalPoints >= 3) {
      await db.collection('posts').doc(targetId).update({ status: 'deleted' });
    }
  }
  io.emit('report-processed', { targetId, totalPoints });
  res.json({ success: true });
});

// File Upload (removed size limit; rely on Firebase defaults)
app.post('/api/upload', async (req, res) => {
  const file = req.files.file; // Assume multer; add require('multer') and middleware in production
  const fileRef = bucket.file(`uploads/${file.name}`);
  await fileRef.save(file.data);
  const url = await fileRef.getSignedUrl({ action: 'read', expires: '03-09-2491' });
  res.json({ url: url[0] });
});

// Socket.IO Logic
const groupUsers = { 'GroupA': new Set(), 'GroupB': new Set() };
const userToGroup = {};
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Join group
  socket.on('joinGroup', (groupId) => {
    const oldGroupId = userToGroup[socket.id];
    if (oldGroupId && groupUsers[oldGroupId]) {
      groupUsers[oldGroupId].delete(socket.id);
      socket.leave(oldGroupId);
    }

    if (groupUsers[groupId]) {
      socket.join(groupId);
      groupUsers[groupId].add(socket.id);
      userToGroup[socket.id] = groupId;
      console.log(`Socket ${socket.id} joined group ${groupId}`);
    }
  });

  // Send message
  socket.on('sendMessage', (data) => {
    if (data.groupId && data.userId && data.messageText) {
      const message = {
        groupId: data.groupId,
        user: data.userId,
        text: data.messageText,
        timestamp: new Date().toLocaleTimeString()
      };
      io.to(data.groupId).emit('groupMessage', message);
      console.log(`[${data.groupId}] ${data.userId}: ${data.messageText}`);
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    const groupId = userToGroup[socket.id];
    if (groupId && groupUsers[groupId]) {
      groupUsers[groupId].delete(socket.id);
    }
    delete userToGroup[socket.id];
  });

  // Join thread
  socket.on('join-thread', (threadId) => {
    socket.join(`thread:${threadId}`);
  });

  // Like post
  socket.on('like-post', async (postId) => {
    await db.collection('posts').doc(postId).update({
      likes: admin.firestore.FieldValue.increment(1)
    });
    io.emit('update-likes', { postId });
  });

  // User online
  socket.on('user-online', async (userId) => {
    const user = await db.collection('users').doc(userId).get();
    io.emit('user-status', { userId, status: 'online', role: user.data().role, customTitle: user.data().customTitle });
  });

  // SuperAdmin feedback view
  socket.on('view-feedback', async (userId) => {
    const user = await db.collection('users').doc(userId).get();
    if (user.data().role !== 'super_admin') return;
    // Emit feedback logs (implement as needed)
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});