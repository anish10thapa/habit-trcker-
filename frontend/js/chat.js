/* Chat Logic */
let activeFriendId = null, pollInterval = null;

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    loadConversations();

    document.getElementById('sendMsgBtn').addEventListener('click', sendMessage);
    document.getElementById('msgInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendMessage(); });

    // Check URL params for direct chat
    const params = new URLSearchParams(window.location.search);
    const userId = params.get('user');
    if (userId) openChat(userId);

    // Listen for realtime messages
    document.addEventListener('HabitNet:message', (e) => {
        if (e.detail.sender_id === activeFriendId) {
            appendMessage(e.detail, false);
        }
        loadConversations();
    });
});

async function loadConversations() {
    try {
        const conversations = await API.get('/social/conversations');
        const container = document.getElementById('contactsList');
        if (!conversations || conversations.length === 0) {
            container.innerHTML = '<div class="empty-state" style="padding:20px"><p>No conversations. Add friends first!</p></div>';
            return;
        }
        container.innerHTML = conversations.map(c => {
            const f = c.friend;
            const lastMsg = c.last_message;
            return `<div class="contact-item ${activeFriendId === f.id ? 'active' : ''}" onclick="openChat('${f.id}')">
                ${Utils.avatarHTML(f, 'sm')}
                <div class="contact-info">
                    <div class="contact-name">${Utils.escapeHtml(f.name)}</div>
                    <div class="contact-last-msg">${lastMsg ? Utils.escapeHtml(lastMsg.content || '') : 'No messages yet'}</div>
                </div>
                <div class="contact-meta">
                    ${lastMsg ? `<div class="contact-time">${Utils.timeAgo(lastMsg.created_at)}</div>` : ''}
                    ${c.unread_count > 0 ? `<span class="contact-unread">${c.unread_count}</span>` : ''}
                </div>
            </div>`;
        }).join('');
    } catch (e) { console.error(e); }
}

async function openChat(friendId) {
    activeFriendId = friendId;
    document.getElementById('noChatMsg').style.display = 'none';
    const chatArea = document.getElementById('activeChatArea');
    chatArea.style.display = 'flex';

    // Get friend info from friends list
    try {
        const friends = await API.get('/social/friends');
        const friend = (friends || []).find(f => f.id === friendId);
        if (friend) {
            document.getElementById('chatName').textContent = friend.name;
            document.getElementById('chatAvatar').innerHTML = Utils.avatarHTML(friend, 'sm');
            document.getElementById('chatOnline').textContent = friend.last_active === new Date().toISOString().split('T')[0] ? '🟢 Online' : `Last seen ${Utils.timeAgo(friend.last_active)}`;
        }
    } catch (e) {}

    loadMessages(friendId);
    loadConversations(); // Refresh to update active state

    // Poll for new messages (fallback if realtime not configured)
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(() => loadMessages(friendId), 5000);
}

async function loadMessages(friendId) {
    try {
        const messages = await API.get(`/social/messages/${friendId}`);
        const body = document.getElementById('chatBody');
        const me = Utils.getUser()?.id;

        body.innerHTML = (messages || []).map(m => `
            <div class="msg ${m.sender_id === me ? 'sent' : 'received'}">
                ${Utils.escapeHtml(m.content)}
                <div class="msg-time">${Utils.formatTime(m.created_at)}</div>
            </div>
        `).join('');

        body.scrollTop = body.scrollHeight;
    } catch (e) { console.error(e); }
}

async function sendMessage() {
    const input = document.getElementById('msgInput');
    const content = input.value.trim();
    if (!content || !activeFriendId) return;

    input.value = '';
    try {
        await API.post('/social/messages', { receiver_id: activeFriendId, content });
        appendMessage({ content, sender_id: Utils.getUser()?.id, created_at: new Date().toISOString() }, true);
        loadConversations();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

function appendMessage(msg, isSent) {
    const body = document.getElementById('chatBody');
    const div = document.createElement('div');
    div.className = `msg ${isSent ? 'sent' : 'received'}`;
    div.innerHTML = `${Utils.escapeHtml(msg.content)}<div class="msg-time">${Utils.formatTime(msg.created_at)}</div>`;
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
}
