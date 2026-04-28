/* Profile Logic */

// Title system — new title every 5 levels
const TITLES = {
    1: "Beginner",
    5: "Apprentice",
    10: "Rising Star",
    15: "Dedicated",
    20: "Warrior",
    25: "Champion",
    30: "Master",
    35: "Grand Master",
    40: "Legend",
    45: "Mythic",
    50: "Immortal"
};

function getTitleForLevel(level) {
    let title = "Beginner";
    for (const [lv, t] of Object.entries(TITLES)) {
        if (level >= parseInt(lv)) title = t;
    }
    return title;
}

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    loadProfile();
    loadDiscipline();
    loadBadges();
    loadRewards();
    loadProfileChart();
    loadGlobalRank();

    document.getElementById('editProfileForm').addEventListener('submit', updateProfile);
    document.getElementById('changePasswordForm').addEventListener('submit', changePassword);
    document.getElementById('logoutBtn').addEventListener('click', () => { Utils.logout(); });
    document.getElementById('avatarInput').addEventListener('change', uploadAvatar);

    // Real-time updates
    window.addEventListener('HabitNet:xp', () => { loadProfile(); loadGlobalRank(); loadBadges(); });
});

async function loadProfile() {
    try {
        const user = await API.get('/auth/me');
        Utils.saveUser(user);

        document.getElementById('profileAvatar').innerHTML = Utils.avatarHTML(user, 'xl');
        document.getElementById('profileName').textContent = user.name;
        
        // Title based on level
        const title = getTitleForLevel(user.level);
        document.getElementById('profileTitle').textContent = `✨ ${title}`;
        
        document.getElementById('profileRank').innerHTML = `<span class="badge badge-gold ${Utils.rankClass(user.rank)}">${user.rank} · Level ${user.level}</span>`;
        document.getElementById('editName').value = user.name;

        const progress = Utils.levelProgress(user.xp, user.level);
        document.getElementById('profileProgress').style.width = progress + '%';
        document.getElementById('profileXPText').textContent = `${user.xp} / ${Utils.xpForLevel(user.level)} XP`;

        document.getElementById('pXP').textContent = user.xp?.toLocaleString();
        document.getElementById('pLevel').textContent = user.level;
        document.getElementById('pStreak').textContent = user.streak;
        document.getElementById('pBestStreak').textContent = user.best_streak;
        document.getElementById('pDiscipline').textContent = `${user.discipline_score}%`;
    } catch (e) { console.error(e); }
}

async function loadGlobalRank() {
    try {
        const stats = await API.get('/users/global-stats');
        if (stats) {
            document.getElementById('pGlobalRank').textContent = `#${stats.my_rank || '?'}`;
            document.getElementById('profileGlobalRank').textContent = `🌍 Global Rank #${stats.my_rank} of ${stats.total_users} · Top ${stats.percentile}%`;
        }
    } catch (e) { console.error(e); }
}

async function loadProfileChart() {
    try {
        const data = await API.get('/users/xp-history?days=7');
        const grouped = {};
        (data || []).forEach(log => {
            const date = log.created_at?.split('T')[0];
            if (date) grouped[date] = (grouped[date] || 0) + log.amount;
        });

        let dates = Object.keys(grouped).sort();
        let values = dates.map(d => grouped[d]);

        if (dates.length === 0) {
            for(let i=6; i>=0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                dates.push(d.toISOString().split('T')[0]);
                values.push(0);
            }
        }

        new Chart(document.getElementById('profileXpChart'), {
            type: 'bar',
            data: {
                labels: dates.map(d => new Date(d).toLocaleDateString('en', { weekday: 'short' })),
                datasets: [{
                    label: 'XP Earned',
                    data: values,
                    backgroundColor: 'rgba(246, 195, 67, 0.7)',
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#8b8b9e' } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8b8b9e' } }
                }
            }
        });
    } catch (e) { console.error('Chart error:', e); }
}

async function loadDiscipline() {
    try {
        const d = await API.get('/discipline/score');
        const container = document.getElementById('disciplineInfo');
        container.innerHTML = `
            <div class="flex justify-between items-center" style="margin-bottom:8px">
                <span>Score</span>
                <span style="font-weight:700;color:${d.discipline_score >= 70 ? 'var(--success)' : d.discipline_score >= 40 ? 'var(--warning)' : 'var(--danger)'}">${d.discipline_score}%</span>
            </div>
            <div class="progress-bar"><div class="progress-fill" style="width:${d.discipline_score}%;background:${d.discipline_score >= 70 ? 'var(--success)' : d.discipline_score >= 40 ? 'var(--warning)' : 'var(--danger)'}"></div></div>
            <div style="margin-top:12px;font-size:0.82rem;color:var(--text-secondary)">
                <div>🔥 Streak: ${d.streak} days</div>
                <div>📊 7-day completion: ${d.completion_rate_7d}%</div>
                <div>⚡ XP Multiplier: ${d.xp_multiplier}x</div>
                ${d.discipline_break_active ? '<div style="color:var(--danger);font-weight:700;margin-top:8px">⚠️ DISCIPLINE BREAK — Complete recovery challenges!</div>' : ''}
            </div>
            ${d.discipline_break_active ? `
                <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
                    <button class="btn btn-sm btn-primary" onclick="createRecovery('physical')">💪 Physical</button>
                    <button class="btn btn-sm btn-primary" onclick="createRecovery('study')">📚 Study</button>
                    <button class="btn btn-sm btn-primary" onclick="createRecovery('retry')">🔄 Retry</button>
                </div>
            ` : ''}
        `;

        // Load active recovery challenges
        const recoveries = await API.get('/discipline/recovery/active');
        if (recoveries && recoveries.length > 0) {
            container.innerHTML += '<div style="margin-top:12px;border-top:1px solid var(--border-default);padding-top:12px"><strong>Active Recovery:</strong></div>';
            recoveries.forEach(r => {
                container.innerHTML += `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border-default)">
                    <div><div style="font-weight:600;font-size:0.85rem">${r.title}</div><div style="font-size:0.75rem;color:var(--text-secondary)">${r.description}</div></div>
                    <button class="btn btn-sm btn-primary" onclick="completeRecovery('${r.id}')">Complete</button>
                </div>`;
            });
        }
    } catch (e) { console.error(e); }
}

async function createRecovery(category) {
    try {
        const result = await API.post('/discipline/recovery/create', { category });
        Utils.toast(`Recovery challenge created: ${result.title}`, 'info');
        loadDiscipline();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function completeRecovery(id) {
    try {
        const result = await API.post(`/discipline/recovery/${id}/complete`);
        Utils.toast(`${result.message} +${result.xp_earned} XP!`, 'success');
        loadDiscipline();
        loadProfile();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function loadBadges() {
    try {
        await API.post('/rewards/badges/check');
        const badges = await API.get('/rewards/badges/all');
        const grid = document.getElementById('badgesGrid');
        const earned = badges.filter(b => b.earned).length;
        document.getElementById('badgeCount').textContent = `(${earned}/${badges.length})`;

        grid.innerHTML = (badges || []).map(b => `
            <div class="badge-item ${b.earned ? 'earned' : 'locked'}" title="${b.earned ? 'Earned!' : 'Locked — reach Lv ' + b.level_required}">
                <div class="badge-icon" style="${b.earned ? '' : 'filter:grayscale(1);opacity:0.4'}">${b.icon}</div>
                <div class="badge-name">${b.title}</div>
                <div style="font-size:0.65rem;color:${b.earned ? 'var(--success)' : 'var(--text-muted)'}">${b.earned ? '✅ Earned' : 'Lv ' + b.level_required}</div>
            </div>
        `).join('');
    } catch (e) { console.error(e); }
}

async function loadRewards() {
    try {
        const rewards = await API.get('/rewards/available');
        const container = document.getElementById('rewardsList');
        if (!rewards || rewards.length === 0) {
            container.innerHTML = '<p style="color:var(--text-secondary);font-size:0.85rem">No rewards available at your level yet. Keep leveling up! 🚀</p>';
            return;
        }
        container.innerHTML = rewards.map(r => {
            const claimed = r.claimed || false;
            return `
            <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--bg-card);border:1px solid ${claimed ? 'var(--success)' : 'var(--border-default)'};border-radius:var(--radius-md);margin-bottom:8px;${claimed ? 'opacity:0.7' : ''}">
                <span style="font-size:1.5rem">${r.icon}</span>
                <div style="flex:1">
                    <div style="font-weight:600;font-size:0.88rem">${r.title}${claimed ? ' ✅' : ''}</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary)">${r.description}${r.cooldown_hours ? ' · Cooldown: ' + r.cooldown_hours + 'h' : ''}</div>
                </div>
                ${claimed
                    ? '<span style="font-size:0.75rem;color:var(--success);font-weight:600">Claimed</span>'
                    : `<button class="btn btn-sm btn-primary" onclick="claimReward('${r.id}', this)">🎁 Claim</button>`
                }
            </div>`;
        }).join('');
    } catch (e) { console.error(e); }
}

async function claimReward(id, btn) {
    try {
        if (btn) { btn.disabled = true; btn.textContent = '...'; }
        const result = await API.post(`/rewards/${id}/claim`);
        Utils.toast(result.message || 'Reward claimed! 🎉', 'success');
        
        // Mark as claimed visually
        if (btn) {
            const card = btn.closest('div[style]');
            if (card) {
                card.style.borderColor = 'var(--success)';
                card.style.opacity = '0.7';
            }
            btn.outerHTML = '<span style="font-size:0.75rem;color:var(--success);font-weight:600">✅ Claimed</span>';
        }
        
        // Refresh data
        loadProfile();
        loadRewards();
    } catch (e) {
        Utils.toast(e.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = '🎁 Claim'; }
    }
}

async function updateProfile(e) {
    e.preventDefault();
    try {
        await API.put('/auth/profile', { name: document.getElementById('editName').value.trim() });
        Utils.toast('Profile updated!', 'success');
        loadProfile();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function changePassword(e) {
    e.preventDefault();
    try {
        await API.put('/auth/change-password', {
            old_password: document.getElementById('oldPassword').value,
            new_password: document.getElementById('newPassword').value
        });
        Utils.toast('Password changed!', 'success');
        document.getElementById('changePasswordForm').reset();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function uploadAvatar(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
        const result = await API.upload('/auth/upload-avatar', file);
        Utils.toast('Avatar updated!', 'success');
        loadProfile();
    } catch (e) { Utils.toast(e.message, 'error'); }
}
