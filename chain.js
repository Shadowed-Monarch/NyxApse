/* chain.js - Word Chain (v1.1.0) */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_chain')) || 1;
const WORDS = ('ace apple ant art ask bad bag ball bat bear bed bee bell best big bird blue boat body box boy bus butterfly cake camera cap car cat chair cheese cloud coat coffee copper coral cow crab crayon cup dad dance day dog door dot dragon dream drum duck eagle earth egg elephant engine fan farm father feather fish flag flower fly fog forest fox game garden gate gift girl glass glove gold grape grass green guitar hat heart horse house ice icon igloo jam jar jewel john journey jump kangaroo kite kitchen knife ladder lake lamp lantern leaf lemon lion lips lock log magic mango map marble market mask moon mother mountain mouse music nail necklace nest net night north ocean orange owl panda paper park party pencil planet pocket poetry polar purple puzzle queen quick quiet rabbit rainbow rain rat river road rocket roof root rose ruby ruler sad sail sand sat scale school sea seed shadow ship shoe shop silver sister sky sleep snail snake snow solar song spider star stone store storm sun table tail teacher tea tiger time tomato tooth tower train tree umbrella unicorn violin voice volcano water wave whale wheel white window wind wolf wood word world worm yellow yogurt zebra zone').split(' ');
const UNIQUE = Array.from(new Set(WORDS));
const NEXT = letter => UNIQUE.filter(w => w[0] === letter);
const PLAYABLE = UNIQUE.filter(w => NEXT(w[w.length - 1]).length > 0);

class ChainGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.score = 0; this.goal = 8; this.timeLeft = 35; this.timer = null;
    this.curEl = document.getElementById('chain-current'); this.tipEl = document.getElementById('chain-tip');
    this.choicesEl = document.getElementById('chain-choices');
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
    this.isPlaying = true; this.score = 0; this.used = new Set();
    this.goal = Math.min(16, 7 + Math.floor(selectedLvl / 3));
    this.timeLeft = BT.time('chain', Math.max(26, 50 - Math.floor(selectedLvl / 3)));
    this.time = this.timeLeft;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.timeLeft--; document.getElementById('time').innerText = this.timeLeft;
      if (this.timeLeft <= 0) this.end('time');
    }, 1000);
    this.next(); this.updateUI();
  }
  next() {
    const pool = PLAYABLE.filter(w => !this.used.has(w));
    const long = pool.filter(w => w.length >= 5);
    const use = (selectedLvl >= 8 && long.length ? long : pool);
    this.current = use[Math.floor(Math.random() * use.length)] || PLAYABLE[0];
    this.used.add(this.current);
    const last = this.current[this.current.length - 1];
    this.curEl.textContent = this.current;
    this.tipEl.textContent = 'Next word starts with “' + last.toUpperCase() + '”';
    const right = UNIQUE.filter(w => w[0] === last && !this.used.has(w) && w !== this.current);
    if (!right.length) this.used.clear();
    const correct = (right.length ? right : NEXT(last))[0];
    const wrong = UNIQUE.filter(w => w[0] !== last && w !== correct).sort(() => Math.random() - .5).slice(0, 3);
    const opts = wrong.concat([correct]).sort(() => Math.random() - .5);
    this.answer = correct;
    this.choicesEl.innerHTML = opts.map(w => '<button type="button" class="cw" data-w="' + w + '">' + w + '</button>').join('');
    this.choicesEl.querySelectorAll('.cw').forEach(b => b.onclick = () => this.pick(b));
  }
  pick(b) {
    if (!this.isPlaying) return;
    if (b.dataset.w === this.answer) {
      b.classList.add('answer', 'good'); this.score++;
      document.getElementById('score').innerText = this.score;
      try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
      if (this.score >= this.goal) return void setTimeout(() => this.end('win'), 220);
      BT.after(180, () => this.next());
    } else {
      b.classList.add('answer', 'bad');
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
      localStorage.setItem('bt_unlocked_chain', selectedLvl + 1);
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else if (reason === 'time') {
      if (window.BT && BT.noteFail) BT.noteFail('chain');
      title.innerText = "TIME'S UP"; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('chain');
      title.innerText = 'BROKEN CHAIN'; btn.innerText = 'PLAY AGAIN';
      btn.onclick = () => this.start();
    }
    bc.append(title, btn);
    // Result message
    const msg = document.createElement('p');
    msg.className = 'nx-result-msg';
    if (reason === 'win') {
      msg.textContent = '+' + (BT.lastReward || BT.reward(selectedLvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + selectedLvl + ' cleared';
    } else if (reason === 'time') {
      msg.textContent = '⏱️ The chain broke before time ran out. Go again! ⚡';
    } else {
      msg.textContent = 'That link was broken. Try another word! 🔗';
    }
    title.after(msg);
    this.updateUI();
  }
}
const game = new ChainGame();
