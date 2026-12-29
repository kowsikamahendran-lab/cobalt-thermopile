// Cobalt Thermopile - Main Game Script (Engine & State Management)

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game Dimensions
const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;
const FLOOR_Y = GAME_HEIGHT - 60;

// Game States
const GAME_STATES = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER'
};

// Central Engine State
const gameState = {
    current: GAME_STATES.PLAYING,
    level: 1,
    score: 0,
    energy: 100,
    maxEnergy: 100,
    entities: [],
    player: null
};

// Player Character (Underground Cobalt Miner)
class Player {
    constructor(x, y) {
        this.width = 34;
        this.height = 52;
        this.x = x;
        this.y = y - this.height;
        this.vx = 0;
        this.vy = 0;
        this.speed = 240;
        this.facing = 1; // 1 = right, -1 = left
        this.state = 'idle'; // 'idle' | 'walk' | 'jump'
        this.animTimer = 0;
        this.onGround = true;
    }

    update(deltaTime) {
        this.animTimer += deltaTime;

        let dx = 0;
        let dy = 0;

        if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
        if (keys['ArrowRight'] || keys['KeyD']) dx += 1;
        if (keys['ArrowUp'] || keys['KeyW']) dy -= 1;
        if (keys['ArrowDown'] || keys['KeyS']) dy += 1;

        if (dx !== 0 && dy !== 0) {
            const inv = 1 / Math.SQRT2;
            dx *= inv;
            dy *= inv;
        }

        if (dx !== 0) {
            this.facing = dx > 0 ? 1 : -1;
        }

        this.state = (dx !== 0 || dy !== 0) ? 'walk' : 'idle';

        // Horizontal movement + boundary & obstacle collision
        const nextX = this.x + dx * this.speed * deltaTime;
        const minX = 62;
        const maxX = GAME_WIDTH - 62 - this.width;
        this.x = Math.max(minX, Math.min(maxX, nextX));

        for (const obs of getActiveObstacles()) {
            if (rectsOverlap(this.x, this.y, this.width, this.height, obs.x, obs.y, obs.width, obs.height)) {
                if (dx > 0) this.x = obs.x - this.width;
                else if (dx < 0) this.x = obs.x + obs.width;
            }
        }

        // Vertical movement + boundary & obstacle collision
        const nextY = this.y + dy * this.speed * deltaTime;
        const minY = 96;
        const maxY = FLOOR_Y - this.height;
        this.y = Math.max(minY, Math.min(maxY, nextY));

        for (const obs of getActiveObstacles()) {
            if (rectsOverlap(this.x, this.y, this.width, this.height, obs.x, obs.y, obs.width, obs.height)) {
                if (dy > 0) this.y = obs.y - this.height;
                else if (dy < 0) this.y = obs.y + obs.height;
            }
        }
    }

    render(ctx) {
        const bob = this.state === 'idle' ? Math.sin(this.animTimer * 3.5) * 1.5 : 0;
        const walkSwing = this.state === 'walk' ? Math.sin(this.animTimer * 12) * 5 : 0;

        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height);
        ctx.scale(this.facing, 1);

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Legs
        ctx.fillStyle = '#162438';
        ctx.fillRect(-9 + walkSwing * 0.5, -16, 7, 16);
        ctx.fillRect(2 - walkSwing * 0.5, -16, 7, 16);

        // Boots
        ctx.fillStyle = '#263b59';
        ctx.fillRect(-10 + walkSwing * 0.5, -4, 9, 4);
        ctx.fillRect(1 - walkSwing * 0.5, -4, 9, 4);

        // Thermopile Backpack (cyan energy core)
        ctx.fillStyle = '#101a29';
        ctx.fillRect(-16, -38 + bob, 7, 20);
        ctx.save();
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-14, -34 + bob, 3, 12);
        ctx.restore();

        // Armored Torso
        ctx.fillStyle = '#1e3a5f';
        ctx.fillRect(-10, -38 + bob, 20, 22);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.strokeRect(-10, -38 + bob, 20, 22);

        // Chest Core Accent
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-3, -32 + bob, 6, 6);

        // Helmet
        ctx.fillStyle = '#172842';
        ctx.fillRect(-9, -52 + bob, 18, 14);
        ctx.strokeStyle = '#2e4c78';
        ctx.strokeRect(-9, -52 + bob, 18, 14);

        // Glowing Cyan Visor
        ctx.save();
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(1, -48 + bob, 8, 5);
        ctx.restore();

        // Mining Arm
        ctx.fillStyle = '#223859';
        ctx.fillRect(4, -35 + bob, 8, 14);

        ctx.restore();
    }
}

// Input State
const keys = {};

// Solid environmental obstacles (machinery)
const solidObstacles = [
    { x: 76, y: FLOOR_Y - 110, width: 72, height: 110 }, // Cobalt Drill Rig
    { x: GAME_WIDTH - 158, y: FLOOR_Y - 75, width: 82, height: 75 } // Ore Hopper
];

// Energy-harvesting particles & feedback
const energyParticles = [];
let feedbackMessage = '';
let feedbackTimer = 0;

// Level 2 EMP Pulse State
const empState = {
    timer: 0,
    interval: 10,
    pulseFlash: 0,
    lastUsedNode: null,
    lockedNode: null,
    lockTimer: 0
};

// Level 2 Magnetic Ore Tremor State
const tremorState = {
    timer: 0,
    interval: 13,
    activeTimer: 0,
    pullDir: 1,
    shakeX: 0,
    shakeY: 0
};

// Level 1 Introductory Layout Objects
const level1Objects = {
    thermopileNodes: [
        { id: 'A', x: 340, y: 250, radius: 22, energized: false },
        { id: 'B', x: 620, y: 250, radius: 22, energized: false }
    ],
    coolingEmbers: [
        { x: 480, y: 365, radius: 14, collected: false },
        { x: 260, y: 175, radius: 14, collected: false },
        { x: 700, y: 175, radius: 14, collected: false }
    ],
    auxiliaryDoor: {
        x: GAME_WIDTH - 112,
        y: FLOOR_Y - 96,
        width: 44,
        height: 96,
        isOpen: false,
        openProgress: 0
    }
};

// Level 2 Advanced Underground Mining Layout Objects
const level2Objects = {
    thermopileNodes: [
        { id: 'A', x: 240, y: 200, radius: 22, energized: false },
        { id: 'B', x: 420, y: 310, radius: 22, energized: false },
        { id: 'C', x: 560, y: 185, radius: 22, energized: false },
        { id: 'D', x: 720, y: 300, radius: 22, energized: false }
    ],
    coolingEmbers: [
        { x: 190, y: 390, radius: 14, collected: false },
        { x: 480, y: 130, radius: 14, collected: false },
        { x: 640, y: 390, radius: 14, collected: false },
        { x: 800, y: 165, radius: 14, collected: false }
    ],
    extraStructures: [
        { x: 468, y: 230, width: 24, height: 110 }, // Central Coolant Pylon
        { x: 295, y: 340, width: 70, height: 22 }   // Industrial Bulkhead
    ],
    auxiliaryDoor: {
        x: GAME_WIDTH - 112,
        y: FLOOR_Y - 96,
        width: 44,
        height: 96,
        isOpen: false,
        openProgress: 0
    }
};

// HUD Elements
const hudLevel = document.getElementById('hud-level');
const hudEnergyFill = document.getElementById('hud-energy-fill');
const hudScore = document.getElementById('hud-score');
const hudStatus = document.getElementById('hud-status');

let lastTime = 0;
let elapsedTime = 0;

// Ambient floating dust particles in the mine
const dustMotes = Array.from({ length: 36 }, (_, i) => ({
    x: (i * 97) % GAME_WIDTH,
    y: (i * 53) % (GAME_HEIGHT - 80) + 40,
    radius: (i % 3) * 0.6 + 0.8,
    speedY: -6 - (i % 5) * 2,
    speedX: ((i % 3) - 1) * 4,
    alpha: 0.25 + (i % 4) * 0.12
}));

function init() {
    ctx.imageSmoothingEnabled = false;
    gameState.player = new Player(240, FLOOR_Y);
    gameState.entities.push(gameState.player);
    setupEngineListeners();
    updateHUD();
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

function getCurrentLevelObjects() {
    return gameState.level === 2 ? level2Objects : level1Objects;
}

function getActiveObstacles() {
    if (gameState.level === 2) {
        return solidObstacles.concat(level2Objects.extraStructures);
    }
    return solidObstacles;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function spawnEnergyParticles(x, y, count = 14) {
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 40 + Math.random() * 70;
        energyParticles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.6 + Math.random() * 0.3,
            maxLife: 0.9,
            radius: 2 + Math.random() * 2
        });
    }
}

function updateEnergyParticles(deltaTime) {
    for (let i = energyParticles.length - 1; i >= 0; i--) {
        const p = energyParticles[i];
        p.x += p.vx * deltaTime;
        p.y += p.vy * deltaTime;
        p.life -= deltaTime;
        if (p.life <= 0) {
            energyParticles.splice(i, 1);
        }
    }
}

function showFeedback(message, duration = 2.5) {
    feedbackMessage = message;
    feedbackTimer = duration;
}

function checkAuxiliaryDoorUnlock() {
    const levelObjs = getCurrentLevelObjects();
    if (levelObjs.auxiliaryDoor.isOpen) return;

    const allNodesActive = levelObjs.thermopileNodes.every(n => n.energized);
    const allEmbersCollected = levelObjs.coolingEmbers.every(e => e.collected);
    const hasEnoughEnergy = gameState.level === 2 ? gameState.energy >= 40 : true;

    if (allNodesActive && allEmbersCollected && hasEnoughEnergy) {
        levelObjs.auxiliaryDoor.isOpen = true;
        showFeedback('THERMOPILE CHARGED — AUXILIARY DOOR UNLOCKED', 3.5);
    } else if (allNodesActive && allEmbersCollected && !hasEnoughEnergy) {
        showFeedback('LOW ENERGY — NEED 40% ENERGY TO OPEN DOOR', 2.8);
    } else if (allNodesActive && !allEmbersCollected) {
        showFeedback('NODES ACTIVE — COLLECT REMAINING EMBERS TO OPEN DOOR', 2.8);
    }
}

function updateLevel1Door(deltaTime) {
    const levelObjs = getCurrentLevelObjects();
    const door = levelObjs.auxiliaryDoor;
    if (door.isOpen && door.openProgress < 1) {
        door.openProgress = Math.min(1, door.openProgress + deltaTime * 1.8);
    }

    if (door.isOpen && door.openProgress >= 0.8 && gameState.player) {
        const p = gameState.player;
        if (rectsOverlap(p.x, p.y, p.width, p.height, door.x, door.y, door.width, door.height)) {
            setGameState(GAME_STATES.LEVEL_COMPLETE);
        }
    }
}

function updateLevel2Tremors(deltaTime) {
    if (tremorState.activeTimer > 0) {
        tremorState.activeTimer -= deltaTime;
        tremorState.shakeX = (Math.random() - 0.5) * 6;
        tremorState.shakeY = (Math.random() - 0.5) * 6;

        // Apply gentle magnetic drift without overriding player controls
        if (gameState.player) {
            const drift = tremorState.pullDir * 65 * deltaTime;
            const minX = 62;
            const maxX = GAME_WIDTH - 62 - gameState.player.width;
            const nextX = Math.max(minX, Math.min(maxX, gameState.player.x + drift));
            let blocked = false;
            for (const obs of getActiveObstacles()) {
                if (rectsOverlap(nextX, gameState.player.y, gameState.player.width, gameState.player.height, obs.x, obs.y, obs.width, obs.height)) {
                    blocked = true;
                    break;
                }
            }
            if (!blocked) {
                gameState.player.x = nextX;
            }
        }

        if (tremorState.activeTimer <= 0) {
            tremorState.activeTimer = 0;
            tremorState.shakeX = 0;
            tremorState.shakeY = 0;
        }
        return;
    }

    tremorState.timer += deltaTime;
    if (tremorState.timer >= tremorState.interval) {
        tremorState.timer = 0;
        tremorState.activeTimer = 3.0;
        tremorState.pullDir *= -1;
        showFeedback('MAGNETIC ORE TREMOR — REPOSITION!', 2.5);
    }
}

function updateLevel2EMP(deltaTime) {
    if (empState.pulseFlash > 0) {
        empState.pulseFlash = Math.max(0, empState.pulseFlash - deltaTime);
    }

    if (empState.lockTimer > 0) {
        empState.lockTimer -= deltaTime;
        if (empState.lockTimer <= 0) {
            const unlockedId = empState.lockedNode ? empState.lockedNode.id : '';
            empState.lockedNode = null;
            empState.lockTimer = 0;
            showFeedback(`NODE ${unlockedId} AVAILABLE AGAIN`, 2.0);
        }
    }

    empState.timer += deltaTime;
    if (empState.timer >= empState.interval) {
        empState.timer = 0;
        empState.pulseFlash = 0.6;
        if (empState.lastUsedNode) {
            empState.lockedNode = empState.lastUsedNode;
            empState.lockTimer = 4.0;
            showFeedback(`EMP PULSE — NODE ${empState.lockedNode.id} TEMPORARILY LOCKED`, 2.5);
        } else {
            showFeedback('EMP PULSE DETECTED', 1.8);
        }
    }
}

function updateLevel1Embers() {
    if (!gameState.player) return;

    const levelObjs = getCurrentLevelObjects();
    const px = gameState.player.x + gameState.player.width / 2;
    const py = gameState.player.y + gameState.player.height / 2;

    for (const ember of levelObjs.coolingEmbers) {
        if (ember.collected) continue;
        const dist = Math.hypot(px - ember.x, py - ember.y);
        if (dist <= 34) {
            ember.collected = true;
            gameState.energy = Math.min(gameState.maxEnergy, gameState.energy + 15);
            gameState.score += 50;
            spawnEnergyParticles(ember.x, ember.y, 12);
            updateHUD();
            showFeedback('COOLING EMBER COLLECTED (+15 ENERGY)', 1.8);
            checkAuxiliaryDoorUnlock();
        }
    }
}

function handlePlayerAction() {
    if (gameState.current !== GAME_STATES.PLAYING || !gameState.player) return;

    const levelObjs = getCurrentLevelObjects();
    const px = gameState.player.x + gameState.player.width / 2;
    const py = gameState.player.y + gameState.player.height / 2;

    for (const node of levelObjs.thermopileNodes) {
        const dist = Math.hypot(px - node.x, py - node.y);
        if (dist <= 58) {
            if (gameState.level === 2 && empState.lockedNode === node) {
                showFeedback(`NODE ${node.id} LOCKED BY EMP`, 1.5);
                return;
            }
            if (!node.energized) {
                node.energized = true;
                if (gameState.level === 2) {
                    empState.lastUsedNode = node;
                }
                gameState.energy = Math.min(gameState.maxEnergy, gameState.energy + 15);
                gameState.score += 100;
                spawnEnergyParticles(node.x, node.y, 18);
                updateHUD();
                showFeedback(`NODE ${node.id} ENERGIZED (+100 ORE)`, 2.0);
                checkAuxiliaryDoorUnlock();
                return;
            }
        }
    }
}

function startLevel(levelNum) {
    gameState.level = levelNum;
    restartCurrentLevel(true);
}

function restartCurrentLevel(preserveScore = false) {
    gameState.energy = gameState.maxEnergy;
    if (!preserveScore) {
        gameState.score = 0;
    }
    energyParticles.length = 0;
    feedbackMessage = '';
    feedbackTimer = 0;
    empState.timer = 0;
    empState.pulseFlash = 0;
    empState.lastUsedNode = null;
    empState.lockedNode = null;
    empState.lockTimer = 0;
    tremorState.timer = 0;
    tremorState.activeTimer = 0;
    tremorState.shakeX = 0;
    tremorState.shakeY = 0;

    if (gameState.player) {
        gameState.player.x = 240;
        gameState.player.y = FLOOR_Y - gameState.player.height;
        gameState.player.facing = 1;
        gameState.player.state = 'idle';
    }

    const levelObjs = getCurrentLevelObjects();
    for (const node of levelObjs.thermopileNodes) {
        node.energized = false;
    }
    for (const ember of levelObjs.coolingEmbers) {
        ember.collected = false;
    }
    levelObjs.auxiliaryDoor.isOpen = false;
    levelObjs.auxiliaryDoor.openProgress = 0;

    setGameState(GAME_STATES.PLAYING);
    showFeedback(`SECTOR 0${gameState.level} STARTED`, 1.5);
}

function setupEngineListeners() {
    window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
            e.preventDefault();
        }
        if (e.code === 'Space' && !keys['Space']) {
            handlePlayerAction();
        }
        keys[e.code] = true;
        if (e.key === 'p' || e.key === 'P') {
            togglePause();
        }
        if (e.key === 'r' || e.key === 'R') {
            restartCurrentLevel();
        }
        if ((e.key === 'n' || e.key === 'N' || e.code === 'Enter') &&
            gameState.current === GAME_STATES.LEVEL_COMPLETE &&
            gameState.level === 1) {
            startLevel(2);
        }
    });

    canvas.addEventListener('click', (e) => {
        if (gameState.current === GAME_STATES.PAUSED) {
            togglePause();
            return;
        }
        if (gameState.current === GAME_STATES.GAME_OVER) {
            restartCurrentLevel();
            return;
        }
        if (gameState.current === GAME_STATES.LEVEL_COMPLETE) {
            if (gameState.level === 1) startLevel(2);
            else restartCurrentLevel();
            return;
        }
        if (gameState.current === GAME_STATES.PLAYING) {
            const rect = canvas.getBoundingClientRect();
            const clickX = (e.clientX - rect.left) * (GAME_WIDTH / rect.width);
            const clickY = (e.clientY - rect.top) * (GAME_HEIGHT / rect.height);
            const levelObjs = getCurrentLevelObjects();
            for (const node of levelObjs.thermopileNodes) {
                if (Math.hypot(clickX - node.x, clickY - node.y) <= node.radius + 12) {
                    handlePlayerAction();
                    return;
                }
            }
        }
    });

    window.addEventListener('keyup', (e) => {
        keys[e.code] = false;
    });
}

function setGameState(newState) {
    gameState.current = newState;
    updateHUD();
}

function togglePause() {
    if (gameState.current === GAME_STATES.PLAYING) {
        setGameState(GAME_STATES.PAUSED);
    } else if (gameState.current === GAME_STATES.PAUSED) {
        setGameState(GAME_STATES.PLAYING);
    }
}

function updateHUD() {
    if (hudLevel) {
        hudLevel.textContent = `SECTOR 0${gameState.level}`;
    }
    if (hudEnergyFill) {
        const pct = Math.max(0, Math.min(100, (gameState.energy / gameState.maxEnergy) * 100));
        hudEnergyFill.style.width = `${pct}%`;
    }
    if (hudScore) {
        hudScore.textContent = String(gameState.score).padStart(4, '0');
    }
    if (hudStatus) {
        if (gameState.current === GAME_STATES.PAUSED) {
            hudStatus.textContent = 'SYSTEMS PAUSED';
        } else if (gameState.current === GAME_STATES.GAME_OVER) {
            hudStatus.textContent = 'CORE DEPLETED';
        } else if (gameState.current === GAME_STATES.LEVEL_COMPLETE) {
            hudStatus.textContent = 'SECTOR COMPLETE';
        } else if (gameState.energy <= 25) {
            hudStatus.textContent = 'LOW ENERGY';
        } else {
            hudStatus.textContent = 'SYSTEMS ONLINE';
        }
    }
}

function update(deltaTime) {
    if (gameState.current !== GAME_STATES.PLAYING) {
        return;
    }

    elapsedTime += deltaTime;

    // Update ambient dust motes
    for (const mote of dustMotes) {
        mote.y += mote.speedY * deltaTime;
        mote.x += mote.speedX * deltaTime;
        if (mote.y < 30) mote.y = FLOOR_Y - 10;
        if (mote.x < 40) mote.x = GAME_WIDTH - 40;
        if (mote.x > GAME_WIDTH - 40) mote.x = 40;
    }

    updateEntities(deltaTime);
    const drainRate = gameState.level === 2 ? 2.4 : 1.8;
    gameState.energy = Math.max(0, gameState.energy - drainRate * deltaTime);
    updateHUD();
    if (gameState.energy <= 0) {
        setGameState(GAME_STATES.GAME_OVER);
        return;
    }
    updateLevel1Embers();
    updateLevel1Door(deltaTime);
    if (gameState.level === 2) {
        updateLevel2EMP(deltaTime);
        updateLevel2Tremors(deltaTime);
    }
    updateEnergyParticles(deltaTime);

    if (feedbackTimer > 0) {
        feedbackTimer = Math.max(0, feedbackTimer - deltaTime);
    }
}

function updateEntities(deltaTime) {
    for (const entity of gameState.entities) {
        if (typeof entity.update === 'function') {
            entity.update(deltaTime);
        }
    }
}

function clearCanvas() {
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
}

function drawIndustrialBackdrop() {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    bgGrad.addColorStop(0, '#060a11');
    bgGrad.addColorStop(0.55, '#0b121e');
    bgGrad.addColorStop(1, '#0d1522');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Distant cavern rock silhouettes
    ctx.fillStyle = '#090f1a';
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.lineTo(140, 200);
    ctx.lineTo(290, 240);
    ctx.lineTo(470, 175);
    ctx.lineTo(650, 225);
    ctx.lineTo(820, 185);
    ctx.lineTo(GAME_WIDTH, 230);
    ctx.lineTo(GAME_WIDTH, GAME_HEIGHT);
    ctx.lineTo(0, GAME_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Subtle industrial grid
    ctx.strokeStyle = 'rgba(31, 111, 235, 0.07)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, GAME_HEIGHT);
        ctx.stroke();
    }
    for (let y = 0; y <= GAME_HEIGHT; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(GAME_WIDTH, y);
        ctx.stroke();
    }
}

function drawRockyWallsAndFloor() {
    // Rocky ceiling
    ctx.fillStyle = '#111927';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(GAME_WIDTH, 0);
    ctx.lineTo(GAME_WIDTH, 48);
    const ceilingPoints = [880, 62, 760, 42, 640, 68, 510, 46, 380, 70, 240, 44, 120, 64, 0, 50];
    for (let i = 0; i < ceilingPoints.length; i += 2) {
        ctx.lineTo(ceilingPoints[i], ceilingPoints[i + 1]);
    }
    ctx.closePath();
    ctx.fill();

    // Left rocky wall
    ctx.fillStyle = '#121b2a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(54, 0);
    ctx.lineTo(44, 110);
    ctx.lineTo(62, 220);
    ctx.lineTo(40, 340);
    ctx.lineTo(58, FLOOR_Y);
    ctx.lineTo(0, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Right rocky wall
    ctx.beginPath();
    ctx.moveTo(GAME_WIDTH, 0);
    ctx.lineTo(GAME_WIDTH - 54, 0);
    ctx.lineTo(GAME_WIDTH - 42, 130);
    ctx.lineTo(GAME_WIDTH - 64, 250);
    ctx.lineTo(GAME_WIDTH - 44, 370);
    ctx.lineTo(GAME_WIDTH - 58, FLOOR_Y);
    ctx.lineTo(GAME_WIDTH, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Embedded cobalt crystal veins on walls
    const crystals = [
        { x: 46, y: 155, w: 12, h: 22 },
        { x: 42, y: 310, w: 14, h: 26 },
        { x: GAME_WIDTH - 56, y: 195, w: 14, h: 24 },
        { x: GAME_WIDTH - 52, y: 350, w: 12, h: 20 }
    ];
    for (const c of crystals) {
        ctx.save();
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#1f6feb';
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + c.w, c.y - c.h * 0.4);
        ctx.lineTo(c.x + c.w * 0.7, c.y + c.h * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(c.x + 2, c.y - 2, 4, 6);
        ctx.restore();
    }

    // Industrial steel floor
    ctx.fillStyle = '#141e2e';
    ctx.fillRect(0, FLOOR_Y, GAME_WIDTH, 60);

    // Floor plating seams
    ctx.strokeStyle = '#223552';
    ctx.lineWidth = 2;
    for (let x = 0; x < GAME_WIDTH; x += 80) {
        ctx.strokeRect(x, FLOOR_Y, 80, 60);
    }

    // Cyan energy conduit line along floor edge
    const pulse = 0.45 + 0.25 * Math.sin(elapsedTime * 2.5);
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = `rgba(0, 229, 255, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    ctx.lineTo(GAME_WIDTH, FLOOR_Y);
    ctx.stroke();
    ctx.restore();
}

function drawIndustrialStructures() {
    const pillarPositions = [180, 480, 780];
    for (const px of pillarPositions) {
        ctx.fillStyle = '#172336';
        ctx.fillRect(px - 10, 45, 20, FLOOR_Y - 45);
        ctx.strokeStyle = '#263b59';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 10, 45, 20, FLOOR_Y - 45);

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.beginPath();
        for (let y = 60; y < FLOOR_Y - 20; y += 45) {
            ctx.moveTo(px - 10, y);
            ctx.lineTo(px + 10, y + 30);
        }
        ctx.stroke();
    }

    // Overhead industrial pipework & cyan coolant conduit
    ctx.fillStyle = '#1b2940';
    ctx.fillRect(50, 82, GAME_WIDTH - 100, 12);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.fillRect(50, 86, GAME_WIDTH - 100, 3);
}

function drawMiningMachinery() {
    const rigX = 76;
    const rigY = FLOOR_Y - 110;

    ctx.fillStyle = '#1b283d';
    ctx.fillRect(rigX, rigY, 72, 110);
    ctx.strokeStyle = '#2e476b';
    ctx.lineWidth = 2;
    ctx.strokeRect(rigX, rigY, 72, 110);

    const coreGlow = 0.6 + 0.35 * Math.sin(elapsedTime * 4);
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = `rgba(0, 229, 255, ${coreGlow})`;
    ctx.fillRect(rigX + 22, rigY + 24, 28, 36);
    ctx.restore();

    const drillOffset = Math.sin(elapsedTime * 10) * 2;
    ctx.fillStyle = '#334e73';
    ctx.beginPath();
    ctx.moveTo(rigX + 16, rigY + 110);
    ctx.lineTo(rigX + 56, rigY + 110);
    ctx.lineTo(rigX + 36, rigY + 132 + drillOffset);
    ctx.closePath();
    ctx.fill();

    const hopX = GAME_WIDTH - 158;
    const hopY = FLOOR_Y - 75;
    ctx.fillStyle = '#182438';
    ctx.fillRect(hopX, hopY, 82, 75);
    ctx.strokeStyle = '#2e476b';
    ctx.strokeRect(hopX, hopY, 82, 75);

    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(hopX + 10, hopY + 12, 8, 8);
}

function drawLightingAndParticles() {
    const lightPositions = [240, 480, 720];
    for (const lx of lightPositions) {
        const coneGrad = ctx.createRadialGradient(lx, 75, 4, lx, 220, 170);
        coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
        coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - 12, 75);
        ctx.lineTo(lx + 12, 75);
        ctx.lineTo(lx + 110, FLOOR_Y);
        ctx.lineTo(lx - 110, FLOOR_Y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(lx - 10, 72, 20, 4);
    }

    for (const mote of dustMotes) {
        ctx.fillStyle = `rgba(0, 229, 255, ${mote.alpha})`;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawLevel1Environment() {
    const [nodeA, nodeB] = level1Objects.thermopileNodes;

    // Cobalt-alloy thermopile conduit connecting Node A and Node B
    ctx.save();
    ctx.strokeStyle = '#1f6feb';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(nodeA.x, nodeA.y);
    ctx.lineTo(nodeB.x, nodeB.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nodeA.x, nodeA.y);
    ctx.lineTo(nodeB.x, nodeB.y);
    ctx.stroke();

    // Active heat-gradient energy-flow pulses when both nodes are energized
    if (nodeA.energized && nodeB.energized) {
        for (let i = 0; i < 3; i++) {
            const t = ((elapsedTime * 0.8 + i / 3) % 1);
            const fx = nodeA.x + (nodeB.x - nodeA.x) * t;
            const fy = nodeA.y + (nodeB.y - nodeA.y) * t;
            ctx.shadowColor = '#00e5ff';
            ctx.shadowBlur = 12;
            ctx.fillStyle = '#e0f2fe';
            ctx.beginPath();
            ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();

    // Two-Node Cobalt-Alloy Thermopile
    const px = gameState.player ? gameState.player.x + gameState.player.width / 2 : -999;
    const py = gameState.player ? gameState.player.y + gameState.player.height / 2 : -999;

    for (const node of level1Objects.thermopileNodes) {
        const pulse = 0.5 + 0.3 * Math.sin(elapsedTime * 3);
        const nearPlayer = Math.hypot(px - node.x, py - node.y) <= 58;
        ctx.save();
        ctx.fillStyle = '#162336';
        ctx.strokeStyle = node.energized ? '#00e5ff' : (nearPlayer ? '#7dd3fc' : '#2e4a73');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = node.energized ? 18 : 8;
        ctx.fillStyle = node.energized
            ? '#00e5ff'
            : `rgba(31, 111, 235, ${pulse + 0.25})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`NODE ${node.id}`, node.x, node.y - node.radius - 8);

        if (nearPlayer && !node.energized && empState.lockedNode !== node) {
            ctx.fillStyle = '#00e5ff';
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillText('[SPACE] HARVEST', node.x, node.y + node.radius + 16);
        }

        // Electrical lock effect during EMP
        if (empState.lockedNode === node) {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let a = 0; a < 6; a++) {
                const ang = (Math.PI * 2 * a) / 6 + elapsedTime * 8;
                const r1 = node.radius + 4;
                const r2 = node.radius + 12;
                ctx.moveTo(node.x + Math.cos(ang) * r1, node.y + Math.sin(ang) * r1);
                ctx.lineTo(node.x + Math.cos(ang + 0.25) * r2, node.y + Math.sin(ang + 0.25) * r2);
            }
            ctx.stroke();

            ctx.fillStyle = '#facc15';
            ctx.font = 'bold 10px "Segoe UI", sans-serif';
            ctx.fillText('EMP LOCKED', node.x, node.y + node.radius + 16);
        }
        ctx.restore();
    }

    // Cooling Embers
    for (const ember of level1Objects.coolingEmbers) {
        if (ember.collected) continue;
        const flicker = 0.65 + 0.3 * Math.sin(elapsedTime * 5 + ember.x);
        ctx.save();
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.fillStyle = `rgba(56, 189, 248, ${flicker})`;
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();

        // Orbiting ember spark
        const sparkAng = elapsedTime * 3.5 + ember.x;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(
            ember.x + Math.cos(sparkAng) * (ember.radius + 3),
            ember.y + Math.sin(sparkAng) * (ember.radius + 3),
            2, 0, Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
    }

    // Auxiliary Door
    const door = level1Objects.auxiliaryDoor;
    ctx.save();
    ctx.fillStyle = '#111a28';
    ctx.fillRect(door.x - 4, door.y - 4, door.width + 8, door.height + 4);
    ctx.strokeStyle = door.isOpen ? '#00e5ff' : '#334e73';
    ctx.lineWidth = 2;
    ctx.strokeRect(door.x - 4, door.y - 4, door.width + 8, door.height + 4);

    // Glowing exit portal behind the door
    if (door.openProgress > 0) {
        ctx.fillStyle = `rgba(0, 229, 255, ${0.25 * door.openProgress})`;
        ctx.fillRect(door.x, door.y, door.width, door.height);
    }

    // Sliding blast door panel
    const panelHeight = door.height * (1 - door.openProgress);
    if (panelHeight > 1) {
        ctx.fillStyle = '#1b2a40';
        ctx.fillRect(door.x, door.y, door.width, panelHeight);
        ctx.strokeStyle = '#283f61';
        for (let y = door.y + 16; y < door.y + panelHeight; y += 16) {
            ctx.beginPath();
            ctx.moveTo(door.x, y);
            ctx.lineTo(door.x + door.width, y);
            ctx.stroke();
        }
    }

    // Door status light & exit label
    ctx.fillStyle = door.isOpen ? '#00e5ff' : '#ef4444';
    ctx.fillRect(door.x + door.width / 2 - 4, door.y - 12, 8, 5);
    if (door.isOpen) {
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', door.x + door.width / 2, door.y - 18);
    }
    ctx.restore();
}

function renderEntities() {
    for (const entity of gameState.entities) {
        if (typeof entity.render === 'function') {
            entity.render(ctx);
        }
    }
}

function drawOverlayBanner(title, subtitle) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 17, 0.72)';
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    ctx.textAlign = 'center';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 34px "Segoe UI", sans-serif';
    ctx.fillText(title, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 10);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillText(subtitle, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 24);
    ctx.restore();
}

function drawLevel2Environment() {
    // Additional Industrial Structures
    for (const s of level2Objects.extraStructures) {
        ctx.save();
        ctx.fillStyle = '#162235';
        ctx.fillRect(s.x, s.y, s.width, s.height);
        ctx.strokeStyle = '#2e4a73';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x, s.y, s.width, s.height);

        ctx.fillStyle = 'rgba(0, 229, 255, 0.35)';
        ctx.fillRect(s.x + 4, s.y + 4, Math.max(4, s.width - 8), 4);
        ctx.restore();
    }

    // Multi-Node Thermopile Conduits (A -> B -> C -> D)
    const nodes = level2Objects.thermopileNodes;
    ctx.save();
    ctx.strokeStyle = '#1f6feb';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i++) {
        ctx.lineTo(nodes[i].x, nodes[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i++) {
        ctx.lineTo(nodes[i].x, nodes[i].y);
    }
    ctx.stroke();

    // Energy-flow pulses along active connected segments
    for (let i = 0; i < nodes.length - 1; i++) {
        if (nodes[i].energized && nodes[i + 1].energized) {
            for (let p = 0; p < 2; p++) {
                const t = (elapsedTime * 0.9 + p * 0.5) % 1;
                const fx = nodes[i].x + (nodes[i + 1].x - nodes[i].x) * t;
                const fy = nodes[i].y + (nodes[i + 1].y - nodes[i].y) * t;
                ctx.shadowColor = '#00e5ff';
                ctx.shadowBlur = 12;
                ctx.fillStyle = '#e0f2fe';
                ctx.beginPath();
                ctx.arc(fx, fy, 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    ctx.restore();

    // Multi-Node Thermopile Nodes
    const px = gameState.player ? gameState.player.x + gameState.player.width / 2 : -999;
    const py = gameState.player ? gameState.player.y + gameState.player.height / 2 : -999;

    for (const node of nodes) {
        const pulse = 0.5 + 0.3 * Math.sin(elapsedTime * 3);
        const nearPlayer = Math.hypot(px - node.x, py - node.y) <= 58;
        ctx.save();
        ctx.fillStyle = '#162336';
        ctx.strokeStyle = node.energized ? '#00e5ff' : (nearPlayer ? '#7dd3fc' : '#2e4a73');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = node.energized ? 18 : 8;
        ctx.fillStyle = node.energized
            ? '#00e5ff'
            : `rgba(31, 111, 235, ${pulse + 0.25})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`NODE ${node.id}`, node.x, node.y - node.radius - 8);

        if (nearPlayer && !node.energized && empState.lockedNode !== node) {
            ctx.fillStyle = '#00e5ff';
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillText('[SPACE] HARVEST', node.x, node.y + node.radius + 16);
        }

        // Electrical lock effect during EMP
        if (empState.lockedNode === node) {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let a = 0; a < 6; a++) {
                const ang = (Math.PI * 2 * a) / 6 + elapsedTime * 8;
                const r1 = node.radius + 4;
                const r2 = node.radius + 12;
                ctx.moveTo(node.x + Math.cos(ang) * r1, node.y + Math.sin(ang) * r1);
                ctx.lineTo(node.x + Math.cos(ang + 0.25) * r2, node.y + Math.sin(ang + 0.25) * r2);
            }
            ctx.stroke();

            ctx.fillStyle = '#facc15';
            ctx.font = 'bold 10px "Segoe UI", sans-serif';
            ctx.fillText('EMP LOCKED', node.x, node.y + node.radius + 16);
        }
        ctx.restore();
    }

    // Cooling Embers
    for (const ember of level2Objects.coolingEmbers) {
        if (ember.collected) continue;
        const flicker = 0.65 + 0.3 * Math.sin(elapsedTime * 5 + ember.x);
        ctx.save();
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.fillStyle = `rgba(56, 189, 248, ${flicker})`;
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();

        // Orbiting ember spark
        const sparkAng = elapsedTime * 3.5 + ember.x;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(
            ember.x + Math.cos(sparkAng) * (ember.radius + 3),
            ember.y + Math.sin(sparkAng) * (ember.radius + 3),
            2, 0, Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
    }

    // Auxiliary Door
    const door = level2Objects.auxiliaryDoor;
    ctx.save();
    ctx.fillStyle = '#111a28';
    ctx.fillRect(door.x - 4, door.y - 4, door.width + 8, door.height + 4);
    ctx.strokeStyle = door.isOpen ? '#00e5ff' : '#334e73';
    ctx.lineWidth = 2;
    ctx.strokeRect(door.x - 4, door.y - 4, door.width + 8, door.height + 4);

    if (door.openProgress > 0) {
        ctx.fillStyle = `rgba(0, 229, 255, ${0.25 * door.openProgress})`;
        ctx.fillRect(door.x, door.y, door.width, door.height);
    }

    const panelHeight = door.height * (1 - door.openProgress);
    if (panelHeight > 1) {
        ctx.fillStyle = '#1b2a40';
        ctx.fillRect(door.x, door.y, door.width, panelHeight);
        ctx.strokeStyle = '#283f61';
        for (let y = door.y + 16; y < door.y + panelHeight; y += 16) {
            ctx.beginPath();
            ctx.moveTo(door.x, y);
            ctx.lineTo(door.x + door.width, y);
            ctx.stroke();
        }
    }

    ctx.fillStyle = door.isOpen ? '#00e5ff' : '#ef4444';
    ctx.fillRect(door.x + door.width / 2 - 4, door.y - 12, 8, 5);
    if (door.isOpen) {
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', door.x + door.width / 2, door.y - 18);
    }
    ctx.restore();
}

function drawObjectiveHUD() {
    const levelObjs = getCurrentLevelObjects();
    const activeNodes = levelObjs.thermopileNodes.filter(n => n.energized).length;
    const totalNodes = levelObjs.thermopileNodes.length;
    const collectedEmbers = levelObjs.coolingEmbers.filter(e => e.collected).length;
    const totalEmbers = levelObjs.coolingEmbers.length;
    const doorOpen = levelObjs.auxiliaryDoor.isOpen;
    const boxHeight = gameState.level === 2 ? 104 : 74;

    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 24, 0.82)';
    ctx.fillRect(16, 16, 240, boxHeight);
    ctx.strokeStyle = '#1f6feb';
    ctx.lineWidth = 1;
    ctx.strokeRect(16, 16, 240, boxHeight);

    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`SECTOR 0${gameState.level} OBJECTIVES`, 26, 33);

    ctx.font = '11px "Consolas", monospace';
    ctx.fillStyle = activeNodes === totalNodes ? '#00e5ff' : '#cbd5e1';
    ctx.fillText(`THERMOPILE NODES : ${activeNodes}/${totalNodes}`, 26, 51);

    ctx.fillStyle = collectedEmbers === totalEmbers ? '#00e5ff' : '#cbd5e1';
    ctx.fillText(`COOLING EMBERS   : ${collectedEmbers}/${totalEmbers}`, 26, 66);

    ctx.fillStyle = doorOpen ? '#00e5ff' : '#f87171';
    ctx.fillText(`AUXILIARY DOOR   : ${doorOpen ? 'OPEN' : 'LOCKED'}`, 26, 81);

    if (gameState.level === 2) {
        const empText = empState.lockedNode
            ? `LOCKED (${empState.lockTimer.toFixed(1)}s)`
            : 'CLEAR';
        ctx.fillStyle = empState.lockedNode ? '#facc15' : '#94a3b8';
        ctx.fillText(`EMP STATUS       : ${empText}`, 26, 96);

        const tremorText = tremorState.activeTimer > 0 ? 'ACTIVE' : 'STABLE';
        ctx.fillStyle = tremorState.activeTimer > 0 ? '#f87171' : '#94a3b8';
        ctx.fillText(`SEISMIC TREMORS  : ${tremorText}`, 26, 111);
    }
    ctx.restore();
}

function render() {
    clearCanvas();
    ctx.save();
    if (gameState.level === 2 && tremorState.activeTimer > 0) {
        ctx.translate(tremorState.shakeX, tremorState.shakeY);
    }
    drawIndustrialBackdrop();
    drawIndustrialStructures();
    drawRockyWallsAndFloor();
    drawMiningMachinery();
    drawLightingAndParticles();
    if (gameState.level === 1) {
        drawLevel1Environment();
    } else if (gameState.level === 2) {
        drawLevel2Environment();
    }
    renderEntities();
    ctx.restore();

    // Render energy-harvesting particles
    for (const p of energyParticles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = '#00e5ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // Magnetic tremor interference lines
    if (gameState.level === 2 && tremorState.activeTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.18)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) {
            const ly = ((elapsedTime * 180 + i * 135) % (FLOOR_Y - 60)) + 50;
            ctx.beginPath();
            ctx.moveTo(60, ly);
            ctx.lineTo(GAME_WIDTH - 60, ly);
            ctx.stroke();
        }
        ctx.restore();
    }

    // EMP Pulse screen flash effect
    if (gameState.level === 2 && empState.pulseFlash > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(56, 189, 248, ${0.22 * (empState.pulseFlash / 0.6)})`;
        ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
        ctx.restore();
    }

    // Interaction feedback banner
    if (feedbackTimer > 0 && feedbackMessage) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(13, 21, 34, 0.85)';
        ctx.fillRect(GAME_WIDTH / 2 - 210, 108, 420, 28);
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1;
        ctx.strokeRect(GAME_WIDTH / 2 - 210, 108, 420, 28);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        ctx.fillText(feedbackMessage, GAME_WIDTH / 2, 126);
        ctx.restore();
    }

    if (gameState.current === GAME_STATES.PLAYING) {
        drawObjectiveHUD();
    }

    if (gameState.current === GAME_STATES.PAUSED) {
        drawOverlayBanner('SYSTEMS PAUSED', 'Press P to Resume | Press R to Restart');
    } else if (gameState.current === GAME_STATES.LEVEL_COMPLETE) {
        if (gameState.level === 1) {
            drawOverlayBanner('SECTOR 01 COMPLETE', 'Press N or Enter for Sector 02 | Press R to Restart');
        } else {
            drawOverlayBanner('SECTOR 02 COMPLETE', 'All Thermopiles Charged — Press R to Replay Sector 02');
        }
    } else if (gameState.current === GAME_STATES.GAME_OVER) {
        drawOverlayBanner('THERMAL CORE DEPLETED', 'Press R to Restart Sector 01');
    }
}

function gameLoop(timestamp) {
    const deltaTime = Math.min((timestamp - lastTime) / 1000, 0.05) || 0;
    lastTime = timestamp;

    update(deltaTime);
    render();

    requestAnimationFrame(gameLoop);
}

window.addEventListener('load', init);
