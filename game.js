// Cobalt Thermopile - Main Game Script

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

let lastTime = 0;
let elapsedTime = 0;

function init() {
    requestAnimationFrame(gameLoop);
}

function update(deltaTime) {
    elapsedTime += deltaTime;
}

function drawIndustrialBackdrop() {
    // Deep underground cavern background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    bgGrad.addColorStop(0, '#070b12');
    bgGrad.addColorStop(1, '#0d1522');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle industrial grid
    ctx.strokeStyle = 'rgba(31, 111, 235, 0.08)';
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

    // Cyan energy horizon / conduit line
    const pulse = 0.35 + 0.2 * Math.sin(elapsedTime * 2.5);
    ctx.strokeStyle = `rgba(0, 229, 255, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GAME_HEIGHT - 60);
    ctx.lineTo(GAME_WIDTH, GAME_HEIGHT - 60);
    ctx.stroke();
}

function render() {
    drawIndustrialBackdrop();

    // Title & interface ready indicator
    ctx.save();
    ctx.textAlign = 'center';

    ctx.shadowColor = 'rgba(0, 229, 255, 0.6)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 38px "Segoe UI", sans-serif';
    ctx.fillText('COBALT THERMOPILE', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 18);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillText('UNDERGROUND MINING INTERFACE READY', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 18);
    ctx.restore();
}

function gameLoop(timestamp) {
    const deltaTime = Math.min((timestamp - lastTime) / 1000, 0.1) || 0;
    lastTime = timestamp;

    update(deltaTime);
    render();

    requestAnimationFrame(gameLoop);
}

window.addEventListener('load', init);
