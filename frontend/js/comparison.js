/* ============================================================
   HabitNet — Comparison Boards Logic
   ============================================================ */
let currentPeriod = 'daily';
let chartInstances = {};

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    bindPeriodTabs();
    loadAll();
});

function bindPeriodTabs() {
    document.querySelectorAll('.period-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.period-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentPeriod = tab.dataset.period;
            destroyCharts();
            loadAll();
        });
    });
}

function destroyCharts() {
    Object.values(chartInstances).forEach(c => { try { c.destroy(); } catch(e){} });
    chartInstances = {};
}

async function loadAll() {
    await Promise.all([
        loadMyProgress(),
        loadHabitBreakdown(),
        loadFriendsComparison(),
        loadGlobalLeaderboard()
    ]);
}

function getDaysForPeriod() {
    switch(currentPeriod) {
        case 'daily': return 1;
        case 'weekly': return 7;
        case 'monthly': return 30;
        case 'yearly': return 365;
        default: return 7;
    }
}

function getLabelsForPeriod() {
    const days = getDaysForPeriod();
    const labels = [];
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        if (days <= 7) labels.push(d.toLocaleDateString('en', { weekday: 'short' }));
        else if (days <= 31) labels.push(d.toLocaleDateString('en', { day: 'numeric', month: 'short' }));
        else labels.push(d.toLocaleDateString('en', { month: 'short' }));
    }
    // For yearly, group by month
    if (days > 31) {
        const months = [];
        for (let i = 11; i >= 0; i--) {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            months.push(d.toLocaleDateString('en', { month: 'short', year: '2-digit' }));
        }
        return months;
    }
    return labels;
}

function chartOpts(extra = {}) {
    return {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, ...extra.plugins },
        scales: {
            x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#55556a', font: { size: 10 } } },
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#55556a', font: { size: 10 } } },
            ...extra.scales
        },
        ...extra
    };
}

// ── MY PROGRESS ──────────────────────────────────────────────
async function loadMyProgress() {
    try {
        const [stats, xpData] = await Promise.all([
            API.get('/users/habit-stats'),
            API.get(`/users/xp-history?days=${getDaysForPeriod()}`)
        ]);

        const daily = stats.daily_completion || {};
        const days = getDaysForPeriod();
        let totalCompleted = 0, totalMissed = 0, totalXP = 0;

        // Build date arrays
        const labels = [];
        const completedArr = [];
        const missedArr = [];

        if (days <= 31) {
            for (let i = days - 1; i >= 0; i--) {
                const d = new Date(); d.setDate(d.getDate() - i);
                const key = d.toISOString().split('T')[0];
                labels.push(days <= 7 ? d.toLocaleDateString('en', { weekday: 'short' }) : d.toLocaleDateString('en', { day: 'numeric', month: 'short' }));
                const c = daily[key]?.completed || 0;
                const m = daily[key]?.missed || 0;
                completedArr.push(c); missedArr.push(m);
                totalCompleted += c; totalMissed += m;
            }
        } else {
            // Yearly: group by month
            for (let i = 11; i >= 0; i--) {
                const d = new Date(); d.setMonth(d.getMonth() - i);
                const prefix = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
                labels.push(d.toLocaleDateString('en', { month: 'short' }));
                let c = 0, m = 0;
                Object.keys(daily).forEach(k => { if (k.startsWith(prefix)) { c += daily[k].completed || 0; m += daily[k].missed || 0; } });
                completedArr.push(c); missedArr.push(m);
                totalCompleted += c; totalMissed += m;
            }
        }

        // XP grouping
        const xpGrouped = {};
        (xpData || []).forEach(log => {
            const date = log.created_at?.split('T')[0];
            if (date) xpGrouped[date] = (xpGrouped[date] || 0) + log.amount;
            totalXP += log.amount || 0;
        });

        const xpLabels = [];
        const xpValues = [];
        if (days <= 31) {
            for (let i = days - 1; i >= 0; i--) {
                const d = new Date(); d.setDate(d.getDate() - i);
                const key = d.toISOString().split('T')[0];
                xpLabels.push(days <= 7 ? d.toLocaleDateString('en', { weekday: 'short' }) : d.getDate().toString());
                xpValues.push(xpGrouped[key] || 0);
            }
        } else {
            for (let i = 11; i >= 0; i--) {
                const d = new Date(); d.setMonth(d.getMonth() - i);
                const prefix = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
                xpLabels.push(d.toLocaleDateString('en', { month: 'short' }));
                let sum = 0;
                Object.keys(xpGrouped).forEach(k => { if (k.startsWith(prefix)) sum += xpGrouped[k]; });
                xpValues.push(sum);
            }
        }

        const total = totalCompleted + totalMissed;
        const rate = total > 0 ? Math.round((totalCompleted / total) * 100) : 0;

        document.getElementById('myCompleted').textContent = totalCompleted;
        document.getElementById('myMissed').textContent = totalMissed;
        document.getElementById('myXP').textContent = totalXP.toLocaleString();
        document.getElementById('myRate').textContent = rate + '%';

        // Trend chart
        chartInstances.trend = new Chart(document.getElementById('myTrendChart'), {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    { label: 'Completed', data: completedArr, backgroundColor: 'rgba(34,197,94,0.7)', borderRadius: 4 },
                    { label: 'Missed', data: missedArr, backgroundColor: 'rgba(239,68,68,0.5)', borderRadius: 4 }
                ]
            },
            options: { ...chartOpts(), plugins: { legend: { display: true, position: 'top', labels: { color: '#8b8b9e', boxWidth: 12, font: { size: 11 } } } } }
        });

        // XP chart
        chartInstances.xp = new Chart(document.getElementById('myXPChart'), {
            type: 'line',
            data: {
                labels: xpLabels,
                datasets: [{ label: 'XP', data: xpValues, borderColor: '#f6c343', backgroundColor: 'rgba(246,195,67,0.1)', fill: true, tension: 0.4, pointBackgroundColor: '#f6c343', pointRadius: 3 }]
            },
            options: chartOpts()
        });

    } catch (e) { console.error('My progress error:', e); }
}

// ── INDIVIDUAL HABIT BREAKDOWN ───────────────────────────────
async function loadHabitBreakdown() {
    try {
        const habits = await API.get('/habits/?active_only=true');
        if (!habits || habits.length === 0) {
            document.getElementById('habitDetailsList').innerHTML = '<p style="color:var(--text-muted)">No habits to analyze</p>';
            return;
        }

        const names = habits.map(h => h.title.replace(/\[.*?\]\s*/g, '').substring(0, 20));
        const rates = habits.map(h => h.today_status?.completed ? 100 : 0);
        const xps = habits.map(h => h.xp_reward || 0);

        const colors = habits.map((_, i) => {
            const hues = [45, 200, 120, 0, 280, 30, 160, 340];
            return `hsla(${hues[i % hues.length]}, 70%, 55%, 0.75)`;
        });

        chartInstances.breakdown = new Chart(document.getElementById('habitBreakdownChart'), {
            type: 'bar',
            data: {
                labels: names,
                datasets: [{ label: 'XP Reward', data: xps, backgroundColor: colors, borderRadius: 4 }]
            },
            options: { ...chartOpts(), indexAxis: habits.length > 5 ? 'y' : 'x' }
        });

        // Detail cards
        document.getElementById('habitDetailsList').innerHTML = habits.map(h => {
            const done = h.today_status?.completed;
            const type = h.type;
            const typeColor = type === 'study' ? 'var(--gold-primary)' : type === 'simple' ? 'var(--success)' : 'var(--info, #3b82f6)';
            return `<div class="habit-detail-card" style="border-left-color:${typeColor}">
                <h4>${Utils.escapeHtml(h.title.replace(/\[.*?\]\s*/g, ''))}</h4>
                <div class="hd-row"><span>Type</span><span class="hd-val">${type}</span></div>
                <div class="hd-row"><span>XP Reward</span><span class="hd-val">+${h.xp_reward}</span></div>
                <div class="hd-row"><span>Today</span><span class="hd-val" style="color:${done ? 'var(--success)' : 'var(--danger)'}">${done ? '✅ Done' : '⬜ Pending'}</span></div>
                <div class="hd-row"><span>Frequency</span><span class="hd-val">${h.frequency}</span></div>
            </div>`;
        }).join('');

    } catch (e) { console.error('Habit breakdown error:', e); }
}

// ── FRIENDS COMPARISON ───────────────────────────────────────
async function loadFriendsComparison() {
    try {
        let friends = [];
        try { friends = await API.get('/social/friends') || []; } catch(e) {}
        
        const me = Utils.getUser();
        const allUsers = [{ name: me?.name || 'You', xp: me?.xp || 0, level: me?.level || 1, streak: me?.streak || 0, is_me: true }];
        friends.forEach(f => allUsers.push({ name: f.name, xp: f.xp || 0, level: f.level || 1, streak: f.streak || 0, is_me: false }));
        allUsers.sort((a, b) => b.xp - a.xp);

        const names = allUsers.map(u => u.is_me ? '⭐ You' : u.name?.substring(0, 12));
        const xps = allUsers.map(u => u.xp);
        const bgColors = allUsers.map(u => u.is_me ? 'rgba(246,195,67,0.8)' : 'rgba(59,130,246,0.6)');

        chartInstances.friends = new Chart(document.getElementById('friendsXPChart'), {
            type: 'bar',
            data: { labels: names, datasets: [{ label: 'XP', data: xps, backgroundColor: bgColors, borderRadius: 6 }] },
            options: chartOpts()
        });

        document.getElementById('friendsRankList').innerHTML = allUsers.length <= 1
            ? '<div class="empty-state" style="padding:16px"><p>Add friends to compare! Go to the Friends page.</p></div>'
            : allUsers.map((u, i) => `
                <div class="rank-entry ${u.is_me ? 'me' : ''}">
                    <div class="rank-pos ${i < 3 ? 'top-' + (i+1) : ''}">#${i+1}</div>
                    <div class="rank-name">${Utils.escapeHtml(u.name)}${u.is_me ? ' ⭐' : ''}</div>
                    <div class="rank-xp">${u.xp.toLocaleString()} XP</div>
                    <div class="rank-meta">Lv ${u.level} · 🔥${u.streak}</div>
                </div>
            `).join('');

    } catch (e) { console.error('Friends comparison error:', e); }
}

// ── GLOBAL LEADERBOARD + STATS ───────────────────────────────
async function loadGlobalLeaderboard() {
    try {
        const [globalStats, users] = await Promise.all([
            API.get('/users/global-stats').catch(() => null),
            API.get(`/users/leaderboard?period=${currentPeriod}&limit=50`)
        ]);

        // Populate global stat cards
        if (globalStats) {
            document.getElementById('gTotalUsers').textContent = globalStats.total_users || 0;
            document.getElementById('gMyRank').textContent = `#${globalStats.my_rank || '?'}`;
            document.getElementById('gPercentile').textContent = `Top ${globalStats.percentile || 0}%`;
            document.getElementById('gMyXP').textContent = (globalStats.my_xp || 0).toLocaleString();
            document.getElementById('gTopXP').textContent = (globalStats.top_xp || 0).toLocaleString();
            document.getElementById('gAvgXP').textContent = (globalStats.avg_xp || 0).toLocaleString();

            // Rank Distribution Doughnut
            const rankDist = globalStats.rank_distribution || {};
            const rankLabels = Object.keys(rankDist);
            const rankValues = Object.values(rankDist);
            const rankColors = {
                'Bronze': 'rgba(205,127,50,0.8)',
                'Silver': 'rgba(192,192,192,0.8)',
                'Gold': 'rgba(255,215,0,0.8)',
                'Elite': 'rgba(139,92,246,0.8)',
                'Legend': 'rgba(239,68,68,0.8)'
            };

            chartInstances.rankDist = new Chart(document.getElementById('rankDistChart'), {
                type: 'doughnut',
                data: {
                    labels: rankLabels,
                    datasets: [{
                        data: rankValues,
                        backgroundColor: rankLabels.map(r => rankColors[r] || 'rgba(100,100,100,0.5)'),
                        borderColor: 'transparent', borderWidth: 0
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: '60%',
                    plugins: { legend: { position: 'bottom', labels: { color: '#8b8b9e', padding: 12, font: { size: 11 } } } }
                }
            });

            // Level Distribution Bar
            const levelDist = globalStats.level_distribution || {};
            const lvLabels = Object.keys(levelDist).sort((a, b) => parseInt(a) - parseInt(b));
            const lvValues = lvLabels.map(k => levelDist[k]);

            chartInstances.levelDist = new Chart(document.getElementById('levelDistChart'), {
                type: 'bar',
                data: {
                    labels: lvLabels.map(l => `Lv ${l}`),
                    datasets: [{ label: 'Users', data: lvValues, backgroundColor: 'rgba(139,92,246,0.6)', borderRadius: 4 }]
                },
                options: chartOpts()
            });
        }

        // Top players chart + ranked list
        if (!users || users.length === 0) {
            document.getElementById('globalRankList').innerHTML = '<div class="empty-state" style="padding:16px"><p>No users yet</p></div>';
            return;
        }

        const top15 = users.slice(0, 15);
        const names = top15.map(u => u.is_current_user ? '⭐ You' : (u.name || 'User').substring(0, 14));
        const xps = top15.map(u => u.xp || 0);
        const bgColors = top15.map((u, i) => {
            if (u.is_current_user) return 'rgba(246,195,67,0.9)';
            if (i === 0) return 'rgba(255,215,0,0.7)';
            if (i === 1) return 'rgba(192,192,192,0.7)';
            if (i === 2) return 'rgba(205,127,50,0.7)';
            return 'rgba(139,92,246,0.5)';
        });

        chartInstances.global = new Chart(document.getElementById('globalChart'), {
            type: 'bar',
            data: { labels: names, datasets: [{ label: 'XP', data: xps, backgroundColor: bgColors, borderRadius: 6 }] },
            options: chartOpts()
        });

        document.getElementById('globalRankList').innerHTML = users.map((u, i) => {
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i+1}`;
            const posClass = i < 3 ? `top-${i+1}` : '';
            return `
                <div class="rank-entry ${u.is_current_user ? 'me' : ''}">
                    <div class="rank-pos ${posClass}">${medal}</div>
                    <div class="rank-name">${Utils.escapeHtml(u.name || 'User')}${u.is_current_user ? ' ⭐' : ''}</div>
                    <div class="rank-xp">${(u.xp || 0).toLocaleString()} XP</div>
                    <div class="rank-meta">Lv ${u.level} · ${u.rank} · 🔥${u.streak}</div>
                </div>
            `;
        }).join('');

    } catch (e) { console.error('Global leaderboard error:', e); }
}
