/* ============================================================
   HabitNet — Shared Utilities
   ============================================================ */

const Utils = {
    /**
     * Show toast notification
     */
    toast(message, type = 'info') {
        let container = document.querySelector('.toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'toast-container';
            document.body.appendChild(container);
        }

        const icons = {
            success: '✓',
            error: '✕',
            warning: '⚠',
            info: 'ℹ'
        };

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <span style="font-size:1.1rem">${icons[type] || icons.info}</span>
            <span style="flex:1;font-size:0.88rem">${message}</span>
        `;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('removing');
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    },

    /**
     * Format date relative to now
     */
    timeAgo(dateStr) {
        const date = new Date(dateStr);
        const now = new Date();
        const seconds = Math.floor((now - date) / 1000);

        if (seconds < 60) return 'just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
        return date.toLocaleDateString();
    },

    /**
     * Format date as readable
     */
    formatDate(dateStr) {
        return new Date(dateStr).toLocaleDateString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric'
        });
    },

    /**
     * Format time
     */
    formatTime(dateStr) {
        return new Date(dateStr).toLocaleTimeString('en-US', {
            hour: '2-digit', minute: '2-digit'
        });
    },

    /**
     * Format duration in minutes to human readable
     */
    formatDuration(minutes) {
        if (minutes < 60) return `${minutes}m`;
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    },

    /**
     * Get rank CSS class
     */
    rankClass(rank) {
        return `rank-${(rank || 'bronze').toLowerCase()}`;
    },

    /**
     * Get stored user
     */
    getUser() {
        try {
            return JSON.parse(localStorage.getItem('HabitNet_user') || 'null');
        } catch { return null; }
    },

    /**
     * Save user data
     */
    saveUser(user) {
        localStorage.setItem('HabitNet_user', JSON.stringify(user));
    },

    /**
     * Check if logged in
     */
    isLoggedIn() {
        return !!localStorage.getItem('HabitNet_token');
    },

    /**
     * Require auth — redirect if not logged in
     */
    requireAuth() {
        if (!this.isLoggedIn()) {
            window.location.href = '/frontend/index.html';
            return false;
        }
        return true;
    },

    /**
     * Logout
     */
    logout() {
        localStorage.removeItem('HabitNet_token');
        localStorage.removeItem('HabitNet_user');
        window.location.href = '/frontend/index.html';
    },

    /**
     * Avatar HTML helper
     */
    avatarHTML(user, size = '') {
        const sizeClass = size ? `avatar-${size}` : '';
        if (user?.avatar_url) {
            return `<img src="${user.avatar_url}" class="avatar ${sizeClass}" alt="${user.name || ''}">`;
        }
        const initial = (user?.name || '?')[0].toUpperCase();
        const placeholderClass = size ? `avatar-placeholder avatar-${size}` : 'avatar-placeholder';
        return `<div class="${placeholderClass}" style="width:${size === 'lg' ? '56px' : size === 'xl' ? '80px' : size === 'sm' ? '32px' : '40px'};height:${size === 'lg' ? '56px' : size === 'xl' ? '80px' : size === 'sm' ? '32px' : '40px'};font-size:${size === 'xl' ? '2rem' : size === 'lg' ? '1.4rem' : '1rem'}">${initial}</div>`;
    },

    /**
     * XP for level
     */
    xpForLevel(level) {
        return Math.floor(100 * Math.pow(1.5, level - 1));
    },

    /**
     * Level progress percentage
     */
    levelProgress(xp, level) {
        const current = this.xpForLevel(level);
        const prev = level > 1 ? this.xpForLevel(level - 1) : 0;
        if (current - prev <= 0) return 0;
        return Math.min(100, ((xp - prev) / (current - prev)) * 100);
    },

    /**
     * Escape HTML
     */
    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    /**
     * Show modal
     */
    showModal(id) {
        document.getElementById(id)?.classList.add('active');
    },

    /**
     * Hide modal
     */
    hideModal(id) {
        document.getElementById(id)?.classList.remove('active');
    },

    /**
     * Debounce
     */
    debounce(fn, ms = 300) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    },

    /**
     * View user profile popup
     */
    async viewProfile(userId) {
        try {
            const user = await API.get(`/users/profile/${userId}`);
            const titles = {1:'Beginner',5:'Apprentice',10:'Rising Star',15:'Dedicated',20:'Warrior',25:'Champion',30:'Master',35:'Grand Master',40:'Legend',45:'Mythic',50:'Immortal'};
            let title = 'Beginner';
            for (const [lv, t] of Object.entries(titles)) { if (user.level >= parseInt(lv)) title = t; }

            // Remove existing popup
            document.getElementById('profilePopup')?.remove();

            const popup = document.createElement('div');
            popup.id = 'profilePopup';
            popup.className = 'modal-overlay active';
            popup.onclick = (e) => { if (e.target === popup) popup.remove(); };
            popup.innerHTML = `
                <div class="modal" style="text-align:center;max-width:400px">
                    <div class="modal-header">
                        <h2>${user.is_self ? 'Your Profile' : 'Player Profile'}</h2>
                        <div class="modal-close" onclick="document.getElementById('profilePopup').remove()">✕</div>
                    </div>
                    <div style="margin-bottom:16px">
                        ${this.avatarHTML(user, 'xl')}
                    </div>
                    <div style="font-size:1.3rem;font-weight:800">${this.escapeHtml(user.name)}</div>
                    <div style="font-size:0.8rem;color:var(--gold-primary);font-style:italic;margin:2px 0">✨ ${title}</div>
                    <div style="margin:8px 0"><span class="badge badge-gold ${this.rankClass(user.rank)}">${user.rank} · Level ${user.level}</span></div>
                    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0">
                        <div style="background:var(--bg-card);padding:10px;border-radius:var(--radius-md);border:1px solid var(--border-default)">
                            <div style="font-size:1.1rem;font-weight:700;color:var(--gold-primary)">${(user.xp || 0).toLocaleString()}</div>
                            <div style="font-size:0.68rem;color:var(--text-muted)">XP</div>
                        </div>
                        <div style="background:var(--bg-card);padding:10px;border-radius:var(--radius-md);border:1px solid var(--border-default)">
                            <div style="font-size:1.1rem;font-weight:700;color:var(--gold-primary)">${user.streak || 0}</div>
                            <div style="font-size:0.68rem;color:var(--text-muted)">Streak</div>
                        </div>
                        <div style="background:var(--bg-card);padding:10px;border-radius:var(--radius-md);border:1px solid var(--border-default)">
                            <div style="font-size:1.1rem;font-weight:700;color:var(--gold-primary)">${user.badges_count || 0}</div>
                            <div style="font-size:0.68rem;color:var(--text-muted)">Badges</div>
                        </div>
                    </div>
                    <div style="font-size:0.8rem;color:var(--text-secondary)">
                        Best Streak: ${user.best_streak || 0} · Discipline: ${user.discipline_score || 0}%
                    </div>
                </div>
            `;
            document.body.appendChild(popup);
        } catch (e) {
            this.toast('Could not load profile', 'error');
        }
    }
};

window.Utils = Utils;
