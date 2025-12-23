# Static2WP Backend Deployment Guide

## Option 1: Deploy to Render.com (Recommended - Free)

### Step 1: Create Account
1. Go to https://render.com
2. Sign up with GitHub (free)

### Step 2: Create New Web Service
1. Click "New +" → "Web Service"
2. Connect your GitHub repository
3. Configure:

```
Name: static2wp-backend
Root Directory: static2wp-backend
Build Command: npm install
Start Command: node server.js
```

4. Click "Create Web Service"

### Step 3: Get Your API URL
After deployment, you'll get a URL like:
`https://static2wp-backend.onrender.com`

Your API endpoint will be:
`https://static2wp-backend.onrender.com/api/convert`

---

## Option 2: Deploy to Railway (Free)

### Step 1: Create Account
1. Go to https://railway.app
2. Sign up with GitHub (free)

### Step 2: Deploy
1. Click "New Project"
2. Select "Deploy from GitHub repo"
3. Select your repository
4. Railway will auto-detect Node.js settings

### Step 3: Get Your API URL
After deployment, you'll get a URL like:
`https://static2wp-backend.railway.app`

---

## Option 3: Deploy to Glitch (Easiest)

### Step 1: Create Account
1. Go to https://glitch.com
2. Sign up (free)

### Step 2: Create New Project
1. Click "New Project" → "glitch-hello-node"
2. Delete all files in the project
3. Upload these files from static2wp-backend folder:
   - server.js
   - package.json

### Step 3: Your API URL
Glitch will give you a URL like:
`https://your-project-name.glitch.me`

---

## Testing Your Deployment

### Health Check
```bash
curl https://your-api-url.com/api/health
```

Expected Response:
```json
{"status":"ok","service":"Static2WP Converter"}
```

### Test Conversion
```bash
curl -X POST \
  -F "file=@your-website.zip" \
  https://your-api-url.com/api/convert \
  --output wordpress-theme.zip
```

---

## Update Frontend to Use Your Backend

Edit `static2wp-converter/index.html`:

Find this line:
```javascript
// Upload processing happens client-side
```

Replace with your backend URL:
```javascript
const API_URL = 'https://your-backend-url.com/api/convert';
```

And update the upload function to send the file to your backend instead of processing client-side.

---

## Need Help?

Contact: https://static2wp.com/support
