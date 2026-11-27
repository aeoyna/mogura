'use strict';
/* ============================================================
   モグラ作戦 v0a ― 見極めモグラタイピング
   仕様: mogura-sakurai-design-2026-11-23.md / mogura-design-memo-2026-11-23.md
   静的サイトのみ。データ送信なし。保存は localStorage のみ。
   ============================================================ */

/* ---------------- ローマ字タイピングエンジン ---------------- */
const ROMAJI = {
  'あ':['a'],'い':['i'],'う':['u'],'え':['e'],'お':['o'],
  'か':['ka'],'き':['ki'],'く':['ku'],'け':['ke'],'こ':['ko'],
  'さ':['sa'],'し':['shi','si'],'す':['su'],'せ':['se'],'そ':['so'],
  'た':['ta'],'ち':['chi','ti'],'つ':['tsu','tu'],'て':['te'],'と':['to'],
  'な':['na'],'に':['ni'],'ぬ':['nu'],'ね':['ne'],'の':['no'],
  'は':['ha'],'ひ':['hi'],'ふ':['fu','hu'],'へ':['he'],'ほ':['ho'],
  'ま':['ma'],'み':['mi'],'む':['mu'],'め':['me'],'も':['mo'],
  'や':['ya'],'ゆ':['yu'],'よ':['yo'],
  'ら':['ra'],'り':['ri'],'る':['ru'],'れ':['re'],'ろ':['ro'],
  'わ':['wa'],'を':['wo','o'],
  'が':['ga'],'ぎ':['gi'],'ぐ':['gu'],'げ':['ge'],'ご':['go'],
  'ざ':['za'],'じ':['ji','zi'],'ず':['zu'],'ぜ':['ze'],'ぞ':['zo'],
  'だ':['da'],'ぢ':['di','ji','zi'],'づ':['du','zu'],'で':['de'],'ど':['do'],
  'ば':['ba'],'び':['bi'],'ぶ':['bu'],'べ':['be'],'ぼ':['bo'],
  'ぱ':['pa'],'ぴ':['pi'],'ぷ':['pu'],'ぺ':['pe'],'ぽ':['po'],
  'ぁ':['a','la','xa'],'ぃ':['i','li','xi'],'ぅ':['u','lu','xu'],
  'ぇ':['e','le','xe'],'ぉ':['o','lo','xo'],
  'ゃ':['ya','lya','xya'],'ゅ':['yu','lyu','xyu'],'ょ':['yo','lyo','xyo']
};
const COMBO_BASES = 'きしちにひみりぎじぢびぴ';
const SMALL_Y = { 'ゃ':'ya', 'ゅ':'yu', 'ょ':'yo', 'ぇ':'e' };

/* かな文字列 → トークン列（1トークン=1モーラ相当） */
function tokenize(kana) {
  const tokens = [];
  for (let i = 0; i < kana.length; i++) {
    const ch = kana[i];
    if (ch === 'っ') { tokens.push({ kana: 'っ', sokuon: true, cands: [] }); continue; }
    if (ch === 'ん') { tokens.push({ kana: 'ん', cands: ['nn', 'n'] }); continue; }
    const next = kana[i + 1];
    if (next && SMALL_Y[next] && COMBO_BASES.indexOf(ch) >= 0 && ROMAJI[ch]) {
      const sfx = SMALL_Y[next];
      const set = new Set();
      for (const c of ROMAJI[ch]) {
        const stem = c.replace(/i$/, '');
        set.add(stem + sfx);
        if (sfx.charAt(0) === 'y') set.add(stem + sfx.slice(1)); // ja, ju, jo 等
      }
      tokens.push({ kana: ch + next, cands: Array.from(set) });
      i++;
      continue;
    }
    tokens.push({ kana: ch, cands: ROMAJI[ch] ? ROMAJI[ch].slice() : [ch] });
  }
  /* っ の候補は次のトークンの頭子音（重ね打ち）＋ xtu/ltu */
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].sokuon) {
      const set = new Set(['xtu', 'ltu']);
      const nxt = tokens[i + 1];
      if (nxt) for (const c of nxt.cands) {
        const f = c.charAt(0);
        if (f && 'aiueo'.indexOf(f) < 0) set.add(f);
      }
      tokens[i].cands = Array.from(set);
    }
    if (tokens[i].kana === 'ー') {
      const prev = tokens[i - 1];
      const set = new Set(['-']);
      if (prev && prev.cands.length) {
        const v = prev.cands[0].match(/[aiueo]/g);
        if (v) set.add(v[v.length - 1]); // 直前の母音の繰り返しでも可
      }
      tokens[i].cands = Array.from(set);
    }
  }
  return tokens;
}

function makeTyper(kana) {
  return { tokens: tokenize(kana), idx: 0, buf: '', pending: false };
}
function completeToken(ty) {
  ty.tokens[ty.idx].typed = ty.buf;
  ty.idx++; ty.buf = ''; ty.pending = false;
}
function advanceTyper(ty) {
  const tok = ty.tokens[ty.idx];
  const nb = ty.buf;
  const exact = tok.cands.indexOf(nb) >= 0;
  const longer = tok.cands.some(c => c.length > nb.length && c.indexOf(nb) === 0);
  if (exact && longer && ty.idx < ty.tokens.length - 1) { ty.pending = true; return 'ok'; }
  if (exact) {
    completeToken(ty);
    return ty.idx >= ty.tokens.length ? 'word-done' : 'token';
  }
  return 'ok';
}
/* 1キーを与える。戻り値: 'ok' | 'token' | 'word-done' | 'miss' | 'none' */
function feedKey(ty, key) {
  const tok = ty.tokens[ty.idx];
  if (!tok) return 'none';
  if (ty.pending) {
    const nb = ty.buf + key;
    if (tok.cands.some(c => c.indexOf(nb) === 0)) {
      ty.buf = nb; ty.pending = false;
      return advanceTyper(ty);
    }
    completeToken(ty);           // 前トークンを確定し、このキーを次トークンで再処理
    return feedKey(ty, key);
  }
  const nb = ty.buf + key;
  if (!tok.cands.some(c => c.indexOf(nb) === 0)) return 'miss';
  ty.buf = nb;
  return advanceTyper(ty);
}

/* ---------------- お題プール（難易度レベル別・ひらがな＋アイコン） ---------------- */
const CATEGORIES = {
  'どうぶつ': [
    // Lv.1（初級・2文字）：基本的な動物たち
    { kana: 'ねこ', icon: '🐱', lv: 1 },
    { kana: 'いぬ', icon: '🐶', lv: 1 },
    { kana: 'うま', icon: '🐴', lv: 1 },
    { kana: 'しか', icon: '🦌', lv: 1 },
    { kana: 'さる', icon: '🐒', lv: 1 },
    { kana: 'くま', icon: '🐻', lv: 1 },
    { kana: 'ぞう', icon: '🐘', lv: 1 },
    { kana: 'とり', icon: '🐦', lv: 1 },
    { kana: 'りす', icon: '🐿️', lv: 1 },
    { kana: 'ぶた', icon: '🐷', lv: 1 },
    { kana: 'やぎ', icon: '🐐', lv: 1 },
    { kana: 'わに', icon: '🐊', lv: 1 },
    { kana: 'かめ', icon: '🐢', lv: 1 },
    { kana: 'たこ', icon: '🐙', lv: 1 },
    { kana: 'さい', icon: '🦏', lv: 1 },
    { kana: 'かば', icon: '🦛', lv: 1 },
    { kana: 'えび', icon: '🦐', lv: 1 },
    { kana: 'わし', icon: '🦅', lv: 1 },
    { kana: 'かも', icon: '🦆', lv: 1 },
    // Lv.2（中級・3文字〜長音）：人気の動物・動物園の仲間
    { kana: 'きりん', icon: '🦒', lv: 2 },
    { kana: 'うさぎ', icon: '🐰', lv: 2 },
    { kana: 'こあら', icon: '🐨', lv: 2 },
    { kana: 'きつね', icon: '🦊', lv: 2 },
    { kana: 'たぬき', icon: '🦝', lv: 2 },
    { kana: 'ぱんだ', icon: '🐼', lv: 2 },
    { kana: 'らくだ', icon: '🐪', lv: 2 },
    { kana: 'ごりら', icon: '🦍', lv: 2 },
    { kana: 'らいおん', icon: '🦁', lv: 2 },
    { kana: 'ひつじ', icon: '🐑', lv: 2 },
    { kana: 'ぺんぎん', icon: '🐧', lv: 2 },
    { kana: 'ちーたー', icon: '🐆', lv: 2 },
    { kana: 'しまうま', icon: '🦓', lv: 2 },
    { kana: 'あざらし', icon: '🦭', lv: 2 },
    { kana: 'いたち', icon: '🦡', lv: 2 },
    // Lv.3（上級・拗音・促音・4文字以上）：珍しい動物・長めの動物
    { kana: 'しゃち', icon: '🐬', lv: 3 },
    { kana: 'らっこ', icon: '🦦', lv: 3 },
    { kana: 'ひょう', icon: '🐆', lv: 3 },
    { kana: 'かわうそ', icon: '🦦', lv: 3 },
    { kana: 'かんがるー', icon: '🦘', lv: 3 },
    { kana: 'はりねずみ', icon: '🦔', lv: 3 },
    { kana: 'ももんが', icon: '🐿️', lv: 3 },
    { kana: 'ふくろう', icon: '🦉', lv: 3 },
    { kana: 'おおかみ', icon: '🐺', lv: 3 },
    { kana: 'かめれおん', icon: '🦎', lv: 3 },
    { kana: 'ちんぱんじー', icon: '🐵', lv: 3 },
    { kana: 'ふらみんご', icon: '🦩', lv: 3 }
  ],
  'たべもの': [
    // Lv.1
    { kana: 'すし', icon: '🍣', lv: 1 },
    { kana: 'ぱん', icon: '🍞', lv: 1 },
    { kana: 'にく', icon: '🥩', lv: 1 },
    { kana: 'あめ', icon: '🍬', lv: 1 },
    { kana: 'くり', icon: '🌰', lv: 1 },
    { kana: 'かき', icon: '🦪', lv: 1 },
    { kana: 'なし', icon: '🍐', lv: 1 },
    // Lv.2
    { kana: 'りんご', icon: '🍎', lv: 2 },
    { kana: 'みかん', icon: '🍊', lv: 2 },
    { kana: 'かれー', icon: '🍛', lv: 2 },
    { kana: 'ちーず', icon: '🧀', lv: 2 },
    { kana: 'たまご', icon: '🥚', lv: 2 },
    { kana: 'すいか', icon: '🍉', lv: 2 },
    { kana: 'ばなな', icon: '🍌', lv: 2 },
    { kana: 'いちご', icon: '🍓', lv: 2 },
    // Lv.3
    { kana: 'らーめん', icon: '🍜', lv: 3 },
    { kana: 'おにぎり', icon: '🍙', lv: 3 },
    { kana: 'すぱげてぃ', icon: '🍝', lv: 3 },
    { kana: 'ちょこれーと', icon: '🍫', lv: 3 },
    { kana: 'ほっとけーき', icon: '🥞', lv: 3 }
  ],
  'がっこう': [
    { kana: 'ほん', icon: '📖', lv: 1 },
    { kana: 'ふで', icon: '🖌️', lv: 1 },
    { kana: 'いす', icon: '🪑', lv: 1 },
    { kana: 'のーと', icon: '📓', lv: 2 },
    { kana: 'つくえ', icon: '🏫', lv: 2 },
    { kana: 'えんぴつ', icon: '✏️', lv: 2 },
    { kana: 'ちゃいむ', icon: '🔔', lv: 2 },
    { kana: 'こくばん', icon: '📋', lv: 2 },
    { kana: 'けしごむ', icon: '🧼', lv: 3 },
    { kana: 'じょうぎ', icon: '📏', lv: 3 },
    { kana: 'きょうしつ', icon: '🏫', lv: 3 }
  ],
  'しぜん': [
    { kana: 'あめ', icon: '🌧️', lv: 1 },
    { kana: 'ゆき', icon: '❄️', lv: 1 },
    { kana: 'かぜ', icon: '🍃', lv: 1 },
    { kana: 'そら', icon: '☁️', lv: 1 },
    { kana: 'うみ', icon: '🌊', lv: 1 },
    { kana: 'かわ', icon: '🏞️', lv: 1 },
    { kana: 'やま', icon: '⛰️', lv: 1 },
    { kana: 'はな', icon: '🌸', lv: 1 },
    { kana: 'つき', icon: '🌙', lv: 1 },
    { kana: 'たいよう', icon: '☀️', lv: 2 },
    { kana: 'にじ', icon: '🌈', lv: 2 },
    { kana: 'かみなり', icon: '⚡', lv: 2 },
    { kana: 'ながれぼし', icon: '🌠', lv: 3 },
    { kana: 'ひまわり', icon: '🌻', lv: 3 }
  ],
  'スポーツ': [
    { kana: 'たま', icon: '⚪', lv: 1 },
    { kana: 'すもう', icon: '🥋', lv: 1 },
    { kana: 'すきー', icon: '⛷️', lv: 1 },
    { kana: 'ぼーる', icon: '⚽', lv: 2 },
    { kana: 'ごるふ', icon: '⛳', lv: 2 },
    { kana: 'さっかー', icon: '⚽', lv: 2 },
    { kana: 'ばれー', icon: '🏐', lv: 2 },
    { kana: 'てにす', icon: '🎾', lv: 2 },
    { kana: 'すいえい', icon: '🏊', lv: 2 },
    { kana: 'じょぎんぐ', icon: '🏃', lv: 3 },
    { kana: 'ばすけっと', icon: '🏀', lv: 3 }
  ],
  'くらし': [
    { kana: 'いえ', icon: '🏠', lv: 1 },
    { kana: 'まち', icon: '🏘️', lv: 1 },
    { kana: 'みち', icon: '🛣️', lv: 1 },
    { kana: 'えき', icon: '🚉', lv: 1 },
    { kana: 'かぎ', icon: '🔑', lv: 1 },
    { kana: 'くるま', icon: '🚗', lv: 2 },
    { kana: 'ばす', icon: '🚌', lv: 2 },
    { kana: 'とけい', icon: '⏰', lv: 2 },
    { kana: 'でんしゃ', icon: '🚆', lv: 2 },
    { kana: 'ひこうき', icon: '✈️', lv: 3 },
    { kana: 'じてんしゃ', icon: '🚲', lv: 3 }
  ]
};
/* 判定タスク用ダミーサンプル */
const JUDGE_SAMPLES = [
  { kana: 'うれしい', label: 'pos' },
  { kana: 'たのしい', label: 'pos' },
  { kana: 'だいすき', label: 'pos' },
  { kana: 'さいこう', label: 'pos' },
  { kana: 'かなしい', label: 'neg' },
  { kana: 'つかれた', label: 'neg' },
  { kana: 'さびしい', label: 'neg' },
  { kana: 'いやだ', label: 'neg' }
];

/* ---------------- サウンド（WebAudio・簡易） ---------------- */
let audioCtx = null;
let muted = false;
try { muted = localStorage.getItem('mogura_mute') === '1'; } catch (e) {}
function ac() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(freq, dur, type, gain, delay, slideTo) {
  if (muted) return;
  const ctx = ac(); if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain || 0.05, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
const sKey    = () => tone(640 + Math.random() * 140, 0.035, 'square', 0.028);
const sToken  = () => tone(880, 0.05, 'square', 0.034);
const sDefeatTarget = () => {
  tone(523, 0.08, 'triangle', 0.07);
  tone(659, 0.08, 'triangle', 0.07, 0.06);
  tone(1046, 0.16, 'triangle', 0.08, 0.12);
};
const sDefeatNormal = () => {
  tone(659, 0.07, 'triangle', 0.06);
  tone(880, 0.10, 'triangle', 0.06, 0.05);
};
const sKakeyaSlam = () => {
  tone(120, 0.22, 'sawtooth', 0.12);
  tone(65, 0.32, 'square', 0.15, 0.03);
};
const sMiss   = () => tone(150, 0.12, 'sawtooth', 0.045);
const sJudge  = () => tone(1046, 0.16, 'sine', 0.05);

/* ---------------- DOM ---------------- */
const $ = id => document.getElementById(id);
const els = {};
['hud','timeLeft','score','soloScoreBox','rivalScoreBox','rivalScore','comboBox','waveBox','waveNum','muteBtn',
 'hpBattleHud','playerHpNum','playerHpFill','rivalHpNum','rivalHpFill',
 'themeBar','themeName','titleScreen','bestOnTitle','judgeToggle','startBtn','aiBattleBtn','hpBattleBtn',
 'field','banner','popups','rivalCharacter','rivalKakeya',
 'judgeScreen','judgeText','judgePos','judgeNeg','judgeSkip','judgeFeedback',
 'resultScreen','resultTable','retryBtn','cardBtn','toTitleBtn'].forEach(id => { els[id] = $(id); });

// 5つのモグラスロット
const slots = [0, 1, 2, 3, 4].map(i => ({
  idx: i,
  holePct: [10, 30, 50, 70, 90][i],
  slotEl: $('moleSlot-' + i),
  innerEl: $('moleInner-' + i),
  timebarFillEl: $('timebarFill-' + i),
  signEl: $('sign-' + i),
  weakTagEl: $('weakTag-' + i),
  signKanaEl: $('signKana-' + i),
  trackYouEl: $('trackYou-' + i),
  trackRivalEl: $('trackRival-' + i),
  trackRivalRowEl: $('trackRivalRow-' + i),
  moleBodyEl: $('moleBody-' + i),
  mole: null,
  state: 'empty', // 'empty' | 'up' | 'down'
  nextSpawnAt: 0
}));

/* ---------------- ゲーム状態 ---------------- */
const GAME_TIME = 60;
const MAX_HP = 100;
let state = 'title';           // title | playing | judge | result
let runId = 0;
let gameTime = GAME_TIME;
let wave = 0;
let theme = '';
let queue = [];
let activeSlotIdx = -1;        // あなたが入力中のスロット
let gameMode = 'solo';         // 'solo' | 'pointBattle' | 'hpBattle'
let isBattleMode = false;      // 対戦モード（pointBattle または hpBattle）
let playerHp = MAX_HP;         // HPバトル用あなたHP
let rivalHp = MAX_HP;          // HPバトル用ライバルHP
let inSuddenDeath = false;     // サドンデス延長戦フラグ
let aiTargetSlotIdx = -1;      // AIが入力中のスロット
let aiNextKeyAt = 0;           // AIの次回打鍵時刻
let aiTypingSpeed = 280;       // AIの打鍵速度(ms)
let hitstopUntil = 0;
let bannerActive = false;
let bannerUntil = 0;
let pendingWeak = null;
let judgeOn = false;
let judgeAsked = 0;
let judgeUsed = [];
let currentJudge = null;
let playStartStamp = 0;
let usedSentences = new Set();
let stats = null;

function freshStats() {
  return {
    score: 0,
    rivalScore: 0,
    damageDealt: 0,
    damageTaken: 0,
    combo: 0,
    maxCombo: 0,
    correctKeys: 0,
    totalKeys: 0,
    molesTargetOk: 0,
    molesNormalOk: 0,
    rivalDefeats: 0,
    stolenFromYou: 0,
    stolenFromRival: 0,
    molesResolved: 0,
    judgeAnswered: 0,
    judgeCorrect: 0
  };
}
function mult() { return Math.min(3.0, 1 + stats.combo * 0.1); }

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

/* ---------------- モグラ生成 ---------------- */
function moleTypeFor(len) {
  if (len <= 2) return 'small';
  if (len >= 4) return 'big';
  return 'normal';
}
function moleTimeLimit(len, weak) {
  let t = 4.0 + 0.55 * len;
  if (weak) t *= 1.5;
  return t;
}
function mkMole(item, kind, weak) {
  const kana = typeof item === 'string' ? item : item.kana;
  const icon = (typeof item === 'object' && item.icon) ? item.icon : '';
  const lv = (typeof item === 'object' && item.lv) ? item.lv : 1;
  const type = moleTypeFor(kana.length);
  return {
    kind: kind,
    kana: kana,
    icon: icon,
    lv: lv,
    type: type,
    weak: !!weak,
    timeLimit: moleTimeLimit(kana.length, weak),
    timeLeft: 0,
    playerTyper: makeTyper(kana), // あなた用タイパー
    rivalTyper: makeTyper(kana)   // ライバル用タイパー
  };
}

function pickWords(cat, n, currentWave) {
  const pool = CATEGORIES[cat] || [];
  const w = currentWave || 1;

  const lv1 = shuffle(pool.filter(item => item.lv === 1));
  const lv2 = shuffle(pool.filter(item => item.lv === 2));
  const lv3 = shuffle(pool.filter(item => item.lv === 3));

  let sortedPool = [];
  if (w === 1) {
    sortedPool = [...lv1, ...lv2, ...lv3];
  } else if (w === 2) {
    sortedPool = [...lv1.slice(0, 3), ...lv2, ...lv3, ...lv1.slice(3)];
  } else {
    sortedPool = [...lv2, ...lv3, ...lv1];
  }

  const fresh = sortedPool.filter(item => !usedSentences.has(item.kana));
  const list = fresh.length >= n ? fresh : sortedPool;
  const picked = list.slice(0, n);
  picked.forEach(item => usedSentences.add(item.kana));
  return picked;
}

function buildWave() {
  const cats = Object.keys(CATEGORIES);
  let next = theme;
  while (next === theme || !next) next = cats[Math.floor(Math.random() * cats.length)];
  theme = next;

  // お題の単語 8個
  const targets = pickWords(theme, 8, wave);
  
  // 他ジャンルの通常単語 6個
  const others = shuffle(cats.filter(c => c !== theme));
  const normals = [];
  for (const c of others) {
    if (normals.length < 6) {
      normals.push.apply(normals, pickWords(c, 1, wave));
    }
  }

  const moles = [];
  targets.forEach(item => moles.push(mkMole(item, 'target', false)));
  if (pendingWeak) {
    moles.unshift(mkMole({ kana: pendingWeak, icon: '💡', lv: 1 }, 'target', true));
    pendingWeak = null;
  }
  normals.forEach(item => moles.push(mkMole(item, 'normal', false)));

  // 単語の難易度順（Lv昇順 ＞ 文字数昇順）に並べ替え！
  moles.sort((a, b) => {
    if (a.weak) return -1;
    if (b.weak) return 1;
    if (a.lv !== b.lv) return a.lv - b.lv;
    return a.kana.length - b.kana.length;
  });

  queue = moles;
}

/* ---------------- 描画 ---------------- */
function renderSlotSign(sl) {
  const m = sl.mole;
  if (!m) return;
  const py = m.playerTyper;
  const ry = m.rivalTyper;

  // 文字数に応じたサイズ調整
  sl.signKanaEl.classList.remove('mid', 'long');
  if (m.kana.length >= 6) sl.signKanaEl.classList.add('long');
  else if (m.kana.length >= 4) sl.signKanaEl.classList.add('mid');

  const iconHtml = m.icon ? '<span class="word-icon">' + m.icon + '</span>' : '';
  const kanaHtml = py.tokens.map((t, i) => {
    const cls = i < py.idx ? 'done' : (i === py.idx ? 'cur' : 'todo');
    return '<span class="tok ' + cls + '">' + t.kana + '</span>';
  }).join('');
  sl.signKanaEl.innerHTML = iconHtml + kanaHtml;

  // YOUの進捗（緑）
  let youHtml = '';
  py.tokens.forEach((t, i) => {
    if (i < py.idx) youHtml += '<span class="r-done">' + (t.typed || t.cands[0]) + '</span>';
    else if (i === py.idx) {
      const cand = t.cands.filter(c => c.indexOf(py.buf) === 0)[0] || t.cands[0];
      youHtml += '<span class="r-done">' + py.buf + '</span><span class="r-todo">' + cand.slice(py.buf.length) + '</span>';
    } else youHtml += '<span class="r-todo">' + t.cands[0] + '</span>';
  });
  sl.trackYouEl.innerHTML = youHtml;

  // RIVALの進捗（赤・対戦モード時）
  if (isBattleMode) {
    sl.trackRivalRowEl.classList.remove('hidden');
    let rivalHtml = '';
    ry.tokens.forEach((t, i) => {
      if (i < ry.idx) rivalHtml += '<span class="r-done">' + (t.typed || t.cands[0]) + '</span>';
      else if (i === ry.idx) {
        const cand = t.cands.filter(c => c.indexOf(ry.buf) === 0)[0] || t.cands[0];
        rivalHtml += '<span class="r-done">' + ry.buf + '</span><span class="r-todo">' + cand.slice(ry.buf.length) + '</span>';
      } else rivalHtml += '<span class="r-todo">' + t.cands[0] + '</span>';
    });
    sl.trackRivalEl.innerHTML = rivalHtml;

    // AIがこのスロットを狙っていれば看板に赤い枠線
    sl.signEl.classList.toggle('rival-targeting', aiTargetSlotIdx === sl.idx);
  } else {
    sl.trackRivalRowEl.classList.add('hidden');
    sl.signEl.classList.remove('rival-targeting');
  }
}

function popup(text, cls, leftPct) {
  const d = document.createElement('div');
  d.className = 'popup' + (cls ? ' ' + cls : '');
  d.textContent = text;
  d.style.left = leftPct + '%';
  d.style.top = '90px';
  els.popups.appendChild(d);
  setTimeout(() => d.remove(), 950);
}

function moveRivalToSlot(holePct) {
  if (!isBattleMode) return;
  els.rivalCharacter.style.left = holePct + '%';
}

function spawnSlot(sl, m) {
  sl.mole = m;
  m.timeLeft = m.timeLimit;
  sl.state = 'up';

  sl.moleBodyEl.className = 'moleBody';
  if (m.type === 'small') sl.moleBodyEl.classList.add('small');
  if (m.type === 'big') sl.moleBodyEl.classList.add('big');

  sl.weakTagEl.classList.toggle('hidden', !m.weak);
  sl.signEl.classList.remove('active', 'shake', 'rival-targeting');

  sl.innerEl.classList.remove('down', 'flee');
  void sl.innerEl.offsetWidth;
  sl.innerEl.classList.add('up');
  renderSlotSign(sl);
}

function retreatSlot(sl, flee) {
  sl.state = 'down';
  sl.signEl.classList.remove('active', 'rival-targeting');
  if (activeSlotIdx === sl.idx) activeSlotIdx = -1;
  if (aiTargetSlotIdx === sl.idx) aiTargetSlotIdx = -1;

  sl.innerEl.classList.remove('up');
  sl.innerEl.classList.add(flee ? 'flee' : 'down');
  sl.mole = null;
  sl.nextSpawnAt = performance.now() + 320 + Math.random() * 450;
  setTimeout(() => {
    if (sl.state === 'down') sl.state = 'empty';
  }, 220);
}

function waveTransition() {
  if (judgeOn && judgeAsked < 3 && gameTime > 8) enterJudge();
  else nextWave();
}
function nextWave() {
  wave++;
  buildWave();
  activeSlotIdx = -1;
  aiTargetSlotIdx = -1;
  els.waveNum.textContent = wave;
  els.themeName.textContent = theme;
  els.banner.innerHTML = 'ウェーブ' + wave + '<br>お題は「' + theme + '」！';
  els.banner.classList.remove('hidden');
  bannerActive = true;
  bannerUntil = performance.now() + 1100;
  state = 'playing';
  els.judgeScreen.classList.add('hidden');
  els.field.classList.remove('hidden');

  // 5スロットの準備
  const now = performance.now();
  slots.forEach((sl, i) => {
    sl.state = 'empty';
    sl.mole = null;
    sl.signEl.classList.remove('active', 'rival-targeting');
    sl.nextSpawnAt = now + 1100 + i * 240;
  });
}

/* ---------------- ゲーム進行イベント ---------------- */
function addScore(pts, leftPct, label) {
  stats.score = Math.max(0, stats.score + pts);
  popup((pts >= 0 ? '+' : '') + pts + (label || ''), pts >= 0 ? 'good' : 'bad', leftPct);
}
function comboReset() { stats.combo = 0; }

function calcMoleDamage(m) {
  let dmg = 15;
  if (m.lv === 1) dmg = 15;
  else if (m.lv === 2) dmg = 25;
  else if (m.lv >= 3) dmg = 35;
  if (m.kind === 'target') dmg += 10;
  if (m.weak) dmg += 10;
  return dmg;
}

function updateHpBars() {
  if (gameMode !== 'hpBattle') return;
  const pRatio = Math.max(0, playerHp / MAX_HP);
  const rRatio = Math.max(0, rivalHp / MAX_HP);
  els.playerHpFill.style.width = (pRatio * 100) + '%';
  els.rivalHpFill.style.width = (rRatio * 100) + '%';
  els.playerHpNum.textContent = Math.round(playerHp) + '/' + MAX_HP;
  els.rivalHpNum.textContent = Math.round(rivalHp) + '/' + MAX_HP;

  els.playerHpFill.classList.toggle('danger', pRatio <= 0.25);
  els.rivalHpFill.classList.toggle('danger', rRatio <= 0.25);
}

function onOkKey(sl, r) {
  if (r === 'token') sToken(); else sKey();
  sl.innerEl.classList.remove('squash');
  void sl.innerEl.offsetWidth;
  sl.innerEl.classList.add('squash');
}
function onMissKey(sl) {
  sMiss();
  sl.signEl.classList.remove('shake');
  void sl.signEl.offsetWidth;
  sl.signEl.classList.add('shake');
  if (mult() >= 2.0) comboReset();
  else stats.combo = Math.floor(stats.combo / 2);
}

/* あなたがモグラを撃破したとき */
function onDefeat(sl) {
  const m = sl.mole;
  hitstopUntil = performance.now() + 50;
  stats.combo++;
  stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
  if (stats.combo % 5 === 0) {
    els.comboBox.classList.remove('pulse'); void els.comboBox.offsetWidth;
    els.comboBox.classList.add('pulse');
  }

  // --- 【HPバトルモード】 ---
  if (gameMode === 'hpBattle') {
    const dmg = inSuddenDeath ? 100 : calcMoleDamage(m);
    rivalHp = Math.max(0, rivalHp - dmg);
    stats.damageDealt += dmg;
    stats.molesResolved++;
    if (m.kind === 'target') stats.molesTargetOk++;
    else stats.molesNormalOk++;

    sDefeatTarget();
    popup('💥 ' + dmg + ' DMG!', 'good', sl.holePct);
    updateHpBars();
    retreatSlot(sl, false);

    if (rivalHp <= 0) {
      endGame(inSuddenDeath ? 'sudden_win' : 'ko_win');
      return;
    }
    return;
  }

  // --- 【ポイント対戦 / 1人プレイモード】 ---
  let stolenBonus = '';
  if (isBattleMode && aiTargetSlotIdx === sl.idx && m.rivalTyper.idx > 0) {
    stolenBonus = ' ★奪取成功!';
    stats.stolenFromRival++;
    aiTargetSlotIdx = -1;
  }

  if (m.kind === 'target') {
    sDefeatTarget();
    let pts = Math.round((70 + 25 * m.kana.length) * mult() * (m.weak ? 1.5 : 1));
    addScore(pts, sl.holePct, (m.weak ? ' ★弱体化撃破!' : ' ★お題ボーナス!') + stolenBonus);
    stats.molesTargetOk++;
  } else {
    sDefeatNormal();
    let pts = Math.round((25 + 10 * m.kana.length) * mult());
    addScore(pts, sl.holePct, ' 撃破' + stolenBonus);
    stats.molesNormalOk++;
  }
  stats.molesResolved++;
  retreatSlot(sl, false);
}

/* ライバル（AI）がモグラを撃破したとき */
function onRivalDefeat(sl) {
  const m = sl.mole;
  sKakeyaSlam();

  // 掛矢スラムアニメーション
  els.rivalKakeya.classList.remove('slam');
  void els.rivalKakeya.offsetWidth;
  els.rivalKakeya.classList.add('slam');

  // --- 【HPバトルモード】 ---
  if (gameMode === 'hpBattle') {
    const dmg = inSuddenDeath ? 100 : calcMoleDamage(m);
    playerHp = Math.max(0, playerHp - dmg);
    stats.damageTaken += dmg;
    stats.rivalDefeats++;
    stats.molesResolved++;

    els.field.classList.remove('shake');
    void els.field.offsetWidth;
    els.field.classList.add('shake');

    popup('💥 被弾 -' + dmg + '!', 'bad', sl.holePct);
    updateHpBars();
    retreatSlot(sl, true);

    if (playerHp <= 0) {
      endGame(inSuddenDeath ? 'sudden_lose' : 'ko_lose');
      return;
    }
    return;
  }

  // --- 【ポイント対戦モード】 ---
  let pts = 0;
  if (m.kind === 'target') {
    pts = Math.round((70 + 25 * m.kana.length) * (m.weak ? 1.5 : 1.2));
  } else {
    pts = Math.round(25 + 10 * m.kana.length);
  }
  stats.rivalScore += pts;
  stats.rivalDefeats++;
  stats.molesResolved++;

  // あなたが同じモグラを入力中だった場合 → 横取りされた！
  if (activeSlotIdx === sl.idx) {
    popup('掛矢で横取りされた!', 'bad', sl.holePct);
    stats.stolenFromYou++;
    activeSlotIdx = -1;
    comboReset();
    sl.signEl.classList.remove('active');
  } else {
    popup('ライバル回収 +' + pts, 'bad', sl.holePct);
  }

  retreatSlot(sl, true);
  updateHUD();
}

function onSlotTimeout(sl) {
  const m = sl.mole;
  if (!m) return;
  if (m.kind === 'target') {
    popup('お題逃亡!', 'bad', sl.holePct);
    comboReset();
  } else {
    popup('逃げた', '', sl.holePct);
  }
  stats.molesResolved++;
  retreatSlot(sl, false);
}

/* ---------------- AI対戦思考ルーチン ---------------- */
function updateAI(now) {
  if (!isBattleMode || state !== 'playing') return;

  // 1. 現在のターゲットスロットが有効かチェック
  if (aiTargetSlotIdx !== -1) {
    const sl = slots[aiTargetSlotIdx];
    if (sl.state !== 'up' || !sl.mole) {
      aiTargetSlotIdx = -1;
    }
  }

  // 2. ターゲットがいない場合、新たに出現中のモグラをロックオン
  if (aiTargetSlotIdx === -1) {
    let available = slots.filter(sl => sl.state === 'up' && sl.mole);
    if (available.length === 0) return;

    if (gameMode === 'hpBattle') {
      // HPバトルでは横取りなし！プレイヤーが現在入力中のモグラを避けて独立して狙う
      const nonPlayerSlots = available.filter(sl => sl.idx !== activeSlotIdx);
      if (nonPlayerSlots.length > 0) available = nonPlayerSlots;

      // 難易度・お題優先でターゲット選択
      available.sort((a, b) => {
        if (a.mole.kind === 'target' && b.mole.kind !== 'target') return -1;
        if (b.mole.kind === 'target' && a.mole.kind !== 'target') return 1;
        return a.mole.timeLeft - b.mole.timeLeft;
      });
    } else {
      // ポイント対戦：プレイヤーのモグラに被せて横取りを仕掛ける
      available.sort((a, b) => {
        const aIsPlayerTarget = (activeSlotIdx === a.idx);
        const bIsPlayerTarget = (activeSlotIdx === b.idx);
        if (Math.random() < 0.45 && (aIsPlayerTarget || bIsPlayerTarget)) {
          return aIsPlayerTarget ? -1 : 1;
        }
        if (a.mole.kind === 'target' && b.mole.kind !== 'target') return -1;
        if (b.mole.kind === 'target' && a.mole.kind !== 'target') return 1;
        return a.mole.timeLeft - b.mole.timeLeft;
      });
    }

    const chosen = available[0];
    aiTargetSlotIdx = chosen.idx;
    const baseSpeed = chosen.mole.kind === 'target' ? 240 : 330;
    aiTypingSpeed = baseSpeed + Math.random() * 80;
    aiNextKeyAt = now + 250 + Math.random() * 200;

    moveRivalToSlot(chosen.holePct);
    renderSlotSign(chosen);
    return;
  }

  // 3. ターゲットがいる場合、定期的に打鍵を進める
  if (now >= aiNextKeyAt) {
    const sl = slots[aiTargetSlotIdx];
    const m = sl.mole;
    if (!m) { aiTargetSlotIdx = -1; return; }

    const ry = m.rivalTyper;
    const tok = ry.tokens[ry.idx];
    if (!tok) return;

    const cand = tok.cands[0];
    const key = cand.charAt(ry.buf.length);

    if (Math.random() < 0.07) {
      aiNextKeyAt = now + 160;
      return;
    }

    const r = feedKey(ry, key);
    renderSlotSign(sl);

    if (r === 'word-done') {
      onRivalDefeat(sl);
      aiTargetSlotIdx = -1;
      return;
    }

    aiNextKeyAt = now + aiTypingSpeed * (0.85 + Math.random() * 0.3);
  }
}

/* ---------------- 判定タスク ---------------- */
function enterJudge() {
  state = 'judge';
  const rest = JUDGE_SAMPLES.filter(s => judgeUsed.indexOf(s.kana) < 0);
  currentJudge = rest.length ? rest[Math.floor(Math.random() * rest.length)] : JUDGE_SAMPLES[0];
  els.judgeText.textContent = currentJudge.kana;
  els.judgeFeedback.textContent = '';
  els.judgePos.disabled = false;
  els.judgeNeg.disabled = false;
  els.field.classList.add('hidden');
  els.judgeScreen.classList.remove('hidden');
}
function answerJudge(ans) {
  if (state !== 'judge' || !currentJudge) return;
  judgeAsked++;
  stats.judgeAnswered++;
  judgeUsed.push(currentJudge.kana);
  const correct = ans === currentJudge.label;
  if (correct) { stats.judgeCorrect++; stats.score += 50; }
  sJudge();
  els.judgeFeedback.textContent = correct
    ? 'せいかい！ +50点。この単語のモグラは弱体化して次のウェーブに出るよ。'
    : '判定ありがとう。この単語のモグラは弱体化して次のウェーブに出るよ。';
  pendingWeak = currentJudge.kana;
  els.judgePos.disabled = true;
  els.judgeNeg.disabled = true;
  const rid = runId;
  setTimeout(() => { if (state === 'judge' && runId === rid) nextWave(); }, 1400);
}
function skipJudge() {
  if (state !== 'judge') return;
  judgeAsked++;
  nextWave();
}

/* ---------------- 開始・終了 ---------------- */
function startCommon(mode) {
  runId++;
  gameMode = mode;
  isBattleMode = (mode === 'pointBattle' || mode === 'hpBattle');
  stats = freshStats();
  gameTime = GAME_TIME;
  wave = 0; theme = ''; queue = [];
  activeSlotIdx = -1;
  aiTargetSlotIdx = -1;
  playerHp = MAX_HP;
  rivalHp = MAX_HP;
  inSuddenDeath = false;
  pendingWeak = null; judgeAsked = 0; judgeUsed = [];
  usedSentences = new Set();
  judgeOn = els.judgeToggle.checked;
  playStartStamp = Date.now();

  // HUDのモード切り替え
  if (gameMode === 'hpBattle') {
    els.hpBattleHud.classList.remove('hidden');
    els.soloScoreBox.classList.add('hidden');
    els.rivalScoreBox.classList.add('hidden');
    els.comboBox.classList.add('hidden');
    els.rivalCharacter.classList.remove('hidden');
    updateHpBars();
  } else if (gameMode === 'pointBattle') {
    els.hpBattleHud.classList.add('hidden');
    els.soloScoreBox.classList.remove('hidden');
    els.rivalScoreBox.classList.remove('hidden');
    els.comboBox.classList.remove('hidden');
    els.rivalCharacter.classList.remove('hidden');
  } else {
    // solo
    els.hpBattleHud.classList.add('hidden');
    els.soloScoreBox.classList.remove('hidden');
    els.rivalScoreBox.classList.add('hidden');
    els.comboBox.classList.remove('hidden');
    els.rivalCharacter.classList.add('hidden');
  }

  els.titleScreen.classList.add('hidden');
  els.resultScreen.classList.add('hidden');
  els.judgeScreen.classList.add('hidden');
  els.field.classList.remove('hidden');
  els.hud.classList.remove('hidden');
  els.themeBar.classList.remove('hidden');
  els.popups.innerHTML = '';
  state = 'playing';
  nextWave();
  if (document.activeElement) document.activeElement.blur();
}

function startSoloGame() { startCommon('solo'); }
function startPointBattleGame() { startCommon('pointBattle'); }
function startHpBattleGame() { startCommon('hpBattle'); }
function startBattleGame() { startCommon('pointBattle'); }

function endGame(reason) {
  state = 'result';
  activeSlotIdx = -1;
  aiTargetSlotIdx = -1;
  slots.forEach(sl => {
    sl.state = 'empty';
    sl.mole = null;
    sl.signEl.classList.remove('active', 'rival-targeting');
    sl.innerEl.classList.remove('up');
    sl.innerEl.classList.add('down');
  });
  els.field.classList.add('hidden');
  els.judgeScreen.classList.add('hidden');

  const acc = stats.totalKeys ? Math.round(stats.correctKeys / stats.totalKeys * 1000) / 10 : 100;
  const elapsed = Math.round((Date.now() - playStartStamp) / 1000);

  let winLoseBanner = '';
  let rows = [];

  if (gameMode === 'hpBattle') {
    if (reason === 'ko_win') {
      winLoseBanner = '<div style="font-size:26px;color:#2e9e4f;margin-bottom:12px;font-weight:bold;">💥 KO WIN! 相手のHPを削りきって勝利！</div>';
    } else if (reason === 'sudden_win') {
      winLoseBanner = '<div style="font-size:26px;color:#2e9e4f;margin-bottom:12px;font-weight:bold;">⚡ サドンデス勝利！延長戦を制した！</div>';
    } else if (reason === 'time_win') {
      winLoseBanner = '<div style="font-size:26px;color:#2e9e4f;margin-bottom:12px;font-weight:bold;">🏆 判定勝利！残りHPで上回った！</div>';
    } else if (reason === 'ko_lose') {
      winLoseBanner = '<div style="font-size:26px;color:#d32f2f;margin-bottom:12px;font-weight:bold;">💀 KO LOSE... HPが0になり敗北</div>';
    } else if (reason === 'sudden_lose') {
      winLoseBanner = '<div style="font-size:26px;color:#d32f2f;margin-bottom:12px;font-weight:bold;">💀 サドンデス敗北... 相手に先取された</div>';
    } else if (reason === 'time_lose') {
      winLoseBanner = '<div style="font-size:26px;color:#d32f2f;margin-bottom:12px;font-weight:bold;">💀 判定敗北... 残りHPで及ばず</div>';
    } else {
      winLoseBanner = '<div style="font-size:26px;color:#ff9800;margin-bottom:12px;font-weight:bold;">🤝 DRAW! 引き分け</div>';
    }

    rows = [
      ['あなたの残りHP', Math.round(playerHp) + ' / ' + MAX_HP],
      ['ライバルの残りHP', Math.round(rivalHp) + ' / ' + MAX_HP],
      ['与えた総ダメージ', stats.damageDealt + ' DMG'],
      ['受けた総ダメージ', stats.damageTaken + ' DMG'],
      ['あなたの撃破数', (stats.molesTargetOk + stats.molesNormalOk) + ' 体（お題 ' + stats.molesTargetOk + '体）'],
      ['ライバルの撃破数', stats.rivalDefeats + ' 体'],
      ['正確率', acc + ' %'],
      ['総打鍵数', stats.totalKeys + ' 回'],
      ['試合時間', elapsed + ' 秒']
    ];
  } else if (gameMode === 'pointBattle') {
    if (stats.score > stats.rivalScore) {
      winLoseBanner = '<div style="font-size:26px;color:#2e9e4f;margin-bottom:12px;font-weight:bold;">🏆 YOU WIN! ライバルに勝利！</div>';
    } else if (stats.score < stats.rivalScore) {
      winLoseBanner = '<div style="font-size:26px;color:#d32f2f;margin-bottom:12px;font-weight:bold;">💀 YOU LOSE... ライバルに敗北</div>';
    } else {
      winLoseBanner = '<div style="font-size:26px;color:#ff9800;margin-bottom:12px;font-weight:bold;">🤝 DRAW! 引き分け</div>';
    }
    const best = Math.max(stats.score, parseInt(load('mogura_best') || '0', 10) || 0);
    store('mogura_best', String(best));
    els.bestOnTitle.textContent = best;
    rows = [
      ['あなたのスコア', stats.score + ' 点（ベスト ' + best + '）'],
      ['ライバルのスコア', stats.rivalScore + ' 点'],
      ['あなたの撃破数', (stats.molesTargetOk + stats.molesNormalOk) + ' 体（お題 ' + stats.molesTargetOk + '体）'],
      ['ライバルの撃破数', stats.rivalDefeats + ' 体'],
      ['先取・奪取した数', stats.stolenFromRival + ' 回'],
      ['掛矢で横取りされた数', stats.stolenFromYou + ' 回'],
      ['正確率', acc + ' %'],
      ['最大コンボ', stats.maxCombo + '（倍率 最大 ×' + Math.min(3.0, 1 + stats.maxCombo * 0.1).toFixed(1) + '）'],
      ['打鍵数', stats.totalKeys + ' 回'],
      ['所要時間', elapsed + ' 秒']
    ];
  } else {
    // solo
    const best = Math.max(stats.score, parseInt(load('mogura_best') || '0', 10) || 0);
    store('mogura_best', String(best));
    els.bestOnTitle.textContent = best;
    rows = [
      ['あなたのスコア', stats.score + ' 点（ベスト ' + best + '）'],
      ['お題撃破数', stats.molesTargetOk + ' 体（★ボーナス獲得）'],
      ['通常撃破数', stats.molesNormalOk + ' 体'],
      ['正確率', acc + ' %'],
      ['最大コンボ', stats.maxCombo + '（倍率 最大 ×' + Math.min(3.0, 1 + stats.maxCombo * 0.1).toFixed(1) + '）'],
      ['打鍵数', stats.totalKeys + ' 回'],
      ['所要時間', elapsed + ' 秒']
    ];
  }

  if (judgeOn) rows.push(['判定タスク', stats.judgeAnswered + ' 問回答（正解 ' + stats.judgeCorrect + '）']);

  els.resultTable.innerHTML = winLoseBanner + '<table>' + rows.map(r =>
    '<tr><td>' + r[0] + '</td><td class="v">' + r[1] + '</td></tr>').join('') + '</table>';
  els.resultScreen.classList.remove('hidden');
}

function toTitle() {
  runId++;
  state = 'title';
  els.field.classList.add('hidden');
  els.judgeScreen.classList.add('hidden');
  els.resultScreen.classList.add('hidden');
  els.hud.classList.add('hidden');
  els.hpBattleHud.classList.add('hidden');
  els.themeBar.classList.add('hidden');
  els.titleScreen.classList.remove('hidden');
}

/* スコアカード（canvas画像） */
function saveScoreCard() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, '#aee3ff'); grad.addColorStop(0.4, '#8ed06a'); grad.addColorStop(1, '#5da33c');
  x.fillStyle = grad; x.fillRect(0, 0, 640, 360);
  x.fillStyle = '#2b2118';
  x.font = 'bold 30px sans-serif';
  x.fillText('見極めモグラタイピング', 36, 58);
  x.font = 'bold 52px sans-serif';

  const acc = stats.totalKeys ? Math.round(stats.correctKeys / stats.totalKeys * 1000) / 10 : 100;
  if (gameMode === 'hpBattle') {
    x.fillText('HPバトル ' + (playerHp > rivalHp ? '🏆 勝利' : '💀 敗北'), 36, 135);
    x.font = '22px sans-serif';
    x.fillText('YOU: ' + Math.round(playerHp) + ' HP vs RIVAL: ' + Math.round(rivalHp) + ' HP', 36, 190);
    x.fillText('与ダメ ' + stats.damageDealt + ' DMG　被ダメ ' + stats.damageTaken + ' DMG', 36, 230);
    x.fillText('正確率 ' + acc + '%　撃破数 ' + (stats.molesTargetOk + stats.molesNormalOk) + '体', 36, 270);
  } else if (gameMode === 'pointBattle') {
    x.fillText(stats.score + ' 点', 36, 140);
    x.font = '22px sans-serif';
    x.fillText('正確率 ' + acc + '%　最大コンボ ' + stats.maxCombo, 36, 196);
    x.fillText('YOU: ' + stats.score + '点 vs RIVAL: ' + stats.rivalScore + '点', 36, 234);
  } else {
    x.fillText(stats.score + ' 点', 36, 140);
    x.font = '22px sans-serif';
    x.fillText('正確率 ' + acc + '%　最大コンボ ' + stats.maxCombo, 36, 196);
    x.fillText('お題撃破 ' + stats.molesTargetOk + '体　通常撃破 ' + stats.molesNormalOk + '体', 36, 234);
  }
  x.font = '16px sans-serif';
  x.fillStyle = 'rgba(43,33,24,.7)';
  x.fillText('モグラ作戦 v0', 36, 330);
  const a = document.createElement('a');
  a.download = 'mogura-score.png';
  a.href = c.toDataURL('image/png');
  a.click();
}

/* ---------------- 頭文字アルファベットの重複防止 ---------------- */
function getFirstChars(mole) {
  if (!mole || !mole.playerTyper || !mole.playerTyper.tokens[0]) return new Set();
  const tok = mole.playerTyper.tokens[0];
  const set = new Set();
  if (tok.cands) {
    for (const c of tok.cands) {
      if (c.length > 0) set.add(c.charAt(0).toLowerCase());
    }
  }
  return set;
}

function getActiveFirstChars() {
  const set = new Set();
  for (const sl of slots) {
    if (sl.state === 'up' && sl.mole) {
      const fcs = getFirstChars(sl.mole);
      fcs.forEach(ch => set.add(ch));
    }
  }
  return set;
}

function pickNonConflictingMole() {
  if (queue.length === 0) return null;
  const activeChars = getActiveFirstChars();

  for (let i = 0; i < queue.length; i++) {
    const m = queue[i];
    if (m.kind === 'target') {
      const fcs = getFirstChars(m);
      const conflict = Array.from(fcs).some(ch => activeChars.has(ch));
      if (!conflict) {
        return queue.splice(i, 1)[0];
      }
    }
  }

  for (let i = 0; i < queue.length; i++) {
    const m = queue[i];
    const fcs = getFirstChars(m);
    const conflict = Array.from(fcs).some(ch => activeChars.has(ch));
    if (!conflict) {
      return queue.splice(i, 1)[0];
    }
  }

  if (activeChars.size === 0) {
    return queue.shift();
  }

  return null;
}

/* ---------------- メインループ ---------------- */
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state !== 'playing') return;

  if (bannerActive) {
    if (now >= bannerUntil) {
      bannerActive = false;
      els.banner.classList.add('hidden');
    }
    updateHUD();
    return;
  }
  if (now < hitstopUntil) { updateHUD(); return; }

  gameTime -= dt;
  if (gameTime <= 0) {
    gameTime = 0;
    updateHUD();
    if (gameMode === 'hpBattle') {
      if (playerHp > rivalHp) {
        endGame('time_win');
      } else if (playerHp < rivalHp) {
        endGame('time_lose');
      } else {
        // 同点の場合は1単語の延長戦（サドンデス）
        if (!inSuddenDeath) {
          inSuddenDeath = true;
          gameTime = 999;
          banner('🔥 サドンデス延長戦！先に1体倒した方の勝ち！', 2400);
          return;
        } else {
          endGame('draw');
        }
      }
    } else {
      endGame();
    }
    return;
  }

  // AI対戦の更新
  if (isBattleMode) {
    updateAI(now);
  }

  // 5つのスロットの更新
  let anyActive = false;
  for (const sl of slots) {
    if (sl.state === 'up' && sl.mole) {
      anyActive = true;
      sl.mole.timeLeft -= dt;
      const ratio = Math.max(0, sl.mole.timeLeft / sl.mole.timeLimit);
      sl.timebarFillEl.style.width = (ratio * 100) + '%';
      sl.timebarFillEl.classList.toggle('low', ratio < 0.3);
      if (sl.mole.timeLeft <= 0) {
        onSlotTimeout(sl);
      }
    } else if (sl.state === 'empty') {
      if (queue.length > 0 && now >= sl.nextSpawnAt) {
        const mole = pickNonConflictingMole();
        if (mole) {
          spawnSlot(sl, mole);
          anyActive = true;
        } else {
          sl.nextSpawnAt = now + 240;
          anyActive = true;
        }
      }
    } else {
      anyActive = true;
    }
  }

  if (!anyActive && queue.length === 0) {
    waveTransition();
  }

  updateHUD();
}

function updateHUD() {
  els.timeLeft.textContent = Math.max(0, gameTime).toFixed(1);
  els.score.textContent = stats ? stats.score : 0;
  if (isBattleMode) {
    els.rivalScore.textContent = stats ? stats.rivalScore : 0;
  }
  els.combo.textContent = stats ? stats.combo : 0;
  els.mult.textContent = '×' + (stats ? mult() : 1).toFixed(1);
}
requestAnimationFrame(loop);

/* ---------------- 入力キーの正規化 ---------------- */
function resolveKey(e) {
  if (e.key && /^[a-zA-Z-]$/.test(e.key)) {
    return e.key.toLowerCase();
  }
  if (e.key && e.key.length === 1) {
    const c = e.key.charCodeAt(0);
    if ((c >= 0xFF21 && c <= 0xFF3A) || (c >= 0xFF41 && c <= 0xFF5A)) {
      return String.fromCharCode(c - 0xFEE0).toLowerCase();
    }
    if (c === 0xFF0D) return '-';
  }
  if (e.code && /^Key[A-Z]$/.test(e.code)) {
    return e.code.slice(3).toLowerCase();
  }
  if (e.code === 'Minus') return '-';
  return null;
}

/* ---------------- あなたのタイピング判定 ---------------- */
function handleTyping(key) {
  // 1. すでに対象モグラを入力中の場合
  if (activeSlotIdx !== -1) {
    const sl = slots[activeSlotIdx];
    if (sl.state === 'up' && sl.mole) {
      stats.totalKeys++;
      const r = feedKey(sl.mole.playerTyper, key);
      if (r === 'miss') {
        onMissKey(sl);
      } else {
        stats.correctKeys++;
        if (r === 'word-done') {
          renderSlotSign(sl);
          onDefeat(sl);
          return;
        }
        onOkKey(sl, r);
      }
      renderSlotSign(sl);
      return;
    } else {
      activeSlotIdx = -1;
    }
  }

  // 2. まだ対象が決まっていない場合：キーが一致する出現中モグラを検索
  const availableSlots = slots.filter(sl => sl.state === 'up' && sl.mole);
  if (availableSlots.length === 0) return;

  const matched = [];
  for (const sl of availableSlots) {
    const tok = sl.mole.playerTyper.tokens[sl.mole.playerTyper.idx];
    if (tok && tok.cands.some(c => c.indexOf(key) === 0)) {
      matched.push(sl);
    }
  }

  if (matched.length === 0) {
    sMiss();
    return;
  }

  // 優先順位：お題モグラ ＞ 弱体化 ＞ 残り時間の少ないモグラ
  matched.sort((a, b) => {
    if (a.mole.kind === 'target' && b.mole.kind !== 'target') return -1;
    if (b.mole.kind === 'target' && a.mole.kind !== 'target') return 1;
    if (a.mole.weak && !b.mole.weak) return -1;
    if (b.mole.weak && !a.mole.weak) return 1;
    return a.mole.timeLeft - b.mole.timeLeft;
  });

  const chosen = matched[0];
  activeSlotIdx = chosen.idx;
  chosen.signEl.classList.add('active');

  stats.totalKeys++;
  const r = feedKey(chosen.mole.playerTyper, key);
  stats.correctKeys++;
  if (r === 'word-done') {
    renderSlotSign(chosen);
    onDefeat(chosen);
  } else {
    onOkKey(chosen, r);
    renderSlotSign(chosen);
  }
}

/* ---------------- 入力イベントリスナー ---------------- */
document.addEventListener('keydown', e => {
  if (state === 'title' && (e.key === 'm' || e.key === 'M')) {
    toggleMute();
    return;
  }
  if (state === 'title') {
    if (e.key === 'Enter') startHpBattleGame();
    return;
  }
  if (state === 'result') {
    if (e.key === 'Enter') {
      if (gameMode === 'hpBattle') startHpBattleGame();
      else if (gameMode === 'pointBattle') startPointBattleGame();
      else startSoloGame();
    }
    return;
  }
  if (state === 'judge') {
    const jk = resolveKey(e);
    if (jk === 'f') answerJudge('pos');
    else if (jk === 'j') answerJudge('neg');
    else if (e.key === 'Escape') skipJudge();
    return;
  }
  if (state !== 'playing' || e.repeat) return;

  // EscまたはSpaceで現在の入力ターゲットを解除可能
  if (e.key === 'Escape' || e.key === ' ' || e.code === 'Space') {
    if (activeSlotIdx !== -1) {
      slots[activeSlotIdx].signEl.classList.remove('active');
      activeSlotIdx = -1;
    }
    return;
  }

  const key = resolveKey(e);
  if (!key) {
    if (e.key === 'Process') popup('半角英数推奨', 'bad', 50);
    return;
  }

  handleTyping(key);
});

function toggleMute() {
  muted = !muted;
  store('mogura_mute', muted ? '1' : '0');
  els.muteBtn.textContent = muted ? '🔇' : '🔊';
}
els.muteBtn.textContent = muted ? '🔇' : '🔊';
els.muteBtn.addEventListener('click', () => { toggleMute(); els.muteBtn.blur(); });
els.startBtn.addEventListener('click', startSoloGame);
els.aiBattleBtn.addEventListener('click', startPointBattleGame);
els.hpBattleBtn.addEventListener('click', startHpBattleGame);
els.retryBtn.addEventListener('click', () => {
  if (gameMode === 'hpBattle') startHpBattleGame();
  else if (gameMode === 'pointBattle') startPointBattleGame();
  else startSoloGame();
});
els.toTitleBtn.addEventListener('click', toTitle);
els.cardBtn.addEventListener('click', saveScoreCard);
els.judgePos.addEventListener('click', () => answerJudge('pos'));
els.judgeNeg.addEventListener('click', () => answerJudge('neg'));
els.judgeSkip.addEventListener('click', skipJudge);
els.judgeToggle.checked = load('mogura_judge') === '1';
els.judgeToggle.addEventListener('change', () => store('mogura_judge', els.judgeToggle.checked ? '1' : '0'));
els.bestOnTitle.textContent = load('mogura_best') || '0';
stats = freshStats();
updateHUD();
