/* ============================================================
   HabitNet — Supabase Realtime Integration
   ============================================================ */

const Realtime = {
    client: null,
    channels: {},

    init() {
        // Using Supabase JS CDN client
        if (typeof supabase !== 'undefined' && window.supabase) {
            this.client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
        } else {
            console.warn('Supabase client not loaded. Realtime features disabled.');
            return;
        }

        const user = Utils.getUser();
        if (!user) return;

        this.subscribeToNotifications(user.id);
        this.subscribeToMessages(user.id);
        this.subscribeToXpLogs(user.id);
        this.subscribeToBattles(user.id);
        this.subscribeToFriendRequests(user.id);
    },

    subscribeToNotifications(userId) {
        this.channels.notifications = this.client
            .channel('notifications')
            .on('postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
                (payload) => {
                    const n = payload.new;
                    Utils.toast(`${n.title}: ${n.body || ''}`, 'info');
                    Nav.updateNotificationBadge();
                    document.dispatchEvent(new CustomEvent('HabitNet:notification', { detail: n }));
                }
            )
            .subscribe();
    },

    subscribeToMessages(userId) {
        this.channels.messages = this.client
            .channel('messages')
            .on('postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` },
                (payload) => {
                    const msg = payload.new;
                    document.dispatchEvent(new CustomEvent('HabitNet:message', { detail: msg }));
                    
                    // Update chat badge
                    const badge = document.getElementById('chatBadge');
                    if (badge) {
                        const count = parseInt(badge.textContent || '0') + 1;
                        badge.textContent = count;
                        badge.style.display = 'block';
                    }
                }
            )
            .subscribe();
    },

    subscribeToXpLogs(userId) {
        this.channels.xp = this.client
            .channel('xp_logs')
            .on('postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'xp_logs', filter: `user_id=eq.${userId}` },
                (payload) => {
                    const xp = payload.new;
                    document.dispatchEvent(new CustomEvent('HabitNet:xp', { detail: xp }));
                }
            )
            .subscribe();
    },

    subscribeToBattles(userId) {
        this.channels.battles = this.client
            .channel('battles')
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'battles' },
                (payload) => {
                    const battle = payload.new;
                    if (battle.creator_id === userId || battle.opponent_id === userId) {
                        document.dispatchEvent(new CustomEvent('HabitNet:battle', { detail: battle }));
                    }
                }
            )
            .subscribe();
    },

    subscribeToFriendRequests(userId) {
        this.channels.friendRequests = this.client
            .channel('friend_requests')
            .on('postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'friend_requests', filter: `to_user_id=eq.${userId}` },
                (payload) => {
                    document.dispatchEvent(new CustomEvent('HabitNet:friend_request', { detail: payload.new }));
                }
            )
            .subscribe();
    },

    subscribeToHabitLogs() {
        // Subscribe to friend habit logs for activity feed
        this.channels.habitLogs = this.client
            .channel('habit_logs_feed')
            .on('postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'habit_logs' },
                (payload) => {
                    document.dispatchEvent(new CustomEvent('HabitNet:habit_log', { detail: payload.new }));
                }
            )
            .subscribe();
    },

    destroy() {
        Object.values(this.channels).forEach(ch => {
            if (ch && this.client) {
                this.client.removeChannel(ch);
            }
        });
        this.channels = {};
    }
};

// Init on page load
document.addEventListener('DOMContentLoaded', () => {
    if (Utils.isLoggedIn()) {
        Realtime.init();
    }
});

window.Realtime = Realtime;
