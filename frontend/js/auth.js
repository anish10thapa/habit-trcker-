/* ============================================================
   HabitNet — Auth Logic
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
    // If already logged in, redirect to dashboard
    if (Utils.isLoggedIn()) {
        window.location.href = 'dashboard.html';
        return;
    }

    // Tab switching
    const tabs = document.querySelectorAll('.auth-tab');
    const forms = document.querySelectorAll('.auth-form');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            forms.forEach(f => f.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(tab.dataset.form + 'Form').classList.add('active');
        });
    });

    // Login
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('loginBtn');
        btn.disabled = true;
        btn.textContent = 'Logging in...';

        try {
            const data = await API.post('/auth/login', {
                whatsapp_number: document.getElementById('loginPhone').value.trim(),
                password: document.getElementById('loginPassword').value
            });

            localStorage.setItem('HabitNet_token', data.token);
            Utils.saveUser(data.user);
            Utils.toast('Welcome back! 🎉', 'success');

            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 500);
        } catch (error) {
            Utils.toast(error.message || 'Login failed', 'error');
            btn.disabled = false;
            btn.textContent = 'Login';
        }
    });

    // Signup
    document.getElementById('signupForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('signupBtn');
        btn.disabled = true;
        btn.textContent = 'Creating account...';

        try {
            const data = await API.post('/auth/signup', {
                name: document.getElementById('signupName').value.trim(),
                whatsapp_number: document.getElementById('signupPhone').value.trim(),
                password: document.getElementById('signupPassword').value
            });

            localStorage.setItem('HabitNet_token', data.token);
            Utils.saveUser(data.user);
            Utils.toast('Account created! Welcome to HabitNet! 🚀', 'success');

            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 500);
        } catch (error) {
            Utils.toast(error.message || 'Signup failed', 'error');
            btn.disabled = false;
            btn.textContent = 'Create Account';
        }
    });

    // Particles animation
    createParticles();
});

function createParticles() {
    const container = document.getElementById('particles');
    if (!container) return;

    for (let i = 0; i < 20; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.style.left = Math.random() * 100 + '%';
        particle.style.animationDuration = (8 + Math.random() * 12) + 's';
        particle.style.animationDelay = Math.random() * 8 + 's';
        particle.style.width = (2 + Math.random() * 4) + 'px';
        particle.style.height = particle.style.width;
        container.appendChild(particle);
    }
}
