/* sort.js - Number Sort (v1.1.0) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_sort')) || 1;

class SortGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.next = 1; this.count = 9; this.timeLeft = 20; this.timer = null;
    this.updateUI();
  }
  updateUI() {
    document.getElementById('total-brains').innerText = this.brains;
    document.getElementById('lvl-display').innerText = selectedLvl;
    document.getElementById('next').innerText = this.next;
    document.getElementById('goal').innerText = this.count;
    document.getElementById('time').innerText = this.timeLeft;
  }
  start() {
    document.getElementById('start-btn').style.display = 'none';
    const bc = document.getElementById('btn-container'); bc.style.display = 'none'; bc.innerHTML = '';
    const box = document.getElementById('num-grid'); box.innerHTML = '';
    this.isPlaying = true; this.next = 1;
    this.count = Math.min(20, 6 + Math.floor(selectedLvl / 2));
    this.timeLeft = BT.time('sort', Math.max(12, 26 - Math.floor(selectedLvl / 5)));
    this.time = this.timeLeft;
    const hi = this.count + Math.floor(selectedLvl / 3) * 2, pool = [];
    for (let i = 1; i <= hi; i++) pool.push(i);
    pool.sort(() => Math.random() - .5);
    this.nums = pool.slice(0, this.count).sort((a, b) => a - b);
    this.nums.slice().sort(() => Math.random() - .5).forEach(v => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'onum';
      b.textContent = v; b.dataset.v = v; b.onclick = () => this.tap(b); box.appendChild(b);
    });
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.timeLeft--; document.getElementById('time').innerText = this.timeLeft;
      if (this.timeLeft <= 0) this.end('time');
    }, 1000);
    this.updateUI();
  }
  tap(b) {
    if (!this.isPlaying) return;
    if (Number(b.dataset.v) === this.next) {
      b.classList.add('done'); this.next++;
      document.getElementById('next').innerText = Math.min(this.next, this.count);
      try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
      if (this.next > this.count) this.end('win');
    } else {
      b.classList.add('bad');
      try { navigator.vibrate && navigator.vibrate([40,40,40]); } catch (e) {}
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
      localStorage.setItem('bt_unlocked_sort', selectedLvl + 1);
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else if (reason === 'time') {
      if (window.BT && BT.noteFail) BT.noteFail('sort');
      title.innerText = "TIME'S UP"; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('sort');
      title.innerText = 'WRONG ORDER'; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    }
    bc.append(title, btn);
    // Result message
    const msg = document.createElement('p');
    msg.className = 'nx-result-msg';
    if (reason === 'win') {
      msg.textContent = '+' + (BT.lastReward || BT.reward(selectedLvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + selectedLvl + ' cleared';
    } else if (reason === 'time') {
      msg.textContent = '⏱️ Just a few seconds short. Speed it up! ⚡';
    } else {
      msg.textContent = 'The numbers were close. Run it back! 🔥';
    }
    title.after(msg);
    this.updateUI();
  }
}
const game = new SortGame();
