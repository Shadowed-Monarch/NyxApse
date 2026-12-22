/* recall.js - Pattern Recall (v1.1.0) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_recall')) || 1;
const TILES = ['🔺', '🟦', '🟩', '🟣', '🟠', '⭐', '❤️', '🔷', '🟡'];

class RecallGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.score = 0; this.goal = 8; this.round = 1; this.toks = [];
    this.grid = document.getElementById('pattern-grid'); this.status = document.getElementById('recall-status');
    this.grid.innerHTML = TILES.map((t, i) => '<button type="button" class="rtile" data-i="' + i + '">' + t + '</button>').join('');
    this.tiles = Array.from(this.grid.querySelectorAll('.rtile'));
    this.tiles.forEach(t => t.onclick = () => this.tap(t));
    this.updateUI();
  }
  updateUI() {
    document.getElementById('total-brains').innerText = this.brains;
    document.getElementById('lvl-display').innerText = selectedLvl;
    document.getElementById('score').innerText = this.score;
    document.getElementById('goal').innerText = this.goal;
    document.getElementById('round').innerText = this.round;
  }
  start() {
    document.getElementById('start-btn').style.display = 'none';
    const bc = document.getElementById('btn-container'); bc.style.display = 'none'; bc.innerHTML = '';
    this.isPlaying = true; this.score = 0; this.round = 1;
    this.tiles.forEach(t => t.classList.remove('on', 'done', 'answer', 'bad'));   // nothing red or dimmed is left over from the last try
    this.goal = Math.min(15, 6 + Math.floor(selectedLvl / 3));
    BT.clearAfter(this.toks); this.toks = [];
    this.updateUI(); this.next();
  }
  next() {
    if (!this.isPlaying) return;
    BT.clearAfter(this.toks); this.toks = [];
    this.tiles.forEach(t => t.classList.remove('on', 'done', 'answer', 'bad'));
    document.getElementById('round').innerText = this.round;
    this.status.textContent = 'Get ready… watch the pattern.';
    const len = Math.min(9, 2 + Math.floor((selectedLvl + this.round - 1) / 4));
    const pool = TILES.map((_, i) => i).sort(() => Math.random() - .5);
    this.seq = pool.slice(0, len); this.input = []; this.awaiting = false;
    // Slow and clear at the start (about 1 s per tile on level 1), faster as the levels go up (never below 0.5 s).
    // The first tile waits 1 s so there is time to look at the board, and every tile has a short dark gap before the next.
    const step = Math.max(500, 1000 - selectedLvl * 20), first = 1000;
    this.seq.forEach((idx, n) => {
      this.toks.push(BT.after(first + step * n, () => {
        if (!this.isPlaying) return;
        this.tiles[idx].classList.add('on');
        this.toks.push(BT.after(Math.max(300, step - 300), () => this.tiles[idx].classList.remove('on')));
      }));
    });
    this.toks.push(BT.after(first + step * len + 200, () => {
      if (!this.isPlaying) return;
      this.awaiting = true; this.status.textContent = 'Your turn — repeat the pattern.';
    }));
  }
  tap(t) {
    if (!this.isPlaying || !this.awaiting) return;
    const i = Number(t.dataset.i);
    if (i !== this.seq[this.input.length]) {
      t.classList.add('answer', 'bad');
      try { navigator.vibrate && navigator.vibrate([40, 40, 40]); } catch (e) {}
      return void this.end('wrong');
    }
    t.classList.add('done'); this.input.push(i);
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    if (this.input.length === this.seq.length) {
      this.score++; document.getElementById('score').innerText = this.score;
      if (this.score >= this.goal) return void BT.after(220, () => this.end('win'));
      this.round++; this.awaiting = false; this.status.textContent = 'Nice! Next pattern…';
      this.toks.push(BT.after(900, () => this.next()));
    }
  }
  end(reason) {
    if (!this.isPlaying) return;
    this.isPlaying = false; this.awaiting = false; BT.clearAfter(this.toks); this.toks = [];
    const bc = document.getElementById('btn-container'); bc.innerHTML = ''; bc.style.display = 'flex';
    const title = document.createElement('h1'); title.dataset.bt = '1'; const btn = document.createElement('button'); btn.className = 'game-btn';
    if (reason === 'win') {
      this.brains += selectedLvl * 5;
      localStorage.setItem('bt_unlocked_recall', selectedLvl + 1);
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('recall');
      title.innerText = 'WRONG PATTERN'; btn.innerText = 'PLAY AGAIN'; btn.onclick = () => this.start();
    }
    bc.append(title, btn);
    // Result message
    const msg = document.createElement('p');
    msg.className = 'nx-result-msg';
    if (reason === 'win') {
      msg.textContent = '+' + (BT.lastReward || BT.reward(selectedLvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + selectedLvl + ' cleared';
    } else {
      msg.textContent = 'The pattern slipped. Watch closely and try again! 🧩';
    }
    title.after(msg);
    this.updateUI();
  }
}
const game = new RecallGame();
