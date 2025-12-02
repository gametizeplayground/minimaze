const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// Assets
const assets = {
    coin: new Image(),
    idle: new Image(),
    run: new Image(),
    exit: new Image(),
    enemy: new Image(),
    collectSound: new Audio('assets/collect.mp3'),
    loaded: 0,
    required: 5
};

assets.coin.src = 'assets/coin.png';
assets.idle.src = 'assets/main_Idle (32x32).png';
assets.run.src = 'assets/main_Run (32x32).png';
assets.exit.src = 'assets/End (Idle).png';
assets.enemy.src = 'assets/enemy.png';

// Configure sound
assets.collectSound.volume = 0.5; // Set volume to 50%

function checkAssetsLoaded() {
    assets.loaded++;
    if (assets.loaded === assets.required) {
        startBtn.disabled = false;
        startBtn.innerText = "Start Game";
    }
}

assets.coin.onload = checkAssetsLoaded;
assets.idle.onload = checkAssetsLoaded;
assets.run.onload = checkAssetsLoaded;
assets.exit.onload = checkAssetsLoaded;
assets.enemy.onload = checkAssetsLoaded;

// Game State
const gameState = {
    isPlaying: false,
    coinsCollected: 0,
    totalCoins: 3,
    map: [], // 2D array representing the maze
    cols: 15, // Width in grid cells
    rows: 27, // Height in grid cells
    cellSize: 0,
    offsetX: 0,
    offsetY: 0,
    
    player: { 
        x: 0, y: 0, // Pixel coordinates (relative to maze origin)
        width: 0, height: 0, // Collision size
        vx: 0, vy: 0,
        speed: 0,
        state: 'idle', // 'idle', 'run'
        facing: 1, // 1 for right, -1 for left
        frame: 0,
        frameTimer: 0,
        frameInterval: 50 // ms per frame
    },
    
    enemies: [], // Array of enemy objects

    keys: {
        up: false,
        down: false,
        left: false,
        right: false
    },

    // Touch controls
    touch: {
        active: false,
        startX: 0,
        startY: 0,
        currentX: 0,
        currentY: 0,
        threshold: 10 // Min pixel drag to register movement
    },

    coins: [], 
    exit: { x: 0, y: 0 },
    isVictory: false,
    insights: [
        "Gamification increases user engagement by 48%!",
        "Badges and achievements motivate users to complete tasks.",
        "Leaderboards foster healthy competition and social interaction."
    ]
};

// Configuration
const COLORS = {
    bg: '#2a1a5e',
    wall: '#5d3fd3',
    exit: '#00ff00',
    exitLocked: '#ff0000'
};

// DOM Elements
const scoreEl = document.getElementById('coin-count');
const modalEl = document.getElementById('message-modal');
const modalTitle = document.getElementById('modal-title');
const modalMsg = document.getElementById('modal-message');
const closeBtn = document.getElementById('modal-close-btn');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');

// Disable start button until assets load
startBtn.disabled = true;
startBtn.innerText = "Loading...";

// --- Maze Generation (Recursive Backtracker with Loops) ---
function generateMaze(cols, rows) {
    let map = [];
    for (let y = 0; y < rows; y++) {
        let row = [];
        for (let x = 0; x < cols; x++) {
            row.push(1);
        }
        map.push(row);
    }

    const stack = [];
    const startX = 1;
    const startY = 1;
    map[startY][startX] = 0;
    stack.push({ x: startX, y: startY });

    const dirs = [
        { x: 0, y: -2 }, { x: 0, y: 2 }, { x: -2, y: 0 }, { x: 2, y: 0 }
    ];

    while (stack.length > 0) {
        const current = stack[stack.length - 1];
        const neighbors = [];

        for (let dir of dirs) {
            const nx = current.x + dir.x;
            const ny = current.y + dir.y;

            if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && map[ny][nx] === 1) {
                neighbors.push({ nx, ny, dx: dir.x / 2, dy: dir.y / 2 });
            }
        }

        if (neighbors.length > 0) {
            const chosen = neighbors[Math.floor(Math.random() * neighbors.length)];
            map[chosen.ny][chosen.nx] = 0;
            map[current.y + chosen.dy][current.x + chosen.dx] = 0;
            stack.push({ x: chosen.nx, y: chosen.ny });
        } else {
            stack.pop();
        }
    }

    // --- Add Loops (Pacman Style) ---
    // Remove random internal walls to create multiple paths
    const removalChance = 0.05; // 5% of walls removed
    for (let y = 2; y < rows - 2; y++) {
        for (let x = 2; x < cols - 2; x++) {
            if (map[y][x] === 1) {
                // Only remove if it connects two paths
                let pathNeighbors = 0;
                if (map[y-1][x] === 0) pathNeighbors++;
                if (map[y+1][x] === 0) pathNeighbors++;
                if (map[y][x-1] === 0) pathNeighbors++;
                if (map[y][x+1] === 0) pathNeighbors++;

                if (pathNeighbors >= 2 && Math.random() < removalChance) {
                    map[y][x] = 0;
                }
            }
        }
    }

    return map;
}

// --- Initialization ---
function initGame() {
    const container = document.getElementById('game-container');
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    gameState.cellSize = Math.min(canvas.width / gameState.cols, canvas.height / gameState.rows);
    gameState.offsetX = (canvas.width - (gameState.cols * gameState.cellSize)) / 2;
    gameState.offsetY = (canvas.height - (gameState.rows * gameState.cellSize)) / 2;
    
    gameState.map = generateMaze(gameState.cols, gameState.rows);
    const cs = gameState.cellSize;

    // Player Init
    gameState.player.width = cs * 0.6;
    gameState.player.height = cs * 0.6;
    gameState.player.x = 1 * cs + (cs - gameState.player.width) / 2; 
    gameState.player.y = 1 * cs + (cs - gameState.player.height) / 2;
    gameState.player.speed = cs * 0.15; 
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    gameState.player.state = 'idle';

    // Place Coins
    gameState.coins = [];
    let placedCoins = 0;
    while (placedCoins < 3) {
        let cx = Math.floor(Math.random() * (gameState.cols - 2)) + 1;
        let cy = Math.floor(Math.random() * (gameState.rows - 2)) + 1;
        
        if (gameState.map[cy][cx] === 0 && !(cx === 1 && cy === 1) && !gameState.coins.some(c => c.x === cx && c.y === cy)) {
            gameState.coins.push({
                x: cx,
                y: cy, // Grid coords
                collected: false,
                insight: gameState.insights[placedCoins]
            });
            placedCoins++;
        }
    }

    // Place Exit
    let ex = gameState.cols - 2;
    let ey = gameState.rows - 2;
    while (gameState.map[ey][ex] !== 0) {
        ex--; 
    }
    gameState.exit = { x: ex, y: ey };

    // --- Enemies Init ---
    gameState.enemies = [];
    const enemyCount = 3; // Reduced to 3
    let placedEnemies = 0;
    while (placedEnemies < enemyCount) {
        // Spawn away from player (player is at 1,1)
        let ex = Math.floor(Math.random() * (gameState.cols - 4)) + 3; 
        let ey = Math.floor(Math.random() * (gameState.rows - 4)) + 3;

        if (gameState.map[ey][ex] === 0 && !gameState.enemies.some(e => e.gridX === ex && e.gridY === ey)) {
            const eSize = cs * 0.85; // Larger enemy size
            const eSpeed = gameState.player.speed * 0.4; // Reduced speed
            
            // Random initial direction
            const startDirs = [
                { vx: eSpeed, vy: 0 }, { vx: -eSpeed, vy: 0 },
                { vx: 0, vy: eSpeed }, { vx: 0, vy: -eSpeed }
            ];
            const startDir = startDirs[Math.floor(Math.random() * startDirs.length)];

            gameState.enemies.push({
                x: ex * cs + (cs - eSize) / 2,
                y: ey * cs + (cs - eSize) / 2,
                width: eSize,
                height: eSize,
                vx: startDir.vx, 
                vy: startDir.vy,
                speed: eSpeed,
                turnCooldown: 0
            });
            placedEnemies++;
        }
    }

    gameState.coinsCollected = 0;
    gameState.isVictory = false;
    updateUI();
    gameState.isPlaying = true;
    requestAnimationFrame(gameLoop);
}

// --- Game Loop ---
let lastTime = 0;
function gameLoop(timestamp) {
    if (!gameState.isPlaying) return;
    
    const dt = timestamp - lastTime;
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}

function update(dt) {
    const p = gameState.player;
    const cs = gameState.cellSize;

    // 1. Input -> Velocity
    p.vx = 0;
    p.vy = 0;
    
    // Keyboard Input
    if (gameState.keys.up) p.vy = -p.speed;
    if (gameState.keys.down) p.vy = p.speed;
    if (gameState.keys.left) { p.vx = -p.speed; p.facing = -1; }
    if (gameState.keys.right) { p.vx = p.speed; p.facing = 1; }

    // Touch Input
    if (gameState.touch.active) {
        const dx = gameState.touch.currentX - gameState.touch.startX;
        const dy = gameState.touch.currentY - gameState.touch.startY;
        
        if (Math.abs(dx) > gameState.touch.threshold || Math.abs(dy) > gameState.touch.threshold) {
            const angle = Math.atan2(dy, dx);
            p.vx = Math.cos(angle) * p.speed;
            p.vy = Math.sin(angle) * p.speed;
            
            if (Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) p.facing = -1;
                else p.facing = 1;
            }
        }
    }

    if (!gameState.touch.active && p.vx !== 0 && p.vy !== 0) {
        const factor = 1 / Math.sqrt(2);
        p.vx *= factor;
        p.vy *= factor;
    }

    // Update Animation State
    if (p.vx !== 0 || p.vy !== 0) {
        p.state = 'run';
    } else {
        p.state = 'idle';
    }

    p.frameTimer += dt;
    const maxFrames = p.state === 'idle' ? 11 : 12;
    while (p.frameTimer >= p.frameInterval) {
        p.frameTimer -= p.frameInterval;
        p.frame = (p.frame + 1) % maxFrames;
    }

    // 2. Player Movement & Collision
    const nextX = p.x + p.vx;
    if (!checkCollision(nextX, p.y, p.width, p.height)) {
        p.x = nextX;
    }

    const nextY = p.y + p.vy;
    if (!checkCollision(p.x, nextY, p.width, p.height)) {
        p.y = nextY;
    }

    // 3. Smart Enemy Logic
    gameState.enemies.forEach(enemy => {
        if (enemy.turnCooldown > 0) enemy.turnCooldown--;

        // Move
        enemy.x += enemy.vx;
        enemy.y += enemy.vy;

        // Calculate Grid Position
        const centerX = enemy.x + enemy.width / 2;
        const centerY = enemy.y + enemy.height / 2;
        const gx = Math.floor(centerX / cs);
        const gy = Math.floor(centerY / cs);
        
        const cellCenterX = gx * cs + cs / 2;
        const cellCenterY = gy * cs + cs / 2;
        const distToCenter = Math.abs(centerX - cellCenterX) + Math.abs(centerY - cellCenterY);

        // Collision with walls -> Reverse/Change
        if (checkCollision(enemy.x, enemy.y, enemy.width, enemy.height)) {
            enemy.x -= enemy.vx;
            enemy.y -= enemy.vy;
            chooseSmartDirection(enemy, gx, gy);
            enemy.turnCooldown = 10; // Add cooldown after forced turn
        }
        // At Intersection/Center -> Chance to turn
        else if (distToCenter < enemy.speed && enemy.turnCooldown === 0) {
            // Align perfectly to center to avoid getting stuck on turn
            enemy.x = cellCenterX - enemy.width / 2;
            enemy.y = cellCenterY - enemy.height / 2;
            
            // Check for intersections (40% chance to try turning if possible)
            if (Math.random() < 0.4) { 
                 chooseSmartDirection(enemy, gx, gy);
            }
            enemy.turnCooldown = 10; // Prevent re-snapping/re-turning immediately
        }
        
        // Player-Enemy Collision
        if (rectIntersect(p.x, p.y, p.width, p.height, enemy.x, enemy.y, enemy.width, enemy.height)) {
            gameOver();
        }
    });


    // 4. Object Interaction
    const pCenterX = p.x + p.width / 2;
    const pCenterY = p.y + p.height / 2;
    
    const gridX = Math.floor(pCenterX / cs);
    const gridY = Math.floor(pCenterY / cs);

    gameState.coins.forEach(coin => {
        if (!coin.collected && coin.x === gridX && coin.y === gridY) {
            coin.collected = true;
            gameState.coinsCollected++;
            // Play collect sound
            assets.collectSound.currentTime = 0; // Reset to start
            assets.collectSound.play().catch(e => console.log("Audio play failed:", e));
            showModal("You found a Gametize Credit!", coin.insight);
            updateUI();
        }
    });

    if (gridX === gameState.exit.x && gridY === gameState.exit.y) {
        if (gameState.coinsCollected >= 3) {
            gameState.isVictory = true;
            showModal("Victory!", "You escaped the maze with all credits!");
        }
    }
}

// Helper for AI to pick valid grid directions
function chooseSmartDirection(enemy, gx, gy) {
    const possible = [
        { dx: 0, dy: -1, vx: 0, vy: -enemy.speed }, // Up
        { dx: 0, dy: 1, vx: 0, vy: enemy.speed },   // Down
        { dx: -1, dy: 0, vx: -enemy.speed, vy: 0 }, // Left
        { dx: 1, dy: 0, vx: enemy.speed, vy: 0 }    // Right
    ];

    // Filter for walls
    const valid = possible.filter(d => {
        const nx = gx + d.dx;
        const ny = gy + d.dy;
        return nx >= 0 && nx < gameState.cols && ny >= 0 && ny < gameState.rows && gameState.map[ny][nx] === 0;
    });

    if (valid.length === 0) return; // Trapped

    // Prefer not reversing immediately unless dead end
    const nonReverse = valid.filter(d => !(d.vx === -enemy.vx && d.vy === -enemy.vy));
    
    if (nonReverse.length > 0) {
        const choice = nonReverse[Math.floor(Math.random() * nonReverse.length)];
        enemy.vx = choice.vx;
        enemy.vy = choice.vy;
    } else {
        // Dead end, reverse
        const choice = valid[0];
        enemy.vx = choice.vx;
        enemy.vy = choice.vy;
    }
}

function checkCollision(x, y, w, h) {
    const cs = gameState.cellSize;
    const corners = [
        { x: x, y: y },
        { x: x + w, y: y },
        { x: x, y: y + h },
        { x: x + w, y: y + h }
    ];

    for (let corner of corners) {
        const gx = Math.floor(corner.x / cs);
        const gy = Math.floor(corner.y / cs);
        
        if (gx < 0 || gx >= gameState.cols || gy < 0 || gy >= gameState.rows) return true;
        if (gameState.map[gy][gx] === 1) return true;
    }
    return false;
}

function rectIntersect(x1, y1, w1, h1, x2, y2, w2, h2) {
    // Shrink hitboxes slightly for fairness
    const padding = 4;
    return x2 + padding < x1 + w1 - padding && 
           x2 + w2 - padding > x1 + padding && 
           y2 + padding < y1 + h1 - padding && 
           y2 + h2 - padding > y1 + padding;
}

function gameOver() {
    gameState.isPlaying = false;
    modalTitle.innerText = "Game Over";
    modalMsg.innerText = "You were caught by an enemy!";
    gameState.isVictory = false; // Ensure it's a loss
    modalEl.classList.remove('hidden');
    // On close, it will reset
}

function draw() {
    // Clear
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cs = gameState.cellSize;
    const ox = gameState.offsetX;
    const oy = gameState.offsetY;

    // Draw Maze
    ctx.fillStyle = COLORS.wall;
    
    // 1. Walls
    for (let y = 0; y < gameState.rows; y++) {
        for (let x = 0; x < gameState.cols; x++) {
            if (gameState.map[y][x] === 1) {
                const cx = ox + x * cs + cs / 2;
                const cy = oy + y * cs + cs / 2;

                if (x < gameState.cols - 1 && gameState.map[y][x+1] === 1) {
                    ctx.fillRect(cx, cy - cs/3, cs, cs * 2/3);
                }
                if (y < gameState.rows - 1 && gameState.map[y+1][x] === 1) {
                    ctx.fillRect(cx - cs/3, cy, cs * 2/3, cs);
                }
            }
        }
    }

    // 2. Joints
    for (let y = 0; y < gameState.rows; y++) {
        for (let x = 0; x < gameState.cols; x++) {
            if (gameState.map[y][x] === 1) {
                const cx = ox + x * cs + cs / 2;
                const cy = oy + y * cs + cs / 2;
                ctx.beginPath();
                ctx.arc(cx, cy, cs / 3, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    // Draw Exit
    const exitX = ox + gameState.exit.x * cs + cs/2;
    const exitY = oy + gameState.exit.y * cs + cs/2;
    const exitSize = cs; 
    
    ctx.save();
    if (gameState.coinsCollected < 3) {
        ctx.filter = 'grayscale(100%)';
        ctx.globalAlpha = 0.6; 
    }
    ctx.drawImage(assets.exit, exitX - exitSize/2, exitY - exitSize/2, exitSize, exitSize);
    ctx.restore();

    // Draw Coins
    gameState.coins.forEach(coin => {
        if (!coin.collected) {
            const cx = ox + coin.x * cs + cs/2;
            const cy = oy + coin.y * cs + cs/2;
            const coinSize = cs * 0.8;
            ctx.drawImage(assets.coin, cx - coinSize/2, cy - coinSize/2, coinSize, coinSize);
        }
    });

    // Draw Enemies
    gameState.enemies.forEach(enemy => {
        const ex = ox + enemy.x;
        const ey = oy + enemy.y;
        const size = enemy.width; // Square assumption
        
        ctx.drawImage(assets.enemy, ex, ey, size, size);
    });

    // Draw Player Sprite
    const p = gameState.player;
    const screenX = ox + p.x + p.width / 2;
    const screenY = oy + p.y + p.height / 2;
    
    const sprite = p.state === 'idle' ? assets.idle : assets.run;
    const frameWidth = 32; 
    const frameHeight = 32;
    const sx = p.frame * frameWidth;
    const sy = 0;

    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.scale(p.facing, 1); 
    const drawSize = cs * 1.2; 
    ctx.drawImage(sprite, sx, sy, frameWidth, frameHeight, -drawSize/2, -drawSize/2, drawSize, drawSize);
    ctx.restore();

    // Debug Touch
    if (gameState.touch.active) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.arc(gameState.touch.startX, gameState.touch.startY, 30, 0, Math.PI*2);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.arc(gameState.touch.currentX, gameState.touch.currentY, 15, 0, Math.PI*2);
        ctx.fill();
    }
}

// --- Input Handling ---
window.addEventListener('keydown', (e) => {
    switch(e.key) {
        case 'ArrowUp': case 'w': case 'W': gameState.keys.up = true; break;
        case 'ArrowDown': case 's': case 'S': gameState.keys.down = true; break;
        case 'ArrowLeft': case 'a': case 'A': gameState.keys.left = true; break;
        case 'ArrowRight': case 'd': case 'D': gameState.keys.right = true; break;
    }
});

window.addEventListener('keyup', (e) => {
    switch(e.key) {
        case 'ArrowUp': case 'w': case 'W': gameState.keys.up = false; break;
        case 'ArrowDown': case 's': case 'S': gameState.keys.down = false; break;
        case 'ArrowLeft': case 'a': case 'A': gameState.keys.left = false; break;
        case 'ArrowRight': case 'd': case 'D': gameState.keys.right = false; break;
    }
});

// Touch Events
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    gameState.touch.active = true;
    gameState.touch.startX = touch.clientX;
    gameState.touch.startY = touch.clientY;
    gameState.touch.currentX = touch.clientX;
    gameState.touch.currentY = touch.clientY;
}, {passive: false});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!gameState.touch.active) return;
    const touch = e.changedTouches[0];
    gameState.touch.currentX = touch.clientX;
    gameState.touch.currentY = touch.clientY;
}, {passive: false});

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    gameState.touch.active = false;
    gameState.player.vx = 0;
    gameState.player.vy = 0;
}, {passive: false});


// --- UI Functions ---
function updateUI() {
    scoreEl.innerText = gameState.coinsCollected;
}

function showModal(title, message) {
    gameState.isPlaying = false; // Pause
    gameState.keys.up = false;
    gameState.keys.down = false;
    gameState.keys.left = false;
    gameState.keys.right = false;
    gameState.touch.active = false;
    
    modalTitle.innerText = title;
    modalMsg.innerText = message;
    modalEl.classList.remove('hidden');
}

closeBtn.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    
    if (gameState.isVictory) {
         startScreen.style.display = 'flex';
    } else if (!gameState.isPlaying && !gameState.isVictory && modalTitle.innerText === "Game Over") {
         startScreen.style.display = 'flex';
    } else if (modalTitle.innerText === "Game Over") {
         startScreen.style.display = 'flex';
    } else {
        gameState.isPlaying = true;
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }
});

startBtn.addEventListener('click', () => {
    if (startBtn.disabled) return;
    startScreen.style.display = 'none';
    initGame();
});
