/* anagram.js - unscramble words */
let selectedLvl = parseInt(localStorage.getItem('bt_unlocked_anagram')) || 1;

// Words by length. 'WORD|ALT1,ALT2' lists other real words made from the same letters, which also count as right.
const WORDS = {
    4: ['BEAN|BANE','BEAR|ABER,BARE,BRAE','BEAT|ABET,BATE,BETA','BELL','BIRD','BOAT','BOOK|KOBO','CAKE','CARD','CODE|COED,DECO','COLD|CLOD','DARK','DAWN|WAND','DESK','DOOR|ODOR,ORDO,ROOD','DRAW|WARD','DUSK','FARM','FAST|AFTS,FATS','FIRE|FIER,IFER,RIFE','FISH','FOOT','FROG','GAME|MAGE,MEGA','GLOW','GOAL','HAND','HARD','HEAD|AHED,HADE,HAED','HILL','HOPE','JUMP','LAKE|KALE,LEAK','LAMP|PALM','LIFE|FILE,LIEF','LION|LINO,LOIN,NOIL','LOSE|OLES,SLOE,SOLE','LOVE|VOLE','MILK','MIND','MOON|MONO','NOSE|EONS,NOES,ONES,SONE','OPEN|NOPE,PEON,PONE','PAGE|GAPE,PEAG','PEAR|APER,PAER,PARE,RAPE,REAP','PLAY|PALY','PLUM|LUMP','RAIN','RICE|CIRE,ICER','RING|GRIN','ROAD|DORA','ROCK|CORK','ROOF','SAND|ANDS','SHIP|HIPS,PHIS,PISH','SHOP|HOPS,HOSP,PHOS,POSH,SOPH','SILK|ILKS','SING|GINS,IGNS,SIGN','SKIN|INKS,KINS,SINK','SLOW|LOWS,OWLS','SNOW|NOWS,OWNS,SOWN,WONS','SOFT|OFTS','SOUP|OPUS','SOUR|OURS','STAR|ARTS,ASTR,RATS,TARS','TALK','TEAM|MATE,MEAT,META,TAME','TIME|EMIT,ITEM,MITE','TREE|ETER,RETE,TEER','WALK','WALL','WARM','WAVE','WIND','WOLF|FLOW,FOWL','WOOD','WOOL','WORD'],
    5: ['APPLE|APPEL','BEGIN|BEING,BINGE','BLAZE','BRAIN|BAIRN','BREAD|ABRED,ARBED,ARDEB,BADER,BARDE,BARED,BEARD,BRAED,DABER','CHAIR','CLEAN|LANCE','CLEAR|CALER,LACER','CLICK','CLOSE|COLES,ECOLS,SOCLE','CLOTH','CLOUD|COULD','COINS|CIONS,ICONS,SCION,SONIC','COLOR','DANCE|ACNED,CANED','DREAM|ARMED,DAMER,DERMA,MADER,MARED,RAMED','FIELD|FELID,FILED,LIFED','FLAME|FLEAM','FLASH|HALFS','FOCUS','FRESH','FROST|FORTS','GLASS|SLAGS','GRASS','HORSE|HEROS,HOERS,HOSER,OHSER,RHEOS,SHOER,SHORE','HOUSE','LEARN|LANER,NERAL,RENAL','LEMON|MELON','LEVEL','LIGHT','LOGIC','MATCH','METAL','MOUSE|MOUES','MUSIC','NIGHT|HTING,THING','OCEAN|CANOE','PAINT|PATIN,PINTA','PAPER|APPER','PIANO','PLANT','POWER|WOPER','PULSE|PULES','QUICK','RIVER','ROBOT','SCORE|CEROS,CORES,CORSE,COSER,SOCER','SHAPE|HEAPS,PHASE','SHARP|HARPS','SHINE','SMART|MARTS,TRAMS','SNAKE|SKEAN,SNEAK','SOLVE|LOVES,VOLES','SOUND|NODUS,UNDOS','SPARK|PARKS','SPEED|DEEPS,ESPED','START|TARTS','STONE|NOTES,ONSET,STENO,TONES','STORM|MORTS','STUDY|DUSTY,DUTYS','SWEET|TWEES','SWIPE|WIPES','TABLE|BLATE,BLEAT','TEACH|CHEAT,TACHE,THECA','THEME','THINK','TIGER|GITER','TITAN|TAINT','TRAIN|RIANT','WATER|TAWER','WHALE|WHEAL','WRITE|WITER','ZEBRA|BRAZE'],
    6: ['ACTION|ATONIC,CATION','ANSWER|SWANER','AUTUMN','AVATAR','BANANA','BRIDGE|BEGIRD,BRIGED','BRIGHT','BUTTER','CANDLE|CLANED,LANCED','CASTLE|CLEATS,ECLATS','CHEESE','COSMIC|COMICS','COTTON','DOCTOR','DRIVER','ENIGMA|GAMINE','FARMER|FRAMER','FINISH','FLOWER|FOWLER,REFLOW,WOLFER','FOREST|FETORS,FORTES,FOSTER,SOFTER','GARDEN|DANGER,GANDER,GRANED,RANGED','GENIUS','GUITAR','HIDDEN|HINDED','ISLAND','LETTER','MASTER|ARMETS,STREAM,TAMERS','MEMORY','METHOD|MOTHED','MONKEY','MYTHIC|THYMIC','NUMBER','ORANGE|AGONER,ONAGER','PENCIL','PLANET|PLATEN','POTATO','PUZZLE','REFLEX|FLEXER','RESULT|LUSTER,RUSTLE,SLUTER,SUTLER,ULSTER','REVEAL|LAVEER,LEAVER,LEVAER,VALEER,VEALER,VELAER','RHYTHM','RIDDLE|DREIDL','ROCKET','RUBBER','SECRET|CERTES,ERECTS,RESECT,SECTER,TERCES','SILVER|LIVERS,LIVRES,SLIVER','SINGER|REIGNS,SERING,SIGNER','SPRING|RPSING','STATUS','STREAK|SKATER,STAKER,STRAKE,TAKERS,TASKER','SUMMER','SYMBOL','SYSTEM','TOMATO','UNLOCK','VISION','WINDOW','WINTER|TWINER'],
    7: ['ACHIEVE','AGILITY','BALLOON','DEVELOP','DOLPHIN','ENHANCE','ETERNAL|ENTERAL,TELERAN','HOLIDAY|HYALOID','IMPROVE','KITCHEN|THICKEN','LEATHER|LATHEER','NETWORK','NEURONS|NONUSER','PATTERN|REPTANT','PLASTIC','PRODIGY','RANKING|KNARING,NARKING','SHARPEN','SUCCESS','SYNAPSE','VICTORY','WORKING'],
    8: ['ACCURACY','BASEBALL','BIRTHDAY','CALENDAR|CARNALED','CARRIAGE|AGARICER','CHILDREN','ELEPHANT','EXERCISE|EXCISEER','FUNCTION','INFINITE','MOUNTAIN','OVERLORD','PLATFORM','PRACTICE','PROGRESS','REFLEXES','SEQUENCE','SETTINGS|TESTINGS,TSETSING','SHOULDER','SUNSHINE','TRAINING|RIANTING']
};

function anagramParams(L) {
    const bump = (window.BT && BT.adapt) ? BT.adapt('anagram') : 0;
    const L2 = Math.max(1, L + bump);
    const goal = Math.min(10, 4 + Math.floor(L2 / 6));
    let len = 4;
    if (L2 >= 8) len = 5;
    if (L2 >= 18) len = 6;
    if (L2 >= 35) len = 7;
    if (L2 >= 55) len = 8;
    const time = Math.max(22, 50 - Math.floor(L2 / 4));
    return { goal, len, time };
}

function shuffle(s) {
    const a = s.split('');
    for (let tries = 0; tries < 8; tries++) {
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        const out = a.join('');
        if (out !== s) return out;
    }
    if (a.length > 1) { const t = a[0]; a[0] = a[1]; a[1] = t; }   // all letters identical: no other arrangement exists
    return a.join('');
}

class AnagramGame {
    constructor() {
        this.brains = parseInt(localStorage.getItem('bt_coins')) || 0;
        this.isPlaying = false;
        this.word = '';
        this.used = new Set();
        this.updateUI();
        document.addEventListener('keydown', e => {
            if (!this.isPlaying || (window.BT && BT.paused)) return;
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
        this.locked = false;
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
        const parts = w.split('|');
        w = parts[0]; this.alts = parts[1] ? parts[1].split(',') : [];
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
        if (this.answer.length !== this.word.length) return;   // Enter on a half-typed guess is not a wrong answer
        if (this.locked) return;                               // ignore repeated Enter while the "wrong" shake is showing
        const guess = this.answer.join('');
        if (guess === this.word || this.alts.includes(guess)) {
            this.solved++;
            document.getElementById('count').innerText = this.solved;
            this.time += 2;
            document.getElementById('time').innerText = this.time;
            const gc = document.getElementById('game-container');
            gc.classList.add('nx-success');
            setTimeout(() => gc.classList.remove('nx-success'), 450);
            if (this.solved >= this.p.goal) this.end('win');
            else this.nextWord();
        } else {
            this.locked = true;
            document.getElementById('answer').classList.add('wrong');
            const gc = document.getElementById('game-container');
            gc.classList.add('nx-shake');
            setTimeout(() => {
                document.getElementById('answer').classList.remove('wrong');
                gc.classList.remove('nx-shake');
                this.clearAns();
                this.locked = false;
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
            if (window.BT && BT.noteFail) BT.noteFail('anagram');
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
