/* Boards Drawing Engine */
let canvas, ctx, currentTool = 'pen', drawing = false, paths = [], currentPath = [], startPos = null;
let canvasInitialized = false;

document.addEventListener('DOMContentLoaded', () => {
    if (!Utils.requireAuth()) return;
    initCanvas();
    bindToolbar();
    loadSavedBoards();
});

function initCanvas() {
    canvas = document.getElementById('boardCanvas');
    ctx = canvas.getContext('2d');
    resizeCanvas();
    canvasInitialized = true;

    // Only resize on actual window resize, with debounce to prevent flickering
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            const oldData = canvas.toDataURL();
            resizeCanvas();
            // Restore from paths
            redrawAll();
        }, 250);
    });

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', endDraw);
    canvas.addEventListener('mouseleave', endDraw);

    // Touch support
    canvas.addEventListener('touchstart', (e) => { e.preventDefault(); startDraw(touchToMouse(e)); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); draw(touchToMouse(e)); }, { passive: false });
    canvas.addEventListener('touchend', (e) => { e.preventDefault(); endDraw(); }, { passive: false });
}

function resizeCanvas() {
    const container = canvas.parentElement;
    const newWidth = container.clientWidth;
    const newHeight = Math.max(500, window.innerHeight - 300);

    // Save current image data before resize
    let imageData = null;
    if (canvasInitialized && canvas.width > 0 && canvas.height > 0) {
        try { imageData = ctx.getImageData(0, 0, canvas.width, canvas.height); } catch(e) {}
    }

    canvas.width = newWidth;
    canvas.height = newHeight;

    // Fill background
    ctx.fillStyle = '#1a1a25';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Restore image data if we had it
    if (imageData) {
        try { ctx.putImageData(imageData, 0, 0); } catch(e) {}
    }
}

function bindToolbar() {
    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTool = btn.dataset.tool;
        });
    });

    document.getElementById('undoBtn')?.addEventListener('click', () => {
        paths.pop();
        redrawAll();
    });

    document.getElementById('clearBtn')?.addEventListener('click', () => {
        if (confirm('Clear the board?')) {
            paths = [];
            redrawAll();
        }
    });

    document.getElementById('saveBtn')?.addEventListener('click', saveBoard);
}

function getColor() { return document.getElementById('colorPicker')?.value || '#ffffff'; }
function getSize() { return parseInt(document.getElementById('brushSize')?.value || 3); }

function startDraw(e) {
    drawing = true;
    const pos = getPos(e);
    startPos = pos;
    currentPath = [pos];

    if (currentTool === 'pen' || currentTool === 'eraser') {
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    }
}

function draw(e) {
    if (!drawing) return;
    const pos = getPos(e);

    if (currentTool === 'pen' || currentTool === 'eraser') {
        ctx.lineWidth = currentTool === 'eraser' ? getSize() * 3 : getSize();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = currentTool === 'eraser' ? '#1a1a25' : getColor();
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        currentPath.push(pos);
    } else {
        // Preview shapes — redraw from paths then draw preview
        redrawAll();
        drawShape(startPos, pos, true);
    }
}

function endDraw() {
    if (!drawing) return;
    drawing = false;
    const pos = currentPath[currentPath.length - 1] || startPos;

    if (currentTool === 'pen' || currentTool === 'eraser') {
        if (currentPath.length > 1) {
            paths.push({ tool: currentTool, points: [...currentPath], color: currentTool === 'eraser' ? '#1a1a25' : getColor(), size: currentTool === 'eraser' ? getSize() * 3 : getSize() });
        }
    } else if (startPos && pos) {
        paths.push({ tool: currentTool, start: startPos, end: pos, color: getColor(), size: getSize() });
    }
    currentPath = [];
    startPos = null;
}

function drawShape(start, end, preview = false) {
    ctx.strokeStyle = getColor();
    ctx.lineWidth = getSize();
    ctx.lineCap = 'round';

    if (currentTool === 'line') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
    } else if (currentTool === 'rect') {
        ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (currentTool === 'circle') {
        const rx = Math.abs(end.x - start.x) / 2;
        const ry = Math.abs(end.y - start.y) / 2;
        const cx = start.x + (end.x - start.x) / 2;
        const cy = start.y + (end.y - start.y) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function redrawAll() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1a1a25';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    paths.forEach(p => {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (p.tool === 'pen' || p.tool === 'eraser') {
            if (p.points && p.points.length > 0) {
                ctx.beginPath();
                p.points.forEach((pt, i) => {
                    if (i === 0) ctx.moveTo(pt.x, pt.y);
                    else ctx.lineTo(pt.x, pt.y);
                });
                ctx.stroke();
            }
        } else if (p.start && p.end) {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size;
            if (p.tool === 'line') {
                ctx.beginPath(); ctx.moveTo(p.start.x, p.start.y); ctx.lineTo(p.end.x, p.end.y); ctx.stroke();
            } else if (p.tool === 'rect') {
                ctx.strokeRect(p.start.x, p.start.y, p.end.x - p.start.x, p.end.y - p.start.y);
            } else if (p.tool === 'circle') {
                const rx = Math.abs(p.end.x - p.start.x) / 2;
                const ry = Math.abs(p.end.y - p.start.y) / 2;
                ctx.beginPath();
                ctx.ellipse(p.start.x + (p.end.x - p.start.x) / 2, p.start.y + (p.end.y - p.start.y) / 2, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
    });
}

function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function touchToMouse(e) {
    const touch = e.touches[0];
    return { clientX: touch.clientX, clientY: touch.clientY, preventDefault: () => {} };
}

async function saveBoard() {
    const title = prompt('Board title:', 'Board ' + new Date().toLocaleDateString()) || 'Untitled';
    try {
        await API.post('/boards/', { title, canvas_data: { paths, width: canvas.width, height: canvas.height } });
        Utils.toast('Board saved! 🎨', 'success');
        loadSavedBoards();
    } catch (e) { Utils.toast(e.message, 'error'); }
}

async function loadSavedBoards() {
    try {
        const boards = await API.get('/boards/');
        const container = document.getElementById('savedBoards');
        if (!boards || boards.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No saved boards yet. Draw something and save it!</p></div>';
            return;
        }
        container.innerHTML = boards.map(b => `
            <div class="saved-board" onclick="loadBoard('${b.id}')">
                <div class="board-title">${Utils.escapeHtml(b.title)}</div>
                <div class="board-date">${Utils.timeAgo(b.updated_at)}</div>
            </div>
        `).join('');
    } catch (e) { console.error(e); }
}

async function loadBoard(id) {
    try {
        const board = await API.get(`/boards/${id}`);
        if (board?.canvas_data?.paths) {
            paths = board.canvas_data.paths;
            redrawAll();
            Utils.toast(`Loaded: ${board.title}`, 'info');
        }
    } catch (e) { Utils.toast(e.message, 'error'); }
}
