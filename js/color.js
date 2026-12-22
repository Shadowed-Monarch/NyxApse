/* color.js - Color Rush (v1.1.0) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_color')) || 1;
const COLORS = [
  {id: 'red', name: 'RED', sym: '●', hex: '#e5484d'},
  {id: 'blue', name: 'BLUE', sym: '◆', hex: '#3b82f6'},
  {id: 'green', name: 'GREEN', sym: '▲', hex: '#22a06b'},
  {id: 'yellow', name: 'YELLOW', sym: '■', hex: '#eab308'},
  {id: 'purple', name: 'PURPLE', sym: '★', hex: '#8b5cf6'},
  {id: 'orange', name: 'ORANGE', sym: '⬟', hex: '#f97316'}
];
const HEX_BY_ID = Object.fromEntries(COLORS.map(c => [c.id, c.hex]));

class ColorGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.score = 0; this.goal = 8; this.timeLeft = 30; this.timer = null;
    this.wordEl = document.getElementById('color-word'); this.padsEl = document.getElementById('color-pads');
    this.updateUI();
  }
  updateUI() {
    document.getElementById('total-brains').innerText = this.brains;
    document.getElementById('lvl-display').innerText = selectedLvl;
    document.getElementById('score').innerText = this.score;
    document.getElementById('goal').innerText = this.goal;
    document.getElementById('time').innerText = this.timeLeft;
  }
  start() {
    document.getElementById('start-btn').style.display = 'none';
    const bc = document.getElementById('btn-container'); bc.style.display = 'none'; bc.innerHTML = '';
    this.isPlaying = true; this.score = 0;
    this.goal = Math.min(16, 7 + Math.floor(selectedLvl / 3));
    this.timeLeft = BT.time('color', Math.max(22, 45 - Math.floor(selectedLvl / 3)));
    this.time = this.timeLeft;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.timeLeft--; document.getElementById('time').innerText = this.timeLeft;
      if (this.timeLeft <= 0) this.end('time');
    }, 1000);
    this.next(); this.updateUI();
  }
  next() {
    const count = Math.min(6, 4 + Math.floor(selectedLvl / 12));
    const pool = COLORS.slice().sort(() => Math.random() - .5).slice(0, count);
    this.answer = pool[Math.floor(Math.random() * pool.length)];
    const ink = pool[Math.floor(Math.random() * pool.length)];
    this.wordEl.textContent = this.answer.name + ' ' + this.answer.sym;
    // Use actual hex color instead of undefined CSS variable
    this.wordEl.style.color = HEX_BY_ID[ink.id] || ink.id;
    this.padsEl.innerHTML = pool.map(c => '<button type="button" class="cpad" data-c="' + c.id + '"><span class="csym">' + c.sym + '</span>' + c.name + '</button>').join('');
    this.padsEl.querySelectorAll('.cpad').forEach(b => b.onclick = () => this.pick(b));
  }
  pick(b) {
    if (!this.isPlaying) return;
    if (b.dataset.c === this.answer.id) {
      b.classList.add('answer', 'good'); this.score++;
      document.getElementById('score').innerText = this.score;
      try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
      this.timeLeft += 1; document.getElementById('time').innerText = this.timeLeft;
      if (this.score >= this.goal) return void setTimeout(() => this.end('win'), 220);
      BT.after(180, () => this.next());
    } else {
      b.classList.add('answer', 'bad');
      const box = document.getElementById('game-container');
      box.classList.remove('nx-shake'); void box.offsetWidth; box.classList.add('nx-shake');
      try { navigator.vibrate && navigator.vibrate([40, 40, 40]); } catch (e) {}
      this.end('wrong');
    }
  }
  end(reason) {
    if (!this.isPlaying) return;
    this.isPlaying = false; clearInterval(this.timer);
    const bc = document.getElementById('btn-container'); bc.innerHTML = ''; bc.style.display = 'flex';
    const title = document.createElement('h1'); title.dataset.bt = '1'; const btn = document.createElement('button'); btn.className = 'game-btn';
    if (reason === 'win') {
      this.brains += selectedLvl * 5;
      localStorage.setItem('bt_unlocked_color', selectedLvl + 1);
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else if (reason === 'time') {
      if (window.BT && BT.noteFail) BT.noteFail('color');
      title.innerText = "TIME'S UP"; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('color');
      title.innerText = 'WRONG COLOR'; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    }
    bc.append(title, btn);
    // Result message
    const msg = document.createElement('p');
    msg.className = 'nx-result-msg';
    if (reason === 'win') {
      msg.textContent = '+' + (BT.lastReward || BT.reward(selectedLvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + selectedLvl + ' cleared';
    } else if (reason === 'time') {
      msg.textContent = '⏱️ Just a few seconds short. Beat it next time!';
    } else {
      msg.textContent = 'That was not the right shade. Run it back! 🎨';
    }
    title.after(msg);
    this.updateUI();
  }
}
const game = new ColorGame();
