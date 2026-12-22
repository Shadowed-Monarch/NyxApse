/* avoid.js - logic for the Reflex game */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_reflex')) || 1;
class ReflexGame {
    constructor() { 
        this.isPlaying = false; 
        this.px = 0; this.py = 0; 
        this.updateUI(); 
    }
    updateUI() {
        document.getElementById('total-brains').innerText = localStorage.getItem('bt_coins') || 0;
        document.getElementById('lvl-display').innerText = selectedLvl;
    }
    start() {
        document.getElementById('start-btn').style.display = 'none';
        document.getElementById('btn-container').style.display = 'none';
        const p = document.getElementById('player'); 
        p.style.display = 'block';

        // Initial position center
        const container = document.getElementById('game-container');
        this.px = container.clientWidth / 2;
        this.py = container.clientHeight / 2;
        p.style.left = this.px + 'px'; p.style.top = this.py + 'px';

        this.isPlaying = true; 
        this.time = BT.time('reflex', 20); document.getElementById('time').innerText = this.time; 
        this.bubbles = []; cancelAnimationFrame(this.raf);

        // Start Spawning
        const wScale = Math.min(2.5, Math.max(1, 800 / container.clientWidth));   // narrow screens get fewer bubbles
        this.spawnLoop = setInterval(() => this.spawn(), Math.max(190, 300 - (selectedLvl * 15)) * wScale);

        // Start Timer
        this.timer = setInterval(() => {
            this.time--; 
            document.getElementById('time').innerText = this.time;
            if(this.time <= 0) this.end("win");
        }, 1000);

        // Start THE COLLISION LOOP (Checks every single frame)
        this.runCollisionLoop();

        const move = (e) => {
            if(!this.isPlaying) return;
            const r = container.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            this.px = Math.max(10, Math.min(container.clientWidth - 10, clientX - r.left));
            this.py = Math.max(10, Math.min(container.clientHeight - 10, clientY - r.top));
            if (e.touches) this.py = Math.max(12, this.py - 60);   // finger would hide the dot
            p.style.left = this.px + 'px'; 
            p.style.top = this.py + 'px';
        };
        container.onmousemove = move; 
        container.ontouchmove = move;
    }
    spawn() {
        if(!this.isPlaying) return;
        const c = document.getElementById('game-container');
        const b = document.createElement('div');
        b.className = 'bubble';
        const x = Math.random() * (c.clientWidth - 40), dur = Math.max(1.6, 3.5 - (selectedLvl * 0.15));
        b.style.left = x + 'px';
        b.style.animation = `drift ${dur}s linear forwards`;
        // Remember where and when it started, so the collision loop never has to read layout.
        b.dataset.x = x; b.dataset.t0 = performance.now(); b.dataset.dur = dur * 1000;
        c.appendChild(b);
        this.bubbles.push(b);
        b.addEventListener('animationend', () => { b.remove(); const i = this.bubbles.indexOf(b); if (i >= 0) this.bubbles.splice(i, 1); });
    }
    runCollisionLoop() {
        if(!this.isPlaying) return;
        if (window.BT && BT.paused) { this.raf = requestAnimationFrame(() => this.runCollisionLoop()); return; }   // don't die while paused
        const h = document.getElementById('game-container').clientHeight, now = performance.now();
        for (const b of this.bubbles) {
            const p = Math.min(1, (now - (+b.dataset.t0)) / (+b.dataset.dur));   // same curve as the CSS drift: -60px → 100%
            const bx = (+b.dataset.x) + 20, by = -60 + p * (h + 60) + 20;
            if (Math.hypot(this.px - bx, this.py - by) < 28) { this.end("lose"); return; }
        }
        this.raf = requestAnimationFrame(() => this.runCollisionLoop());
    }
    end(res) {
        if(!this.isPlaying) return;
        this.isPlaying = false; 
        clearInterval(this.timer); 
        clearInterval(this.spawnLoop);
        cancelAnimationFrame(this.raf);
        (this.bubbles || []).forEach(b => b.remove()); this.bubbles = [];

        document.getElementById('player').style.display = 'none';
        const bc = document.getElementById('btn-container');
        bc.style.display = 'flex';
        bc.innerHTML = res === "win" ? `<h1>SURVIVED!</h1>` : `<h1>HIT — TRY AGAIN</h1>`;

        if(res === "win") {
            let coins = parseInt(localStorage.getItem('bt_coins') || 0) + (selectedLvl * 5);
            localStorage.setItem('bt_coins', coins);
            if(selectedLvl === (parseInt(localStorage.getItem('bt_unlocked_reflex')) || 1)) {
                localStorage.setItem('bt_unlocked_reflex', selectedLvl + 1);
            }
            const n = document.createElement('button'); 
            n.className="game-btn"; n.innerText="NEXT"; 
            n.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };   // in-page: keeps the level you picked
            bc.appendChild(n);
        } else {
            if (window.BT && BT.noteFail) BT.noteFail('reflex');
            const r = document.createElement('button'); 
            r.className="game-btn"; r.innerText="RETRY"; 
            r.onclick = () => this.start(); 
            bc.appendChild(r);
        }
        this.updateUI();
    }
}
const game = new ReflexGame();
