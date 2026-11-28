/* anagram.js - unscramble words */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_anagram')) || 1;

const WORDS = {
    4: ['CODE','GAME','PLAY','MIND','FAST','SLOW','DARK','LIGHT','FIRE','WIND','STAR','MOON','ROCK','WAVE','TREE','BIRD','FISH','LION','WOLF','BEAR','CAKE','MILK','BOOK','PAGE','WORD','TIME','LIFE','LOVE','HOPE','DREAM','TEAM','GOAL','WIN','LOSE','JUMP','RUN','WALK','TALK','SING','DANCE','PAINT','DRAW','WRITE','READ','LEARN','TEACH','STUDY','FOCUS','POWER','BRAIN','SMART','QUICK','SHARP','CLEAR','CLEAN','FRESH','SWEET','SOUR','COLD','WARM','HARD','SOFT','OPEN','CLOSE','START','END','BEGIN','FINISH'],
    5: ['BRAIN','FOCUS','SPEED','QUICK','SMART','SHARP','CLEAR','POWER','LEVEL','SCORE','TRAIN','LEARN','THINK','LOGIC','SOLVE','PUZZLE','MATCH','CLICK','TAP','SWIPE','LIGHT','COLOR','SHAPE','SOUND','MUSIC','RHYTHM','BEAT','PULSE','FLASH','GLOW','SHINE','BRIGHT','DARK','NIGHT','DAWN','DUSK','STORM','CLOUD','RAIN','SNOW','FLAME','SPARK','BLAZE','FROST','STONE','METAL','GLASS','WOOD','PAPER','CLOTH','SILK','COTTON','WOOL','LEATHER','RUBBER','PLASTIC'],
    6: ['MEMORY','REFLEX','VISION','ACTION','REACTION','PATTERN','SEQUENCE','NUMBER','LETTER','SYMBOL','SYSTEM','METHOD','RESULT','ANSWER','PUZZLE','RIDDLE','ENIGMA','SECRET','HIDDEN','REVEAL','UNLOCK','REWARD','STREAK','RANKING','STATUS','PROFILE','AVATAR','THEME','SKIN','SHOP','COINS','BRAIN','POWER','MASTER','GENIUS','PRODIGY','TITAN','COSMIC','MYTHIC','ETERNAL'],
    7: ['TRAINING','PRACTICE','EXERCISE','CHALLENGE','ACHIEVE','SUCCESS','VICTORY','PROGRESS','IMPROVE','DEVELOP','ENHANCE','SHARPEN','FOCUSSED','ATTENTION','CONCENTRATE','PRECISION','ACCURACY','AGILITY','DEXTERITY','REFLEXES','COGNITIVE','NEURONS','SYNAPSE','NETWORK','PATTERN','SEQUENCE','WORKING','MEMORY','EXECUTIVE','FUNCTION'],
    8: ['REACTION','TRAINING','CHALLENGE','ACHIEVE','PROGRESS','IMPROVE','ATTENTION','PRECISION','AGILITY','COGNITIVE','SEQUENCE','WORKING','FUNCTION','MASTERMIND','OVERLORD','CELESTIAL','TRANSCEND','INFINITE','NYXBORN','LEADERBOARD','ACHIEVEMENT','STREAK','CALENDAR','SETTINGS','PROFILE']
};

function anagramParams(L) {
    const goal = Math.min(10, 4 + Math.floor(L / 6));
    let len = 4;
    if (L >= 8) len = 5;
    if (L >= 18) len = 6;
    if (L >= 35) len = 7;
    if (L >= 55) len = 8;
    const time = Math.max(25, 50 - Math.floor(L / 4));
    return { goal, len, time };
}

function shuffle(s) {
    const a = s.split('');
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    const out = a.join('');
    return out === s ? shuffle(s) : out; // avoid identical
}

class AnagramGame {
    constructor() {
        this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
        this.isPlaying = false;
        this.word = '';
        this.used = new Set();
        this.updateUI();
        document.addEventListener('keydown', e => {
            if (!this.isPlaying) return;
            if (e.key === 'Backspace') { this.clearAns(); e.preventDefault(); }
            else if (e.key === 'Enter') this.check();
            else if (/^[a-zA-Z]$/.test(e.key)) this.addLetter(e.key.toUpperCase());
        });
    }
    updateUI() {
        document.getElementById('total-brains').innerText = this.brains;
        document.getElementById('lvl-display').innerText = selectedLvl;
        const p = anagramParams(selectedLvl);
        document.getElementById('goal').innerText = p.goal;
    }
    start() {
        document.getElementById('start-btn').style.display = 'none';
        const bc = document.getElementById('btn-container');
        bc.style.display = 'none'; bc.innerHTML = '';
        this.p = anagramParams(selectedLvl);
        this.solved = 0;
        this.used.clear();
        this.isPlaying = true;
        this.time = this.p.time;
        document.getElementById('count').innerText = '0';
        document.getElementById('time').innerText = this.time;
        this.timer = setInterval(() => {
            if (!this.isPlaying) return;
            this.time--;
            document.getElementById('time').innerText = this.time;
            if (this.time <= 0) this.end('lose');
        }, 1000);
        this.nextWord();
    }
    nextWord() {
        const pool = WORDS[this.p.len] || WORDS[4];
        let w;
        for (let t = 0; t < 40; t++) {
            w = pool[Math.floor(Math.random() * pool.length)];
            if (!this.used.has(w)) break;
        }
        this.used.add(w);
        this.word = w;
        this.answer = [];
        this.avail = shuffle(w).split('');
        this.render();
    }
    render() {
        document.getElementById('scramble').textContent = this.avail.join(' ');
        document.getElementById('answer').textContent = this.answer.join('') || '—';
        const letters = document.getElementById('letters');
        letters.innerHTML = '';
        this.avail.forEach((ch, i) => {
            const b = document.createElement('button');
            b.className = 'letter-btn';
            b.textContent = ch;
            b.onclick = () => this.pick(i);
            letters.appendChild(b);
        });
    }
    pick(i) {
        if (!this.isPlaying || i < 0 || i >= this.avail.length) return;
        this.answer.push(this.avail[i]);
        this.avail.splice(i, 1);
        this.render();
        if (this.answer.length === this.word.length) this.check();
    }
    addLetter(ch) {
        const i = this.avail.indexOf(ch);
        if (i >= 0) this.pick(i);
    }
    clearAns() {
        if (!this.isPlaying) return;
        this.avail = this.avail.concat(this.answer);
        this.answer = [];
        this.render();
    }
    skip() {
        if (!this.isPlaying) return;
        this.time = Math.max(0, this.time - 3);
        document.getElementById('time').innerText = this.time;
        this.nextWord();
    }
    check() {
        if (this.answer.join('') === this.word) {
            this.solved++;
            document.getElementById('count').innerText = this.solved;
            this.time += 2;
            document.getElementById('time').innerText = this.time;
            if (this.solved >= this.p.goal) this.end('win');
            else this.nextWord();
        } else {
            document.getElementById('answer').classList.add('wrong');
            setTimeout(() => {
                document.getElementById('answer').classList.remove('wrong');
                this.clearAns();
            }, 400);
            this.time = Math.max(0, this.time - 2);
            document.getElementById('time').innerText = this.time;
        }
    }
    end(reason) {
        this.isPlaying = false;
        clearInterval(this.timer);
        const bc = document.getElementById('btn-container');
        bc.innerHTML = ''; bc.style.display = 'flex';
        const title = document.createElement('h1');
        const btn = document.createElement('button');
        btn.className = 'game-btn';
        if (reason === 'win') {
            this.brains += selectedLvl * 5;
            if (selectedLvl === (parseInt(localStorage.getItem('bt_unlocked_anagram')) || 1)) {
                localStorage.setItem('bt_unlocked_anagram', selectedLvl + 1);
            }
            localStorage.setItem('bt_coins', this.brains);
            title.innerText = 'LEVEL CLEAR!';
            btn.innerText = 'NEXT LEVEL';
            btn.onclick = () => { selectedLvl++; this.updateUI(); this.start(); };
        } else {
            title.innerText = 'TIME OVER';
            btn.innerText = 'TRY AGAIN';
            btn.onclick = () => this.start();
        }
        bc.appendChild(title);
        bc.appendChild(btn);
        this.updateUI();
    }
}
const game = new AnagramGame();
