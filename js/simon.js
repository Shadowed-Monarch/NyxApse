/* simon.js - classic Simon sequence memory */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_simon')) || 1;

function simonParams(L) {
    const len = Math.min(16, 3 + Math.floor(L / 3));
    const on = Math.max(280, 520 - L * 6);
    const gap = Math.max(120, 220 - L * 3);
    return { len, on, gap };
}

class SimonGame {
    constructor() {
        this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
        this.isPlaying = false;
        this.phase = 'idle';
        this.seq = [];
        this.pos = 0;
        this.pads = [...document.querySelectorAll('.pad')];
        this.pads.forEach(p => {
            p.onpointerdown = e => { e.preventDefault(); this.tap(+p.dataset.i); };
        });
        this.updateUI();
    }
    updateUI() {
        document.getElementById('total-brains').innerText = this.brains;
        document.getElementById('lvl-display').innerText = selectedLvl;
        document.getElementById('len').innerText = simonParams(selectedLvl).len;
    }
    status(t) { document.getElementById('status').textContent = t; }
    light(i, on) {
        this.pads.forEach((p, k) => p.classList.toggle('lit', on && k === i));
    }
    async playSeq() {
        this.phase = 'show';
        this.status('Watch…');
        document.getElementById('pads').classList.add('locked');
        const { on, gap } = this.p;
        for (let i = 0; i < this.seq.length; i++) {
            if (!this.isPlaying) return;
            await new Promise(r => setTimeout(r, gap));
            this.light(this.seq[i], true);
            await new Promise(r => setTimeout(r, on));
            this.light(this.seq[i], false);
        }
        this.phase = 'input';
        this.pos = 0;
        document.getElementById('pads').classList.remove('locked');
        this.status('Your turn!');
        document.getElementById('prog').textContent = '0 / ' + this.seq.length;
    }
    start() {
        document.getElementById('start-btn').style.display = 'none';
        const bc = document.getElementById('btn-container');
        bc.style.display = 'none'; bc.innerHTML = '';
        this.p = simonParams(selectedLvl);
        this.seq = [];
        for (let i = 0; i < this.p.len; i++) this.seq.push(Math.floor(Math.random() * 4));
        this.isPlaying = true;
        this.updateUI();
        this.playSeq();
    }
    tap(i) {
        if (!this.isPlaying || this.phase !== 'input' || (window.BT && BT.paused)) return;
        this.light(i, true);
        setTimeout(() => this.light(i, false), 180);
        if (i === this.seq[this.pos]) {
            this.pos++;
            document.getElementById('prog').textContent = this.pos + ' / ' + this.seq.length;
            if (this.pos >= this.seq.length) this.end('win');
        } else {
            this.pads.forEach(p => p.classList.add('bad'));
            const gc = document.getElementById('game-container');
            gc.classList.add('nx-shake');
            setTimeout(() => { this.pads.forEach(p => p.classList.remove('bad')); gc.classList.remove('nx-shake'); }, 400);
            this.end('lose');
        }
    }
    end(reason) {
        this.isPlaying = false;
        this.phase = 'idle';
        this.light(-1, false);
        const bc = document.getElementById('btn-container');
        bc.innerHTML = ''; bc.style.display = 'flex';
        const title = document.createElement('h1');
        const btn = document.createElement('button');
        btn.className = 'game-btn';
        if (reason === 'win') {
            this.brains += selectedLvl * 5;
            if (selectedLvl === (parseInt(localStorage.getItem('bt_unlocked_simon')) || 1)) {
                localStorage.setItem('bt_unlocked_simon', selectedLvl + 1);
            }
            localStorage.setItem('bt_coins', this.brains);
            title.innerText = 'PERFECT!';
            document.getElementById('game-container').classList.add('nx-success');
            setTimeout(() => document.getElementById('game-container').classList.remove('nx-success'), 600);
            btn.innerText = 'NEXT LEVEL';
            btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
            this.status('Level clear!');
        } else {
            if (window.BT && BT.noteFail) BT.noteFail('simon');
            title.innerText = 'WRONG PAD';
            btn.innerText = 'TRY AGAIN';
            btn.onclick = () => this.start();
            this.status('Try again');
        }
        bc.appendChild(title);
        bc.appendChild(btn);
        this.updateUI();
    }
}
const game = new SimonGame();
