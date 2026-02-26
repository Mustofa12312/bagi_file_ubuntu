import QRCode from 'qrcode';
import { io } from 'socket.io-client';

const API_BASE = '/api';
const socket = io(window.location.origin.replace('5173', '3000').replace('5174', '3000'));

const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB Chunks
const MAX_CONCURRENT_UPLOADS = 3; // For multiple small files

// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const folderInput = document.getElementById('folder-input');
const fileGrid = document.getElementById('file-grid');
const ipDisplay = document.getElementById('ip-display');
const refreshBtn = document.getElementById('refresh-btn');
const progressContainer = document.getElementById('upload-progress-container');
const progressFill = document.getElementById('progress-fill');
const uploadFilename = document.getElementById('upload-filename');
const uploadPercentage = document.getElementById('upload-percentage');
const searchInput = document.getElementById('search-input');
const fileCountBadge = document.getElementById('file-count');
const qrBtn = document.getElementById('qr-btn');
const qrModal = document.getElementById('qr-modal');
const closeModal = document.getElementById('close-modal');
const qrcodeContainer = document.getElementById('qrcode-container');
const qrUrlText = document.getElementById('qr-url-text');
const copyIpBtn = document.getElementById('copy-ip-btn');
const toastContainer = document.getElementById('toast-container');
const mobileFab = document.getElementById('mobile-fab');
const themeToggle = document.getElementById('theme-toggle');

// Preview elements
const previewModal = document.getElementById('preview-modal');
const closePreview = document.getElementById('close-preview');
const previewBody = document.getElementById('preview-body');
const previewFilename = document.getElementById('preview-filename');
const previewDownload = document.getElementById('preview-download');

// State
let allFiles = [];
let filteredFiles = [];
let currentIp = '';
let currentPort = '';
let isUploading = false;

// Initialize
fetchFiles();
initTheme();
registerServiceWorker();

// Real-Time Updates
socket.on('files-updated', () => {
    fetchFiles();
});

// Event Listeners
refreshBtn.addEventListener('click', () => {
    fetchFiles();
    showToast('Refreshing file list...', 'info');
});

themeToggle.addEventListener('click', toggleTheme);

searchInput.addEventListener('input', (e) => {
    filterFiles(e.target.value);
});

copyIpBtn.addEventListener('click', () => {
    const url = ipDisplay.textContent;
    navigator.clipboard.writeText(url);
    showToast('Address copied!', 'success');
});

qrBtn.addEventListener('click', toggleQRModal);
closeModal.addEventListener('click', toggleQRModal);
closePreview.addEventListener('click', closePreviewModal);

window.addEventListener('click', (e) => {
    if (e.target === qrModal) toggleQRModal();
    if (e.target === previewModal) closePreviewModal();
});

dropZone.addEventListener('click', () => fileInput.click());
mobileFab.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleUploads(Array.from(e.target.files));
    }
});

folderInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleUploads(Array.from(e.target.files));
    }
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('active');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('active');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('active');
    if (e.dataTransfer.files.length > 0) {
        handleUploads(Array.from(e.dataTransfer.files));
    }
});

// Functions
async function fetchFiles() {
    try {
        const response = await fetch(`${API_BASE}/files`);
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        
        currentIp = data.ip;
        currentPort = window.location.port || data.port;
        allFiles = data.files;
        
        const fullUrl = `http://${currentIp}:${currentPort}`;
        ipDisplay.textContent = fullUrl;
        qrUrlText.textContent = fullUrl;
        
        filterFiles(searchInput.value);
    } catch (error) {
        console.error('Error fetching files:', error);
        fileGrid.innerHTML = `
            <div class="empty-state">
                <p>Establishing connection...</p>
            </div>
        `;
    }
}

function filterFiles(query) {
    const q = (query || '').toLowerCase();
    filteredFiles = allFiles.filter(f => f.name.toLowerCase().includes(q));
    renderFiles(filteredFiles);
    fileCountBadge.textContent = filteredFiles.length;
}

function renderFiles(files) {
    if (files.length === 0) {
        fileGrid.innerHTML = `
            <div class="empty-state">
                <p>${allFiles.length === 0 ? 'No shared items found.' : 'No items match your search.'}</p>
            </div>
        `;
        return;
    }

    fileGrid.innerHTML = '';
    files.forEach((file, index) => {
        const card = document.createElement('div');
        card.className = 'file-card glass-panel';
        card.style.animationDelay = `${index * 0.05}s`;
        
        const ext = file.name.split('.').pop().toLowerCase();
        const icon = getFileIcon(ext);
        const isPreviewable = isFileTypePreviewable(ext);
        
        card.innerHTML = `
            <div class="file-icon">${icon}</div>
            <span class="file-name" title="${file.name}">${file.name}</span>
            <span class="file-size">${formatBytes(file.size)}</span>
            <div class="file-actions">
                ${isPreviewable ? `<button class="btn-action preview-btn" onclick="event.stopPropagation(); showPreview('${file.name}')">👁️</button>` : ''}
                <button class="btn-action" onclick="event.stopPropagation(); downloadFile('${file.name}')">⬇️</button>
                <button class="btn-action delete-btn-card" onclick="event.stopPropagation(); deleteFile('${file.name}')">🗑️</button>
            </div>
        `;
        
        card.addEventListener('click', () => {
            if (isPreviewable) showPreview(file.name);
            else downloadFile(file.name);
        });

        // 3D Tilt Effect
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const rotateX = (y - centerY) / 8;
            const rotateY = (centerX - x) / 8;
            card.style.transform = `translateY(-10px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
        });

        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0) rotateX(0) rotateY(0)';
        });
        
        fileGrid.appendChild(card);
    });
}

// Robust Upload Queue
async function handleUploads(files) {
    if (isUploading) return;
    isUploading = true;
    progressContainer.classList.remove('hidden');
    
    let completedCount = 0;
    const totalCount = files.length;

    // Small files can go in parallel, large files sequentially
    const largeFiles = files.filter(f => f.size > 20 * 1024 * 1024);
    const smallFiles = files.filter(f => f.size <= 20 * 1024 * 1024);

    // Process small files in chunks of MAX_CONCURRENT_UPLOADS
    for (let i = 0; i < smallFiles.length; i += MAX_CONCURRENT_UPLOADS) {
        const batch = smallFiles.slice(i, i + MAX_CONCURRENT_UPLOADS);
        await Promise.all(batch.map(async file => {
            completedCount++;
            uploadFilename.textContent = `[${completedCount}/${totalCount}] Sending: ${file.name}`;
            await uploadSingleFile(file);
        }));
    }

    // Process large files one by one for maximum stability
    for (const file of largeFiles) {
        completedCount++;
        uploadFilename.textContent = `[${completedCount}/${totalCount}] Large file: ${file.name}`;
        await uploadInChunks(file);
    }

    showToast(`Successfully processed ${totalCount} items!`, 'success');
    
    setTimeout(() => {
        progressContainer.classList.add('hidden');
        progressFill.style.width = '0%';
        isUploading = false;
    }, 2000);
}

async function uploadSingleFile(file) {
    const formData = new FormData();
    formData.append('files', file);

    return new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE}/upload`, true);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percent = Math.round((e.loaded / e.total) * 100);
                progressFill.style.width = percent + '%';
                uploadPercentage.textContent = percent + '%';
            }
        };

        xhr.onload = () => resolve();
        xhr.onerror = () => {
            showToast(`Error sending ${file.name}`, 'error');
            resolve();
        };
        xhr.send(formData);
    });
}

async function uploadInChunks(file) {
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

    for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const chunk = file.slice(start, end);

        const formData = new FormData();
        formData.append('chunk', chunk);
        formData.append('fileName', file.name);
        formData.append('chunkIndex', i);
        formData.append('totalChunks', totalChunks);

        try {
            await fetch(`${API_BASE}/upload/chunk`, {
                method: 'POST',
                body: formData
            });
            
            const percent = Math.round(((i + 1) / totalChunks) * 100);
            progressFill.style.width = percent + '%';
            uploadPercentage.textContent = percent + '%';
        } catch (error) {
            showToast(`Stability issue with ${file.name}`, 'error');
            return;
        }
    }

    // Merge after all chunks
    await fetch(`${API_BASE}/upload/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, totalChunks })
    });
}

window.downloadFile = (name) => {
    const link = document.createElement('a');
    link.href = `/uploads/${encodeURIComponent(name)}`;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

window.deleteFile = async (name) => {
    if (!confirm(`Remove "${name}" permanently?`)) return;
    await fetch(`${API_BASE}/files/${encodeURIComponent(name)}`, { method: 'DELETE' });
    showToast('Item removed', 'success');
};

// Theme & Helpers
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.body.className = `enhanced-bg ${savedTheme}-theme`;
    updateThemeBtn(savedTheme);
}

function toggleTheme() {
    const isDark = document.body.classList.contains('dark-theme');
    const newTheme = isDark ? 'light' : 'dark';
    document.body.className = `enhanced-bg ${newTheme}-theme`;
    updateThemeBtn(newTheme);
    localStorage.setItem('theme', newTheme);
}

function updateThemeBtn(theme) {
    themeToggle.innerHTML = theme === 'dark' ? '<span class="icon">☀️</span><span>Light Mode</span>' : '<span class="icon">🌙</span><span>Dark Mode</span>';
}

window.showPreview = (name) => {
    const ext = name.split('.').pop().toLowerCase();
    const url = `/uploads/${encodeURIComponent(name)}`;
    previewBody.innerHTML = '';
    previewFilename.textContent = name;
    previewDownload.href = url;
    
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
        const img = document.createElement('img');
        img.src = url;
        previewBody.appendChild(img);
    } else if (['mp4', 'webm', 'ogg', 'mov'].includes(ext)) {
        const video = document.createElement('video');
        video.src = url; video.controls = true; video.autoplay = true;
        previewBody.appendChild(video);
    }
    previewModal.classList.remove('hidden');
};

function closePreviewModal() {
    previewModal.classList.add('hidden');
    previewBody.innerHTML = ''; 
}

function isFileTypePreviewable(ext) {
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'mp4', 'webm', 'ogg', 'mov'].includes(ext);
}

function toggleQRModal() {
    qrModal.classList.toggle('hidden');
    if (!qrModal.classList.contains('hidden')) generateQRCode();
}

async function generateQRCode() {
    const url = qrUrlText.textContent;
    qrcodeContainer.innerHTML = '';
    const canvas = document.createElement('canvas');
    await QRCode.toCanvas(canvas, url, { width: 280, margin: 2 });
    qrcodeContainer.appendChild(canvas);
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(err => console.log(err));
        });
    }
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type} glass-panel`;
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span class="toast-message">${message}</span>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px) scale(0.9)';
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

function getFileIcon(ext) {
    const icons = { 'png': '🖼️', 'jpg': '🖼️', 'jpeg': '🖼️', 'mp4': '🎬', 'zip': '📦', 'pdf': '📄' };
    return icons[ext] || '📁';
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return parseFloat((bytes / Math.pow(1024, i)).toFixed(2)) + ' ' + ['Bytes', 'KB', 'MB', 'GB', 'TB'][i];
}
