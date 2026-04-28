/* Calendar Logic */
let currentMonth, currentYear, events = [], heatmapData = {};

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    const now = new Date();
    currentMonth = now.getMonth();
    currentYear = now.getFullYear();
    renderCalendar();
    document.getElementById('prevMonth').addEventListener('click', () => { currentMonth--; if (currentMonth < 0) { currentMonth = 11; currentYear--; } renderCalendar(); });
    document.getElementById('nextMonth').addEventListener('click', () => { currentMonth++; if (currentMonth > 11) { currentMonth = 0; currentYear++; } renderCalendar(); });
    document.getElementById('addEventBtn').addEventListener('click', () => Utils.showModal('addEventModal'));
    document.getElementById('eventForm').addEventListener('submit', createEvent);
});

async function renderCalendar() {
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    document.getElementById('monthTitle').textContent = `${monthNames[currentMonth]} ${currentYear}`;

    await Promise.all([loadEvents(), loadHeatmap()]);
    const grid = document.getElementById('calendarGrid');
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const today = new Date();

    let html = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => `<div class="calendar-day-label">${d}</div>`).join('');
    for (let i = 0; i < firstDay; i++) html += '<div class="calendar-day empty"></div>';

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${currentYear}-${String(currentMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        const isToday = today.getDate() === day && today.getMonth() === currentMonth && today.getFullYear() === currentYear;
        const hasEvent = events.some(e => e.event_date === dateStr);
        const heat = heatmapData[dateStr];
        let statusClass = '';
        if (heat) {
            if (heat.completed > 0 && heat.missed === 0) statusClass = 'completed';
            else if (heat.missed > heat.completed) statusClass = 'missed';
        }

        html += `<div class="calendar-day ${isToday ? 'today' : ''} ${hasEvent ? 'has-event' : ''} ${statusClass}" data-date="${dateStr}" onclick="selectDate('${dateStr}')">
            <span class="day-num">${day}</span>
        </div>`;
    }
    grid.innerHTML = html;
}

async function loadEvents() {
    try {
        events = await API.get(`/calendar/?month=${currentMonth+1}&year=${currentYear}`) || [];
    } catch (e) { events = []; }
}

async function loadHeatmap() {
    try {
        heatmapData = await API.get(`/calendar/heatmap?year=${currentYear}`) || {};
    } catch (e) { heatmapData = {}; }
}

function selectDate(dateStr) {
    const dayEvents = events.filter(e => e.event_date === dateStr);
    const list = document.getElementById('eventsList');
    if (dayEvents.length === 0) {
        list.innerHTML = `<div class="empty-state"><p>No events on ${Utils.formatDate(dateStr)}</p></div>`;
        return;
    }
    list.innerHTML = dayEvents.map(e => `
        <div class="event-item" style="border-left-color:${e.color || '#f6c343'}">
            <div class="event-title">${Utils.escapeHtml(e.title)}</div>
            ${e.event_time ? `<div class="event-time">${e.event_time}</div>` : ''}
            ${e.description ? `<div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px">${Utils.escapeHtml(e.description)}</div>` : ''}
            <button class="btn btn-sm btn-danger" style="margin-top:8px" onclick="deleteEvent('${e.id}')">Delete</button>
        </div>
    `).join('');
}

async function createEvent(e) {
    e.preventDefault();
    try {
        await API.post('/calendar/', {
            title: document.getElementById('eventTitle').value.trim(),
            description: document.getElementById('eventDesc').value.trim(),
            event_date: document.getElementById('eventDate').value,
            event_time: document.getElementById('eventTime').value || null,
            color: document.getElementById('eventColor').value
        });
        Utils.toast('Event created!', 'success');
        Utils.hideModal('addEventModal');
        document.getElementById('eventForm').reset();
        renderCalendar();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function deleteEvent(id) {
    try { await API.delete(`/calendar/${id}`); Utils.toast('Event deleted', 'info'); renderCalendar(); } catch (e) { Utils.toast(e.message, 'error'); }
}
