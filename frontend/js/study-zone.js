/* Study Zone Logic */
let studyInterval = null, studySeconds = 0, sessionId = null, cameraStream = null;

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    loadStudyHistory();
    checkActiveSession();

    document.getElementById('startStudy').addEventListener('click', startSession);
    document.getElementById('pauseStudy').addEventListener('click', pauseSession);
    document.getElementById('stopStudy').addEventListener('click', endSession);
    document.getElementById('cameraCheck').addEventListener('change', toggleCamera);
});

async function checkActiveSession() {
    try {
        const active = await API.get('/study/active');
        if (active) {
            sessionId = active.id;
            const started = new Date(active.started_at);
            studySeconds = Math.floor((Date.now() - started.getTime()) / 1000);
            if (active.status === 'active') startCounting();
            if (active.camera_used) {
                document.getElementById('cameraCheck').checked = true;
                toggleCamera();
            }
        }
    } catch (e) { /* No active session */ }
}

async function startSession() {
    try {
        const cameraUsed = document.getElementById('cameraCheck').checked;
        const result = await API.post('/study/start', { camera_used: cameraUsed });
        sessionId = result.id;
        studySeconds = 0;
        startCounting();
        Utils.toast('Study session started! Focus! 📚', 'success');
    } catch (e) { Utils.toast(e.message, 'error'); }
}

function startCounting() {
    document.getElementById('startStudy').style.display = 'none';
    document.getElementById('pauseStudy').style.display = '';
    document.getElementById('stopStudy').style.display = '';
    document.getElementById('timerCircle').classList.add('active');
    document.getElementById('studyStatus').textContent = 'Studying...';

    studyInterval = setInterval(() => {
        studySeconds++;
        updateStudyDisplay();
    }, 1000);
}

function pauseSession() {
    if (studyInterval) {
        clearInterval(studyInterval);
        studyInterval = null;
        document.getElementById('pauseStudy').textContent = '▶ Resume';
        document.getElementById('studyStatus').textContent = 'Paused';
        API.post(`/study/${sessionId}/pause`).catch(() => {});
    } else {
        studyInterval = setInterval(() => { studySeconds++; updateStudyDisplay(); }, 1000);
        document.getElementById('pauseStudy').textContent = '⏸ Pause';
        document.getElementById('studyStatus').textContent = 'Studying...';
        API.post(`/study/${sessionId}/resume`).catch(() => {});
    }
}

async function endSession() {
    clearInterval(studyInterval);
    studyInterval = null;

    try {
        const result = await API.post(`/study/${sessionId}/end`);
        Utils.toast(`${result.message}`, 'success');
        stopCamera();

        document.getElementById('startStudy').style.display = '';
        document.getElementById('pauseStudy').style.display = 'none';
        document.getElementById('stopStudy').style.display = 'none';
        document.getElementById('timerCircle').classList.remove('active');
        document.getElementById('studyStatus').textContent = 'Session complete!';

        sessionId = null;
        studySeconds = 0;
        loadStudyHistory();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

function updateStudyDisplay() {
    const h = Math.floor(studySeconds / 3600);
    const m = Math.floor((studySeconds % 3600) / 60);
    const s = studySeconds % 60;
    document.getElementById('studyTime').textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

async function toggleCamera() {
    const checked = document.getElementById('cameraCheck').checked;
    const container = document.getElementById('cameraContainer');

    if (checked) {
        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            document.getElementById('cameraVideo').srcObject = cameraStream;
            container.style.display = 'block';
        } catch (e) {
            Utils.toast('Camera access denied', 'error');
            document.getElementById('cameraCheck').checked = false;
        }
    } else {
        stopCamera();
    }
}

function stopCamera() {
    if (cameraStream) {
        cameraStream.getTracks().forEach(t => t.stop());
        cameraStream = null;
    }
    document.getElementById('cameraContainer').style.display = 'none';
    document.getElementById('cameraCheck').checked = false;
}

async function loadStudyHistory() {
    try {
        const history = await API.get('/study/history');
        const container = document.getElementById('sessionHistory');

        let totalSessions = 0, totalMin = 0, totalXP = 0;
        (history || []).forEach(s => {
            totalSessions++;
            totalMin += s.duration_minutes || 0;
            totalXP += s.xp_earned || 0;
        });

        document.getElementById('totalSessions').textContent = totalSessions;
        document.getElementById('totalMinutes').textContent = totalMin;
        document.getElementById('totalStudyXP').textContent = totalXP;

        if (!history || history.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No sessions yet. Start studying!</p></div>';
            return;
        }

        container.innerHTML = history.slice(0, 10).map(s => `
            <div class="session-item">
                <span>📚</span>
                <div style="flex:1">
                    <div style="font-weight:600;font-size:0.9rem">${Utils.formatDuration(s.duration_minutes)}</div>
                    <div class="session-date">${Utils.formatDate(s.created_at)}</div>
                </div>
                <span style="font-weight:700;color:var(--gold-primary)">+${s.xp_earned} XP</span>
                ${s.camera_used ? '<span title="Camera used">📷</span>' : ''}
            </div>
        `).join('');
    } catch (e) { console.error(e); }
}
