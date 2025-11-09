const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Simple health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'PlinkGo is running!',
        timestamp: new Date().toISOString() 
    });
});

// Serve the game
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`PlinkGo server running on port ${PORT}`);
});