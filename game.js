const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE_SIZE = 20;
const COLS = 39;
const ROWS = 29;
const PLAYER_SPEED = 2;
const BULLET_SPEED = 5;
const ENEMY_SPEED = 1.2;

const DIRECTIONS = {
    UP: { x: 0, y: -1, angle: 0 },
    DOWN: { x: 0, y: 1, angle: Math.PI },
    LEFT: { x: -1, y: 0, angle: -Math.PI / 2 },
    RIGHT: { x: 1, y: 0, angle: Math.PI / 2 }
};

const TILE = {
    EMPTY: 0,
    BRICK: 1,
    STEEL: 2,
    BASE: 3
};

const COLORS = {
    brick: '#d35400',
    brickDark: '#a04000',
    steel: '#7f8c8d',
    steelDark: '#566573',
    base: '#f1c40f',
    baseDark: '#b7950b',
    player: '#3498db',
    enemy: '#e74c3c',
    bullet: '#f39c12',
    bg: '#111'
};

let game = {
    state: 'start',
    score: 0,
    lives: 3,
    level: 1,
    enemies: [],
    bullets: [],
    particles: [],
    player: null,
    base: null,
    map: [],
    keys: {},
    lastShot: 0,
    enemySpawnTimer: 0,
    maxEnemies: 4,
    enemiesToSpawn: 10,
    frameCount: 0
};

const LEVEL_MAP = [
    '111111111111111111111111111111111111111',
    '100000000000000000000000000000000000001',
    '10111101111100000000000001111101111101',
    '10111101111100000000000001111101111101',
    '10111101111100000000000001111101111101',
    '100000000000000000000000000000000000001',
    '100111111111100011111000111111111100001',
    '100111111111100011111000111111111100001',
    '100000000000000000000000000000000000001',
    '10110000000011111000011111000000001101',
    '10110000000011111000011111000000001101',
    '10110000000000000000000000000000001101',
    '10000011110000001111100000011110000001',
    '10000011110000001111100000011110000001',
    '10000000000000000000000000000000000001',
    '10111100001111110000011111110000111101',
    '10111100001111110000011111110000111101',
    '10111100000000000000000000000000111101',
    '10000000011110001111100011110000000001',
    '10000000011110001111100011110000000001',
    '10111100000000000000000000000000111101',
    '10111100001111111111111111110000111101',
    '10111100001111111111111111110000111101',
    '10000000000000000000000000000000000001',
    '10111101111100000000000001111101111101',
    '10111101111100000000000001111101111101',
    '10111101111100000000000001111101111101',
    '100000000000000000000000000000000000001',
    '111111111111111111111113111111111111111'
];

function initMap() {
    game.map = [];
    for (let r = 0; r < ROWS; r++) {
        const row = [];
        for (let c = 0; c < COLS; c++) {
            const char = LEVEL_MAP[r]?.[c] || '0';
            row.push(parseInt(char));
        }
        game.map.push(row);
    }
}

function createPlayer() {
    return {
        x: 10 * TILE_SIZE,
        y: 26 * TILE_SIZE,
        width: TILE_SIZE * 2 - 2,
        height: TILE_SIZE * 2 - 2,
        dir: DIRECTIONS.UP,
        speed: PLAYER_SPEED,
        color: COLORS.player,
        cooldown: 0,
        invincible: 0
    };
}

function createEnemy(x, y) {
    const dirs = [DIRECTIONS.UP, DIRECTIONS.DOWN, DIRECTIONS.LEFT, DIRECTIONS.RIGHT];
    return {
        x: x,
        y: y,
        width: TILE_SIZE * 2 - 2,
        height: TILE_SIZE * 2 - 2,
        dir: dirs[Math.floor(Math.random() * dirs.length)],
        speed: ENEMY_SPEED + game.level * 0.15,
        color: COLORS.enemy,
        cooldown: 0,
        aiTimer: 0,
        alive: true
    };
}

function createBullet(x, y, dir, owner) {
    return {
        x: x,
        y: y,
        width: 6,
        height: 6,
        dir: dir,
        speed: BULLET_SPEED,
        owner: owner,
        alive: true
    };
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 12; i++) {
        game.particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 6,
            vy: (Math.random() - 0.5) * 6,
            life: 30,
            maxLife: 30,
            color: color,
            size: Math.random() * 4 + 2
        });
    }
}

function rectsIntersect(a, b) {
    return a.x < b.x + b.width &&
           a.x + a.width > b.x &&
           a.y < b.y + b.height &&
           a.y + a.height > b.y;
}

function pointToTile(x, y) {
    return {
        c: Math.floor(x / TILE_SIZE),
        r: Math.floor(y / TILE_SIZE)
    };
}

function canMove(entity, dx, dy) {
    const newX = entity.x + dx;
    const newY = entity.y + dy;

    if (newX < 0 || newX + entity.width > canvas.width ||
        newY < 0 || newY + entity.height > canvas.height) {
        return false;
    }

    const corners = [
        { x: newX, y: newY },
        { x: newX + entity.width, y: newY },
        { x: newX, y: newY + entity.height },
        { x: newX + entity.width, y: newY + entity.height }
    ];

    for (const corner of corners) {
        const tile = pointToTile(corner.x, corner.y);
        if (tile.r >= 0 && tile.r < ROWS && tile.c >= 0 && tile.c < COLS) {
            const tileType = game.map[tile.r][tile.c];
            if (tileType === TILE.BRICK || tileType === TILE.STEEL || tileType === TILE.BASE) {
                return false;
            }
        }
    }

    return true;
}

function moveEntity(entity, dir) {
    if (dir) entity.dir = dir;
    const moveX = entity.dir.x * entity.speed;
    const moveY = entity.dir.y * entity.speed;

    if (canMove(entity, moveX, moveY)) {
        entity.x += moveX;
        entity.y += moveY;
        return true;
    }
    return false;
}

function drawTank(tank) {
    const cx = tank.x + tank.width / 2;
    const cy = tank.y + tank.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tank.dir.angle);

    ctx.fillStyle = tank.color;
    ctx.fillRect(-tank.width / 2, -tank.height / 2, tank.width, tank.height);

    ctx.fillStyle = '#222';
    ctx.fillRect(-tank.width / 2 + 2, -tank.height / 2 + 2, tank.width - 4, tank.height - 4);

    ctx.fillStyle = tank.color;
    ctx.fillRect(-6, -tank.height / 2 - 4, 12, tank.height / 2 + 4);

    ctx.fillStyle = '#000';
    ctx.fillRect(-4, -tank.height / 2 - 2, 8, tank.height / 2);

    if (tank.invincible > 0 && Math.floor(Date.now() / 100) % 2 === 0) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(-tank.width / 2 - 2, -tank.height / 2 - 2, tank.width + 4, tank.height + 4);
    }

    ctx.restore();
}

function drawMap() {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const x = c * TILE_SIZE;
            const y = r * TILE_SIZE;
            const tile = game.map[r][c];

            if (tile === TILE.BRICK) {
                ctx.fillStyle = COLORS.brick;
                ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = COLORS.brickDark;
                ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                ctx.strokeStyle = '#5d2e0c';
                ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            } else if (tile === TILE.STEEL) {
                ctx.fillStyle = COLORS.steel;
                ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = COLORS.steelDark;
                ctx.fillRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
                ctx.strokeStyle = '#444';
                ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            } else if (tile === TILE.BASE) {
                ctx.fillStyle = COLORS.base;
                ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = COLORS.baseDark;
                ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            }
        }
    }
}

function drawBullet(bullet) {
    ctx.fillStyle = COLORS.bullet;
    ctx.beginPath();
    ctx.arc(bullet.x + bullet.width / 2, bullet.y + bullet.height / 2, bullet.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 6;
    ctx.shadowColor = COLORS.bullet;
    ctx.fill();
    ctx.shadowBlur = 0;
}

function drawParticles() {
    for (const p of game.particles) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function updatePlayer() {
    const p = game.player;
    if (!p) return;

    let moved = false;
    if (game.keys['w'] || game.keys['arrowup']) {
        moved = moveEntity(p, DIRECTIONS.UP);
    } else if (game.keys['s'] || game.keys['arrowdown']) {
        moved = moveEntity(p, DIRECTIONS.DOWN);
    } else if (game.keys['a'] || game.keys['arrowleft']) {
        moved = moveEntity(p, DIRECTIONS.LEFT);
    } else if (game.keys['d'] || game.keys['arrowright']) {
        moved = moveEntity(p, DIRECTIONS.RIGHT);
    }

    if (p.cooldown > 0) p.cooldown--;
    if (p.invincible > 0) p.invincible--;

    if ((game.keys[' '] || game.keys['spacebar']) && p.cooldown <= 0) {
        const bx = p.x + p.width / 2 - 3 + p.dir.x * 18;
        const by = p.y + p.height / 2 - 3 + p.dir.y * 18;
        game.bullets.push(createBullet(bx, by, p.dir, 'player'));
        p.cooldown = 25;
    }
}

function updateBullets() {
    for (let i = game.bullets.length - 1; i >= 0; i--) {
        const b = game.bullets[i];
        b.x += b.dir.x * b.speed;
        b.y += b.dir.y * b.speed;

        if (b.x < 0 || b.x > canvas.width || b.y < 0 || b.y > canvas.height) {
            b.alive = false;
            game.bullets.splice(i, 1);
            continue;
        }

        const tile = pointToTile(b.x + b.width / 2, b.y + b.height / 2);
        if (tile.r >= 0 && tile.r < ROWS && tile.c >= 0 && tile.c < COLS) {
            const t = game.map[tile.r][tile.c];
            if (t === TILE.BRICK) {
                game.map[tile.r][tile.c] = TILE.EMPTY;
                createExplosion(tile.c * TILE_SIZE + TILE_SIZE / 2, tile.r * TILE_SIZE + TILE_SIZE / 2, COLORS.brick);
                b.alive = false;
                game.bullets.splice(i, 1);
                continue;
            } else if (t === TILE.STEEL) {
                createExplosion(b.x, b.y, '#aaa');
                b.alive = false;
                game.bullets.splice(i, 1);
                continue;
            } else if (t === TILE.BASE) {
                game.map[tile.r][tile.c] = TILE.EMPTY;
                createExplosion(tile.c * TILE_SIZE + TILE_SIZE / 2, tile.r * TILE_SIZE + TILE_SIZE / 2, COLORS.base);
                b.alive = false;
                game.bullets.splice(i, 1);
                gameOver('基地被摧毁！');
                return;
            }
        }

        if (b.owner === 'player') {
            for (let j = game.enemies.length - 1; j >= 0; j--) {
                const e = game.enemies[j];
                if (rectsIntersect(b, e)) {
                    createExplosion(e.x + e.width / 2, e.y + e.height / 2, COLORS.enemy);
                    game.enemies.splice(j, 1);
                    game.bullets.splice(i, 1);
                    game.score += 100;
                    game.enemiesToSpawn--;
                    b.alive = false;
                    updateUI();
                    break;
                }
            }
        } else if (b.owner === 'enemy') {
            const p = game.player;
            if (p && p.invincible <= 0 && rectsIntersect(b, p)) {
                createExplosion(p.x + p.width / 2, p.y + p.height / 2, COLORS.player);
                game.bullets.splice(i, 1);
                game.lives--;
                updateUI();
                if (game.lives <= 0) {
                    gameOver('生命耗尽！');
                    return;
                }
                p.x = 10 * TILE_SIZE;
                p.y = 26 * TILE_SIZE;
                p.dir = DIRECTIONS.UP;
                p.invincible = 120;
                b.alive = false;
            }
        }

        if (!b.alive && game.bullets.includes(b)) {
            game.bullets.splice(i, 1);
        }
    }
}

function updateEnemies() {
    game.enemySpawnTimer++;
    if (game.enemies.length < game.maxEnemies && game.enemiesToSpawn > 0 && game.enemySpawnTimer > 120) {
        const spawnX = [2 * TILE_SIZE, 18 * TILE_SIZE, 36 * TILE_SIZE][Math.floor(Math.random() * 3)];
        const newEnemy = createEnemy(spawnX, 2 * TILE_SIZE);
        let overlap = false;
        for (const e of game.enemies) {
            if (rectsIntersect(newEnemy, e)) overlap = true;
        }
        if (game.player && rectsIntersect(newEnemy, game.player)) overlap = true;
        if (!overlap) {
            game.enemies.push(newEnemy);
            game.enemySpawnTimer = 0;
        }
    }

    for (const e of game.enemies) {
        e.aiTimer++;
        if (e.aiTimer > 40 + Math.random() * 60) {
            const dirs = [DIRECTIONS.UP, DIRECTIONS.DOWN, DIRECTIONS.LEFT, DIRECTIONS.RIGHT];
            e.dir = dirs[Math.floor(Math.random() * dirs.length)];
            e.aiTimer = 0;
        }

        const moved = moveEntity(e, e.dir);
        if (!moved) {
            const dirs = [DIRECTIONS.UP, DIRECTIONS.DOWN, DIRECTIONS.LEFT, DIRECTIONS.RIGHT];
            e.dir = dirs[Math.floor(Math.random() * dirs.length)];
        }

        if (e.cooldown > 0) e.cooldown--;
        if (e.cooldown <= 0 && Math.random() < 0.015) {
            const bx = e.x + e.width / 2 - 3 + e.dir.x * 18;
            const by = e.y + e.height / 2 - 3 + e.dir.y * 18;
            game.bullets.push(createBullet(bx, by, e.dir, 'enemy'));
            e.cooldown = 60;
        }

        const p = game.player;
        if (p && rectsIntersect(e, p) && p.invincible <= 0) {
            createExplosion(p.x + p.width / 2, p.y + p.height / 2, COLORS.player);
            game.lives--;
            updateUI();
            if (game.lives <= 0) {
                gameOver('生命耗尽！');
                return;
            }
            p.x = 10 * TILE_SIZE;
            p.y = 26 * TILE_SIZE;
            p.dir = DIRECTIONS.UP;
            p.invincible = 120;
        }
    }

    if (game.enemies.length === 0 && game.enemiesToSpawn <= 0) {
        levelUp();
    }
}

function updateParticles() {
    for (let i = game.particles.length - 1; i >= 0; i--) {
        const p = game.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) {
            game.particles.splice(i, 1);
        }
    }
}

function updateUI() {
    document.getElementById('lives').textContent = game.lives;
    document.getElementById('score').textContent = game.score;
    document.getElementById('level').textContent = game.level;
}

function draw() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawMap();

    if (game.player) drawTank(game.player);
    for (const e of game.enemies) drawTank(e);
    for (const b of game.bullets) drawBullet(b);
    drawParticles();
}

function gameLoop() {
    if (game.state === 'playing') {
        updatePlayer();
        updateEnemies();
        updateBullets();
        updateParticles();
        draw();
    }
    game.frameCount++;
    requestAnimationFrame(gameLoop);
}

function startGame() {
    game.score = 0;
    game.lives = 3;
    game.level = 1;
    resetLevel();
    game.state = 'playing';
    updateUI();
    hideOverlay();
}

function resetLevel() {
    initMap();
    game.player = createPlayer();
    game.enemies = [];
    game.bullets = [];
    game.particles = [];
    game.enemySpawnTimer = 0;
    game.enemiesToSpawn = 8 + game.level * 2;
    game.maxEnemies = Math.min(4 + Math.floor(game.level / 2), 8);
}

function levelUp() {
    game.level++;
    game.score += 500;
    resetLevel();
    updateUI();
    showOverlay(`第 ${game.level} 关`, '关卡提升！敌人更多更强！');
    game.state = 'paused';
    setTimeout(() => {
        if (game.state === 'paused') {
            game.state = 'playing';
            hideOverlay();
        }
    }, 1500);
}

function gameOver(reason) {
    game.state = 'gameover';
    showOverlay('游戏结束', `${reason}\n最终得分：${game.score}`);
    document.getElementById('startBtn').textContent = '重新开始';
}

function showOverlay(title, text) {
    document.getElementById('overlayTitle').textContent = title;
    document.getElementById('overlayText').innerHTML = text.replace(/\n/g, '<br>');
    document.getElementById('overlay').classList.remove('hidden');
}

function hideOverlay() {
    document.getElementById('overlay').classList.add('hidden');
}

window.addEventListener('keydown', (e) => {
    game.keys[e.key.toLowerCase()] = true;

    if (e.key.toLowerCase() === 'r') {
        startGame();
    }
    if (e.key.toLowerCase() === 'p') {
        if (game.state === 'playing') {
            game.state = 'paused';
            showOverlay('暂停', '按 P 继续游戏');
        } else if (game.state === 'paused') {
            game.state = 'playing';
            hideOverlay();
        }
    }
});

window.addEventListener('keyup', (e) => {
    game.keys[e.key.toLowerCase()] = false;
});

document.getElementById('startBtn').addEventListener('click', startGame);

showOverlay('坦克大战', '使用 WASD / 方向键移动，空格射击<br>保护基地，消灭所有敌人！');
requestAnimationFrame(gameLoop);
