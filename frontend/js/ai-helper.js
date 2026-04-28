/* AI Helper Logic */
let aiSending = false;

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    const input = document.getElementById('aiInput');
    const sendBtn = document.getElementById('aiSendBtn');

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });

    document.querySelectorAll('.quick-action').forEach(btn => {
        btn.addEventListener('click', () => {
            const cat = btn.dataset.cat;
            document.getElementById('aiCategory').value = cat === 'quiz' ? 'general' : cat;
            if (cat === 'quiz') {
                input.value = 'Generate a quiz about ';
            }
            input.focus();
        });
    });
});

function addMessage(type, content) {
    const messages = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `message ${type}`;
    if (type === 'ai') {
        div.innerHTML = formatAIResponse(content);
    } else {
        div.textContent = content;
    }
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    return div;
}

function showTyping() {
    const messages = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = 'typing-indicator';
    div.id = 'typing';
    div.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
}

function removeTyping() {
    const el = document.getElementById('typing');
    if (el) el.remove();
}

async function sendMessage() {
    if (aiSending) return;
    const input = document.getElementById('aiInput');
    const query = input.value.trim();
    if (!query) return;

    const category = document.getElementById('aiCategory').value;
    aiSending = true;

    // Add user message
    addMessage('user', query);
    input.value = '';
    input.disabled = true;
    document.getElementById('aiSendBtn').disabled = true;

    showTyping();

    try {
        let data;
        if (query.toLowerCase().includes('quiz') || query.toLowerCase().includes('generate quiz')) {
            const topic = query.replace(/generate\s*a?\s*quiz\s*(about|on|for)?\s*/i, '').trim() || 'General Knowledge';
            data = await API.post('/ai/quiz', { topic, difficulty: 'medium', count: 5 });
            removeTyping();

            // Parse and display quiz nicely
            let quizHtml = `<strong>📝 Quiz: ${Utils.escapeHtml(data.topic || topic)}</strong><br><br>`;
            try {
                const questions = typeof data.quiz === 'string' ? JSON.parse(data.quiz) : data.quiz;
                if (Array.isArray(questions)) {
                    questions.forEach((q, i) => {
                        quizHtml += `<strong>Q${i+1}:</strong> ${Utils.escapeHtml(q.question)}<br>`;
                        if (q.options) {
                            q.options.forEach((opt, j) => {
                                const letter = String.fromCharCode(65 + j);
                                const isCorrect = j === q.correct_answer;
                                quizHtml += `&nbsp;&nbsp;${letter}) ${Utils.escapeHtml(opt)}${isCorrect ? ' ✅' : ''}<br>`;
                            });
                        }
                        if (q.explanation) quizHtml += `<em>${Utils.escapeHtml(q.explanation)}</em><br>`;
                        quizHtml += '<br>';
                    });
                } else {
                    quizHtml += Utils.escapeHtml(typeof data.quiz === 'string' ? data.quiz : JSON.stringify(data.quiz));
                }
            } catch(e) {
                quizHtml += Utils.escapeHtml(typeof data.quiz === 'string' ? data.quiz : JSON.stringify(data.quiz));
            }
            addMessage('ai', quizHtml);
        } else {
            data = await API.post('/ai/ask', { query, category });
            removeTyping();
            addMessage('ai', data.response || 'No response received');
        }
    } catch (e) {
        removeTyping();
        addMessage('ai', `⚠️ Error: ${e.message || 'Something went wrong. Please try again.'}`);
    }

    aiSending = false;
    input.disabled = false;
    document.getElementById('aiSendBtn').disabled = false;
    input.focus();
}

function formatAIResponse(text) {
    if (!text) return '';
    // If it's already HTML (contains tags), return as-is
    if (text.includes('<strong>') || text.includes('<br>')) return text;
    
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/```(\w*)\n?([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/^### (.+)$/gm, '<strong style="font-size:1rem">$1</strong>')
        .replace(/^## (.+)$/gm, '<strong style="font-size:1.05rem">$1</strong>')
        .replace(/^# (.+)$/gm, '<strong style="font-size:1.1rem">$1</strong>')
        .replace(/^- (.+)$/gm, '• $1')
        .replace(/^\d+\. (.+)$/gm, (m, p1, off, str) => m)
        .replace(/\n/g, '<br>');
}
