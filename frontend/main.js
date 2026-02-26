import QRCode from 'qrcode';
import { io } from 'socket.io-client';

const API_BASE = '/api';
const socket = io(window.location.origin.replace('5173', '3000').replace('5174', '3000'));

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

// Initialize
fetchFiles();
initTheme();
registerServiceWorker();

// Real-Time Updates
socket.on('files-updated', () => {
    fetchFiles();
    showToast('Files updated in real-time', 'info');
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
    const url = `http://${currentIp}:${currentPort}`;
    navigator.clipboard.writeText(url);
    showToast('Server URL copied to clipboard!', 'success');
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
        uploadFiles(Array.from(e.target.files));
    }
});

folderInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        uploadFiles(Array.from(e.target.files));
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
        uploadFiles(Array.from(e.dataTransfer.files));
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
                <p>Failed to connect to server. Make sure it is running.</p>
            </div>
        `;
        showToast('Connection failed. Server might be offline.', 'error');
    }
}

function filterFiles(query) {
    const q = query.toLowerCase();
    filteredFiles = allFiles.filter(f => f.name.toLowerCase().includes(q));
    renderFiles(filteredFiles);
    fileCountBadge.textContent = filteredFiles.length;
}

function renderFiles(files) {
    if (files.length === 0) {
        fileGrid.innerHTML = `
            <div class="empty-state">
                <p>${allFiles.length === 0 ? 'No files shared yet.' : 'No files match your search.'}</p>
            </div>
        `;
        return;
    }

    fileGrid.innerHTML = '';
    files.forEach((file, index) => {
        const card = document.createElement('div');
        card.className = 'file-card';
        card.style.animationDelay = `${index * 0.05}s`;
        
        const ext = file.name.split('.').pop().toLowerCase();
        const icon = getFileIcon(ext);
        const isPreviewable = isFileTypePreviewable(ext);
        
        card.innerHTML = `
            <div class="file-icon-wrapper">
                <span class="file-icon">${icon}</span>
            </div>
            <span class="file-name" title="${file.name}">${file.name}</span>
            <span class="file-size">${formatBytes(file.size)}</span>
            <div class="file-actions">
                ${isPreviewable ? `<button class="btn-action btn-preview" onclick="event.stopPropagation(); showPreview('${file.name}')" title="Preview">👁️</button>` : ''}
                <button class="btn-action" onclick="event.stopPropagation(); downloadFile('${file.name}')" title="Download">⬇️</button>
                <button class="btn-action" onclick="event.stopPropagation(); copyFileUrl('${file.name}')" title="Copy Link">🔗</button>
                <button class="btn-action delete-btn-card" onclick="event.stopPropagation(); deleteFile('${file.name}')" title="Delete">🗑️</button>
            </div>
        `;
        
        card.addEventListener('click', () => {
            if (isPreviewable) showPreview(file.name);
            else downloadFile(file.name);
        });
        
        fileGrid.appendChild(card);
    });
}

async function uploadFiles(files) {
    const formData = new FormData();
    files.forEach(file => {
        // preserve folder structure in path if possible (optional)
        formData.append('files', file, file.webkitRelativePath || file.name);
    });

    progressContainer.classList.remove('hidden');
    uploadFilename.textContent = files.length > 1 ? `Uploading ${files.length} items...` : files[0].name;
    
    try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE}/upload`, true);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percent = Math.round((e.loaded / e.total) * 100);
                progressFill.style.width = percent + '%';
                uploadPercentage.textContent = percent + '%';
            }
        };

        xhr.onload = function() {
            if (xhr.status === 200) {
                showToast(`Successfully uploaded ${files.length} item(s)`, 'success');
                setTimeout(() => {
                    progressContainer.classList.add('hidden');
                    progressFill.style.width = '0%';
                }, 1000);
            } else {
                showToast('Upload failed', 'error');
                progressContainer.classList.add('hidden');
            }
        };

        xhr.onerror = () => {
            showToast('Network error during upload', 'error');
            progressContainer.classList.add('hidden');
        };

        xhr.send(formData);
    } catch (error) {
        console.error('Upload error:', error);
        showToast('An error occurred during upload', 'error');
        progressContainer.classList.add('hidden');
    }
}

window.downloadFile = (name) => {
    const link = document.createElement('a');
    link.href = `/uploads/${encodeURIComponent(name)}`;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Downloading ${name}...`, 'info');
};

window.copyFileUrl = (name) => {
    const url = `${window.location.origin}/uploads/${encodeURIComponent(name)}`;
    navigator.clipboard.writeText(url);
    showToast('File link copied to clipboard!', 'success');
};

window.deleteFile = async (name) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    
    try {
        const response = await fetch(`${API_BASE}/files/${encodeURIComponent(name)}`, {
            method: 'DELETE'
        });
        if (response.ok) {
            showToast('File deleted successfully', 'success');
        } else {
            showToast('Failed to delete file', 'error');
        }
    } catch (error) {
        console.error('Delete error:', error);
        showToast('Network error while deleting', 'error');
    }
};

// Theme Logic
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.body.className = `enhanced-bg ${savedTheme}-theme`;
    themeToggle.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
    const currentTheme = document.body.classList.contains('dark-theme') ? 'dark' : 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    document.body.classList.remove('dark-theme', 'light-theme');
    document.body.classList.add(`${newTheme}-theme`);
    themeToggle.textContent = newTheme === 'dark' ? '☀️' : '🌙';
    localStorage.setItem('theme', newTheme);
    
    showToast(`Switched to ${newTheme} mode`, 'info');
}

// Preview Functions
window.showPreview = (name) => {
    const ext = name.split('.').pop().toLowerCase();
    const url = `/uploads/${encodeURIComponent(name)}`;
    
    previewBody.innerHTML = '';
    previewFilename.textContent = name;
    previewDownload.href = url;
    previewDownload.setAttribute('download', name);
    
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
        const img = document.createElement('img');
        img.src = url;
        previewBody.appendChild(img);
    } else if (['mp4', 'webm', 'ogg', 'mov'].includes(ext)) {
        const video = document.createElement('video');
        video.src = url;
        video.controls = true;
        video.autoplay = true;
        previewBody.appendChild(video);
    }
    
    previewModal.classList.remove('hidden');
};

function closePreviewModal() {
    previewModal.classList.add('hidden');
    previewBody.innerHTML = ''; // Stop video playback
}

function isFileTypePreviewable(ext) {
    const previewable = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'mp4', 'webm', 'ogg', 'mov'];
    return previewable.includes(ext);
}

// QR Functions
function toggleQRModal() {
    qrModal.classList.toggle('hidden');
    if (!qrModal.classList.contains('hidden') && currentIp) {
        generateQRCode();
    }
}

async function generateQRCode() {
    const url = `http://${currentIp}:${currentPort}`;
    try {
        qrcodeContainer.innerHTML = '';
        const canvas = document.createElement('canvas');
        await QRCode.toCanvas(canvas, url, {
            width: 250,
            margin: 1,
            color: {
                dark: '#0f172a',
                light: '#ffffff',
            },
        });
        qrcodeContainer.appendChild(canvas);
    } catch (err) {
        console.error('QR error:', err);
    }
}

// PWA Logic
function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(err => {
                console.log('SW registration failed: ', err);
            });
        });
    }
}

// UI Helpers
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : type === 'warning' ? '⚠️' : 'ℹ️';
    
    toast.innerHTML = `
        <span class="toast-icon">${icon}</span>
        <span class="toast-message">${message}</span>
    `;
    
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

function getFileIcon(ext) {
    const icons = {
        'pdf': '📄',
        'doc': '📝', 'docx': '📝',
        'xls': '📊', 'xlsx': '📊',
        'png': '🖼️', 'jpg': '🖼️', 'jpeg': '🖼️', 'gif': '🖼️', 'webp': '🖼️', 'svg': '🖼️',
        'mp4': '🎬', 'mov': '🎬', 'webm': '🎬', 'avi': '🎬',
        'mp3': '🎵', 'wav': '🎵', 'ogg': '🎵', 'flac': '🎵',
        'zip': '📦', 'rar': '📦', '7z': '📦', 'tar': '📦', 'gz': '📦',
        'txt': '📄', 'md': '📄', 'json': '📜', 'csv': '📊',
        'exe': '⚙️', 'apk': '🤖', 'dmg': '💿', 'iso': '💿',
        'js': '📜', 'html': '🌐', 'css': '🎨', 'php': '🐘', 'py': '🐍'
    };
    return icons[ext] || '📁';
}

function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
