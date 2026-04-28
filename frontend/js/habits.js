/* ============================================================
   HabitNet — Habits Page Logic
   ============================================================ */
let currentFilter = 'all';
let timerInterval = null;
let timerSeconds = 0;
let timerHabitId = null;
let timerRunning = false;

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    loadHabits();
    bindEvents();
});

function bindEvents() {
    document.getElementById('createHabitBtn').addEventListener('click', () => Utils.showModal('createHabitModal'));
    document.getElementById('habitForm').addEventListener('submit', createHabit);

    // Filters
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            loadHabits();
        });
    });

    // Type change listener removed as AI determines type automatically

    // Timer
    document.getElementById('timerStartBtn').addEventListener('click', startTimer);
    document.getElementById('timerPauseBtn').addEventListener('click', pauseTimer);
    document.getElementById('timerStopBtn').addEventListener('click', stopTimer);
}

async function loadHabits() {
    try {
        const habits = await API.get('/habits/?active_only=true');
        const list = document.getElementById('habitList');

        const filtered = currentFilter === 'all' ? habits : habits.filter(h => h.type === currentFilter);

        if (!filtered || filtered.length === 0) {
            list.innerHTML = `<div class="empty-state"><div class="empty-icon">✅</div><h3>No habits found</h3><p>${currentFilter !== 'all' ? 'No ' + currentFilter + ' habits' : 'Create your first habit!'}</p></div>`;
            return;
        }

        list.innerHTML = filtered.map(h => {
            const isCompleted = h.today_status?.completed;
            const isExpired = h.today_status?.expired;
            const typeClass = `type-${h.type}`;
            
            let timeBadge = '';
            let rawDesc = h.description || '';
            const timeMatch = rawDesc.match(/\[TIME:(\d{2}:\d{2})-(\d{2}:\d{2})\]/);
            if (timeMatch) {
                if (isExpired && !isCompleted) {
                    timeBadge = `<span style="font-size:0.75rem;color:var(--danger);font-weight:700">❌ MISSED (${timeMatch[1]} - ${timeMatch[2]})</span>`;
                } else if (isCompleted) {
                    timeBadge = `<span style="font-size:0.75rem;color:var(--success);font-weight:700">✅ ${timeMatch[1]} - ${timeMatch[2]}</span>`;
                } else {
                    timeBadge = `<span style="font-size:0.75rem;color:var(--warning);font-weight:700">⏱ ${timeMatch[1]} - ${timeMatch[2]}</span>`;
                }
            }

            const statusClass = isCompleted ? 'completed' : (isExpired ? 'expired' : '');

            return `
                <div class="habit-item ${statusClass}" data-id="${h.id}" data-type="${h.type}" style="${isExpired && !isCompleted ? 'opacity:0.6;border-color:var(--danger)' : ''}">
                    <div class="habit-check ${isCompleted ? 'completed' : ''} ${isExpired && !isCompleted ? 'expired' : ''}" data-habit="${h.id}" onclick="${isExpired && !isCompleted ? 'Utils.toast(\'Time window expired! This habit is marked as missed.\', \'error\')' : `toggleHabit('${h.id}', '${h.type}')`}" style="${isExpired && !isCompleted ? 'background:var(--danger);border-color:var(--danger);cursor:not-allowed' : ''}">
                        ${isCompleted ? '✓' : (isExpired ? '✗' : '')}
                    </div>
                    <div class="habit-info">
                        <div class="habit-title" style="${isExpired && !isCompleted ? 'text-decoration:line-through;color:var(--text-muted)' : ''}">${Utils.escapeHtml(h.title)}</div>
                        <div class="habit-meta">
                            <span class="habit-type-badge ${typeClass}">${h.type}</span>
                            <span style="font-size:0.75rem;color:var(--text-muted)">${h.frequency}</span>
                            ${h.target_duration ? `<span style="font-size:0.75rem;color:var(--text-muted)">⏱ ${h.target_duration}min</span>` : ''}
                            ${timeBadge}
                        </div>
                    </div>
                    <div class="habit-xp">${isExpired && !isCompleted ? '<span style="color:var(--danger)">0 XP</span>' : `+${h.xp_reward} XP`}</div>
                    <div class="habit-actions">
                        ${h.type === 'study' && !isCompleted && !isExpired ? `<button class="btn btn-sm btn-outline" onclick="openTimer('${h.id}', '${Utils.escapeHtml(h.title)}')">⏱ Timer</button>` : ''}
                        <button class="btn btn-sm btn-icon btn-secondary" onclick="deleteHabit('${h.id}')" title="Delete">🗑</button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        console.error(e);
        Utils.toast('Failed to load habits', 'error');
    }
}

async function createHabit(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('createHabitSubmitBtn');
    const originalText = submitBtn.textContent;
    
    try {
        submitBtn.textContent = 'Creating... ⚡';
        submitBtn.disabled = true;

        const data = {
            title: document.getElementById('habitTitle').value.trim(),
            description: document.getElementById('habitDesc').value.trim(),
            type: 'auto', // Backend will use AI to determine type
            frequency: document.getElementById('habitFrequency').value,
            time_of_day: document.getElementById('habitTimeOfDay').value,
            start_time: document.getElementById('habitStartTime').value,
            end_time: document.getElementById('habitEndTime').value,
            target_duration: parseInt(document.getElementById('habitDuration').value) || null
        };

        await API.post('/habits/', data);
        Utils.toast('Habit created! 🎯', 'success');
        Utils.hideModal('createHabitModal');
        document.getElementById('habitForm').reset();
        loadHabits();
    } catch (e) {
        Utils.toast(e.message, 'error');
    } finally {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

async function toggleHabit(habitId, type) {
    try {
        if (type === 'study') {
            // Open timer for study habits
            const habit = document.querySelector(`[data-id="${habitId}"]`);
            const title = habit?.querySelector('.habit-title')?.textContent || 'Study';
            openTimer(habitId, title);
            return;
        }

        const result = await API.post(`/habits/${habitId}/complete`, { duration_minutes: 0 });
        Utils.toast(result.message || 'Habit completed!', 'success');
        loadHabits();
    } catch (e) {
        Utils.toast(e.message, 'error');
    }
}

async function deleteHabit(habitId) {
    if (!confirm('Delete this habit?')) return;
    try {
        await API.delete(`/habits/${habitId}`);
        Utils.toast('Habit deleted', 'info');
        loadHabits();
    } catch (e) {
        Utils.toast(e.message, 'error');
    }
}

function openTimer(habitId, title) {
    timerHabitId = habitId;
    timerSeconds = 0;
    timerRunning = false;
    document.getElementById('timerHabitTitle').textContent = title;
    document.getElementById('timerDisplay').textContent = '00:00:00';
    document.getElementById('timerStartBtn').style.display = '';
    document.getElementById('timerPauseBtn').style.display = 'none';
    document.getElementById('timerStopBtn').style.display = 'none';
    Utils.showModal('timerModal');
}

function startTimer() {
    timerRunning = true;
    document.getElementById('timerStartBtn').style.display = 'none';
    document.getElementById('timerPauseBtn').style.display = '';
    document.getElementById('timerStopBtn').style.display = '';

    timerInterval = setInterval(() => {
        timerSeconds++;
        updateTimerDisplay();
    }, 1000);
}

function pauseTimer() {
    timerRunning = false;
    clearInterval(timerInterval);
    document.getElementById('timerPauseBtn').textContent = '▶ Resume';
    document.getElementById('timerPauseBtn').onclick = resumeTimer;
}

function resumeTimer() {
    timerRunning = true;
    timerInterval = setInterval(() => {
        timerSeconds++;
        updateTimerDisplay();
    }, 1000);
    document.getElementById('timerPauseBtn').textContent = '⏸ Pause';
    document.getElementById('timerPauseBtn').onclick = pauseTimer;
}

async function stopTimer() {
    clearInterval(timerInterval);
    timerRunning = false;
    const minutes = Math.floor(timerSeconds / 60);

    try {
        const result = await API.post(`/habits/${timerHabitId}/complete`, { duration_minutes: minutes });
        Utils.toast(`${result.message} (${minutes} min)`, 'success');
        Utils.hideModal('timerModal');
        loadHabits();
    } catch (e) {
        Utils.toast(e.message, 'error');
    }
}

function updateTimerDisplay() {
    const h = Math.floor(timerSeconds / 3600);
    const m = Math.floor((timerSeconds % 3600) / 60);
    const s = timerSeconds % 60;
    document.getElementById('timerDisplay').textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

    const xpEstimate = Math.floor(timerSeconds / 60) * 2;
    document.getElementById('timerXPPreview').textContent = `≈ ${xpEstimate} XP (${Math.floor(timerSeconds / 60)} min)`;
}
