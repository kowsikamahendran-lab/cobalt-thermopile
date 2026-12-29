// Cobalt Thermopile - Main Game Script

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

let lastTime = 0;

function init() {
    requestAnimationFrame(gameLoop);
}

function update(deltaTime) {
    // Game state updates will be added in subsequent phases
}

function render() {
    // Clear canvas
    ctx.fillStyle = '#10151f';
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Title placeholder
    ctx.fillStyle = '#58a6ff';
    ctx.font = 'bold 36px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COBALT THERMOPILE', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 16);

    ctx.fillStyle = '#8b949e';
    ctx.font = '16px "Segoe UI", sans-serif';
    ctx.fillText('Phase 1: Project Setup Complete', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20);
}

function gameLoop(timestamp) {
    const deltaTime = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    update(deltaTime);
    render();

    requestAnimationFrame(gameLoop);
}

window.addEventListener('load', init);
