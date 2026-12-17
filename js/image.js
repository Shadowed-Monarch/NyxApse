/* image.js - Image Match */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_image')) || 1;
const IMAGES = Array.from({length: 12}, (_, i) => 'match-' + i + '.png');

class ImageGame {
  constructor() {
    this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
    this.isPlaying = false; this.found = 0; this.goal = 6; this.moves = 0;
    this.first = null; this.lock = false; this.cards = [];
    this.box = document.getElementById('image-cards');
    this.updateUI();
  }
  updateUI() {
    document.getElementById('total-brains').innerText = this.brains;
    document.getElementById('lvl-display').innerText = selectedLvl;
    document.getElementById('found').innerText = this.found;
    document.getElementById('goal').innerText = this.goal;
    document.getElementById('moves').innerText = this.moves;
  }
  face(card) { card.innerHTML = '<img src="' + card.dataset.img + '" alt="">'; }
  hide(card) { card.textContent = '?'; }
  start() {
    document.getElementById('start-btn').style.display = 'none';
    const bc = document.getElementById('btn-container'); bc.style.display = 'none'; bc.innerHTML = '';
    this.box.innerHTML = '';
    this.isPlaying = true; this.found = 0; this.moves = 0; this.first = null; this.lock = true;
    this.goal = Math.min(12, 4 + Math.floor(selectedLvl / 2));
    this.box.style.gridTemplateColumns = 'repeat(' + (this.goal <= 6 ? 4 : 6) + ', 1fr)';
    const pick = IMAGES.slice().sort(() => Math.random() - .5).slice(0, this.goal);
    const deck = pick.concat(pick).sort(() => Math.random() - .5);
    this.cards = deck.map((img, i) => {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'icard';
      d.dataset.img = img; d.dataset.i = i; this.face(d);
      d.onclick = () => this.flip(d); this.box.appendChild(d); return d;
    });
    BT.after(Math.max(700, 1900 - selectedLvl * 40), () => {
      this.cards.forEach(c => { if (!c.classList.contains('matched')) { c.classList.remove('open'); this.hide(c); } });
      this.lock = false;
    });
    this.updateUI();
  }
  flip(card) {
    if (!this.isPlaying || this.lock || card.classList.contains('open') || card.classList.contains('matched')) return;
    card.classList.add('open'); this.face(card);
    try { navigator.vibrate && navigator.vibrate(10); } catch (e) {}
    if (!this.first) { this.first = card; return; }
    this.moves++; document.getElementById('moves').innerText = this.moves;
    const a = this.first, b = card; this.first = null;
    if (a.dataset.img === b.dataset.img) {
      a.classList.add('matched'); b.classList.add('matched'); this.found++;
      document.getElementById('found').innerText = this.found;
      try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
      if (this.found >= this.goal) BT.after(260, () => this.end('win'));
    } else {
      this.lock = true;
      BT.after(520, () => { [a, b].forEach(c => { c.classList.remove('open'); this.hide(c); }); this.lock = false; });
    }
  }
  end(reason) {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    const bc = document.getElementById('btn-container'); bc.innerHTML = ''; bc.style.display = 'flex';
    const title = document.createElement('h1'), btn = document.createElement('button'); btn.className = 'game-btn';
    if (reason === 'win') {
      this.brains += selectedLvl * 5;
      localStorage.setItem('bt_unlocked_image', selectedLvl + 1);
      localStorage.setItem('bt_coins', this.brains);
      title.innerText = 'LEVEL CLEAR!'; btn.innerText = 'NEXT LEVEL';
      btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
    } else {
      if (window.BT && BT.noteFail) BT.noteFail('image');
      title.innerText = 'TRY AGAIN'; btn.innerText = 'PLAY AGAIN'; btn.onclick = () => this.start();
    }
    bc.append(title, btn); this.updateUI();
  }
}
const game = new ImageGame();
