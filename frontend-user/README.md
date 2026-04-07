# VFootball Frontend

Modern React web app for streaming live football matches with real-time updates.

## Quick Start

```bash
npm install
cp .env.example .env
# Edit .env with your backend API URL
npm start
```

## Features

- ⚽ Live match listings with 12s updates
- 📺 HLS video streaming
- 🌍 Multi-language channels
- 📱 Mobile responsive
- ⚡ Performance optimized

## Tech Stack

- React 18.2.0
- HLS.js for video streaming
- React Router 6

## Configuration

`.env`:
```env
REACT_APP_API_URL=http://localhost:5001/api
```

## Deployment

**Netlify:**
```bash
npm run build
# Deploy build/ folder
```

**Vercel:**
```bash
vercel --prod
```

See backend README for API setup.

## License

Private - All Rights Reserved
