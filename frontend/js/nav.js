/* ============================================================
   HabitNet — Sidebar Navigation Component
   ============================================================ */

const Nav = {
    currentPage: '',

    getTitleForLevel(level) {
        const titles = {1:'Beginner',5:'Apprentice',10:'Rising Star',15:'Dedicated',20:'Warrior',25:'Champion',30:'Master',35:'Grand Master',40:'Legend',45:'Mythic',50:'Immortal'};
        let title = 'Beginner';
        for (const [lv, t] of Object.entries(titles)) { if (level >= parseInt(lv)) title = t; }
        return title;
    },

    init() {
        this.currentPage = window.location.pathname.split('/').pop().replace('.html', '') || 'dashboard';
        this.render();
        this.bindEvents();
        this.updateNotificationBadge();
    },

    render() {
        const user = Utils.getUser();
        const sidebar = document.createElement('div');
        sidebar.id = 'sidebar';
        sidebar.className = 'sidebar';
        sidebar.innerHTML = `
            <div class="sidebar-toggle" id="sidebarToggle">◀</div>
            <div class="sidebar-brand">
                <img src="assets/logo.png" alt="HabitNet" style="width:36px;height:36px;border-radius:8px;flex-shrink:0">
                <span class="brand-text">HabitNet</span>
            </div>
            <nav class="sidebar-nav">
                <div class="nav-section-label">Main</div>
                <a href="dashboard.html" class="nav-item ${this.currentPage === 'dashboard' ? 'active' : ''}" data-page="dashboard">
                    <span class="nav-icon">📊</span>
                    <span class="nav-text">Dashboard</span>
                </a>
                <a href="habits.html" class="nav-item ${this.currentPage === 'habits' ? 'active' : ''}" data-page="habits">
                    <span class="nav-icon">✅</span>
                    <span class="nav-text">Habits</span>
                </a>
                <a href="calendar.html" class="nav-item ${this.currentPage === 'calendar' ? 'active' : ''}" data-page="calendar">
                    <span class="nav-icon">📅</span>
                    <span class="nav-text">Calendar</span>
                </a>
                <a href="study-zone.html" class="nav-item ${this.currentPage === 'study-zone' ? 'active' : ''}" data-page="study-zone">
                    <span class="nav-icon">📚</span>
                    <span class="nav-text">Study Zone</span>
                </a>

                <div class="nav-section-label">Tools</div>
                <a href="ai-helper.html" class="nav-item ${this.currentPage === 'ai-helper' ? 'active' : ''}" data-page="ai-helper">
                    <span class="nav-icon">🤖</span>
                    <span class="nav-text">AI Helper</span>
                </a>
                <a href="boards.html" class="nav-item ${this.currentPage === 'boards' ? 'active' : ''}" data-page="boards">
                    <span class="nav-icon">🎨</span>
                    <span class="nav-text">Boards</span>
                </a>

                <div class="nav-section-label">Social</div>
                <a href="friends.html" class="nav-item ${this.currentPage === 'friends' ? 'active' : ''}" data-page="friends">
                    <span class="nav-icon">👥</span>
                    <span class="nav-text">Friend Zone</span>
                </a>
                <a href="comparison.html" class="nav-item ${this.currentPage === 'comparison' ? 'active' : ''}" data-page="comparison">
                    <span class="nav-icon">🏆</span>
                    <span class="nav-text">Comparison</span>
                </a>
                <a href="chat.html" class="nav-item ${this.currentPage === 'chat' ? 'active' : ''}" data-page="chat">
                    <span class="nav-icon">💬</span>
                    <span class="nav-text">Chat</span>
                    <span class="nav-badge" id="chatBadge" style="display:none">0</span>
                </a>

                <div class="nav-section-label">Account</div>
                <a href="profile.html" class="nav-item ${this.currentPage === 'profile' ? 'active' : ''}" data-page="profile">
                    <span class="nav-icon">⚙️</span>
                    <span class="nav-text">Profile</span>
                </a>
            </nav>
            <div class="sidebar-user" id="sidebarUser">
                ${Utils.avatarHTML(user)}
                <div class="user-info">
                    <div class="user-name">${user?.name || 'User'}</div>
                    <div class="user-rank ${Utils.rankClass(user?.rank)}">${user?.rank || 'Bronze'} · Lv ${user?.level || 1}</div>
                    <div style="font-size:0.68rem;color:var(--gold-primary);font-style:italic">✨ ${this.getTitleForLevel(user?.level || 1)}</div>
                </div>
                <div class="nav-icon" style="cursor:pointer;font-size:1rem" id="notifBtn" title="Notifications">🔔</div>
            </div>
        `;

        // Mobile header
        const mobileHeader = document.createElement('div');
        mobileHeader.className = 'mobile-header';
        mobileHeader.innerHTML = `
            <div class="mobile-menu-btn" id="mobileMenuBtn">☰</div>
            <div style="display:flex;align-items:center;gap:8px">
                <img src="assets/logo.png" alt="HabitNet" style="width:28px;height:28px;border-radius:6px">
                <span style="font-weight:800;background:var(--gold-gradient);-webkit-background-clip:text;-webkit-text-fill-color:transparent">HabitNet</span>
            </div>
            <div style="cursor:pointer;font-size:1.2rem" id="mobileNotifBtn">🔔</div>
        `;

        // Overlay
        const overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        overlay.id = 'sidebarOverlay';

        // Notification panel
        const notifPanel = document.createElement('div');
        notifPanel.className = 'notification-panel';
        notifPanel.id = 'notifPanel';
        notifPanel.innerHTML = `
            <div class="notification-panel-header">
                <h3>Notifications</h3>
                <div class="flex gap-sm">
                    <button class="btn btn-sm btn-secondary" id="markAllReadBtn">Mark all read</button>
                    <div class="modal-close" id="closeNotifBtn">✕</div>
                </div>
            </div>
            <div class="notification-list" id="notifList">
                <div class="empty-state">
                    <div class="empty-icon">🔔</div>
                    <h3>No notifications</h3>
                    <p>You're all caught up!</p>
                </div>
            </div>
        `;

        document.body.prepend(notifPanel);
        document.body.prepend(overlay);
        document.body.prepend(mobileHeader);
        document.body.prepend(sidebar);
    },

    bindEvents() {
        // Sidebar toggle
        document.getElementById('sidebarToggle')?.addEventListener('click', () => {
            const sidebar = document.getElementById('sidebar');
            sidebar.classList.toggle('collapsed');
            document.querySelector('.main-content')?.classList.toggle('sidebar-collapsed');
            const toggle = document.getElementById('sidebarToggle');
            toggle.textContent = sidebar.classList.contains('collapsed') ? '▶' : '◀';
        });

        // Mobile menu
        document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
            document.getElementById('sidebar')?.classList.add('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.add('active');
        });

        document.getElementById('sidebarOverlay')?.addEventListener('click', () => {
            document.getElementById('sidebar')?.classList.remove('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.remove('active');
        });

        // Notification panel
        const openNotif = () => {
            document.getElementById('notifPanel')?.classList.add('open');
            this.loadNotifications();
        };
        document.getElementById('notifBtn')?.addEventListener('click', openNotif);
        document.getElementById('mobileNotifBtn')?.addEventListener('click', openNotif);

        document.getElementById('closeNotifBtn')?.addEventListener('click', () => {
            document.getElementById('notifPanel')?.classList.remove('open');
        });

        document.getElementById('markAllReadBtn')?.addEventListener('click', async () => {
            try {
                await API.put('/notifications/read-all');
                this.loadNotifications();
                this.updateNotificationBadge();
            } catch (e) { console.error(e); }
        });
    },

    async loadNotifications() {
        try {
            const notifications = await API.get('/notifications/');
            const list = document.getElementById('notifList');
            if (!notifications || notifications.length === 0) {
                list.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-icon">🔔</div>
                        <h3>No notifications</h3>
                        <p>You're all caught up!</p>
                    </div>`;
                return;
            }

            list.innerHTML = notifications.map(n => `
                <div class="notification-item ${n.is_read ? '' : 'unread'}" data-id="${n.id}">
                    <div class="notif-title">${Utils.escapeHtml(n.title)}</div>
                    <div class="notif-body">${Utils.escapeHtml(n.body || '')}</div>
                    <div class="notif-time">${Utils.timeAgo(n.created_at)}</div>
                </div>
            `).join('');

            // Mark as read on click
            list.querySelectorAll('.notification-item.unread').forEach(item => {
                item.addEventListener('click', async () => {
                    await API.put(`/notifications/${item.dataset.id}/read`);
                    item.classList.remove('unread');
                    this.updateNotificationBadge();
                });
            });
        } catch (e) { console.error(e); }
    },

    async updateNotificationBadge() {
        try {
            const data = await API.get('/notifications/unread/count');
            const count = data?.count || 0;
            // Could add badge indicator to notif button
        } catch (e) { /* silent */ }
    }
};

// Auto-init when DOM ready
document.addEventListener('DOMContentLoaded', () => {
    if (Utils.isLoggedIn() && !window.location.pathname.includes('index.html')) {
        Nav.init();
    }
});

window.Nav = Nav;
