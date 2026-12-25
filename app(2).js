/* Styrkeplan v8.7b - Strength-First, Realistic Hybrid Running + Target Speeds & HR Zones, Precision 1RM PWA Engine */
(function(global){
  'use strict';

  const STORAGE_KEY = 'styrkeplan-v8';
  const LEGACY_KEY = 'styrkeplan-v6';
  const DEFAULT_BODYWEIGHT = 78;
  const MONTHS = ['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
  const DAY_SHORT = ['Man','Tir','Ons','Tor','Fre','Lør','Søn'];
  const PLAN_ANCHOR = { year: 2026, month: 10, day: 16 }; // 16. nov 2026 (Monday)

  const LIFT_ORDER = ['mark', 'kneboy', 'benk', 'smalbenk', 'dips'];
  const LIFT_META = {
    mark:     { name: 'Markløft vanlig',       short: 'Markløft',   defaultWeight: 130,  defaultStep: 2.5,  barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 4, backoffPct: 0.87, pause: '3–4 min' },
    kneboy:   { name: 'Knebøy nakke',          short: 'Knebøy',     defaultWeight: 100,  defaultStep: 2.5,  barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 5, backoffPct: 0.86, pause: '3–4 min' },
    benk:     { name: 'Benkpress vanlig',      short: 'Benkpress',  defaultWeight: 82.5, defaultStep: 1.25, barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 5, backoffPct: 0.87, pause: '3 min' },
    smalbenk: { name: 'Benkpress smalt grep',  short: 'Smal benk',  defaultWeight: 75,   defaultStep: 1.25, barbell: true,  topReps: 4, backoffSets: 3, backoffReps: 5, backoffPct: 0.88, pause: '2,5–3 min' },
    dips:     { name: 'Dips med vekt',         short: 'Dips',       defaultWeight: 10,   defaultStep: 1.25, barbell: false, topReps: 5, workSets: 4,                                      pause: '2,5 min' }
  };

  const KEY_LIFT_META = {
    hangups:     { short: 'Hangups',      name: 'Hangups / Chinups', bwAware: true },
    hantelpress: { short: 'Skulderpress', name: 'Skulderpress',      bwAware: false }
  };

  const CARDIO_TYPES = {
    terskel:     { id: 'terskel',     label: 'Terskelløp (3×5 min · 25 min)',       short: 'Terskelløp (3×5)', speedHint: '12,0+ km/t' },
    intervaller: { id: 'intervaller', label: 'Fart & VO2-maks (4×3 min · 26 min)',  short: '4×3 Fart/VO2',     speedHint: '13,5+ km/t' },
    sone2:       { id: 'sone2',       label: 'Sone 2 Utholdenhet (35 min)',         short: 'Sone 2 (35 min)',  speedHint: '9,5–10,0 km/t' }
  };

  const ACCESSORIES_BY_DAY = {
    1: [
      { id: 'pause_kneboy', name: 'Pause-knebøy (3×4)' },
      { id: 'roing',        name: 'Bryststøttet roing (4×8–10)' },
      { id: 'larcurl',      name: 'Sittende lårcurl (3×10–12)' },
      { id: 'mage_man',     name: 'Mage / Hengende beinhev (3×12–15)' }
    ],
    3: [
      { id: 'biceps',          name: 'Bicepscurl (3×8–10)' },
      { id: 'triceps_oh',      name: 'Overhead triceps (3×10–12)' },
      { id: 'facepulls',       name: 'Facepulls (3×15)' },
      { id: 'strake_nedtrekk', name: 'Strake nedtrekk i kabel (3×10–12)' }
    ],
    5: [
      { id: 'bulgarske', name: 'Bulgarske utfall (3×8–10/bein)' },
      { id: 'mage_fre',  name: 'Mage / Ab-wheel (3×12–15)' }
    ]
  };

  /* ==================== PURE HELPERS ==================== */

  function toNum(v){
    if(v === null || v === undefined || v === '') return NaN;
    return parseFloat(String(v).trim().replace(',', '.'));
  }

  /* Extracts the highest valid rep count from formats like "6", "6,6,5,5", or "8 7 6" */
  function parseBestReps(repsVal){
    if(repsVal === null || repsVal === undefined) return 0;
    const tokens = String(repsVal).trim().split(/[,;/\s]+/);
    let best = 0;
    for(let i = 0; i < tokens.length; i++){
      const n = parseInt(tokens[i], 10);
      if(isFinite(n) && n > best) best = n;
    }
    return best;
  }

  function makeDefaultLifts(){
    const out = {};
    LIFT_ORDER.forEach(function(k){
      const m = LIFT_META[k];
      out[k] = {
        weight: m.defaultWeight,
        step: m.defaultStep,
        approvedDates: [],
        failedDates: [],
        failStreak: 0,
        lastPromotion: null
      };
    });
    return out;
  }

  function makeDefaultState(){
    return {
      version: 8,
      bodyweight: DEFAULT_BODYWEIGHT,
      done: {},
      checks: {},
      dayMode: {},
      lifts: makeDefaultLifts(),
      liftLogs: {},
      keyLogs: {},
      cardioLogs: {},
      accessoryLogs: {},
      theme: 'violet',
      videoOn: true,
      deloadActive: false,
      lastDeloadDate: null
    };
  }

  function pad(n){ return String(n).padStart(2, '0'); }

  function keyOf(d){
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function roundToStep(n, step){
    const s = step || 2.5;
    return Math.round(n / s) * s;
  }

  function roundTo5(n){ return Math.round(n / 5) * 5; }
  function roundTo25(n){ return Math.round(n / 2.5) * 2.5; }

  function displayKg(n){
    const num = toNum(n);
    if(!isFinite(num)) return '–';
    const r = Math.round(num * 1000) / 1000;
    return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
  }

  function formatAddedKg(n){
    const num = toNum(n);
    if(!isFinite(num) || num <= 0) return 'kroppsvekt';
    return '+' + displayKg(num) + ' kg';
  }

  function escHtml(str){
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function startOfWeek(d){
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
    const weekday = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - weekday);
    x.setHours(12, 0, 0, 0);
    return x;
  }

  function isoWeek(d){
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7));
    const y = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
    return Math.ceil((((x - y) / 86400000) + 1) / 7);
  }

  function planWeek(d){
    const anchor = new Date(PLAN_ANCHOR.year, PLAN_ANCHOR.month, PLAN_ANCHOR.day, 12, 0, 0, 0);
    const diffWeeks = Math.round((startOfWeek(d) - startOfWeek(anchor)) / 604800000);
    return Math.max(1, 1 + diffWeeks);
  }

  function dayLabel(d){
    try {
      return d.toLocaleDateString('no-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch(e) {
      return DAY_SHORT[(d.getDay() + 6) % 7] + ' ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    }
  }

  function shortDateNo(dateKey){
    const parts = String(dateKey || '').split('-');
    if(parts.length !== 3) return dateKey;
    return parseInt(parts[2], 10) + '.' + parseInt(parts[1], 10);
  }

  function isTrainingDay(d){
    const day = d.getDay();
    return day === 1 || day === 3 || day === 5;
  }

  function isSickDay(stateObj, dateKey){
    return !!(stateObj && stateObj.dayMode && stateObj.dayMode[dateKey] === 'sick');
  }

  function isHeavyDayMode(stateObj, dateKey){
    return !!(stateObj && stateObj.dayMode && stateObj.dayMode[dateKey] === 'heavy');
  }

  function getRecentSickDates(stateObj, beforeDateKey, windowDays){
    const days = windowDays || 7;
    const parts = String(beforeDateKey || '').split('-');
    if(parts.length !== 3) return [];
    const base = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0, 0);
    const found = [];
    const modes = (stateObj && stateObj.dayMode) || {};
    for(let i = 1; i <= days; i++){
      const prev = new Date(base);
      prev.setDate(base.getDate() - i);
      const pk = keyOf(prev);
      if(modes[pk] === 'sick') found.push(pk);
    }
    return found.sort();
  }

  function formatMMSS(totalSec){
    const s = Math.max(0, Math.ceil(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return pad(m) + ':' + pad(rem);
  }

  function speedToPace(kmh){
    const v = toNum(kmh);
    if(!isFinite(v) || v <= 0) return '';
    const totalSec = Math.round(3600 / v);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + pad(secs) + '/km';
  }

  /* Precision 1RM estimation:
     - 1 rep: exact weight
     - 2–5 reps: Brzycki formula w * 36 / (37 - r)
     - 6–10 reps: Average of Brzycki and Epley
     - >10 reps: Epley formula w * (1 + r / 30) */
  function calcEstimated1RM(kg, reps){
    const w = toNum(kg);
    const r = parseInt(reps, 10);
    if(!isFinite(w) || w <= 0 || !isFinite(r) || r <= 0) return 0;
    if(r === 1) return Math.round(w * 10) / 10;
    const brzycki = r < 37 ? (w * (36 / (37 - r))) : (w * (1 + r / 30));
    const epley = w * (1 + r / 30);
    let est = 0;
    if(r <= 5){
      est = brzycki;
    } else if(r <= 10){
      est = (brzycki + epley) / 2;
    } else {
      est = epley;
    }
    return Math.round(est * 10) / 10;
  }

  /* Bodyweight-aware 1RM for weighted dips and hangups:
     Computes 1RM on total system load (bodyweight + external load) and subtracts bodyweight */
  function calcWeightedBw1RM(extraKg, reps, bodyweight){
    const parsedExt = toNum(extraKg);
    const ext = isFinite(parsedExt) ? Math.max(0, parsedExt) : 0;
    const bw = toNum(bodyweight);
    const r = parseInt(reps, 10);
    if(!isFinite(r) || r <= 0) return 0;
    if(!isFinite(bw) || bw <= 0){
      return ext > 0 ? calcEstimated1RM(ext, r) : 0;
    }
    const totalLoad = bw + ext;
    const total1RM = calcEstimated1RM(totalLoad, r);
    const maxExtra = total1RM - bw;
    return Math.round(maxExtra * 10) / 10;
  }

  function calcPlates(totalKg, barKg){
    const bar = barKg || 20;
    const total = toNum(totalKg);
    if(!isFinite(total) || total <= bar){
      return { valid: true, perSide: 0, plates: [], needsMicro: false, text: 'Kun stang (' + bar + ' kg)' };
    }
    const perSide = Math.round(((total - bar) / 2) * 1000) / 1000;
    const std = [20, 15, 10, 5, 2.5, 1.25];
    let rem = perSide;
    const plates = [];
    for(let i = 0; i < std.length; i++){
      const p = std[i];
      while(rem + 1e-6 >= p){
        plates.push(p);
        rem = Math.round((rem - p) * 1000) / 1000;
      }
    }
    let needsMicro = false;
    if(rem >= 0.45 && rem <= 0.75){
      plates.push(0.625);
      needsMicro = true;
      rem = Math.round((rem - 0.625) * 1000) / 1000;
    } else if(rem >= 0.15){
      plates.push(Math.round(rem * 1000) / 1000);
      needsMicro = true;
    }
    const labelList = plates.map(displayKg).join(' + ');
    const text = labelList + ' / side' + (needsMicro ? ' (mikrovekt)' : '');
    return { valid: true, perSide: perSide, plates: plates, needsMicro: needsMicro, text: text };
  }

  function calcWarmups(topKg, liftKey){
    const top = toNum(topKg);
    if(!isFinite(top) || top < 22.5) return [];
    if(top <= 40) return [{ kg: 20, reps: 8 }];
    let raw = [];
    if(liftKey === 'mark'){
      raw = [
        { kg: Math.max(60, roundTo5(top * 0.46)), reps: 5 },
        { kg: roundTo5(top * 0.69), reps: 3 },
        { kg: roundTo5(top * 0.85), reps: 2 }
      ];
    } else if(liftKey === 'kneboy'){
      raw = [
        { kg: Math.max(40, roundTo5(top * 0.40)), reps: 5 },
        { kg: roundTo5(top * 0.60), reps: 4 },
        { kg: roundTo5(top * 0.80), reps: 2 }
      ];
    } else if(liftKey === 'benk'){
      raw = [
        { kg: Math.max(40, roundTo5(top * 0.48)), reps: 6 },
        { kg: roundTo5(top * 0.72), reps: 4 },
        { kg: roundTo25(top * 0.88), reps: 2 }
      ];
    } else if(liftKey === 'smalbenk'){
      raw = [
        { kg: Math.max(40, roundTo5(top * 0.53)), reps: 6 },
        { kg: roundTo5(top * 0.80), reps: 4 }
      ];
    } else {
      raw = [
        { kg: Math.max(20, roundTo5(top * 0.5)), reps: 5 },
        { kg: roundTo5(top * 0.75), reps: 3 }
      ];
    }
    const seen = {};
    const out = [];
    for(let i = 0; i < raw.length; i++){
      const item = raw[i];
      if(item.kg >= 20 && item.kg <= top - 2.5 && !seen[item.kg]){
        seen[item.kg] = true;
        out.push(item);
      }
    }
    out.sort(function(a, b){ return a.kg - b.kg; });
    return out;
  }

  function getEffectiveWeight(baseWeight, step, isDeload, isHeavyDay){
    const w = toNum(baseWeight);
    const s = toNum(step) || 2.5;
    if(!isFinite(w)) return 0;
    if(isDeload) return Math.max(0, roundToStep(w * 0.90, s));
    if(isHeavyDay) return Math.max(0, roundToStep(w * 0.95, s));
    return roundToStep(w, s);
  }

  function normalizeLiftObj(key, raw){
    const m = LIFT_META[key];
    const obj = (raw && typeof raw === 'object') ? raw : {};
    const wNum = toNum(obj.weight);
    const weight = isFinite(wNum) && wNum >= 0 ? wNum : m.defaultWeight;
    const sNum = toNum(obj.step);
    const step = (sNum === 1.25 || sNum === 2.5) ? sNum : m.defaultStep;
    const approvedDates = Array.isArray(obj.approvedDates)
      ? Array.from(new Set(obj.approvedDates.filter(function(x){ return typeof x === 'string' && x.length >= 8; }))).sort()
      : [];
    const failedDates = Array.isArray(obj.failedDates)
      ? Array.from(new Set(obj.failedDates.filter(function(x){ return typeof x === 'string' && x.length >= 8; }))).sort()
      : [];
    const failStreak = isFinite(Number(obj.failStreak)) ? Math.max(0, Number(obj.failStreak)) : failedDates.length;
    const lastPromotion = (obj.lastPromotion && typeof obj.lastPromotion === 'object' && obj.lastPromotion.date)
      ? {
          date: String(obj.lastPromotion.date),
          prevWeight: toNum(obj.lastPromotion.prevWeight),
          prevApprovedDates: Array.isArray(obj.lastPromotion.prevApprovedDates) ? obj.lastPromotion.prevApprovedDates.slice() : []
        }
      : null;
    return { weight: weight, step: step, approvedDates: approvedDates, failedDates: failedDates, failStreak: failStreak, lastPromotion: lastPromotion };
  }

  function normalizeCardioTypeKey(rawType){
    if(rawType === 'terskelA' || rawType === 'terskelB' || rawType === 'terskel') return 'terskel';
    if(rawType === 'toppfart' || rawType === 'intervaller4x4' || rawType === 'intervaller') return 'intervaller';
    if(rawType === 'sone2') return 'sone2';
    return rawType;
  }

  function migrateLegacyState(rawV8, rawV6){
    const base = makeDefaultState();
    let parsedV8 = null;
    let parsedV6 = null;
    try { if(typeof rawV8 === 'string' && rawV8) parsedV8 = JSON.parse(rawV8); else if(rawV8 && typeof rawV8 === 'object') parsedV8 = rawV8; } catch(e) { parsedV8 = null; }
    try { if(typeof rawV6 === 'string' && rawV6) parsedV6 = JSON.parse(rawV6); else if(rawV6 && typeof rawV6 === 'object') parsedV6 = rawV6; } catch(e) { parsedV6 = null; }

    if(parsedV8 && typeof parsedV8 === 'object'){
      const bw = toNum(parsedV8.bodyweight);
      if(isFinite(bw) && bw >= 30 && bw <= 250) base.bodyweight = bw;
      if(parsedV8.done && typeof parsedV8.done === 'object') base.done = Object.assign({}, parsedV8.done);
      if(parsedV8.checks && typeof parsedV8.checks === 'object') base.checks = Object.assign({}, parsedV8.checks);
      if(parsedV8.dayMode && typeof parsedV8.dayMode === 'object') base.dayMode = Object.assign({}, parsedV8.dayMode);
      if(parsedV8.liftLogs && typeof parsedV8.liftLogs === 'object') base.liftLogs = Object.assign({}, parsedV8.liftLogs);
      if(parsedV8.keyLogs && typeof parsedV8.keyLogs === 'object') base.keyLogs = Object.assign({}, parsedV8.keyLogs);
      if(parsedV8.cardioLogs && typeof parsedV8.cardioLogs === 'object'){
        Object.keys(parsedV8.cardioLogs).forEach(function(k){
          const entry = parsedV8.cardioLogs[k];
          if(!entry || typeof entry !== 'object') return;
          const normType = normalizeCardioTypeKey(entry.type);
          const datePart = entry.date || k.split('|')[0];
          const newKey = datePart + '|' + normType;
          base.cardioLogs[newKey] = Object.assign({}, entry, { type: normType, date: datePart });
        });
      }
      if(parsedV8.accessoryLogs && typeof parsedV8.accessoryLogs === 'object') base.accessoryLogs = Object.assign({}, parsedV8.accessoryLogs);
      if(['violet','azure','arcgold'].indexOf(parsedV8.theme) !== -1) base.theme = parsedV8.theme;
      if(typeof parsedV8.videoOn === 'boolean') base.videoOn = parsedV8.videoOn;
      if(typeof parsedV8.deloadActive === 'boolean') base.deloadActive = parsedV8.deloadActive;
      if(typeof parsedV8.lastDeloadDate === 'string') base.lastDeloadDate = parsedV8.lastDeloadDate;
      const inLifts = (parsedV8.lifts && typeof parsedV8.lifts === 'object') ? parsedV8.lifts : {};
      LIFT_ORDER.forEach(function(k){ base.lifts[k] = normalizeLiftObj(k, inLifts[k]); });
      return base;
    }

    if(parsedV6 && typeof parsedV6 === 'object'){
      if(parsedV6.done && typeof parsedV6.done === 'object') base.done = Object.assign({}, parsedV6.done);
      if(['violet','azure','arcgold'].indexOf(parsedV6.theme) !== -1) base.theme = parsedV6.theme;
      if(typeof parsedV6.videoOn === 'boolean') base.videoOn = parsedV6.videoOn;
      const legacyNameMap = {
        'Markløft': 'mark',
        'Knebøy': 'kneboy',
        'Benkpress': 'benk',
        'Smal benk': 'smalbenk',
        'Dips': 'dips'
      };
      if(parsedV6.logs && typeof parsedV6.logs === 'object'){
        Object.keys(parsedV6.logs).forEach(function(key){
          const parts = key.split('|');
          if(parts.length !== 2) return;
          const dateKey = parts[0];
          const oldName = parts[1];
          const entry = parsedV6.logs[key];
          if(!entry || typeof entry !== 'object') return;
          const mapped = legacyNameMap[oldName];
          if(mapped){
            base.liftLogs[dateKey + '|' + mapped] = {
              kg: String(entry.kg || '').replace(',', '.'),
              reps: String(entry.reps || ''),
              date: dateKey,
              lift: mapped,
              approved: false,
              migrated: true
            };
          } else if(oldName === 'Hangups'){
            base.keyLogs[dateKey + '|hangups'] = {
              kg: String(entry.kg || '').replace(',', '.'),
              reps: String(entry.reps || ''),
              date: dateKey,
              key: 'hangups'
            };
          }
        });
      }
    }
    return base;
  }

  /* Applies or reverts Step Loading credit for a single lift on dateKey ONLY when sessionCompleted is true */
  function applyStepLoadingForLiftOnDate(stateObj, liftKey, dateKey, sessionCompleted){
    if(!stateObj.lifts || !stateObj.lifts[liftKey]) return { status: 'error' };
    const lift = stateObj.lifts[liftKey];
    if(!Array.isArray(lift.approvedDates)) lift.approvedDates = [];
    if(!Array.isArray(lift.failedDates)) lift.failedDates = [];

    const log = stateObj.liftLogs && stateObj.liftLogs[dateKey + '|' + liftKey];
    const isSick = isSickDay(stateObj, dateKey);
    const isDeload = !!(log && log.deload);
    const isHeavy = !!(log && log.heavyDay) || isHeavyDayMode(stateObj, dateKey);
    const wantsApproval = !!(log && log.approved && !isSick && !isDeload && !isHeavy && sessionCompleted);

    if(wantsApproval){
      lift.failedDates = lift.failedDates.filter(function(d){ return d !== dateKey; });

      if(lift.lastPromotion && lift.lastPromotion.date === dateKey){
        lift.failStreak = 0;
        return { status: 'already-promoted', newWeight: lift.weight };
      }

      if(lift.approvedDates.indexOf(dateKey) !== -1){
        lift.failStreak = 0;
        return { status: 'already-approved', newWeight: lift.weight };
      }

      if(lift.lastPromotion && dateKey > lift.lastPromotion.date){
        lift.lastPromotion = null;
      }

      lift.approvedDates.push(dateKey);
      lift.approvedDates.sort();
      lift.failedDates = [];
      lift.failStreak = 0;

      if(lift.approvedDates.length >= 2){
        const prevDates = lift.approvedDates.filter(function(d){ return d !== dateKey; });
        const prevWeight = lift.weight;
        lift.lastPromotion = {
          date: dateKey,
          prevWeight: prevWeight,
          prevApprovedDates: prevDates
        };
        lift.weight = roundToStep(lift.weight + lift.step, lift.step);
        lift.approvedDates = [];
        return { status: 'promoted', newWeight: lift.weight };
      }

      return { status: 'approved-1', newWeight: lift.weight };
    } else {
      if(lift.lastPromotion && lift.lastPromotion.date === dateKey && lift.approvedDates.length === 0){
        lift.weight = lift.lastPromotion.prevWeight;
        lift.approvedDates = lift.lastPromotion.prevApprovedDates.slice();
        lift.lastPromotion = null;
      } else {
        lift.approvedDates = lift.approvedDates.filter(function(d){ return d !== dateKey; });
      }

      // Guard: sick, deload, and heavy (-5%) days NEVER count as failed plateau sessions
      if(log && !isSick && !isDeload && !isHeavy && sessionCompleted && !log.approved){
        if(lift.failedDates.indexOf(dateKey) === -1){
          lift.failedDates.push(dateKey);
          lift.failedDates.sort();
        }
      } else {
        lift.failedDates = lift.failedDates.filter(function(d){ return d !== dateKey; });
      }
      lift.failStreak = lift.failedDates.length;

      return { status: 'saved-no-inc', newWeight: lift.weight, failStreak: lift.failStreak };
    }
  }

  function syncStepLoadingForDate(stateObj, dateKey){
    const completed = !!(stateObj.done && stateObj.done[dateKey] && !isSickDay(stateObj, dateKey));
    const results = {};
    LIFT_ORDER.forEach(function(lk){
      results[lk] = applyStepLoadingForLiftOnDate(stateObj, lk, dateKey, completed);
    });
    return results;
  }

  function applyStepLoadingLog(stateObj, liftKey, dateKey, kgRaw, repsRaw, approved, isDeloadSession){
    if(!stateObj.lifts || !stateObj.lifts[liftKey]){
      return { status: 'error', message: 'Ukjent øvelse.' };
    }
    const lift = stateObj.lifts[liftKey];
    const kgClean = String(kgRaw == null ? '' : kgRaw).trim().replace(',', '.');
    const repsClean = String(repsRaw == null ? '' : repsRaw).trim();
    const logId = dateKey + '|' + liftKey;
    const isSick = isSickDay(stateObj, dateKey);
    const isHeavy = !isSick && !isDeloadSession && isHeavyDayMode(stateObj, dateKey);

    if(isSick){
      return {
        status: 'sick-blocked',
        newWeight: lift.weight,
        message: 'Dagen er markert som Syk / Uvel – Step Loading er pauset så du får hvile trygt.'
      };
    }

    if(isDeloadSession){
      stateObj.liftLogs[logId] = {
        kg: kgClean,
        reps: repsClean,
        date: dateKey,
        lift: liftKey,
        approved: false,
        deload: true,
        heavyDay: false,
        ts: Date.now()
      };
      syncStepLoadingForDate(stateObj, dateKey);
      return {
        status: 'deload-saved',
        newWeight: lift.weight,
        message: LIFT_META[liftKey].short + ': Deload-økt lagret (' + displayKg(kgClean) + ' kg × ' + repsClean + '). Stegteller uendret.'
      };
    }

    if(isHeavy){
      stateObj.liftLogs[logId] = {
        kg: kgClean,
        reps: repsClean,
        date: dateKey,
        lift: liftKey,
        approved: false,
        deload: false,
        heavyDay: true,
        ts: Date.now()
      };
      syncStepLoadingForDate(stateObj, dateKey);
      return {
        status: 'heavy-no-step',
        newWeight: lift.weight,
        message: LIFT_META[liftKey].short + ': Lagret på Tung dag (-5 %). Påvirker ikke stegteller eller platåvarsel.'
      };
    }

    stateObj.liftLogs[logId] = {
      kg: kgClean,
      reps: repsClean,
      date: dateKey,
      lift: liftKey,
      approved: !!approved,
      deload: false,
      heavyDay: false,
      ts: Date.now()
    };

    const isDone = !!(stateObj.done && stateObj.done[dateKey]);
    syncStepLoadingForDate(stateObj, dateKey);

    if(approved){
      if(!isDone){
        return {
          status: 'pending-complete',
          newWeight: lift.weight,
          message: LIFT_META[liftKey].short + ': Lagret som godkjent. Økningen teller først når du trykker «Fullfør økt»!'
        };
      }
      const isPromToday = !!(lift.lastPromotion && lift.lastPromotion.date === dateKey);
      if(isPromToday){
        return {
          status: 'promoted',
          newWeight: lift.weight,
          message: LIFT_META[liftKey].short + ': Økt 2/2 fullført! Neste mål økt til ' + displayKg(lift.weight) + ' kg.'
        };
      }
      return {
        status: 'approved-1',
        newWeight: lift.weight,
        message: LIFT_META[liftKey].short + ': Økt 1/2 godkjent på ' + displayKg(lift.weight) + ' kg. 1 fullført økt igjen før økning!'
      };
    }

    return {
      status: 'saved-no-inc',
      newWeight: lift.weight,
      failStreak: lift.failStreak,
      message: LIFT_META[liftKey].short + ': Lagret uten økning. Beholder ' + displayKg(lift.weight) + ' kg neste gang.'
    };
  }

  function countBuildWeeksSinceDeload(stateObj){
    const doneDates = Object.keys(stateObj.done || {}).filter(function(k){
      return !!stateObj.done[k] && !isSickDay(stateObj, k);
    }).sort();
    const cutoff = stateObj.lastDeloadDate || '';
    const weeks = {};
    doneDates.forEach(function(dk){
      if(cutoff && dk <= cutoff) return;
      const p = dk.split('-');
      if(p.length !== 3) return;
      const d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10), 12);
      const sw = keyOf(startOfWeek(d));
      weeks[sw] = (weeks[sw] || 0) + 1;
    });
    return Object.keys(weeks).filter(function(w){ return weeks[w] >= 2; }).length;
  }

  function getCardioPhases(cardioTypeId){
    const phases = [];
    if(cardioTypeId === 'terskel'){
      // 4 + 5 + 1.5 + 5 + 1.5 + 5 + 3 = 25 min exact
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 240, incline: '1 %', intensity: 'easy', tip: '~8,5–9,5 km/t · 60–70 % makspuls' });
      for(let i = 1; i <= 3; i++){
        phases.push({ name: 'Terskeldrag ' + i + '/3', sec: 300, incline: '1–2 %', intensity: 'hard', tip: '12,0+ km/t · 85–88 % makspuls · 82–86 % av 6-min maksfart (RPE 7,5–8/10)' });
        if(i < 3) phases.push({ name: 'Rolig pause ' + i + '/2', sec: 90, incline: '1 %', intensity: 'easy', tip: 'Rolig gange/lett jogg (<70 % makspuls)' });
      }
      phases.push({ name: 'Nedtrapping (rolig)', sec: 180, incline: '1 %', intensity: 'easy', tip: 'Rolig gange/jogg (<65 % makspuls)' });
    } else if(cardioTypeId === 'intervaller'){
      // 5 + 3 + 2 + 3 + 2 + 3 + 2 + 3 + 3 = 26 min exact
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 300, incline: '1 %', intensity: 'easy', tip: '~9,0–10,0 km/t · 60–70 % makspuls · øk litt siste min' });
      for(let d = 1; d <= 4; d++){
        phases.push({ name: 'Fart & VO2 Drag ' + d + '/4', sec: 180, incline: '1–2 %', intensity: 'hard', tip: '13,5+ km/t · 90–95 % makspuls · 95–102 % av 6-min maksfart (RPE 8,5–9/10)' });
        if(d < 4) phases.push({ name: 'Aktiv pause ' + d + '/3', sec: 120, incline: '1 %', intensity: 'easy', tip: 'Rolig gange/lett jogg (~65–70 % makspuls)' });
      }
      phases.push({ name: 'Nedtrapping (rolig)', sec: 180, incline: '1 %', intensity: 'easy', tip: 'Rolig nedjogg/gange (<65 % makspuls)' });
    } else {
      // 35 min exact
      phases.push({ name: 'Sone 2 Utholdenhet (35 min)', sec: 2100, incline: '1–2 %', intensity: 'easy', tip: '9,5–10,0 km/t (pratetempo) · 65–75 % makspuls · 62–70 % av 6-min maksfart (RPE 4–5/10)' });
    }
    return phases;
  }

  function buildCardioOutlineHtml(cardioTypeId){
    const phases = getCardioPhases(cardioTypeId);
    const rows = phases.map(function(p, idx){
      const color = p.intensity === 'hard' ? 'var(--warn)' : 'var(--good)';
      return (
        '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:5px 0;' + (idx > 0 ? 'border-top:1px solid rgba(255,255,255,.06);' : '') + '">' +
          '<span><b style="color:' + color + ';">' + escHtml(p.name) + '</b><br><small style="color:var(--muted);font-size:.73rem;">' + escHtml(p.tip) + '</small></span>' +
          '<span style="white-space:nowrap;font-weight:700;color:var(--text);">' + formatMMSS(p.sec) + ' · ' + escHtml(p.incline) + '</span>' +
        '</div>'
      );
    }).join('');
    return '<div class="plate-box" style="margin-top:6px;"><b>Øktstruktur på mølla:</b>' + rows + '</div>';
  }

  function formatWarmupText(warmups){
    if(!warmups || !warmups.length) return '';
    return warmups.map(function(w){ return displayKg(w.kg) + '×' + w.reps; }).join(' · ');
  }

  function makeMainLiftBlock(liftKey, stateObj, dateKey, isDeload, isHeavyDay, isSick){
    const m = LIFT_META[liftKey];
    const lift = stateObj.lifts[liftKey];
    const isPromotedToday = !!(lift.lastPromotion && lift.lastPromotion.date === dateKey);
    const displayBase = isPromotedToday ? lift.lastPromotion.prevWeight : lift.weight;
    const effTop = getEffectiveWeight(displayBase, lift.step, isDeload, isHeavyDay);
    const approvedCount = lift.approvedDates ? lift.approvedDates.length : 0;

    let badge = 'Steg ' + approvedCount + '/2';
    let badgeClass = 'accent';
    if(isSick){
      badge = 'SYK · HVIL';
      badgeClass = 'warn';
    } else if(isDeload){
      badge = 'DELOAD -10%';
      badgeClass = 'warn';
    } else if(isPromotedToday){
      badge = '✓ 2/2 → Neste: ' + (liftKey === 'dips' ? formatAddedKg(lift.weight) : displayKg(lift.weight) + ' kg');
      badgeClass = 'good';
    } else if(isHeavyDay){
      badge = 'TUNG DAG -5%';
      badgeClass = 'warn';
    }

    if(liftKey === 'dips'){
      const setsCount = isDeload ? 3 : m.workSets;
      const dipsWorkStr = effTop > 0
        ? (setsCount + '×' + m.topReps + ' med +' + displayKg(effTop) + ' kg')
        : (setsCount + '×' + m.topReps + ' kroppsvekt');
      return {
        id: 'ex_' + liftKey,
        liftKey: liftKey,
        title: m.name,
        badge: badge,
        badgeClass: badgeClass,
        warmup: effTop > 0 ? '1×6 kroppsvekt' : '',
        work: dipsWorkStr,
        platesHtml: '',
        note: isSick
          ? 'Sykdomsdag: hopp over økten og prioriter hvile. Vekt og steg (' + approvedCount + '/2) holdes trygt.'
          : (isDeload
            ? 'Deload: ca. 10 % lettere ekstravekt og 1 færre arbeidssett. Lagret toppvekt (' + formatAddedKg(lift.weight) + ') beholdes.'
            : (isPromotedToday
              ? 'Økt 2/2 fullført i dag! Neste onsdag øker Dips til ' + formatAddedKg(lift.weight) + '.'
              : 'Step Loading: +' + displayKg(lift.step) + ' kg etter 2 fullførte og godkjente økter. Status: ' + approvedCount + '/2.')),
        pause: m.pause
      };
    }

    const warmups = calcWarmups(effTop, liftKey);
    const backoffWeight = roundToStep(effTop * m.backoffPct, lift.step);
    const boSets = isDeload ? Math.max(1, m.backoffSets - 1) : m.backoffSets;
    const topPlates = calcPlates(effTop, 20);
    const boPlates = calcPlates(backoffWeight, 20);

    const microTop = topPlates.needsMicro ? ' <span class="micro-tag">(mikrovekt)</span>' : '';
    const microBo = boPlates.needsMicro ? ' <span class="micro-tag">(mikrovekt)</span>' : '';

    const platesHtml =
      '<b>Skiver (20 kg stang):</b><br>' +
      'Toppsett ' + displayKg(effTop) + ' kg → ' + escHtml(topPlates.text.replace(' (mikrovekt)', '')) + microTop + '<br>' +
      'Back-off ' + displayKg(backoffWeight) + ' kg → ' + escHtml(boPlates.text.replace(' (mikrovekt)', '')) + microBo;

    return {
      id: 'ex_' + liftKey,
      liftKey: liftKey,
      title: m.name,
      badge: badge,
      badgeClass: badgeClass,
      warmup: formatWarmupText(warmups),
      work: '1×' + m.topReps + ' Toppsett (' + displayKg(effTop) + ' kg, RIR 1–2) + ' + boSets + '×' + m.backoffReps + ' Eksplosive back-off (' + displayKg(backoffWeight) + ' kg)',
      platesHtml: platesHtml,
      note: isSick
        ? 'Sykdomsdag: stå over løftet og la kroppen bli frisk. Toppvekt (' + displayKg(lift.weight) + ' kg) og teller (' + approvedCount + '/2) påvirkes ikke.'
        : (isDeload
          ? 'Deloaduke: -10 % belastning og 1 færre back-off-sett. Toppvekt (' + displayKg(lift.weight) + ' kg) og teller (' + approvedCount + '/2) påvirkes ikke.'
          : (isPromotedToday
            ? 'Økt 2/2 fullført og godkjent i dag på ' + displayKg(effTop) + ' kg! Neste uke er nytt mål ' + displayKg(lift.weight) + ' kg.'
            : (isHeavyDay
              ? 'Tung dag (-5 %): Hold teknikken skarp. Tung dag teller ikke mot Step Loading (' + displayKg(lift.weight) + ' kg).'
              : 'Step Loading: +' + displayKg(lift.step) + ' kg etter 2 fullførte godkjente økter (nå ' + approvedCount + '/2).'))),
      pause: m.pause
    };
  }

  function getWorkoutPlan(date, stateObj){
    const day = date.getDay();
    const dk = keyOf(date);
    const isSick = isSickDay(stateObj, dk);
    const isDeload = !isSick && !!stateObj.deloadActive;
    const isHeavyDay = !isSick && !isDeload && isHeavyDayMode(stateObj, dk);
    const tagSuffix = isSick ? ' · SYK / HVIL' : (isDeload ? ' · DELOAD' : (isHeavyDay ? ' · TUNG DAG (-5%)' : ''));

    if(day === 1){
      const squatBase = stateObj.lifts.kneboy.weight;
      const effSquat = getEffectiveWeight(squatBase, 2.5, isDeload, isHeavyDay);
      const pauseSquatKg = roundToStep(effSquat * 0.725, 2.5);
      const pauseSquatSets = isDeload ? 2 : 3;
      const pausePlates = calcPlates(pauseSquatKg, 20);
      const cardioTypeId = 'terskel';

      return {
        type: 'training',
        day: 1,
        cardioTypeId: cardioTypeId,
        title: 'Mandag · Styrke + Terskelløp (~85–90 min)' + tagSuffix,
        mainLifts: ['mark', 'smalbenk'],
        keyNonStep: [],
        blocks: [
          {
            kind: 'section',
            label: 'STYRKE FØRST',
            meta: '~55–60 min',
            items: [
              makeMainLiftBlock('mark', stateObj, dk, isDeload, isHeavyDay, isSick),
              makeMainLiftBlock('smalbenk', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_pause_kneboy',
                title: 'Pause-knebøy (teknikk & fart)',
                badge: '72,5 % av Knebøy',
                warmup: pauseSquatKg >= 50 ? '1×5 lett (40–50 kg)' : '',
                work: pauseSquatSets + '×4 på ' + displayKg(pauseSquatKg) + ' kg · 2 sek full kontrollert stopp i bunn uten sprett, eksplosivt rett opp',
                platesHtml: '<b>Skiver (20 kg stang):</b> ' + displayKg(pauseSquatKg) + ' kg → ' + escHtml(pausePlates.text),
                note: 'Skalerer automatisk med knebøy-toppsettet ditt for 2×/uke knebøyfrekvens uten å brenne ut beina til onsdag.',
                pause: '2 min'
              },
              {
                id: 'ex_roing',
                title: 'Bryststøttet roing',
                work: '4×8–10 (maskin, T-bar m/pute eller manualer på skråbenk)',
                note: 'Dobbel progresjon: øk vekt når 4×10 sitter rent. Avlaster korsryggen 100 % etter markløft.',
                pause: '90 sek'
              },
              {
                id: 'ex_man_superset',
                title: 'Supersett: Sittende lårcurl + Mage',
                work: 'Sittende lårcurl 3×10–12 (2–3 sek kontrollert senk) + Mage (hengende beinhev, knehev eller kabelcrunch) 3×12–15',
                note: 'Sittende lårcurl trener bakside lår i full strekk, mens hengende beinhev gir sterk kompresjon og kjerne.',
                pause: '60–75 sek'
              }
            ]
          },
          {
            kind: 'transition',
            title: 'OVERGANG (3–5 min · Vann & skobytte)',
            text: 'Drikk vann og ta gjerne en banan eller litt sportsdrikk hvis du trenger rask energi før mølla.'
          },
          {
            kind: 'cardio',
            label: 'KARDIO · TERSKELLØP',
            meta: '25 min',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_man_cardio',
              title: CARDIO_TYPES[cardioTypeId].label,
              badge: '12,0+ km/t · 85–88 %',
              work: '4 min rolig jogg (1 %) · 3 × 5 min terskeldrag på 12,0+ km/t (1–2 %) m/ 90 sek rolig pause · 3 min nedtrapping.',
              platesHtml: buildCardioOutlineHtml(cardioTypeId),
              note: 'MÅL: 12,0+ km/t (85–88 % makspuls / 82–86 % av 6-min maksfart). 12,0 km/t er gulvet – øk gjerne farten hvis det kjennes lett, men hold farten lik på alle 3 dragene.'
            }
          }
        ]
      };
    }

    if(day === 3){
      const cardioTypeId = 'intervaller';

      return {
        type: 'training',
        day: 3,
        cardioTypeId: cardioTypeId,
        title: 'Onsdag · Overkropp + Fart & VO2-maks (~75–80 min)' + tagSuffix,
        mainLifts: ['dips'],
        keyNonStep: [
          { id: 'hangups', name: 'Hangups / Chinups (4×4–6)', placeholderKg: '+kg (0 = kroppsvekt)' },
          { id: 'hantelpress', name: 'Skulderpress (3×6–8)', placeholderKg: '22' }
        ],
        blocks: [
          {
            kind: 'section',
            label: 'STYRKE FØRST · OVERKROPP',
            meta: '~45–50 min',
            items: [
              {
                id: 'ex_hangups',
                title: 'Hangups / Chinups',
                badge: 'Dobbel progresjon',
                warmup: 'Lett heng + 1×3 kontrollerte reps (eller lett nedtrekk)',
                work: '4×4–6 (med ekstra vekt eller kroppsvekt, hold 1 rep i reserve)',
                note: 'Øk vekt (eller totalt antall reps på kroppsvekt) når alle 4 sett sitter rent med full rekkevidde. Logges med 1RM inkl. kroppsvekt.',
                pause: '2,5–3 min'
              },
              makeMainLiftBlock('dips', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_hantelpress',
                title: 'Skulderpress (manualer eller stang)',
                warmup: '1×8 lett',
                work: '3×6–8 (sittende manualer, start 22 kg per manual, eller stående stang)',
                note: 'Dobbel progresjon: hold samme vekt til 3×8 er solide før du går opp. Bygger sterk press over hodet.',
                pause: '2 min'
              },
              {
                id: 'ex_ons_superset_a',
                title: 'Supersett A – Armer',
                work: 'Bicepscurl (stang/manual, kontrollert helt ned) 3×8–10 + Overhead triceps-ekstensjon (kabel/manual) 3×10–12',
                note: 'Kontrollert full utstrekk i bicepscurl styrker albue og sener, og overhead triceps treffer triceps’ lange hode.',
                pause: '75 sek'
              },
              {
                id: 'ex_ons_superset_b',
                title: 'Supersett B – Skulderhelse & Lats',
                work: 'Facepulls 3×15 + Strake nedtrekk i kabel (Straight-Arm Pulldown) 3×10–12',
                note: 'Kjøres i samme kabelstativ. Styrker bakside skulder og strak-arm-trekkstyrke i lats.',
                pause: '60 sek'
              }
            ]
          },
          {
            kind: 'transition',
            title: 'OVERGANG (3–5 min · Vann & skobytte)',
            text: 'Beina er helt friske etter overkroppsøkten – drikk vann og gjør deg klar for ukas raskeste løpeøkt.'
          },
          {
            kind: 'cardio',
            label: 'KARDIO · FART & VO2-MAKS',
            meta: '26 min',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_ons_cardio',
              title: CARDIO_TYPES[cardioTypeId].label,
              badge: '13,5+ km/t · 90–95 %',
              work: '5 min rolig jogg (1 %) · 4 × 3 min raske drag på 13,5+ km/t (1–2 % incline) m/ 2 min aktiv pause · 3 min nedtrapping.',
              platesHtml: buildCardioOutlineHtml(cardioTypeId),
              note: 'MÅL: 13,5+ km/t (90–95 % makspuls / 95–102 % av 6-min maksfart). 13,5 km/t er gulvet – skru opp farten hvis dragene går lett. Pulsen bruker 60–90 sek på å klatre, så styr etter jevn fart.'
            }
          }
        ]
      };
    }

    if(day === 5){
      const cardioTypeId = 'sone2';
      return {
        type: 'training',
        day: 5,
        cardioTypeId: cardioTypeId,
        title: 'Fredag · Styrke + Sone 2 (~88–92 min)' + tagSuffix,
        mainLifts: ['kneboy', 'benk'],
        keyNonStep: [],
        blocks: [
          {
            kind: 'section',
            label: 'STYRKE FØRST',
            meta: '~50–55 min',
            items: [
              makeMainLiftBlock('kneboy', stateObj, dk, isDeload, isHeavyDay, isSick),
              makeMainLiftBlock('benk', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_bulgarske',
                title: 'Bulgarske utfall',
                work: (isDeload ? '2' : '3') + '×8–10 per bein',
                note: 'Ettbeins styrke, stabilitet og sterkere fraspark i løpesteget.',
                pause: '90 sek'
              },
              {
                id: 'ex_fre_mage',
                title: 'Mage / Kjerne',
                work: 'Ab-wheel rollout (eller planke / kabelcrunch) 3×12–15',
                note: 'Kjøres alltid ETTER knebøy. Ab-wheel bygger full kroppsspenning med armene over hodet.',
                pause: '60 sek'
              }
            ]
          },
          {
            kind: 'transition',
            title: 'OVERGANG (3–5 min · Vann & skobytte)',
            text: 'Drikk vann og ta gjerne en banan eller litt sportsdrikk før langkjøringen.'
          },
          {
            kind: 'cardio',
            label: 'KARDIO · SONE 2 UTHOLDENHET',
            meta: '35 min',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_fre_cardio',
              title: CARDIO_TYPES.sone2.label,
              badge: '9,5–10,0 km/t · Sone 2',
              work: '35 min sammenhengende rolig jogg på 9,5–10,0 km/t (1–2 % incline, start rolig de første 5 min).',
              platesHtml: buildCardioOutlineHtml(cardioTypeId),
              note: 'MÅL: 9,5–10,0 km/t (65–75 % makspuls / 62–70 % av 6-min maksfart). Denne SKAL kjennes lett ut – ikke skru opp farten selv om du har mer å gå på. Etter tung knebøy kan pulsen ligge 5–8 slag høyere, så følg pratetempo!'
            }
          }
        ]
      };
    }

    return {
      type: 'rest',
      day: day,
      title: 'Hviledag',
      mainLifts: [],
      keyNonStep: [],
      blocks: []
    };
  }

  /* Previous session lookups */
  function getPreviousLiftLog(stateObj, liftKey, beforeDateKey){
    const entries = Object.values(stateObj.liftLogs || {})
      .filter(function(e){ return e && e.lift === liftKey && e.date < beforeDateKey && (e.kg !== '' || e.reps !== ''); })
      .sort(function(a, b){ return a.date.localeCompare(b.date); });
    return entries.length ? entries[entries.length - 1] : null;
  }

  function getPreviousKeyLog(stateObj, keyId, beforeDateKey){
    const entries = Object.values(stateObj.keyLogs || {})
      .filter(function(e){ return e && e.key === keyId && e.date < beforeDateKey && (e.kg !== '' || e.reps !== ''); })
      .sort(function(a, b){ return a.date.localeCompare(b.date); });
    return entries.length ? entries[entries.length - 1] : null;
  }

  function getPreviousCardioLog(stateObj, cardioTypeId, beforeDateKey){
    const entries = Object.values(stateObj.cardioLogs || {})
      .filter(function(e){ return e && e.type === cardioTypeId && e.date < beforeDateKey && toNum(e.speed) > 0; })
      .sort(function(a, b){ return a.date.localeCompare(b.date); });
    return entries.length ? entries[entries.length - 1] : null;
  }

  function getPreviousAccessoryLog(stateObj, accId, beforeDateKey){
    const entries = Object.values(stateObj.accessoryLogs || {})
      .filter(function(e){ return e && e.accId === accId && e.date < beforeDateKey && (e.kg !== '' || e.reps !== ''); })
      .sort(function(a, b){ return a.date.localeCompare(b.date); });
    return entries.length ? entries[entries.length - 1] : null;
  }

  /* Pure Offline SVG Line Chart */
  function buildSvgChart(points, unit, titleText){
    if(!points || !points.length){
      return '<div class="chart-empty">Ingen loggede datapunkter for ' + escHtml(titleText) + ' ennå.<br>Logg din første økt for å se progresjonsgrafen!</div>';
    }
    const W = 340, H = 168;
    const padL = 42, padR = 16, padT = 20, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = points.map(function(p){ return p.value; });
    let minV = Math.min.apply(null, vals);
    let maxV = Math.max.apply(null, vals);
    if(maxV === minV){
      minV = Math.max(0, minV - 5);
      maxV = maxV + 5;
    } else {
      const margin = (maxV - minV) * 0.15;
      minV = Math.max(0, minV - margin);
      maxV = maxV + margin;
    }

    function xPos(idx){
      if(points.length === 1) return padL + plotW / 2;
      return padL + (idx / (points.length - 1)) * plotW;
    }
    function yPos(val){
      return padT + plotH - ((val - minV) / (maxV - minV)) * plotH;
    }

    const coords = points.map(function(p, idx){
      return { x: Math.round(xPos(idx) * 10) / 10, y: Math.round(yPos(p.value) * 10) / 10, date: p.date, value: p.value };
    });

    const polyPoints = coords.map(function(c){ return c.x + ',' + c.y; }).join(' ');
    const areaPoints = coords[0].x + ',' + (padT + plotH) + ' ' + polyPoints + ' ' + coords[coords.length - 1].x + ',' + (padT + plotH);

    let gridSvg = '';
    for(let g = 0; g <= 2; g++){
      const gv = minV + ((maxV - minV) * g) / 2;
      const gy = Math.round(yPos(gv) * 10) / 10;
      gridSvg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="rgba(255,255,255,0.09)" stroke-dasharray="3,3" />';
      gridSvg += '<text x="' + (padL - 6) + '" y="' + (gy + 3) + '" text-anchor="end" fill="#9cabbe" font-size="9.5">' + displayKg(Math.round(gv * 10) / 10) + '</text>';
    }

    const labelIdx = Array.from(new Set([0, Math.floor((coords.length - 1) / 2), coords.length - 1]));
    let xLabelsSvg = '';
    labelIdx.forEach(function(i){
      const c = coords[i];
      xLabelsSvg += '<text x="' + c.x + '" y="' + (H - 8) + '" text-anchor="middle" fill="#9cabbe" font-size="9.5">' + escHtml(shortDateNo(c.date)) + '</text>';
    });

    let dotsSvg = '';
    coords.forEach(function(c, i){
      const isLast = (i === coords.length - 1);
      dotsSvg += '<circle cx="' + c.x + '" cy="' + c.y + '" r="' + (isLast ? 4.5 : 3.2) + '" fill="' + (isLast ? 'var(--good)' : 'var(--accent)') + '" stroke="#080c13" stroke-width="1.5" />';
    });

    const latest = coords[coords.length - 1];
    const best = Math.max.apply(null, vals);

    return (
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:.78rem;color:var(--muted);">' +
        '<span>Siste: <b style="color:var(--good);">' + displayKg(latest.value) + ' ' + escHtml(unit) + '</b></span>' +
        '<span>Beste: <b style="color:var(--accent);">' + displayKg(best) + ' ' + escHtml(unit) + '</b> (' + points.length + ' økt' + (points.length === 1 ? '' : 'er') + ')</span>' +
      '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Utviklingsgraf for ' + escHtml(titleText) + '">' +
        '<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"/>' +
          '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01"/>' +
        '</linearGradient></defs>' +
        gridSvg +
        (coords.length > 1 ? '<polygon points="' + areaPoints + '" fill="url(#areaGrad)" />' : '') +
        (coords.length > 1 ? '<polyline points="' + polyPoints + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />' : '') +
        dotsSvg +
        xLabelsSvg +
      '</svg>'
    );
  }

  /* ==================== RUNTIME / BROWSER APP ==================== */

  const coreExports = {
    STORAGE_KEY: STORAGE_KEY,
    LEGACY_KEY: LEGACY_KEY,
    LIFT_ORDER: LIFT_ORDER,
    LIFT_META: LIFT_META,
    KEY_LIFT_META: KEY_LIFT_META,
    CARDIO_TYPES: CARDIO_TYPES,
    toNum: toNum,
    parseBestReps: parseBestReps,
    roundToStep: roundToStep,
    displayKg: displayKg,
    formatAddedKg: formatAddedKg,
    speedToPace: speedToPace,
    calcEstimated1RM: calcEstimated1RM,
    calcWeightedBw1RM: calcWeightedBw1RM,
    calcPlates: calcPlates,
    calcWarmups: calcWarmups,
    getEffectiveWeight: getEffectiveWeight,
    migrateLegacyState: migrateLegacyState,
    applyStepLoadingLog: applyStepLoadingLog,
    syncStepLoadingForDate: syncStepLoadingForDate,
    isSickDay: isSickDay,
    getRecentSickDates: getRecentSickDates,
    getCardioPhases: getCardioPhases,
    getWorkoutPlan: getWorkoutPlan,
    buildSvgChart: buildSvgChart,
    countBuildWeeksSinceDeload: countBuildWeeksSinceDeload,
    keyOf: keyOf,
    planWeek: planWeek
  };

  if(typeof module !== 'undefined' && module.exports){
    module.exports = coreExports;
  }

  if(typeof document === 'undefined' || typeof window === 'undefined'){
    return;
  }

  const $ = function(id){ return document.getElementById(id); };

  function loadStateFromStorage(){
    let rawV8 = null, rawV6 = null;
    try { rawV8 = localStorage.getItem(STORAGE_KEY); } catch(e) {}
    try { rawV6 = localStorage.getItem(LEGACY_KEY); } catch(e) {}
    const st = migrateLegacyState(rawV8, rawV6);
    if(!rawV8){
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch(e) {}
    }
    return st;
  }

  const state = loadStateFromStorage();
  let view = new Date();
  let selected = new Date();
  let statsMode = 'strength';
  let statsSelection = 'mark';
  let accOpen = false;
  let toastTimeout = null;

  function save(){
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}
  }

  function showToast(msg){
    const el = $('toastMsg');
    if(!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if(toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function(){ el.classList.remove('show'); }, 3600);
  }

  function handleToggleDone(dk){
    if(isSickDay(state, dk)) return;
    if(state.done[dk]){
      delete state.done[dk];
      syncStepLoadingForDate(state, dk);
      save();
      render();
      showToast('Fullført-status fjernet – dagens Step Loading er tilbakestilt.');
    } else {
      state.done[dk] = true;
      syncStepLoadingForDate(state, dk);
      save();
      render();
      showToast('Økt satt som fullført – godkjente løft teller nå mot progresjon!');
    }
  }

  /* ==================== RENDERERS ==================== */

  function getMonthStats(year, month){
    const days = new Date(year, month + 1, 0).getDate();
    let training = 0, done = 0;
    for(let d = 1; d <= days; d++){
      const date = new Date(year, month, d, 12);
      const dk = keyOf(date);
      if(isTrainingDay(date) && !isSickDay(state, dk)){
        training++;
        if(state.done[dk]) done++;
      }
    }
    return { training: training, done: done };
  }

  function renderGlobalBanners(){
    const wrap = $('globalBanners');
    if(!wrap) return;
    let html = '';
    const selKey = keyOf(selected);
    const recentSick = getRecentSickDates(state, selKey, 7);

    if(recentSick.length > 0 && !isSickDay(state, selKey) && isTrainingDay(selected) && !isHeavyDayMode(state, selKey) && !state.deloadActive){
      const sickListStr = recentSick.map(shortDateNo).join(', ');
      html +=
        '<div class="status-banner warn">' +
          '<span><b>Etter sykdom (' + escHtml(sickListStr) + '):</b> Vurder roligere retur på -5 % så du ikke får tilbakefall.</span>' +
          '<button class="mini-btn" id="bannerReturnHeavy" type="button">Bruk -5 % i dag</button>' +
        '</div>';
    }

    if(state.deloadActive){
      html += '<div class="status-banner warn"><span><b>Deload-uke aktiv:</b> Alle arbeidssett vises ~10 % lettere med 1 færre back-off-sett. Lagrede toppvekter og 2-økters-tellere er låst og trygge.</span><button class="mini-btn" id="bannerEndDeload" type="button">Avslutt</button></div>';
    } else {
      const buildWeeks = countBuildWeeksSinceDeload(state);
      if(buildWeeks >= 6){
        html += '<div class="status-banner good"><span><b>Anbefaling:</b> Du har fullført ' + buildWeeks + ' bygguker siden siste deload. Vurder en rolig deload-uke i ⚙️ Innstillinger!</span></div>';
      }
    }
    wrap.innerHTML = html;

    const endBtn = $('bannerEndDeload');
    if(endBtn){
      endBtn.addEventListener('click', function(){
        state.deloadActive = false;
        state.lastDeloadDate = keyOf(new Date());
        save();
        render();
        showToast('Deload avsluttet – ny 6-ukers byggeblokk startet!');
      });
    }

    const retBtn = $('bannerReturnHeavy');
    if(retBtn){
      retBtn.addEventListener('click', function(){
        state.dayMode[selKey] = 'heavy';
        syncStepLoadingForDate(state, selKey);
        save();
        render();
        showToast('Satte valgt dag til Tung/Rolig dag (-5 %) for trygg retur etter sykdom.');
      });
    }
  }

  function renderMiniWeek(){
    const start = startOfWeek(selected);
    const wk = planWeek(selected);
    $('miniWeekTitle').textContent = 'Uke ' + isoWeek(selected) + ' · planuke ' + wk + (state.deloadActive ? ' (Deload)' : '');
    let doneCount = 0;
    const wrap = $('miniWeek');
    wrap.innerHTML = '';
    for(let i = 0; i < 7; i++){
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dk = keyOf(d);
      const sick = isSickDay(state, dk);
      const isTrain = isTrainingDay(d);
      const div = document.createElement('button');
      div.type = 'button';
      div.className = 'mini-day ' + (isTrain ? 'train' : 'rest') + (dk === keyOf(selected) ? ' selected' : '') + (state.done[dk] && !sick ? ' done' : '');
      const statusText = sick ? 'Syk' : (isTrain ? (state.done[dk] ? 'Fullført' : 'Økt') : 'Fri');
      div.innerHTML = '<b>' + DAY_SHORT[i] + '</b><span>' + d.getDate() + '/' + (d.getMonth() + 1) + '</span><span>' + statusText + '</span>';
      if(isTrain && !sick && state.done[dk]) doneCount++;
      div.addEventListener('click', function(){
        selected = d;
        view = new Date(d.getFullYear(), d.getMonth(), 1, 12);
        render();
      });
      wrap.appendChild(div);
    }
    $('weekProgress').textContent = doneCount + '/3 fullført';
  }

  function renderCalendar(){
    const year = view.getFullYear();
    const month = view.getMonth();
    const first = new Date(year, month, 1, 12);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const cal = $('cal');
    $('monthTitle').textContent = MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1) + ' ' + year;
    cal.innerHTML = '';
    for(let i = 0; i < offset; i++){
      const blank = document.createElement('div');
      blank.className = 'blank';
      cal.appendChild(blank);
    }
    const todayKey = keyOf(new Date());
    const selKey = keyOf(selected);
    for(let d = 1; d <= daysInMonth; d++){
      const date = new Date(year, month, d, 12);
      const dk = keyOf(date);
      const sick = isSickDay(state, dk);
      const isTrain = isTrainingDay(date);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-cell ' + (isTrain ? 'train' : 'rest');
      if(state.done[dk] && !sick) btn.classList.add('done');
      if(dk === todayKey) btn.classList.add('today');
      if(dk === selKey) btn.classList.add('selected');
      const short = DAY_SHORT[(date.getDay() + 6) % 7];
      const marker = sick ? 'SYK' : (isTrain ? (state.done[dk] ? 'FULLFØRT' : 'ØKT') : 'FRI');
      btn.innerHTML = '<span class="mini">' + short + '</span><span class="num">' + d + '</span><span class="marker">' + marker + '</span>';
      btn.addEventListener('click', function(){
        selected = date;
        render();
      });
      cal.appendChild(btn);
    }
    const stats = getMonthStats(year, month);
    $('monthPercent').textContent = stats.training ? Math.round((stats.done / stats.training) * 100) + '%' : '0%';
  }

  function renderExerciseItemHtml(item, checkedMap){
    const isChecked = !!(checkedMap && checkedMap[item.id]);
    const badgeCls = item.badgeClass || 'accent';
    const badgeHtml = item.badge ? '<span class="pill ' + escHtml(badgeCls) + '">' + escHtml(item.badge) + '</span>' : '';
    const pauseHtml = item.pause
      ? '<div class="ex-pause-row"><span class="pill">Anbefalt pause: ' + escHtml(item.pause) + '</span></div>'
      : '';
    return (
      '<div class="exercise-item' + (isChecked ? ' checked' : '') + '">' +
        '<div class="ex-head">' +
          '<button type="button" class="ex-check' + (isChecked ? ' is-checked' : '') + '" data-check="' + escHtml(item.id) + '" aria-label="Marker ' + escHtml(item.title) + ' som ferdig">' + (isChecked ? '✓' : '') + '</button>' +
          '<div class="ex-main">' +
            '<div class="ex-title-row"><span class="ex-title">' + escHtml(item.title) + '</span>' + badgeHtml + '</div>' +
            '<div class="ex-body">' +
              (item.warmup ? '<div class="set-line warmup"><b>Oppvarming:</b> ' + escHtml(item.warmup) + '</div>' : '') +
              (item.work ? '<div class="set-line"><strong>Arbeid:</strong> ' + escHtml(item.work) + '</div>' : '') +
              (item.platesHtml ? '<div class="plate-box">' + item.platesHtml + '</div>' : '') +
              (item.note ? '<div class="ex-note">' + escHtml(item.note) + '</div>' : '') +
              pauseHtml +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderWorkout(){
    const date = selected;
    const dk = keyOf(date);
    const isSick = isSickDay(state, dk);
    if(isSick && state.done[dk]){
      delete state.done[dk];
      syncStepLoadingForDate(state, dk);
      save();
    }

    const plan = getWorkoutPlan(date, state);
    const isToday = dk === keyOf(new Date());
    const done = !!state.done[dk] && !isSick;

    $('selectedDayName').textContent = isToday ? 'DAGENS VALGTE DAG' : 'VALGT DAG';
    $('selectedDateTitle').textContent = dayLabel(date);
    $('selectedDateSub').textContent = isSick
      ? 'Markert som syk / uvel – full hvile for å unngå forverring.'
      : (plan.type === 'training'
        ? (done ? 'Økten er markert som fullført.' : 'Planlagt treningsdag (~75–90 min).')
        : 'Hviledag · fokus på søvn, mat og restitusjon.');
    $('planWeekTag').textContent = 'Planuke ' + planWeek(date) + ' · Årsuke ' + isoWeek(date);
    $('dayTypeTag').textContent = isSick
      ? 'Syk / Uvel'
      : (plan.type === 'training'
        ? (done ? 'Treningsdag · fullført' : 'Treningsdag')
        : 'Hviledag');
    $('workoutTitle').textContent = plan.title;
    $('workoutMeta').textContent = dayLabel(date);

    const toggle = $('toggleDone');
    const controls = $('workoutControls');

    if(plan.type === 'training'){
      toggle.classList.remove('hidden');
      controls.classList.remove('hidden');
      toggle.disabled = isSick;
      toggle.textContent = isSick ? 'Sykdomsdag' : (done ? 'Angre fullført' : 'Fullfør økt');
      toggle.onclick = function(){ handleToggleDone(dk); };

      const isHeavy = !isSick && !state.deloadActive && isHeavyDayMode(state, dk);
      $('modeNormalBtn').className = 'seg-btn' + (!isHeavy && !isSick ? ' active' : '');
      $('modeHeavyBtn').className = 'seg-btn' + (isHeavy ? ' active warn-active' : '');
      $('modeHeavyBtn').disabled = !!state.deloadActive || isSick;
      $('modeSickBtn').className = 'seg-btn' + (isSick ? ' active warn-active' : '');

      const checkedMap = state.checks[dk] || {};
      const allIds = [];
      plan.blocks.forEach(function(b){
        if(b.kind === 'section'){
          b.items.forEach(function(it){ allIds.push(it.id); });
        } else if(b.kind === 'cardio'){
          allIds.push(b.item.id);
        }
      });
      const checkedCount = allIds.filter(function(id){ return !!checkedMap[id]; }).length;
      $('exerciseProgressPill').textContent = checkedCount + '/' + allIds.length + ' ferdig';

      let html = '';
      if(isSick){
        html +=
          '<div class="status-banner warn">' +
            '<span><b>Sykdomsvern aktiv:</b> Når du er syk bør du stå over treningen så du ikke blir verre. Økten teller ikke som gjennomført og påvirker ikke progresjonen din.</span>' +
            '<button type="button" class="mini-btn" id="clearSickInlineBtn">Fjern sykdom</button>' +
          '</div>';
      }

      plan.blocks.forEach(function(b){
        if(b.kind === 'section'){
          html += '<div class="block-divider"><span>' + escHtml(b.label) + '</span><span>' + escHtml(b.meta) + '</span></div>';
          b.items.forEach(function(it){
            html += renderExerciseItemHtml(it, checkedMap);
          });
        } else if(b.kind === 'transition'){
          html += '<div class="transition-card"><b>⚡ ' + escHtml(b.title) + '</b><p>' + escHtml(b.text) + '</p></div>';
        } else if(b.kind === 'cardio'){
          html += '<div class="block-divider"><span>' + escHtml(b.label) + '</span><span>' + escHtml(b.meta) + '</span></div>';
          html += renderExerciseItemHtml(b.item, checkedMap);
        }
      });

      $('workoutList').innerHTML = html;

      if($('clearSickInlineBtn')){
        $('clearSickInlineBtn').addEventListener('click', function(){
          delete state.dayMode[dk];
          syncStepLoadingForDate(state, dk);
          save();
          render();
          showToast('Sykdomsmarkering fjernet.');
        });
      }

      $('workoutList').querySelectorAll('[data-check]').forEach(function(btn){
        btn.addEventListener('click', function(){
          const id = btn.dataset.check;
          if(!state.checks[dk]) state.checks[dk] = {};
          state.checks[dk][id] = !state.checks[dk][id];
          save();
          renderWorkout();
        });
      });
    } else {
      toggle.classList.add('hidden');
      controls.classList.add('hidden');
      $('workoutList').innerHTML = '<p style="margin-top:12px;">Fri dag. Bruk den til mat, søvn, mobilitet og restitusjon slik at du stiller 100 % skarp på neste økt.</p>';
    }

    renderLogger(date, plan);
  }

  function renderLogger(date, plan){
    const dk = keyOf(date);
    const sBox = $('strengthLogger');
    const cBox = $('cardioLogger');
    const accWrap = $('accessoryWrap');
    const accBox = $('accessoryLogger');
    const completeWrap = $('loggerCompleteWrap');
    const completeBtn = $('toggleDoneBottom');
    const hist = $('history');

    if(plan.type !== 'training'){
      sBox.innerHTML = '<p style="margin-top:8px;">Ingen økt å logge på hviledag.</p>';
      cBox.innerHTML = '';
      accWrap.classList.add('hidden');
      if(completeWrap) completeWrap.classList.add('hidden');
      hist.innerHTML = '';
      return;
    }

    const isSick = isSickDay(state, dk);
    if(isSick){
      sBox.innerHTML = '<p style="margin-top:8px;">Logging og progresjon er satt på pause på sykedagen slik at du kan fokusere på å bli frisk.</p>';
      cBox.innerHTML = '';
      accWrap.classList.add('hidden');
      if(completeWrap) completeWrap.classList.add('hidden');
      hist.innerHTML = '<div class="history">Status for ' + escHtml(dayLabel(date)) + ': Markert som Syk / Uvel (ikke talt som økt).</div>';
      return;
    }

    const isDeload = !!state.deloadActive;
    const isHeavy = !isDeload && isHeavyDayMode(state, dk);
    const isDone = !!state.done[dk];

    if(completeWrap && completeBtn){
      completeWrap.classList.remove('hidden');
      completeBtn.textContent = isDone ? '✓ Økt fullført (trykk for å angre)' : '✓ Fullfør dagens økt';
      completeBtn.className = isDone ? 'ghost' : 'primary';
      completeBtn.onclick = function(){ handleToggleDone(dk); };
    }

    let sHtml = '';
    plan.mainLifts.forEach(function(liftKey){
      const m = LIFT_META[liftKey];
      const lift = state.lifts[liftKey];
      const logId = dk + '|' + liftKey;
      const curLog = state.liftLogs[logId] || {};
      const prevLog = getPreviousLiftLog(state, liftKey, dk);
      const isPromotedToday = !!(lift.lastPromotion && lift.lastPromotion.date === dk);
      const displayBase = isPromotedToday ? lift.lastPromotion.prevWeight : lift.weight;
      const effW = getEffectiveWeight(displayBase, lift.step, isDeload, isHeavy);
      const count = lift.approvedDates ? lift.approvedDates.length : 0;
      const isApprovedLogged = !!curLog.approved;
      const isCountedToday = isPromotedToday || (lift.approvedDates && lift.approvedDates.indexOf(dk) !== -1);

      const inputKgVal = (curLog.kg != null && curLog.kg !== '') ? curLog.kg : String(effW);
      const inputRpVal = (curLog.reps != null && curLog.reps !== '') ? curLog.reps : String(m.topReps);

      const prevText = prevLog
        ? ('Forrige økt (' + shortDateNo(prevLog.date) + '): ' + displayKg(prevLog.kg) + ' kg × ' + prevLog.reps + (prevLog.deload ? ' (deload)' : (prevLog.heavyDay ? ' (-5%)' : (prevLog.approved ? ' ✓' : ''))))
        : 'Ingen tidligere logg registrert.';

      const plateauHtml = (!isDeload && !isHeavy && lift.failStreak >= 2)
        ? '<div class="status-banner danger" style="margin:6px 0 8px;"><span><b>Platå-tips:</b> 2 fullførte økter på rad uten økning på ' + escHtml(m.short) + '. Sjekk søvn/mat eller aktiver Deload-uke i ⚙️!</span></div>'
        : '';

      let actionButtonsHtml = '';
      if(isDeload){
        actionButtonsHtml = '<button type="button" class="primary" style="width:100%;" data-save-lift="' + liftKey + '" data-approved="0" data-deload="1">Lagre deload-økt (påvirker ikke teller)</button>';
      } else if(isHeavy){
        actionButtonsHtml = '<button type="button" style="width:100%;" data-save-lift="' + liftKey + '" data-approved="0" data-deload="0">Lagre tung-dag-økt (teller ikke mot økning)</button>';
      } else {
        actionButtonsHtml =
          '<div class="log-actions">' +
            '<button type="button" class="btn-approve' + (isApprovedLogged ? ' is-saved' : '') + '" data-save-lift="' + liftKey + '" data-approved="1" data-deload="0">✓ Godkjenn (teller når fullført)</button>' +
            '<button type="button" data-save-lift="' + liftKey + '" data-approved="0" data-deload="0">Lagre uten økning</button>' +
          '</div>';
      }

      const pillText = isDeload
        ? ('Deload: ' + displayKg(effW) + ' kg')
        : (isHeavy
          ? ('Tung dag: ' + displayKg(effW) + ' kg')
          : (isPromotedToday
            ? ('2/2 fullført → Neste: ' + (liftKey === 'dips' ? formatAddedKg(lift.weight) : displayKg(lift.weight) + ' kg'))
            : ('Mål: ' + (liftKey === 'dips' ? formatAddedKg(effW) : displayKg(effW) + ' kg') + ' · Steg ' + count + '/2' + (isApprovedLogged && !isCountedToday ? ' (venter på Fullfør)' : ''))));

      sHtml +=
        '<div class="log-block">' +
          '<div class="ex-title-row">' +
            '<b>' + escHtml(m.name) + '</b>' +
            '<span class="pill ' + (isDeload || isHeavy ? 'warn' : (isCountedToday ? 'good' : 'accent')) + '">' +
              escHtml(pillText) +
            '</span>' +
          '</div>' +
          '<div class="log-prev">' + escHtml(prevText) + '</div>' +
          plateauHtml +
          '<div class="log-inputs">' +
            '<input id="kg_' + liftKey + '" inputmode="decimal" placeholder="kg (f.eks. ' + displayKg(effW) + ')" value="' + escHtml(inputKgVal) + '">' +
            '<input id="rp_' + liftKey + '" inputmode="numeric" placeholder="reps (mål ' + m.topReps + ')" value="' + escHtml(inputRpVal) + '">' +
          '</div>' +
          actionButtonsHtml +
        '</div>';
    });

    plan.keyNonStep.forEach(function(item){
      const logId = dk + '|' + item.id;
      const cur = state.keyLogs[logId] || {};
      const prev = getPreviousKeyLog(state, item.id, dk);
      const prevText = prev
        ? ('Forrige økt (' + shortDateNo(prev.date) + '): ' + (item.id === 'hangups' ? (formatAddedKg(prev.kg) + ' × ') : (prev.kg ? displayKg(prev.kg) + ' kg × ' : '')) + (prev.reps || '–') + ' reps')
        : 'Ingen tidligere logg registrert.';

      sHtml +=
        '<div class="log-block">' +
          '<b>' + escHtml(item.name) + '</b>' +
          '<div class="log-prev">' + escHtml(prevText) + '</div>' +
          '<div class="acc-row-inputs">' +
            '<input id="key_kg_' + item.id + '" inputmode="decimal" placeholder="' + escHtml(item.placeholderKg || 'kg') + '" value="' + escHtml(cur.kg != null ? cur.kg : '') + '">' +
            '<input id="key_rp_' + item.id + '" inputmode="text" placeholder="reps (f.eks. 6,6,5,5)" value="' + escHtml(cur.reps || '') + '">' +
            '<button type="button" class="ghost" data-save-key="' + item.id + '">Lagre</button>' +
          '</div>' +
        '</div>';
    });

    sBox.innerHTML = sHtml;

    sBox.querySelectorAll('[data-save-lift]').forEach(function(btn){
      btn.addEventListener('click', function(){
        const liftKey = btn.dataset.saveLift;
        const approved = btn.dataset.approved === '1';
        const isDeloadBtn = btn.dataset.deload === '1';
        const kgVal = $('kg_' + liftKey).value;
        const rpVal = $('rp_' + liftKey).value;
        const lift = state.lifts[liftKey];
        const isPromToday = !!(lift.lastPromotion && lift.lastPromotion.date === dk);
        const effW = getEffectiveWeight(isPromToday ? lift.lastPromotion.prevWeight : lift.weight, lift.step, isDeload, isHeavy);
        const finalKg = kgVal.trim() ? kgVal.trim() : String(effW);
        const finalRp = rpVal.trim() ? rpVal.trim() : String(LIFT_META[liftKey].topReps);
        const res = applyStepLoadingLog(state, liftKey, dk, finalKg, finalRp, approved, isDeloadBtn);
        save();
        showToast(res.message);
        render();
      });
    });

    sBox.querySelectorAll('[data-save-key]').forEach(function(btn){
      btn.addEventListener('click', function(){
        const kid = btn.dataset.saveKey;
        const kgVal = $('key_kg_' + kid).value.trim().replace(',', '.');
        const rpVal = $('key_rp_' + kid).value.trim();
        state.keyLogs[dk + '|' + kid] = { kg: kgVal, reps: rpVal, date: dk, key: kid, ts: Date.now() };
        save();
        showToast((KEY_LIFT_META[kid] ? KEY_LIFT_META[kid].short : 'Øvelse') + ' lagret!');
        render();
      });
    });

    const cType = plan.cardioTypeId;
    const cMeta = CARDIO_TYPES[cType];
    const cLogId = dk + '|' + cType;
    const curC = state.cardioLogs[cLogId] || {};
    const prevC = getPreviousCardioLog(state, cType, dk);
    const prevCText = prevC
      ? ('Forrige ' + cMeta.short + ' (' + shortDateNo(prevC.date) + '): ' + displayKg(prevC.speed) + ' km/t (' + speedToPace(prevC.speed) + ') · ' + displayKg(prevC.incline) + '% incline' + (prevC.note ? ' · ' + prevC.note : ''))
      : ('Ingen tidligere ' + cMeta.short + '-økt logget ennå. Anbefalt start: ' + cMeta.speedHint + '.');

    const initialPace = toNum(curC.speed) > 0
      ? (displayKg(curC.speed) + ' km/t = ' + speedToPace(curC.speed))
      : 'Skriv inn fart (anbefalt ' + cMeta.speedHint + ') for å se min/km-tempo';

    cBox.innerHTML =
      '<div class="log-block">' +
        '<div class="ex-title-row">' +
          '<b>🏃 Tredemøllelogg · ' + escHtml(cMeta.short) + '</b>' +
          '<span class="pill accent">Mål: ' + escHtml(cMeta.speedHint) + '</span>' +
        '</div>' +
        '<div class="log-prev">' + escHtml(prevCText) + '</div>' +
        '<div class="pace-readout" id="livePaceReadout">' + escHtml(initialPace) + '</div>' +
        '<div class="log-inputs three-col">' +
          '<input id="cardioSpeed" inputmode="decimal" placeholder="Fart (' + escHtml(cMeta.speedHint) + ')" value="' + escHtml(curC.speed != null ? curC.speed : '') + '">' +
          '<input id="cardioIncline" inputmode="decimal" placeholder="Incline (%)" value="' + escHtml(curC.incline != null ? curC.incline : '') + '">' +
          '<input id="cardioNote" type="text" placeholder="Notat (puls/følelse)" value="' + escHtml(curC.note || '') + '">' +
        '</div>' +
        '<button type="button" class="primary" id="saveCardioBtn" style="width:100%;">Lagre løpeøkt (' + escHtml(cMeta.short) + ')</button>' +
      '</div>';

    const speedInput = $('cardioSpeed');
    const paceOut = $('livePaceReadout');
    if(speedInput && paceOut){
      speedInput.addEventListener('input', function(){
        const pace = speedToPace(speedInput.value);
        if(pace){
          paceOut.textContent = displayKg(speedInput.value) + ' km/t = ' + pace;
        } else {
          paceOut.textContent = 'Skriv inn fart (anbefalt ' + cMeta.speedHint + ') for å se min/km-tempo';
        }
      });
    }

    const saveCardioBtn = $('saveCardioBtn');
    if(saveCardioBtn){
      saveCardioBtn.addEventListener('click', function(){
        const sp = toNum($('cardioSpeed').value);
        const incStr = $('cardioIncline').value.trim();
        const inc = incStr === '' ? 1 : toNum(incStr);
        const note = $('cardioNote').value.trim();
        if(!isFinite(sp) || sp <= 0 || sp > 24){
          showToast('Skriv inn gyldig fart mellom 0,1 og 24 km/t.');
          return;
        }
        if(!isFinite(inc) || inc < -3 || inc > 18){
          showToast('Incline må være mellom -3 % og 18 %.');
          return;
        }
        state.cardioLogs[cLogId] = {
          type: cType,
          date: dk,
          speed: Math.round(sp * 100) / 100,
          incline: Math.round(inc * 10) / 10,
          note: note,
          ts: Date.now()
        };
        save();
        showToast(cMeta.short + ' lagret: ' + displayKg(sp) + ' km/t (' + speedToPace(sp) + ')!');
        render();
      });
    }

    const accList = ACCESSORIES_BY_DAY[plan.day] || [];
    if(accList.length){
      accWrap.classList.remove('hidden');
      accBox.classList.toggle('hidden', !accOpen);
      $('accChevron').textContent = accOpen ? '▴' : '▾';
      accBox.innerHTML = accList.map(function(acc){
        const curA = state.accessoryLogs[dk + '|' + acc.id] || {};
        const prevA = getPreviousAccessoryLog(state, acc.id, dk);
        const prevAText = prevA
          ? ('Forrige (' + shortDateNo(prevA.date) + '): ' + (prevA.kg ? displayKg(prevA.kg) + ' kg × ' : '') + (prevA.reps || '–'))
          : 'Ingen tidligere logg.';
        return (
          '<div class="acc-row">' +
            '<b style="font-size:.84rem;">' + escHtml(acc.name) + '</b>' +
            '<div class="log-prev" style="margin:2px 0 4px;">' + escHtml(prevAText) + '</div>' +
            '<div class="acc-row-inputs">' +
              '<input id="acc_kg_' + acc.id + '" inputmode="decimal" placeholder="kg" value="' + escHtml(curA.kg || '') + '">' +
              '<input id="acc_rp_' + acc.id + '" inputmode="text" placeholder="reps" value="' + escHtml(curA.reps || '') + '">' +
              '<button type="button" class="mini-btn" data-save-acc="' + acc.id + '">Lagre</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      accBox.querySelectorAll('[data-save-acc]').forEach(function(btn){
        btn.addEventListener('click', function(){
          const aid = btn.dataset.saveAcc;
          const kgVal = $('acc_kg_' + aid).value.trim().replace(',', '.');
          const rpVal = $('acc_rp_' + aid).value.trim();
          state.accessoryLogs[dk + '|' + aid] = { accId: aid, date: dk, kg: kgVal, reps: rpVal, ts: Date.now() };
          save();
          showToast('Støtteøvelse lagret!');
          renderLogger(date, plan);
        });
      });
    } else {
      accWrap.classList.add('hidden');
    }

    const summaryParts = [];
    Object.values(state.liftLogs || {}).forEach(function(e){
      if(e && e.date === dk && LIFT_META[e.lift]){
        const tag = e.deload ? ' (deload)' : (e.heavyDay ? ' (-5%)' : (e.approved ? (isDone ? ' ✓' : ' · venter på fullført') : ''));
        const wStr = e.lift === 'dips' ? formatAddedKg(e.kg) : (displayKg(e.kg) + ' kg');
        summaryParts.push(LIFT_META[e.lift].short + ': ' + wStr + ' × ' + e.reps + tag);
      }
    });
    Object.values(state.keyLogs || {}).forEach(function(e){
      if(e && e.date === dk && KEY_LIFT_META[e.key] && (e.kg !== '' || e.reps !== '')){
        const meta = KEY_LIFT_META[e.key];
        const wStr = meta.bwAware ? formatAddedKg(e.kg) : (e.kg ? displayKg(e.kg) + ' kg' : '');
        summaryParts.push(meta.short + ': ' + (wStr ? wStr + ' × ' : '') + (e.reps || '–'));
      }
    });
    Object.values(state.cardioLogs || {}).forEach(function(e){
      if(e && e.date === dk && CARDIO_TYPES[e.type]){
        summaryParts.push(CARDIO_TYPES[e.type].short + ': ' + displayKg(e.speed) + ' km/t (' + displayKg(e.incline) + '%)');
      }
    });
    hist.innerHTML = summaryParts.length
      ? '<div class="history">Lagret for ' + escHtml(dayLabel(date)) + ': ' + escHtml(summaryParts.join(' · ')) + '</div>'
      : '';
  }

  function renderStats(){
    const totalDone = Object.keys(state.done || {}).filter(function(k){
      return !!state.done[k] && !isSickDay(state, k);
    }).length;
    const now = new Date();
    const mStats = getMonthStats(now.getFullYear(), now.getMonth());
    const mPct = mStats.training ? Math.round((mStats.done / mStats.training) * 100) : 0;
    const buildWeeks = countBuildWeeksSinceDeload(state);
    const bw = toNum(state.bodyweight) || DEFAULT_BODYWEIGHT;

    $('statsKpis').innerHTML =
      '<div class="kpi-box"><b>' + totalDone + '</b><small>Fullførte økter</small></div>' +
      '<div class="kpi-box"><b>' + mPct + '%</b><small>Denne måneden</small></div>' +
      '<div class="kpi-box"><b>' + buildWeeks + '/6</b><small>Bygguker til deload</small></div>';

    let anyEst = false;
    const e1rmCards = LIFT_ORDER.map(function(lk){
      const isBwLift = (lk === 'dips');
      const logs = Object.values(state.liftLogs || {})
        .filter(function(e){
          if(!e || e.lift !== lk) return false;
          const w = toNum(e.kg);
          const r = parseBestReps(e.reps);
          return isFinite(w) && (isBwLift ? w >= 0 : w > 0) && r > 0;
        });
      let e1rm = 0;
      let isEst = false;
      if(logs.length){
        logs.forEach(function(e){
          const v = isBwLift ? calcWeightedBw1RM(e.kg, parseBestReps(e.reps), bw) : calcEstimated1RM(e.kg, parseBestReps(e.reps));
          if(v > e1rm) e1rm = v;
        });
      } else {
        e1rm = isBwLift
          ? calcWeightedBw1RM(state.lifts[lk].weight, LIFT_META[lk].topReps, bw)
          : calcEstimated1RM(state.lifts[lk].weight, LIFT_META[lk].topReps);
        isEst = true;
        anyEst = true;
      }
      const valStr = isBwLift ? ('+' + displayKg(e1rm) + ' kg') : (displayKg(e1rm) + ' kg');
      return '<div class="e1rm-item"><span>' + escHtml(LIFT_META[lk].short) + ' (1RM)</span><b>' + valStr + (isEst ? '*' : '') + '</b></div>';
    });

    const hangLogs = Object.values(state.keyLogs || {})
      .filter(function(e){ return e && e.key === 'hangups' && parseBestReps(e.reps) > 0; });
    if(hangLogs.length){
      let bestHang = -Infinity;
      hangLogs.forEach(function(e){
        const v = calcWeightedBw1RM(e.kg, parseBestReps(e.reps), bw);
        if(v > bestHang) bestHang = v;
      });
      e1rmCards.push('<div class="e1rm-item"><span>Hangups (1RM)</span><b>+' + displayKg(Math.max(0, bestHang)) + ' kg</b></div>');
    } else {
      e1rmCards.push('<div class="e1rm-item"><span>Hangups (1RM)</span><b>–</b></div>');
    }

    $('e1rmGrid').innerHTML = e1rmCards.join('');

    const fn = $('e1rmFootnote');
    if(fn){
      fn.textContent = 'Beregnet med Brzycki/Epley-formel (inkl. ' + displayKg(bw) + ' kg kroppsvekt for Dips & Hangups).' +
        (anyEst ? ' * Estimert fra nåværende målvekt frem til første økt er logget.' : '');
    }

    $('statsTabStrength').className = 'seg-btn' + (statsMode === 'strength' ? ' active' : '');
    $('statsTabCardio').className = 'seg-btn' + (statsMode === 'cardio' ? ' active' : '');

    const sel = $('statsSelect');
    if(statsMode === 'strength'){
      const strengthOptions = LIFT_ORDER.concat(['hangups']);
      if(strengthOptions.indexOf(statsSelection) === -1) statsSelection = 'mark';
      sel.innerHTML = strengthOptions.map(function(lk){
        const label = lk === 'hangups'
          ? 'Hangups / Chinups (Estimert 1RM)'
          : (LIFT_META[lk].name + ' (Estimert 1RM)');
        return '<option value="' + lk + '"' + (statsSelection === lk ? ' selected' : '') + '>' + escHtml(label) + '</option>';
      }).join('');

      if(statsSelection === 'hangups'){
        const points = Object.values(state.keyLogs || {})
          .filter(function(e){ return e && e.key === 'hangups' && parseBestReps(e.reps) > 0; })
          .sort(function(a, b){ return a.date.localeCompare(b.date); })
          .map(function(e){
            const val = calcWeightedBw1RM(e.kg, parseBestReps(e.reps), bw);
            return { date: e.date, value: Math.round(val * 10) / 10 };
          });
        $('statsChartWrap').innerHTML = buildSvgChart(points, '+kg (1RM)', 'Hangups');
      } else {
        const isBwLift = (statsSelection === 'dips');
        const points = Object.values(state.liftLogs || {})
          .filter(function(e){
            if(!e || e.lift !== statsSelection) return false;
            const w = toNum(e.kg);
            return isFinite(w) && (isBwLift ? w >= 0 : w > 0);
          })
          .sort(function(a, b){ return a.date.localeCompare(b.date); })
          .map(function(e){
            const reps = parseBestReps(e.reps);
            let val = 0;
            if(reps > 0){
              val = isBwLift ? calcWeightedBw1RM(e.kg, reps, bw) : calcEstimated1RM(e.kg, reps);
            } else {
              val = toNum(e.kg);
            }
            return { date: e.date, value: Math.round(val * 10) / 10 };
          });

        const unit = isBwLift ? '+kg (1RM)' : 'kg (1RM)';
        $('statsChartWrap').innerHTML = buildSvgChart(points, unit, LIFT_META[statsSelection].short);
      }
    } else {
      const cKeys = Object.keys(CARDIO_TYPES);
      if(cKeys.indexOf(statsSelection) === -1) statsSelection = 'intervaller';
      sel.innerHTML = cKeys.map(function(ck){
        return '<option value="' + ck + '"' + (statsSelection === ck ? ' selected' : '') + '>' + escHtml(CARDIO_TYPES[ck].label) + '</option>';
      }).join('');

      const points = Object.values(state.cardioLogs || {})
        .filter(function(e){ return e && e.type === statsSelection && toNum(e.speed) > 0; })
        .sort(function(a, b){ return a.date.localeCompare(b.date); })
        .map(function(e){ return { date: e.date, value: toNum(e.speed) }; });

      $('statsChartWrap').innerHTML = buildSvgChart(points, 'km/t', CARDIO_TYPES[statsSelection].short);
    }
  }

  /* ==================== SETTINGS & BACKUP ==================== */

  function renderSettingsLifts(){
    const box = $('settingsLiftsEditor');
    if(!box) return;
    box.innerHTML = LIFT_ORDER.map(function(lk){
      const lift = state.lifts[lk];
      const count = lift.approvedDates ? lift.approvedDates.length : 0;
      return (
        '<div class="settings-lift-row">' +
          '<b>' + escHtml(LIFT_META[lk].name) + '</b>' +
          '<div class="settings-lift-fields">' +
            '<div><label for="set_w_' + lk + '">Toppvekt (kg)</label><input id="set_w_' + lk + '" inputmode="decimal" value="' + escHtml(String(lift.weight)) + '"></div>' +
            '<div><label for="set_s_' + lk + '">Økning</label><select id="set_s_' + lk + '">' +
              '<option value="1.25"' + (lift.step === 1.25 ? ' selected' : '') + '>+1,25 kg</option>' +
              '<option value="2.5"' + (lift.step === 2.5 ? ' selected' : '') + '>+2,5 kg</option>' +
            '</select></div>' +
            '<div><label for="set_c_' + lk + '">Stegstatus</label><select id="set_c_' + lk + '">' +
              '<option value="0"' + (count === 0 ? ' selected' : '') + '>0/2 økter</option>' +
              '<option value="1"' + (count >= 1 ? ' selected' : '') + '>1/2 økter</option>' +
            '</select></div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function saveSettingsLifts(){
    const bwIn = toNum($('bodyweightInput').value);
    if(isFinite(bwIn) && bwIn >= 30 && bwIn <= 250){
      state.bodyweight = Math.round(bwIn * 10) / 10;
    }
    LIFT_ORDER.forEach(function(lk){
      const wIn = toNum($('set_w_' + lk).value);
      const sIn = toNum($('set_s_' + lk).value);
      const cIn = parseInt($('set_c_' + lk).value, 10);
      if(isFinite(wIn) && wIn >= 0) state.lifts[lk].weight = wIn;
      if(sIn === 1.25 || sIn === 2.5) state.lifts[lk].step = sIn;
      if(cIn === 0){
        state.lifts[lk].approvedDates = [];
      } else if(cIn === 1 && state.lifts[lk].approvedDates.length === 0){
        state.lifts[lk].approvedDates = ['0000-00-00'];
      }
      state.lifts[lk].lastPromotion = null;
      state.lifts[lk].failedDates = [];
      state.lifts[lk].failStreak = 0;
    });
    save();
    render();
    closeSettings();
    showToast('Vekter, kroppsvekt og stegstatus oppdatert!');
  }

  function openSettings(){
    $('settingsBackdrop').hidden = false;
    $('settingsPanel').hidden = false;
    $('videoToggle').checked = !!state.videoOn;
    $('deloadToggle').checked = !!state.deloadActive;
    $('bodyweightInput').value = String(state.bodyweight || DEFAULT_BODYWEIGHT);
    highlightSelectedTheme();
    renderSettingsLifts();
  }

  function closeSettings(){
    $('settingsBackdrop').hidden = true;
    $('settingsPanel').hidden = true;
  }

  function highlightSelectedTheme(){
    document.querySelectorAll('.theme-card').forEach(function(el){
      el.classList.toggle('selected-theme', el.dataset.theme === state.theme);
    });
  }

  function applyTheme(theme){
    state.theme = theme;
    document.body.dataset.theme = theme;
    save();
    highlightSelectedTheme();
  }

  function applyVideoState(){
    const video = $('bgVideo');
    if(!video) return;
    video.style.display = state.videoOn ? '' : 'none';
  }

  function exportData(){
    save();
    const data = JSON.stringify(state, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'styrkeplan-v8-backup-' + keyOf(new Date()) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup lastet ned!');
  }

  function importData(file){
    const reader = new FileReader();
    reader.onload = function(){
      let parsed = null;
      try {
        parsed = JSON.parse(reader.result);
      } catch(e) {
        showToast('Ugyldig JSON-fil – ingen data ble endret.');
        return;
      }
      const hasKnownKeys = parsed && typeof parsed === 'object' &&
        (parsed.lifts || parsed.done || parsed.liftLogs || parsed.cardioLogs || parsed.logs);
      if(!hasKnownKeys){
        showToast('Filen mangler Styrkeplan-data – ingen data ble endret.');
        return;
      }
      const imported = migrateLegacyState(parsed, null);
      Object.keys(imported).forEach(function(k){ state[k] = imported[k]; });
      save();
      document.body.dataset.theme = state.theme || 'violet';
      applyVideoState();
      render();
      closeSettings();
      showToast('All data importert!');
    };
    reader.readAsText(file);
  }

  function clearCacheAndReload(){
    showToast('Tømmer cache og laster fersk versjon...');
    const p1 = ('serviceWorker' in navigator)
      ? navigator.serviceWorker.getRegistrations().then(function(regs){
          return Promise.all(regs.map(function(r){ return r.unregister(); }));
        }).catch(function(){})
      : Promise.resolve();
    const p2 = ('caches' in window)
      ? caches.keys().then(function(keys){
          return Promise.all(keys.map(function(k){ return caches.delete(k); }));
        }).catch(function(){})
      : Promise.resolve();
    Promise.all([p1, p2]).then(function(){
      try {
        window.location.replace(window.location.pathname);
      } catch(e) {
        window.location.reload();
      }
    });
  }

  /* ==================== MAIN RENDER & INIT ==================== */

  function render(){
    const now = new Date();
    $('todayLine').textContent = dayLabel(now).toUpperCase();
    $('weekLine').textContent = 'I dag: årsuke ' + isoWeek(now) + ' · planuke ' + planWeek(now);
    renderGlobalBanners();
    renderMiniWeek();
    renderCalendar();
    renderWorkout();
    renderStats();
  }

  function initApp(){
    try {
      $('workoutJumpBtn').addEventListener('click', function(){ const s = $('workoutSection'); if(s && s.scrollIntoView) s.scrollIntoView({ behavior: 'smooth' }); });
      $('prevMonth').addEventListener('click', function(){ view = new Date(view.getFullYear(), view.getMonth() - 1, 1, 12); renderCalendar(); });
      $('nextMonth').addEventListener('click', function(){ view = new Date(view.getFullYear(), view.getMonth() + 1, 1, 12); renderCalendar(); });
      $('todayBtn').addEventListener('click', function(){ selected = new Date(); view = new Date(selected.getFullYear(), selected.getMonth(), 1, 12); render(); });
      $('statsJumpBtn').addEventListener('click', function(){ const s = $('statsSection'); if(s && s.scrollIntoView) s.scrollIntoView({ behavior: 'smooth' }); });
      $('settingsBtn').addEventListener('click', openSettings);
      $('closeSettings').addEventListener('click', closeSettings);
      $('settingsBackdrop').addEventListener('click', closeSettings);
      $('saveLiftsBtn').addEventListener('click', saveSettingsLifts);

      $('modeNormalBtn').addEventListener('click', function(){
        const dk = keyOf(selected);
        delete state.dayMode[dk];
        syncStepLoadingForDate(state, dk);
        save();
        render();
      });
      $('modeHeavyBtn').addEventListener('click', function(){
        const dk = keyOf(selected);
        if(state.deloadActive || isSickDay(state, dk)) return;
        state.dayMode[dk] = 'heavy';
        syncStepLoadingForDate(state, dk);
        save();
        render();
      });
      $('modeSickBtn').addEventListener('click', function(){
        const dk = keyOf(selected);
        if(isSickDay(state, dk)){
          delete state.dayMode[dk];
          syncStepLoadingForDate(state, dk);
          save();
          render();
          showToast('Syk / Uvel fjernet.');
        } else {
          state.dayMode[dk] = 'sick';
          if(state.done[dk]) delete state.done[dk];
          syncStepLoadingForDate(state, dk);
          save();
          render();
          showToast('Dagen er satt til Syk / Uvel – ta vare på helsen og hvil.');
        }
      });

      $('toggleAccessoryBtn').addEventListener('click', function(){
        accOpen = !accOpen;
        $('accessoryLogger').classList.toggle('hidden', !accOpen);
        $('accChevron').textContent = accOpen ? '▴' : '▾';
      });

      $('statsTabStrength').addEventListener('click', function(){ statsMode = 'strength'; renderStats(); });
      $('statsTabCardio').addEventListener('click', function(){ statsMode = 'cardio'; renderStats(); });
      $('statsSelect').addEventListener('change', function(e){ statsSelection = e.target.value; renderStats(); });

      document.querySelectorAll('.theme-card').forEach(function(btn){
        btn.addEventListener('click', function(){ applyTheme(btn.dataset.theme); });
      });

      $('videoToggle').addEventListener('change', function(e){
        state.videoOn = e.target.checked;
        save();
        applyVideoState();
      });
      $('deloadToggle').addEventListener('change', function(e){
        const turningOff = state.deloadActive && !e.target.checked;
        state.deloadActive = e.target.checked;
        if(turningOff) state.lastDeloadDate = keyOf(new Date());
        save();
        render();
        showToast(state.deloadActive ? 'Deload-uke aktivert (-10 %).' : 'Deload avsluttet.');
      });

      $('exportBtn').addEventListener('click', exportData);
      $('importFile').addEventListener('change', function(e){
        if(e.target.files && e.target.files[0]) importData(e.target.files[0]);
        e.target.value = '';
      });
      $('clearCacheBtn').addEventListener('click', clearCacheAndReload);

      document.body.dataset.theme = state.theme || 'violet';
      if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        state.videoOn = false;
      }
      applyVideoState();
      render();

      if('serviceWorker' in navigator){
        navigator.serviceWorker.register('./sw.js?v=87b').then(function(reg){
          if(reg && reg.update) reg.update();
        }).catch(function(){});
      }
    } catch(err){
      console.error('Styrkeplan v8.7b init error:', err);
      const line = $('weekLine');
      if(line) line.textContent = 'Feil ved oppstart: ' + (err && err.message ? err.message : String(err));
    }
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})(typeof window !== 'undefined' ? window : globalThis);
