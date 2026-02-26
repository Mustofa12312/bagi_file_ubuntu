# GeniusShare - Ultra-Premium Local File Sharing

GeniusShare is a cutting-edge local file-sharing web application featuring an iPhone-style glassmorphism UI. It is designed for fast, elegant, and stable file transfers (supporting 2GB+) between devices on the same Wi-Fi network.

## Ultra-Premium Features 💎

- **iPhone Glassmorphism UI**: High-intensity blur effects, shimmer animations, and smooth iOS-style transitions.
- **Chunked Uploads**: Stable transfer for large files (2GB+) by breaking them into manageable 2MB parts.
- **Auto-Cleanup**: Server-side job that automatically deletes files older than 24 hours to optimize storage.
- **Real-Time Sync**: Instant file list updates across all connected devices via Socket.io.
- **PWA Support**: Installable as a standalone app on Android, iPhone, and Desktop.
- **Folder Upload**: Support for uploading entire directory structures.
- **Theme Toggle**: Seamless switching between premium Light and Dark modes.
- **Instant Media Previews**: View images and play videos directly in a high-end modal.
- **QR Connection**: Scan to connect mobile devices instantly.

## Tech Stack

- **Backend**: Node.js, Express, Multer, Socket.io
- **Frontend**: Vite, Vanilla JavaScript, CSS, Socket.io-client
- **Utilities**: QRCode.js

## Getting Started

1. **Install Dependencies**:

   ```bash
   npm install
   cd frontend && npm install
   ```

2. **Run the Application**:

   ```bash
   npm run dev
   ```

3. **Access**:
   - Desktop: `http://localhost:5173`
   - Mobile: Scan the QR code or use the local IP displayed in the app.

## License

MIT
