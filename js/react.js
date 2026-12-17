/* react.js - Reaction time trainer (processing speed + sustained attention) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_react')) || 1;

function reactParams(L) {
  const bump = (window.BT && BT.adapt) ? BT.adapt('react') : 0;
  const goal = Math.min(14, 5 + Math.floor((L + bump) / 6));
  const maxMs = Math.max(240, 620 - (L + bump) * 4.2);
  const minWait = Math.max(500, 900 - (L + bump) * 4);
  const maxWait = Math.max(1200, 2600 - (L + bump) * 14);
  return { goal, maxMs, minWait, maxWait };
}

class ReactGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false;
    this.times = [];
    this.waiting = false;
    this.greenAt = 0;
    this.timer = null;
    this.run = 0; this.timers = [];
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
    this.run++; BT.clearAfter(this.timers); this.timers = [];
    this.times = [];
    this.isPlaying = true;
    this.solved = 0;
    this.strikes = 0;   // 3 strikes (too early or too slow) fail the level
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
    const run = this.run;
    const wait = this.p.minWait + Math.random() * (this.p.maxWait - this.p.minWait);
    this.timers.push(BT.after(wait, () => {
      if (!this.isPlaying || run !== this.run) return;   // BT.after already waits out pauses and hidden tabs
      this.waiting = false;
      this.greenAt = performance.now();
      this.setState('go', 'TAP!');
    }));
  }
  tap() {
    if (!this.isPlaying) return;
    if (this.waiting) {
      BT.clearAfter(this.timers); this.timers = [];
      this.strike('TOO EARLY!');
      return;
    }
    if (!this.greenAt) return;
    const ms = Math.round(performance.now() - this.greenAt);
    this.greenAt = 0;
    document.getElementById('last-ms').innerText = ms;
    if (ms > this.p.maxMs) { this.strike(ms + ' ms — too slow'); return; }   // too slow: does not count
    this.times.push(ms);
    this.solved++;
    document.getElementById('count').innerText = this.solved;
    const avg = Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length);
    document.getElementById('avg-ms').innerText = avg;
    const box = document.getElementById('game-container');
    this.setState('good', ms + ' ms ✓');
    box.classList.add('nx-success');
    setTimeout(() => box.classList.remove('nx-success'), 500);
    if (this.solved >= this.p.goal) {
      setTimeout(() => this.end('win'), 450);
    } else {
      setTimeout(() => this.nextTrial(), 650);
    }
  }
  strike(text) {
    this.strikes++;
    this.setState('fail', text + '  (' + this.strikes + '/3)');
    const box = document.getElementById('game-container');
    box.classList.add('nx-shake');
    setTimeout(() => box.classList.remove('nx-shake'), 400);
    if (this.strikes >= 3) setTimeout(() => this.end('lose'), 700);
    else setTimeout(() => this.nextTrial(), 850);
  }
  end(reason) {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.run++; BT.clearAfter(this.timers); this.timers = [];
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
      const sub = document.createElement('p');
      sub.style.cssText = 'margin:6px 0 12px;opacity:.85;font-size:.95rem';
      sub.textContent = 'Avg ' + avg + ' ms · Best ' + Math.min(...this.times) + ' ms';
      bc.appendChild(title);
      bc.appendChild(sub);
      btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
      this.setState('good', 'DONE');
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('react');
      title.innerText = 'FAILED';
      btn.innerText = 'TRY AGAIN';
      btn.onclick = () => this.start();
      bc.appendChild(title);
    }
    bc.appendChild(btn);
    this.updateUI();
  }
}
const game = new ReactGame();
