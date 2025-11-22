// public/js/admin.js - Admin-specific functions

const auth = firebase.auth();
const db = firebase.firestore();

function banUser(userId) {
  const duration = prompt('Ban duration: temp or permanent');
  fetch(`/api/users/${userId}/ban`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: auth.currentUser.uid, duration })
  });
}

function changeRole(userId, newRole) {
  fetch(`/api/users/${userId}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: auth.currentUser.uid, newRole })
  });
}

function viewReports() {
  db.collection('reports').get().then(snapshot => {
    let reportsList = '';
    snapshot.forEach(doc => {
      const data = doc.data();
      reportsList += `<li>${data.reporter}: ${data.reason} (Points: ${data.points}, Target: ${data.targetId})</li>`;
    });
    // Display in UI, e.g., alert or append to DOM
    alert(reportsList || 'No reports');
  });
}

// Load user list for admin
auth.onAuthStateChanged(user => {
  if (user) {
    db.collection('users').doc(user.uid).get().then(doc => {
      if (['admin', 'super_admin'].includes(doc.data().role)) {
        db.collection('users').get().then(snapshot => {
          let usersList = '';
          snapshot.forEach(userDoc => {
            const data = userDoc.data();
            usersList += `<li>${data.email} - Role: ${data.role}, Title: ${data.customTitle || 'None'}</li>`;
          });
          // Append to DOM or console
          console.log(usersList);
        });
      }
    });
  }
});