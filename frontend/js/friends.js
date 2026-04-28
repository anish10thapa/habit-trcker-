/* Friends Logic */
let friendsCharts = {};

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    loadFriends(); loadRequests(); loadBattles(); loadFriendsCharts();

    document.getElementById('searchBtn').addEventListener('click', searchUsers);
    document.getElementById('searchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchUsers(); });
    document.getElementById('battleForm').addEventListener('submit', createBattle);
});

async function loadFriendsCharts() {
    try {
        let friends = [];
        try { friends = await API.get('/social/friends') || []; } catch(e) {}

        const me = Utils.getUser();
        const all = [{ name: me?.name || 'You', xp: me?.xp || 0, level: me?.level || 1, streak: me?.streak || 0, rank: me?.rank || 'Bronze', is_me: true }];
        friends.forEach(f => all.push({ name: f.name, xp: f.xp || 0, level: f.level || 1, streak: f.streak || 0, rank: f.rank || 'Bronze', is_me: false }));
        all.sort((a, b) => b.xp - a.xp);

        // Destroy old charts
        Object.values(friendsCharts).forEach(c => { try { c.destroy(); } catch(e){} });
        friendsCharts = {};

        const names = all.map(u => u.is_me ? '⭐ You' : (u.name || '').substring(0, 10));
        const xps = all.map(u => u.xp);
        const levels = all.map(u => u.level);
        const streaks = all.map(u => u.streak);

        const xpColors = all.map((u, i) => {
            if (u.is_me) return 'rgba(246,195,67,0.9)';
            if (i === 0) return 'rgba(255,215,0,0.7)';
            if (i === 1) return 'rgba(192,192,192,0.7)';
            if (i === 2) return 'rgba(205,127,50,0.7)';
            return 'rgba(59,130,246,0.5)';
        });

        // XP Bar Chart
        friendsCharts.xp = new Chart(document.getElementById('friendsXPChart'), {
            type: 'bar',
            data: { labels: names, datasets: [{ label: 'XP', data: xps, backgroundColor: xpColors, borderRadius: 5 }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#55556a', font: { size: 10 } } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#55556a', font: { size: 10 } } }
                }
            }
        });

        // Level & Streak grouped bar
        friendsCharts.level = new Chart(document.getElementById('friendsLevelChart'), {
            type: 'bar',
            data: {
                labels: names,
                datasets: [
                    { label: 'Level', data: levels, backgroundColor: 'rgba(139,92,246,0.7)', borderRadius: 4 },
                    { label: 'Streak', data: streaks, backgroundColor: 'rgba(34,197,94,0.6)', borderRadius: 4 }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: true, position: 'top', labels: { color: '#8b8b9e', boxWidth: 10, font: { size: 10 } } } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#55556a', font: { size: 10 } } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#55556a', font: { size: 10 } } }
                }
            }
        });

        // Ranked list
        const rankColors = { Bronze: '#cd7f32', Silver: '#c0c0c0', Gold: '#ffd700', Elite: '#8b5cf6', Legend: '#ef4444' };
        document.getElementById('friendsRankList').innerHTML = all.length <= 1
            ? '<p style="color:var(--text-muted);font-size:0.85rem">Add friends to see comparison rankings!</p>'
            : all.map((u, i) => {
                const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i+1}`;
                const rc = rankColors[u.rank] || '#8b8b9e';
                return `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--bg-elevated);border-radius:var(--radius-md);${u.is_me ? 'border-left:3px solid var(--gold-primary)' : ''}">
                    <span style="font-weight:800;min-width:28px;${i < 3 ? 'font-size:1.1rem' : 'color:var(--text-muted)'}">${medal}</span>
                    <span style="flex:1;font-weight:600;font-size:0.85rem">${Utils.escapeHtml(u.name)}${u.is_me ? ' ⭐' : ''}</span>
                    <span style="font-size:0.78rem;color:var(--gold-primary);font-weight:700">${u.xp.toLocaleString()} XP</span>
                    <span style="font-size:0.72rem;color:var(--text-muted)">Lv ${u.level} · 🔥${u.streak}</span>
                    <span style="font-size:0.7rem;padding:2px 8px;border-radius:var(--radius-full);background:${rc}20;color:${rc};border:1px solid ${rc}40">${u.rank}</span>
                </div>`;
            }).join('');

    } catch (e) { console.error('Friends charts error:', e); }
}

async function searchUsers() {
    const q = document.getElementById('searchInput').value.trim();
    if (!q) return;
    try {
        const results = await API.get(`/users/search?q=${encodeURIComponent(q)}`);
        const container = document.getElementById('searchResults');
        if (!results || results.length === 0) { container.innerHTML = '<p style="color:var(--text-secondary);padding:8px">No users found</p>'; return; }
        container.innerHTML = results.map(u => `
            <div class="friend-item"><div>${Utils.avatarHTML(u, 'sm')}</div>
            <div class="friend-info"><div class="friend-name">${Utils.escapeHtml(u.name)}</div><div class="friend-stats">Lv ${u.level} · ${u.rank}</div></div>
            <button class="btn btn-sm btn-primary" onclick="sendRequest('${u.id}')">Add Friend</button></div>
        `).join('');
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function sendRequest(userId) {
    try { await API.post('/social/friends/request', { to_user_id: userId }); Utils.toast('Friend request sent!', 'success'); } catch (e) { Utils.toast(e.message, 'error'); }
}

async function loadFriends() {
    try {
        const friends = await API.get('/social/friends');
        const container = document.getElementById('friendsList');
        if (!friends || friends.length === 0) { container.innerHTML = '<div class="empty-state"><p>No friends yet. Search and add some!</p></div>'; return; }
        container.innerHTML = friends.map(f => `
            <div class="friend-item">${Utils.avatarHTML(f, 'sm')}
            <div class="friend-info"><div class="friend-name">${Utils.escapeHtml(f.name)}</div>
            <div class="friend-stats">⚡ ${f.xp} XP · Lv ${f.level} · 🔥 ${f.streak}</div></div>
            <div class="friend-actions">
                <button class="btn btn-sm btn-outline" onclick="initBattle('${f.id}')">⚔️</button>
                <a href="chat.html?user=${f.id}" class="btn btn-sm btn-secondary">💬</a>
                <button class="btn btn-sm btn-danger" onclick="removeFriend('${f.id}')">✕</button>
            </div></div>
        `).join('');
    } catch (e) { console.error(e); }
}

async function loadRequests() {
    try {
        const requests = await API.get('/social/friends/requests');
        const container = document.getElementById('requestsList');
        if (!requests || requests.length === 0) { container.innerHTML = '<div class="empty-state"><p>No pending requests</p></div>'; return; }
        container.innerHTML = requests.map(r => {
            const from = r.from_user || {};
            return `<div class="friend-item">${Utils.avatarHTML(from, 'sm')}
            <div class="friend-info"><div class="friend-name">${Utils.escapeHtml(from.name || 'User')}</div>
            <div class="friend-stats">Lv ${from.level || 1} · ${from.rank || 'Bronze'}</div></div>
            <div class="friend-actions">
                <button class="btn btn-sm btn-primary" onclick="acceptRequest('${r.id}')">Accept</button>
                <button class="btn btn-sm btn-danger" onclick="rejectRequest('${r.id}')">Reject</button>
            </div></div>`;
        }).join('');
    } catch (e) { console.error(e); }
}

async function acceptRequest(id) { try { await API.post(`/social/friends/request/${id}/accept`); Utils.toast('Friend added!', 'success'); loadFriends(); loadRequests(); } catch (e) { Utils.toast(e.message, 'error'); } }
async function rejectRequest(id) { try { await API.post(`/social/friends/request/${id}/reject`); loadRequests(); } catch (e) { Utils.toast(e.message, 'error'); } }
async function removeFriend(id) { if (!confirm('Remove this friend?')) return; try { await API.delete(`/social/friends/${id}`); loadFriends(); } catch (e) { Utils.toast(e.message, 'error'); } }

function initBattle(opponentId) { document.getElementById('battleOpponentId').value = opponentId; Utils.showModal('battleModal'); }

async function createBattle(e) {
    e.preventDefault();
    try {
        await API.post('/social/battles', {
            opponent_id: document.getElementById('battleOpponentId').value,
            duration_minutes: parseInt(document.getElementById('battleDuration').value) || 30,
            camera_required: document.getElementById('battleCamera').checked
        });
        Utils.toast('Battle challenge sent! ⚔️', 'success');
        Utils.hideModal('battleModal'); loadBattles();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function loadBattles() {
    try {
        const battles = await API.get('/social/battles');
        const container = document.getElementById('battlesList');
        if (!battles || battles.length === 0) { container.innerHTML = '<div class="empty-state"><p>No battles yet. Challenge a friend!</p></div>'; return; }
        const me = Utils.getUser()?.id;
        container.innerHTML = battles.map(b => {
            const statusBadge = { pending: 'badge-info', active: 'badge-gold', completed: 'badge-success' }[b.status] || 'badge-info';
            return `<div class="battle-card">
                <div class="flex justify-between items-center">
                    <span class="badge ${statusBadge}">${b.status}</span>
                    <span style="font-size:0.8rem;color:var(--text-muted)">${b.duration_minutes}min</span>
                </div>
                <div class="battle-vs">
                    <div><div style="font-weight:700">${b.creator_id === me ? 'You' : 'Opponent'}</div><div style="color:var(--gold-primary);font-weight:800;font-size:1.2rem">${b.creator_score}</div></div>
                    <div class="vs-text">VS</div>
                    <div><div style="font-weight:700">${b.opponent_id === me ? 'You' : 'Opponent'}</div><div style="color:var(--gold-primary);font-weight:800;font-size:1.2rem">${b.opponent_score}</div></div>
                </div>
                ${b.status === 'pending' && b.opponent_id === me ? `<button class="btn btn-primary btn-sm" style="width:100%" onclick="acceptBattle('${b.id}')">Accept Battle</button>` : ''}
                ${b.winner_id ? `<div class="battle-status"><span class="badge badge-gold">${b.winner_id === me ? '🏆 You Won!' : 'Opponent Won'}</span></div>` : ''}
            </div>`;
        }).join('');
    } catch (e) { console.error(e); }
}

async function acceptBattle(id) { try { await API.post(`/social/battles/${id}/accept`); Utils.toast('Battle started! ⚔️', 'success'); loadBattles(); } catch (e) { Utils.toast(e.message, 'error'); } }
