/* react.js - Reaction time trainer */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_react')) || 1;

function reactParams(L) {
    // Higher levels need more trials and tighter max reaction time
    const goal = Math.min(12, 5 + Math.floor(L / 8));
    const maxMs = Math.max(280, 650 - L * 4); // fail a trial if slower than this
    return { goal, maxMs, minWait: 800, maxWait: 2800 - Math.min(1200, L * 12) };
}

class ReactGame {
    constructor() {
        this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
        this.isPlaying = false;
        this.times = [];
        this.waiting = false;
        this.greenAt = 0;
        this.timer = null;
        this.updateUI();
        const box = document.getElementById('game-container');
        box.onpointerdown = e => { e.preventDefault(); this.tap(); };
    }
    updateUI() {
        document.getElementById('total-brains').innerText = this.brains;
        document.getElementById('lvl-display').innerText = selectedLvl;
        const p = reactParams(selectedLvl);
        document.getElementById('goal').innerText = p.goal;
    }
    setState(cls, text) {
        const box = document.getElementById('game-container');
        box.className = cls;
        document.getElementById('msg').textContent = text;
    }
    start() {
        document.getElementById('start-btn').style.display = 'none';
        const bc = document.getElementById('btn-container');
        bc.style.display = 'none'; bc.innerHTML = '';
        this.p = reactParams(selectedLvl);
        this.times = [];
        this.isPlaying = true;
        this.solved = 0;
        document.getElementById('count').innerText = '0';
        document.getElementById('last-ms').innerText = '—';
        document.getElementById('avg-ms').innerText = '—';
        this.nextTrial();
    }
    nextTrial() {
        if (!this.isPlaying) return;
        this.setState('ready', 'WAIT…');
        this.waiting = true;
        this.greenAt = 0;
        clearTimeout(this.timer);
        const wait = this.p.minWait + Math.random() * (this.p.maxWait - this.p.minWait);
        this.timer = setTimeout(() => {
            if (!this.isPlaying) return;
            this.waiting = false;
            this.greenAt = performance.now();
            this.setState('go', 'TAP!');
        }, wait);
    }
    tap() {
        if (!this.isPlaying) return;
        if (this.waiting) {
            // Too early
            clearTimeout(this.timer);
            this.setState('fail', 'TOO EARLY!');
            setTimeout(() => this.nextTrial(), 900);
            return;
        }
        if (!this.greenAt) return;
        const ms = Math.round(performance.now() - this.greenAt);
        this.greenAt = 0;
        this.times.push(ms);
        this.solved++;
        document.getElementById('count').innerText = this.solved;
        document.getElementById('last-ms').innerText = ms;
        const avg = Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length);
        document.getElementById('avg-ms').innerText = avg;

        if (ms > this.p.maxMs) {
            this.setState('fail', ms + ' ms — too slow');
            setTimeout(() => this.nextTrial(), 900);
            return;
        }
        this.setState('good', ms + ' ms ✓');
        if (this.solved >= this.p.goal) {
            setTimeout(() => this.end('win'), 500);
        } else {
            setTimeout(() => this.nextTrial(), 700);
        }
    }
    end(reason) {
        this.isPlaying = false;
        clearTimeout(this.timer);
        const bc = document.getElementById('btn-container');
        bc.innerHTML = ''; bc.style.display = 'flex';
        const title = document.createElement('h1');
        const btn = document.createElement('button');
        btn.className = 'game-btn';
        if (reason === 'win') {
            this.brains += selectedLvl * 5;
            if (selectedLvl === (parseInt(localStorage.getItem('bt_unlocked_react')) || 1)) {
                localStorage.setItem('bt_unlocked_react', selectedLvl + 1);
            }
            localStorage.setItem('bt_coins', this.brains);
            const avg = Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length);
            title.innerText = 'LEVEL CLEAR!';
            title.insertAdjacentHTML('afterend', '<p style="margin:6px 0 12px;opacity:.8">Avg ' + avg + ' ms</p>');
            btn.innerText = 'NEXT LEVEL';
            btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
            this.setState('good', 'DONE');
        } else {
            title.innerText = 'FAILED';
            btn.innerText = 'TRY AGAIN';
            btn.onclick = () => this.start();
        }
        bc.appendChild(title);
        bc.appendChild(btn);
        this.updateUI();
    }
}
const game = new ReactGame();
