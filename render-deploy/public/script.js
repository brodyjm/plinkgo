class PlinkGo {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.pegs = [];
        this.balls = [];
        this.slots = [];
        this.currentUser = null;
        this.users = this.loadUsers();
        this.gameHistory = this.loadGameHistory();
        
        // Plinko configuration
        this.pegRows = 12;
        this.pegRadius = 4;
        this.ballRadius = 8;
        this.gravity = 0.25;
        this.bounce = 0.4;
        this.friction = 0.95;
        this.maxVelocity = 8;
        
        // Payout multipliers
        this.multipliers = [0.2, 0.5, 1, 2, 5, 10, 5, 2, 1, 0.5, 0.2];
        
        // Predetermined outcomes with proper house edge
        this.outcomeWeights = [
            { slot: 0, weight: 35 },   // 0.2x - 35%
            { slot: 1, weight: 25 },   // 0.5x - 25%
            { slot: 2, weight: 15 },   // 1x - 15%
            { slot: 3, weight: 10 },   // 2x - 10%
            { slot: 4, weight: 5 },    // 5x - 5%
            { slot: 5, weight: 1 },    // 10x - 1%
            { slot: 6, weight: 5 },    // 5x - 5%
            { slot: 7, weight: 10 },   // 2x - 10%
            { slot: 8, weight: 15 },   // 1x - 15%
            { slot: 9, weight: 25 },   // 0.5x - 25%
            { slot: 10, weight: 35 }   // 0.2x - 35%
        ];
        
        // Audio setup
        this.audioContext = null;
        this.soundEnabled = true;
        this.initAudio();
        
        // Theme setup
        this.currentTheme = localStorage.getItem('plinkgo_theme') || 'night';
        this.initTheme();
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.showLoginScreen();
    }
    
    setupEventListeners() {
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleLogin();
        });
        
        document.getElementById('dropBall').addEventListener('click', () => {
            this.dropBall();
        });
        
        document.getElementById('betAmount').addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            if (value < 1) e.target.value = 1;
            
            if (this.currentUser) {
                const maxAllowedBet = this.currentUser.balance + 10000;
                if (value > maxAllowedBet && maxAllowedBet > 0) {
                    e.target.value = maxAllowedBet;
                }
            }
        });
        
        document.getElementById('muteButton').addEventListener('click', () => {
            this.toggleSound();
        });
        
        document.getElementById('themeToggle').addEventListener('click', () => {
            this.toggleTheme();
        });
    }
    
    handleLogin() {
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value.trim();
        
        if (!username || !password) {
            alert('Please enter both username and password');
            return;
        }
        
        if (username.length < 3) {
            alert('Username must be at least 3 characters');
            return;
        }
        
        if (password.length < 4) {
            alert('Password must be at least 4 characters');
            return;
        }
        
        let user = this.users.find(u => u.username === username);
        
        if (user) {
            if (user.password !== password) {
                alert('Incorrect password');
                return;
            }
        } else {
            user = {
                username: username,
                password: password,
                balance: 1000,
                gamesPlayed: 0,
                totalWinnings: 0,
                lastBetAmount: 10,
                consecutiveLosses: 0
            };
            this.users.push(user);
        }
        
        this.currentUser = user;
        this.saveUsers();
        this.showGameScreen();
    }
    
    dropBall() {
        if (!this.currentUser) return;
        
        const betAmount = parseInt(document.getElementById('betAmount').value);
        
        if (betAmount < 1) {
            alert('Minimum bet is $1');
            return;
        }
        
        if (this.currentUser.balance - betAmount < -10000) {
            const maxAllowedBet = this.currentUser.balance + 10000;
            if (maxAllowedBet <= 0) {
                alert('You have reached the maximum debt limit of -$10,000');
                return;
            } else {
                alert(`Maximum bet is $${maxAllowedBet} (would exceed -$10,000 debt limit)`);
                return;
            }
        }
        
        if (this.balls.length >= 5) {
            return;
        }
        
        // Deduct bet from balance
        this.currentUser.balance -= betAmount;
        this.updateBalance();
        
        // Get predetermined outcome
        const targetSlot = this.getPredeterminedOutcome();
        
        // Create ball with predetermined target
        const ball = {
            x: this.canvas.width / 2 + (Math.random() - 0.5) * 10,
            y: 20,
            vx: (Math.random() - 0.5) * 0.3,
            vy: 0,
            radius: this.ballRadius,
            betAmount: betAmount,
            bounces: 0,
            lastPegHit: null,
            id: Date.now() + Math.random(),
            targetSlot: targetSlot,
            guidanceStrength: 0.08
        };
        
        this.balls.push(ball);
        this.playSound('drop');
        
        // Brief button disable
        const dropButton = document.getElementById('dropBall');
        dropButton.disabled = true;
        setTimeout(() => {
            dropButton.disabled = false;
        }, 200);
    }
    
    getPredeterminedOutcome() {
        const totalWeight = this.outcomeWeights.reduce((sum, outcome) => sum + outcome.weight, 0);
        const random = Math.random() * totalWeight;
        let currentWeight = 0;
        
        for (const outcome of this.outcomeWeights) {
            currentWeight += outcome.weight;
            if (random <= currentWeight) {
                return outcome.slot;
            }
        }
        
        return 0;
    }
    
    showLoginScreen() {
        document.getElementById('loginScreen').classList.add('active');
        document.getElementById('gameScreen').classList.remove('active');
    }
    
    showGameScreen() {
        document.getElementById('loginScreen').classList.remove('active');
        document.getElementById('gameScreen').classList.add('active');
        
        document.getElementById('userName').textContent = this.currentUser.username;
        this.updateBalance();
        this.setupCanvas();
        this.updateLeaderboard();
        this.updateRecentGames();
        this.gameLoop();
    }
    
    updateBalance() {
        const balanceElement = document.getElementById('balance');
        const balance = this.currentUser.balance;
        balanceElement.textContent = `$${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        balanceElement.className = balance >= 0 ? 'balance-amount' : 'balance-amount negative';
    }
    
    setupCanvas() {
        this.canvas = document.getElementById('plinkoCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        const container = this.canvas.parentElement;
        const containerWidth = Math.min(container.clientWidth - 32, 600);
        this.canvas.width = containerWidth;
        this.canvas.height = (containerWidth * 500) / 600;
        
        this.setupPegs();
        this.setupSlots();
        this.draw();
    }
    
    setupPegs() {
        this.pegs = [];
        const centerX = this.canvas.width / 2;
        const startY = this.canvas.height * 0.15;
        const endY = this.canvas.height * 0.7;
        const baseSpacing = 45;
        
        for (let row = 0; row < this.pegRows; row++) {
            const y = startY + (row * (endY - startY) / (this.pegRows - 1));
            const pegsInRow = row + 2;
            const rowWidth = (pegsInRow - 1) * baseSpacing;
            const startX = centerX - rowWidth / 2;
            
            for (let col = 0; col < pegsInRow; col++) {
                const x = startX + (col * baseSpacing);
                this.pegs.push({ 
                    x: x, 
                    y: y, 
                    radius: this.pegRadius 
                });
            }
        }
    }
    
    setupSlots() {
        this.slots = [];
        const totalWidth = this.canvas.width * 0.8;
        const slotWidth = totalWidth / this.multipliers.length;
        const startX = this.canvas.width * 0.1;
        const y = this.canvas.height * 0.78;
        const height = this.canvas.height * 0.15;
        
        for (let i = 0; i < this.multipliers.length; i++) {
            this.slots.push({
                x: startX + (i * slotWidth),
                width: slotWidth,
                y: y,
                height: height,
                multiplier: this.multipliers[i]
            });
        }
    }
    
    updatePhysics() {
        for (let i = this.balls.length - 1; i >= 0; i--) {
            const ball = this.balls[i];
            
            ball.vy += this.gravity;
            ball.vx *= this.friction;
            ball.vy *= this.friction;
            
            const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
            if (speed > this.maxVelocity) {
                ball.vx = (ball.vx / speed) * this.maxVelocity;
                ball.vy = (ball.vy / speed) * this.maxVelocity;
            }
            
            ball.x += ball.vx;
            ball.y += ball.vy;
            
            if (ball.x < ball.radius) {
                ball.x = ball.radius;
                ball.vx = Math.abs(ball.vx) * 0.3;
            }
            if (ball.x > this.canvas.width - ball.radius) {
                ball.x = this.canvas.width - ball.radius;
                ball.vx = -Math.abs(ball.vx) * 0.3;
            }
            
            for (let j = 0; j < this.pegs.length; j++) {
                const peg = this.pegs[j];
                
                if (ball.lastPegHit === j) continue;
                
                const dx = ball.x - peg.x;
                const dy = ball.y - peg.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < ball.radius + peg.radius) {
                    ball.lastPegHit = j;
                    
                    const angle = Math.atan2(dy, dx);
                    const targetX = peg.x + Math.cos(angle) * (peg.radius + ball.radius);
                    const targetY = peg.y + Math.sin(angle) * (peg.radius + ball.radius);
                    
                    ball.x = targetX;
                    ball.y = targetY;
                    
                    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
                    ball.vx = Math.cos(angle) * speed * this.bounce;
                    ball.vy = Math.sin(angle) * speed * this.bounce;
                    
                    const targetSlotX = this.getSlotCenterX(ball.targetSlot);
                    const distanceToTarget = targetSlotX - ball.x;
                    const guidance = distanceToTarget * ball.guidanceStrength;
                    
                    const randomBounce = (Math.random() - 0.5) * 0.6;
                    ball.vx += guidance + randomBounce;
                    
                    ball.vx = Math.max(-4, Math.min(4, ball.vx));
                    ball.guidanceStrength *= 0.98;
                    
                    const pitch = 300 + (ball.bounces * 20) + Math.random() * 200;
                    this.playSound('bounce', pitch);
                    
                    ball.bounces++;
                    break;
                }
            }
            
            if (ball.lastPegHit !== null) {
                const lastPeg = this.pegs[ball.lastPegHit];
                const dx = ball.x - lastPeg.x;
                const dy = ball.y - lastPeg.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance > ball.radius + lastPeg.radius + 10) {
                    ball.lastPegHit = null;
                }
            }
            
            if (ball.y > this.canvas.height * 0.75) {
                this.handleBallLanding(ball);
                this.balls.splice(i, 1);
            }
            
            if (ball.y > this.canvas.height + 100) {
                this.handleBallLanding(ball);
                this.balls.splice(i, 1);
            }
        }
    }
    
    getSlotCenterX(slotIndex) {
        const slotWidth = (this.canvas.width * 0.8) / this.multipliers.length;
        const startX = this.canvas.width * 0.1;
        return startX + (slotIndex * slotWidth) + (slotWidth / 2);
    }
    
    handleBallLanding(ball) {
        const slotIndex = ball.targetSlot;
        const multiplier = this.multipliers[slotIndex];
        const winAmount = Math.floor(ball.betAmount * multiplier);
        const profit = winAmount - ball.betAmount;
        
        this.currentUser.balance += winAmount;
        this.currentUser.gamesPlayed++;
        this.currentUser.totalWinnings += profit;
        this.currentUser.lastBetAmount = ball.betAmount;
        
        if (profit < 0) {
            this.currentUser.consecutiveLosses++;
        } else {
            this.currentUser.consecutiveLosses = 0;
        }
        
        this.gameHistory.unshift({
            player: this.currentUser.username,
            bet: ball.betAmount,
            multiplier: multiplier,
            winAmount: winAmount,
            profit: profit,
            timestamp: Date.now()
        });
        
        if (this.gameHistory.length > 50) {
            this.gameHistory = this.gameHistory.slice(0, 50);
        }
        
        this.highlightWinningSlot(slotIndex);
        this.updateBalance();
        this.updateLeaderboard();
        this.updateRecentGames();
        this.saveUsers();
        this.saveGameHistory();
        
        if (multiplier >= 5) {
            this.playSound('bigwin', 0.4);
        } else if (profit > 0) {
            this.playSound('win', 0.3);
        } else if (profit === 0) {
            this.playSound('coin', 0.2);
        } else {
            this.playSound('lose', 0.2);
        }
    }
    
    highlightWinningSlot(slotIndex) {
        console.log(`Ball landed in slot ${slotIndex} (${this.multipliers[slotIndex]}x)`);
    }
    
    updateLeaderboard() {
        const leaderboardList = document.getElementById('leaderboardList');
        const sortedUsers = [...this.users].sort((a, b) => b.balance - a.balance);
        
        leaderboardList.innerHTML = sortedUsers.map((user, index) => `
            <div class="leaderboard-item">
                <span class="leaderboard-rank">#${index + 1}</span>
                <span class="leaderboard-name">${user.username}</span>
                <span class="leaderboard-balance ${user.balance >= 0 ? 'positive' : 'negative'}">
                    $${user.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
            </div>
        `).join('');
    }
    
    updateRecentGames() {
        const recentGamesList = document.getElementById('recentGamesList');
        const recentGames = this.gameHistory.slice(0, 10);
        
        recentGamesList.innerHTML = recentGames.map(game => `
            <div class="recent-game-item">
                <div>
                    <div style="font-weight: 500;">${game.player}</div>
                    <div class="game-bet">Bet: $${game.bet}</div>
                </div>
                <div class="game-result ${game.profit >= 0 ? 'win' : 'loss'}">
                    ${game.multiplier}x (${game.profit >= 0 ? '+' : ''}$${game.profit})
                </div>
            </div>
        `).join('');
    }
    
    draw() {
        const bgColor = this.currentTheme === 'night' ? '#0D0D0D' : '#F8F9FA';
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        for (let i = 0; i < this.slots.length; i++) {
            const slot = this.slots[i];
            
            if (slot.multiplier === 0.2) this.ctx.fillStyle = '#FF6B6B';
            else if (slot.multiplier === 0.5) this.ctx.fillStyle = '#FF8C42';
            else if (slot.multiplier === 1) this.ctx.fillStyle = '#FFD23F';
            else if (slot.multiplier === 2) this.ctx.fillStyle = '#4ECDC4';
            else if (slot.multiplier === 5) this.ctx.fillStyle = '#00C805';
            else if (slot.multiplier === 10) this.ctx.fillStyle = '#00D4AA';
            
            this.ctx.fillRect(slot.x + 2, slot.y, slot.width - 4, slot.height);
            
            this.ctx.fillStyle = slot.multiplier === 1 ? '#000000' : '#FFFFFF';
            this.ctx.font = 'bold 14px Inter';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(
                `${slot.multiplier}x`, 
                slot.x + slot.width / 2, 
                slot.y + slot.height / 2 + 5
            );
        }
        
        const dividerColor = this.currentTheme === 'night' ? '#2A2A2A' : '#DEE2E6';
        this.ctx.strokeStyle = dividerColor;
        this.ctx.lineWidth = 3;
        for (let i = 0; i <= this.multipliers.length; i++) {
            const x = this.canvas.width * 0.1 + (i * (this.canvas.width * 0.8) / this.multipliers.length);
            this.ctx.beginPath();
            this.ctx.moveTo(x, this.slots[0].y);
            this.ctx.lineTo(x, this.slots[0].y + this.slots[0].height);
            this.ctx.stroke();
        }
        
        const pegColor = this.currentTheme === 'night' ? '#FFFFFF' : '#495057';
        const shadowColor = this.currentTheme === 'night' ? '#333' : '#CCC';
        
        this.ctx.fillStyle = pegColor;
        this.ctx.shadowColor = shadowColor;
        this.ctx.shadowBlur = 3;
        for (const peg of this.pegs) {
            this.ctx.beginPath();
            this.ctx.arc(peg.x, peg.y, peg.radius, 0, Math.PI * 2);
            this.ctx.fill();
        }
        this.ctx.shadowBlur = 0;
        
        this.ctx.shadowBlur = 8;
        for (let i = 0; i < this.balls.length; i++) {
            const ball = this.balls[i];
            
            const colors = ['#00C805', '#00D4AA', '#4ECDC4', '#FFD23F', '#FF8C42'];
            const color = colors[i % colors.length];
            
            this.ctx.fillStyle = color;
            this.ctx.shadowColor = color;
            
            this.ctx.beginPath();
            this.ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
            this.ctx.fill();
        }
        this.ctx.shadowBlur = 0;
        
        document.getElementById('activeBalls').textContent = `Active Balls: ${this.balls.length}`;
    }
    
    gameLoop() {
        this.updatePhysics();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
    
    initAudio() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log('Web Audio API not supported');
        }
    }
    
    initTheme() {
        this.setTheme(this.currentTheme);
    }
    
    toggleTheme() {
        const newTheme = this.currentTheme === 'night' ? 'day' : 'night';
        this.setTheme(newTheme);
    }
    
    setTheme(theme) {
        this.currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        const themeButton = document.getElementById('themeToggle');
        themeButton.textContent = theme === 'night' ? '☀️' : '🌙';
        themeButton.title = theme === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode';
        localStorage.setItem('plinkgo_theme', theme);
    }
    
    toggleSound() {
        this.soundEnabled = !this.soundEnabled;
        const muteButton = document.getElementById('muteButton');
        muteButton.textContent = this.soundEnabled ? '🔊' : '🔇';
        muteButton.title = this.soundEnabled ? 'Mute Sound' : 'Unmute Sound';
    }
    
    playSound(type, frequency = 440, duration = 0.1, volume = 0.3) {
        if (!this.audioContext || !this.soundEnabled) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        switch (type) {
            case 'drop':
                oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(400, this.audioContext.currentTime + 0.1);
                gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.1);
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + 0.1);
                break;
                
            case 'bounce':
                oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
                gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.05);
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + 0.05);
                break;
                
            case 'win':
                oscillator.frequency.setValueAtTime(523, this.audioContext.currentTime);
                oscillator.frequency.setValueAtTime(659, this.audioContext.currentTime + 0.1);
                oscillator.frequency.setValueAtTime(784, this.audioContext.currentTime + 0.2);
                gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + 0.4);
                break;
                
            case 'bigwin':
                this.playWinMelody(volume);
                break;
                
            case 'lose':
                oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(200, this.audioContext.currentTime + 0.3);
                gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + 0.3);
                break;
                
            case 'coin':
                oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
                oscillator.frequency.setValueAtTime(1000, this.audioContext.currentTime + 0.05);
                gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.15);
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + 0.15);
                break;
        }
    }
    
    playWinMelody(volume = 0.3) {
        if (!this.audioContext || !this.soundEnabled) return;
        
        const notes = [523, 659, 784, 1047];
        const duration = 0.15;
        
        notes.forEach((freq, index) => {
            setTimeout(() => {
                const oscillator = this.audioContext.createOscillator();
                const gainNode = this.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(this.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(freq, this.audioContext.currentTime);
                gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
                
                oscillator.start(this.audioContext.currentTime);
                oscillator.stop(this.audioContext.currentTime + duration);
            }, index * 100);
        });
    }
    
    loadUsers() {
        const saved = localStorage.getItem('plinkgo_users');
        return saved ? JSON.parse(saved) : [];
    }
    
    saveUsers() {
        localStorage.setItem('plinkgo_users', JSON.stringify(this.users));
    }
    
    loadGameHistory() {
        const saved = localStorage.getItem('plinkgo_history');
        return saved ? JSON.parse(saved) : [];
    }
    
    saveGameHistory() {
        localStorage.setItem('plinkgo_history', JSON.stringify(this.gameHistory));
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new PlinkGo();
});