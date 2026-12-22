/* typing.js - Typing Sprint (v1.1.0) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_typing')) || 1;
const WORDS = ('time mind fast code read word plan idea game brain focus speed learn think smart quick clear level power build train logic sharp solve skill memory dream light sound move space shape track calm brave clean swift vivid great spark grind craft adapt prove trust vision pulse').split(' ');
const LONG = ('practice accuracy rhythm pattern control improve progress challenge reaction decision strategy sequence language balance precision').split(' ');

class TypingGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.score = 0; this.goal = 8; this.timeLeft = 30; this.timer = null;
    this.word = ''; this.inp = document.getElementById('ans'); this.show = document.getElementById('word-show');
    this.inp.addEventListener('input', () => this.check());
    this.inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.check(true); } });
    this.updateUI();
  }
  updateUI() {
    document.getElementById('total-brains').innerText = this.brains;
    document.getElementById('lvl-display').innerText = selectedLvl;
    document.getElementById('score').innerText = this.score;
    document.getElementById('goal').innerText = this.goal;
    document.getElementById('time').innerText = this.timeLeft;
  }
  pick() {
    const pool = Math.random() < Math.min(.6, selectedLvl / 50) ? LONG.concat(WORDS) : WORDS;
    let w = pool[Math.floor(Math.random() * pool.length)];
    if (selectedLvl >= 15 && Math.random() < .35) w += ' ' + WORDS[Math.floor(Math.random() * WORDS.length)];
    return w;
  }
  start() {
    document.getElementById('start-btn').style.display = 'none';
    const bc = document.getElementById('btn-container'); bc.style.display = 'none'; bc.innerHTML = '';
    this.isPlaying = true; this.score = 0;
    this.goal = Math.min(18, 6 + Math.floor(selectedLvl / 3));
    this.timeLeft = BT.time('typing', Math.max(18, 38 - Math.floor(selectedLvl / 4)));
    this.time = this.timeLeft;
    this.inp.disabled = false; this.inp.value = ''; this.next();
    try { this.inp.focus({preventScroll: true}); } catch (e) { this.inp.focus(); }
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.timeLeft--; document.getElementById('time').innerText = this.timeLeft;
      if (this.timeLeft <= 0) this.end('time');
    }, 1000);
    this.updateUI();
  }
  next() { this.word = this.pick(); this.inp.value = ''; this.render(''); }
  render(typed) {
    let h = '';
    for (let i = 0; i < this.word.length; i++) {
      const c = this.word[i];
      h += '<span class="' + (i < typed.length ? (typed[i] === c ? 'ok' : 'bad') : '') + '">' + (c === ' ' ? '·' : c) + '</span>';
    }
    this.show.innerHTML = h;
  }
  check(force) {
    if (!this.isPlaying) return;
    const v = this.inp.value; this.render(v);
    if (v === this.word) {
      this.score++; document.getElementById('score').innerText = this.score;
      try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
      if (this.score >= this.goal) return this.end('win');
      this.next();
    } else if (force) {
      this.timeLeft = Math.max(0, this.timeLeft - 2);
      document.getElementById('time').innerText = this.timeLeft;
      try { navigator.vibrate && navigator.vibrate([30,30,30]); } catch (e) {}
      this.inp.value = ''; this.render('');
      if (this.timeLeft <= 0) this.end('time');
    }
  }
  end(reason) {
    if (!this.isPlaying) return;
    this.isPlaying = false; clearInterval(this.timer); this.inp.disabled = true; this.inp.value = ''; this.inp.blur();
    const bc = document.getElementById('btn-container'); bc.innerHTML = ''; bc.style.display = 'flex';
    const title = document.createElement('h1'); title.dataset.bt = '1'; const btn = document.createElement('button'); btn.className = 'game-btn';
    if (reason === 'win') {
      this.brains += selectedLvl * 5;                                  // the win is saved here, like in every other game
      localStorage.setItem('bt_unlocked_typing', selectedLvl + 1);     // (game.js checks it and pays the real coins and Brain Power)
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else if (reason === 'time') {
      if (window.BT && BT.noteFail) BT.noteFail('typing');
      title.innerText = "TIME'S UP"; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('typing');
      title.innerText = 'TRY AGAIN'; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    }
    bc.append(title, btn);
    // Add result message below the title
    const msg = document.createElement('p');
    msg.className = 'nx-result-msg';
    if (reason === 'win') {
      msg.textContent = '+' + (BT.lastReward || BT.reward(selectedLvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + selectedLvl + ' cleared';
    } else if (reason === 'time') {
      msg.textContent = '⏱️ The clock won that one. Beat it next time!';
    } else {
      msg.textContent = 'Almost! Your fingers are getting faster. Go again! 💪';
    }
    title.after(msg);
    this.updateUI();
  }
}
const game = new TypingGame();
