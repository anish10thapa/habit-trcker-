/* ============================================================
   HabitNet — Dashboard Logic + Charts
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    initDashboard();
});

async function initDashboard() {
    setGreeting();
    await Promise.all([
        loadStats(),
        loadDailyChallenge(),
        loadTodayHabits(),
        loadHabitCharts(),
        loadXPChart(),
        loadHeatmap(),
        loadLeaderboard('weekly')
    ]);
    bindLeaderboardTabs();
    listenForRealtimeUpdates();
}

function setGreeting() {
    const hour = new Date().getHours();
    const user = Utils.getUser();
    let greeting = 'Good evening';
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 17) greeting = 'Good afternoon';
    document.getElementById('greetingText').textContent = `${greeting}, ${user?.name || 'there'} 👋`;
}

async function loadStats() {
    try {
        const stats = await API.get('/users/stats');
        document.getElementById('statXP').textContent = stats.xp?.toLocaleString() || '0';
        document.getElementById('statLevel').textContent = stats.level || 1;
        document.getElementById('statRank').textContent = stats.rank || 'Bronze';
        document.getElementById('statRank').className = `stat-value ${Utils.rankClass(stats.rank)}`;
        document.getElementById('statStreak').textContent = stats.streak || 0;
        document.getElementById('statDiscipline').textContent = `${stats.discipline_score || 100}%`;
        document.getElementById('levelProgress').style.width = `${stats.xp_progress_percent || 0}%`;

        // Update stored user
        const user = Utils.getUser();
        if (user) {
            Object.assign(user, { xp: stats.xp, level: stats.level, rank: stats.rank, streak: stats.streak });
            Utils.saveUser(user);
        }
    } catch (e) { console.error('Stats error:', e); }
}

async function loadDailyChallenge() {
    try {
        const challenge = await API.get('/discipline/daily-challenge');
        if (challenge && !challenge.completed) {
            document.getElementById('dailyChallenge').style.display = 'flex';
            document.getElementById('challengeTitle').textContent = challenge.title;
            document.getElementById('challengeDesc').textContent = challenge.description;
            document.getElementById('challengeXP').textContent = `+${challenge.xp_reward} XP`;

            document.getElementById('completeChallenge').addEventListener('click', async () => {
                try {
                    const result = await API.post(`/discipline/daily-challenge/${challenge.id}/complete`);
                    Utils.toast(`Challenge completed! +${result.xp_earned} XP 🎉`, 'success');
                    document.getElementById('dailyChallenge').style.display = 'none';
                    loadStats();
                } catch (e) {
                    Utils.toast(e.message, 'error');
                }
            });
        }
    } catch (e) { console.error(e); }
}

async function loadHabitCharts() {
    try {
        const data = await API.get('/users/habit-stats');

        // Bar Chart — Daily completion
        const dailyData = data.daily_completion || {};
        let dates = Object.keys(dailyData).sort().slice(-7);
        
        // Generate last 7 days if empty
        if (dates.length === 0) {
            for(let i=6; i>=0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                dates.push(d.toISOString().split('T')[0]);
            }
        }
        
        const completed = dates.map(d => dailyData[d]?.completed || 0);
        const missed = dates.map(d => dailyData[d]?.missed || 0);

        new Chart(document.getElementById('habitBarChart'), {
            type: 'bar',
            data: {
                labels: dates.map(d => new Date(d).toLocaleDateString('en', { weekday: 'short' })),
                datasets: [
                    {
                        label: 'Completed',
                        data: completed,
                        backgroundColor: 'rgba(246, 195, 67, 0.7)',
                        borderRadius: 6,
                        borderSkipped: false,
                    },
                    {
                        label: 'Missed',
                        data: missed,
                        backgroundColor: 'rgba(239, 68, 68, 0.5)',
                        borderRadius: 6,
                        borderSkipped: false,
                    }
                ]
            },
            options: chartDefaults()
        });

        // Pie Chart — Distribution
        const dist = data.type_distribution || {};
        const distValues = [dist.study || 0, dist.normal || 0, dist.simple || 0];
        const isEmptyPie = distValues.every(v => v === 0);
        
        new Chart(document.getElementById('habitPieChart'), {
            type: 'doughnut',
            data: {
                labels: isEmptyPie ? ['No Habits'] : ['Study', 'Normal', 'Simple'],
                datasets: [{
                    data: isEmptyPie ? [1] : distValues,
                    backgroundColor: isEmptyPie ? ['rgba(255,255,255,0.05)'] : ['rgba(246,195,67,0.8)', 'rgba(59,130,246,0.8)', 'rgba(34,197,94,0.8)'],
                    borderColor: 'transparent',
                    borderWidth: 0,
                }]
            },
            options: {
                ...chartDefaults(),
                cutout: '65%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#8b8b9e', padding: 16, font: { size: 12 } }
                    }
                }
            }
        });
    } catch (e) { console.error('Chart error:', e); }
}

async function loadXPChart() {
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

        new Chart(document.getElementById('xpLineChart'), {
            type: 'line',
            data: {
                labels: dates.map(d => new Date(d).toLocaleDateString('en', { weekday: 'short' })),
                datasets: [{
                    label: 'XP Earned',
                    data: values,
                    borderColor: '#f6c343',
                    backgroundColor: 'rgba(246, 195, 67, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#f6c343',
                    pointBorderColor: '#0a0a0f',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                }]
            },
            options: chartDefaults()
        });
    } catch (e) { console.error(e); }
}

async function loadHeatmap() {
    try {
        const data = await API.get('/calendar/heatmap');
        const container = document.getElementById('heatmapContainer');
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();

        // Current month days
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay();

        let html = '';
        // Day labels
        const dayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        dayLabels.forEach(d => {
            html += `<div style="text-align:center;font-size:0.65rem;color:var(--text-muted);padding:2px 0">${d}</div>`;
        });

        // Empty cells for offset
        for (let i = 0; i < firstDay; i++) {
            html += `<div></div>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayData = data[dateStr];
            let levelClass = '';

            if (dayData) {
                const ratio = dayData.total > 0 ? dayData.completed / dayData.total : 0;
                if (dayData.missed > dayData.completed) levelClass = 'missed';
                else if (ratio >= 1) levelClass = 'level-4';
                else if (ratio >= 0.75) levelClass = 'level-3';
                else if (ratio >= 0.5) levelClass = 'level-2';
                else if (ratio > 0) levelClass = 'level-1';
            }

            html += `<div class="heatmap-cell ${levelClass}" title="${dateStr}"></div>`;
        }

        container.innerHTML = html;
    } catch (e) { console.error(e); }
}

let lbChartInstance = null;

async function loadLeaderboard(period = 'weekly') {
    try {
        const [data, globalStats] = await Promise.all([
            API.get(`/users/leaderboard?period=${period}&limit=20`),
            API.get('/users/global-stats').catch(() => null)
        ]);
        const list = document.getElementById('leaderboardList');

        // Update global rank banner
        if (globalStats) {
            document.getElementById('lbMyRank').textContent = `#${globalStats.my_rank || '?'}`;
            document.getElementById('lbTotalUsers').textContent = globalStats.total_users || 0;
            document.getElementById('lbPercentile').textContent = `Top ${globalStats.percentile || 0}%`;
        }

        if (!data || data.length === 0) {
            list.innerHTML = '<div class="empty-state"><p>No users yet!</p></div>';
            return;
        }

        // Render leaderboard bar chart
        if (lbChartInstance) { try { lbChartInstance.destroy(); } catch(e){} }
        const top8 = data.slice(0, 8);
        const names = top8.map(u => u.is_current_user ? '⭐ You' : (u.name || 'User').substring(0, 10));
        const xps = top8.map(u => u.xp || 0);
        const colors = top8.map((u, i) => {
            if (u.is_current_user) return 'rgba(246,195,67,0.9)';
            if (i === 0) return 'rgba(255,215,0,0.7)';
            if (i === 1) return 'rgba(192,192,192,0.7)';
            if (i === 2) return 'rgba(205,127,50,0.7)';
            return 'rgba(139,92,246,0.5)';
        });

        lbChartInstance = new Chart(document.getElementById('lbBarChart'), {
            type: 'bar',
            data: { labels: names, datasets: [{ label: 'XP', data: xps, backgroundColor: colors, borderRadius: 5 }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#55556a', font: { size: 10 } } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#55556a', font: { size: 10 } } }
                }
            }
        });

        // Render ranked list with medals
        const rankColors = { Bronze: '#cd7f32', Silver: '#c0c0c0', Gold: '#ffd700', Elite: '#8b5cf6', Legend: '#ef4444' };
        list.innerHTML = data.map((user, i) => {
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
            const rc = rankColors[user.rank] || '#8b8b9e';
            return `
            <div class="lb-entry ${user.is_current_user ? 'current-user' : ''}" style="cursor:pointer" onclick="Utils.viewProfile('${user.id}')">
                <div class="lb-position ${i < 3 ? 'top-' + (i + 1) : ''}">${medal}</div>
                ${Utils.avatarHTML(user, 'sm')}
                <div class="lb-info">
                    <div class="lb-name">${Utils.escapeHtml(user.name)} ${user.is_current_user ? '⭐' : ''}</div>
                    <div class="lb-stats">${user.xp?.toLocaleString()} XP · Lv ${user.level} · 🔥 ${user.streak}</div>
                </div>
                <span class="badge" style="background:${rc}20;color:${rc};border:1px solid ${rc}40">${user.rank}</span>
            </div>`;
        }).join('');
    } catch (e) { console.error(e); }
}

function bindLeaderboardTabs() {
    document.querySelectorAll('.lb-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            loadLeaderboard(tab.dataset.period);
        });
    });
}

function chartDefaults() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false }
        },
        scales: {
            x: {
                grid: { color: 'rgba(255,255,255,0.04)' },
                ticks: { color: '#55556a', font: { size: 11 } }
            },
            y: {
                grid: { color: 'rgba(255,255,255,0.04)' },
                ticks: { color: '#55556a', font: { size: 11 } },
                beginAtZero: true
            }
        }
    };
}

async function loadTodayHabits() {
    try {
        const habits = await API.get('/habits/?active_only=true');
        const container = document.getElementById('todayHabitsList');

        if (!habits || habits.length === 0) {
            container.innerHTML = '<div class="empty-state" style="padding:16px"><div class="empty-icon">✅</div><p>No habits yet. <a href="habits.html" style="color:var(--gold-primary)">Create one!</a></p></div>';
            return;
        }

        const completed = habits.filter(h => h.today_status?.completed);
        const missed = habits.filter(h => h.today_status?.expired && !h.today_status?.completed);
        const pending = habits.filter(h => !h.today_status?.completed && !h.today_status?.expired);

        let html = `<div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap">`;
        html += `<span style="font-size:0.82rem;padding:4px 12px;border-radius:var(--radius-full);background:rgba(34,197,94,0.15);color:var(--success)">✅ ${completed.length} Done</span>`;
        html += `<span style="font-size:0.82rem;padding:4px 12px;border-radius:var(--radius-full);background:rgba(246,195,67,0.15);color:var(--warning)">⏳ ${pending.length} Pending</span>`;
        html += `<span style="font-size:0.82rem;padding:4px 12px;border-radius:var(--radius-full);background:rgba(239,68,68,0.15);color:var(--danger)">❌ ${missed.length} Missed</span>`;
        html += `</div>`;

        habits.slice(0, 8).forEach(h => {
            const done = h.today_status?.completed;
            const exp = h.today_status?.expired && !done;
            const icon = done ? '✅' : (exp ? '❌' : '⬜');
            const color = done ? 'var(--success)' : (exp ? 'var(--danger)' : 'var(--text-secondary)');
            const strike = exp ? 'text-decoration:line-through;opacity:0.5' : '';

            let timeInfo = '';
            const desc = h.description || '';
            const tm = desc.match(/\[TIME:(\d{2}:\d{2})-(\d{2}:\d{2})\]/);
            if (tm) {
                timeInfo = `<span style="font-size:0.7rem;color:${exp ? 'var(--danger)' : 'var(--warning)'}">${tm[1]}-${tm[2]}</span>`;
            }

            html += `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--bg-elevated);border-radius:var(--radius-md);border-left:3px solid ${color};${strike}">`;
            html += `<span>${icon}</span>`;
            html += `<span style="flex:1;font-size:0.85rem;font-weight:500">${Utils.escapeHtml(h.title)}</span>`;
            html += timeInfo;
            html += `<span style="font-size:0.75rem;color:var(--text-muted)">${done ? `+${h.xp_reward} XP` : (exp ? '0 XP' : `+${h.xp_reward}`)}</span>`;
            html += `</div>`;
        });

        if (habits.length > 8) {
            html += `<a href="habits.html" style="display:block;text-align:center;font-size:0.82rem;color:var(--gold-primary);padding:8px;margin-top:4px">View all ${habits.length} habits →</a>`;
        }

        container.innerHTML = html;
    } catch (e) {
        console.error('Today habits error:', e);
        const container = document.getElementById('todayHabitsList');
        if (container) container.innerHTML = '<div class="empty-state" style="padding:16px"><p>Could not load habits</p></div>';
    }
}

function listenForRealtimeUpdates() {
    document.addEventListener('HabitNet:xp', (e) => {
        loadStats();
        loadTodayHabits();
        Utils.toast(`+${e.detail.amount} XP: ${e.detail.description}`, 'success');
    });
}
