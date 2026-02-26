const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const CHUNKS_DIR = path.join(__dirname, 'chunks');

// Ensure directories exist
[UPLOADS_DIR, CHUNKS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(UPLOADS_DIR));

// Auto-Cleanup Job: Runs every hour, deletes files older than 24h
setInterval(() => {
    console.log('Running auto-cleanup job...');
    fs.readdir(UPLOADS_DIR, (err, files) => {
        if (err) return;
        const now = Date.now();
        const expiry = 24 * 60 * 60 * 1000; // 24 hours

        files.forEach(file => {
            const filePath = path.join(UPLOADS_DIR, file);
            const stats = fs.statSync(filePath);
            if (now - stats.mtimeMs > expiry) {
                fs.unlinkSync(filePath);
                console.log(`Auto-deleted expired file: ${file}`);
            }
        });
        io.emit('files-updated');
    });
}, 60 * 60 * 1000); // Every hour

// Storage configuration for normal uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => cb(null, file.originalname)
});

// Storage for chunks
const chunkStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, CHUNKS_DIR),
    filename: (req, file, cb) => {
        const { fileName, chunkIndex } = req.body;
        cb(null, `${fileName}.part_${chunkIndex}`);
    }
});

const upload = multer({ storage });
const uploadChunk = multer({ storage: chunkStorage });

// Routes
app.get('/api/files', (req, res) => {
    fs.readdir(UPLOADS_DIR, (err, files) => {
        if (err) return res.status(500).json({ error: 'Failed to list files' });
        
        const fileDetails = files.map(file => {
            const stats = fs.statSync(path.join(UPLOADS_DIR, file));
            return {
                name: file,
                size: stats.size,
                type: path.extname(file).substring(1),
                modified: stats.mtime
            };
        });

        res.json({
            files: fileDetails,
            ip: getLocalIP(),
            port: PORT
        });
    });
});

app.post('/api/upload', upload.array('files'), (req, res) => {
    io.emit('files-updated'); // Notify all clients
    res.json({ message: `${req.files.length} files uploaded successfully` });
});

app.delete('/api/files/:name', (req, res) => {
    const fileName = req.params.name;
    const filePath = path.join(UPLOADS_DIR, fileName);

    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        io.emit('files-updated'); // Notify all clients
        res.json({ message: 'File deleted' });
    } else {
        res.status(404).json({ error: 'File not found' });
    }
});

// Chunked Upload Routes
app.post('/api/upload/chunk', uploadChunk.single('chunk'), (req, res) => {
    res.json({ message: 'Chunk uploaded' });
});

app.post('/api/upload/merge', async (req, res) => {
    const { fileName, totalChunks } = req.body;
    const filePath = path.join(UPLOADS_DIR, fileName);
    const writeStream = fs.createWriteStream(filePath);

    for (let i = 0; i < totalChunks; i++) {
        const chunkPath = path.join(CHUNKS_DIR, `${fileName}.part_${i}`);
        const chunkBuffer = fs.readFileSync(chunkPath);
        writeStream.write(chunkBuffer);
        fs.unlinkSync(chunkPath); // Delete chunk after merging
    }

    writeStream.end();
    io.emit('files-updated');
    res.json({ message: 'File merged successfully' });
});

// Socket logic
io.on('connection', (socket) => {
    console.log('A user connected');
    socket.on('disconnect', () => {
        console.log('User disconnected');
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Local network IP: http://${getLocalIP()}:${PORT}`);
});
