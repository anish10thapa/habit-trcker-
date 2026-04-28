/* ============================================================
   HabitNet — API Client with JWT Auth
   ============================================================ */

const API = {
    /**
     * Make authenticated API request
     */
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('HabitNet_token');
        const url = `${CONFIG.API_BASE}${endpoint}`;

        const headers = {
            'Content-Type': 'application/json',
            ...options.headers,
        };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined,
            });

            if (response.status === 401) {
                // Token expired / invalid
                localStorage.removeItem('HabitNet_token');
                localStorage.removeItem('HabitNet_user');
                window.location.href = '/frontend/index.html';
                return null;
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || 'API request failed');
            }

            return data;
        } catch (error) {
            console.error(`API Error [${endpoint}]:`, error);
            throw error;
        }
    },

    async get(endpoint) {
        return this.request(endpoint, { method: 'GET' });
    },

    async post(endpoint, body) {
        return this.request(endpoint, { method: 'POST', body });
    },

    async put(endpoint, body) {
        return this.request(endpoint, { method: 'PUT', body });
    },

    async delete(endpoint) {
        return this.request(endpoint, { method: 'DELETE' });
    },

    /**
     * Upload file
     */
    async upload(endpoint, file) {
        const token = localStorage.getItem('HabitNet_token');
        const url = `${CONFIG.API_BASE}${endpoint}`;
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            body: formData,
        });

        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.detail || 'Upload failed');
        }

        return response.json();
    }
};

window.API = API;
