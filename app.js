/* Styrkeplan v8.2 - Audited, Zero-Dependency PWA Engine */
(function(global){
  'use strict';

  const STORAGE_KEY = 'styrkeplan-v8';
  const LEGACY_KEY = 'styrkeplan-v6';
  const MONTHS = ['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
  const DAY_SHORT = ['Man','Tir','Ons','Tor','Fre','Lør','Søn'];
  const PLAN_ANCHOR = { year: 2026, month: 10, day: 16 }; // 16. nov 2026 (Monday)

  const LIFT_ORDER = ['mark', 'kneboy', 'benk', 'smalbenk', 'dips'];
  const LIFT_META = {
    mark:     { name: 'Markløft vanlig',       short: 'Markløft',   defaultWeight: 130,  defaultStep: 2.5,  barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 4, backoffPct: 0.87, pause: '3–4 min',   pauseSec: 210 },
    kneboy:   { name: 'Knebøy nakke',          short: 'Knebøy',     defaultWeight: 100,  defaultStep: 2.5,  barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 5, backoffPct: 0.86, pause: '3–4 min',   pauseSec: 210 },
    benk:     { name: 'Benkpress vanlig',      short: 'Benkpress',  defaultWeight: 82.5, defaultStep: 1.25, barbell: true,  topReps: 3, backoffSets: 3, backoffReps: 5, backoffPct: 0.87, pause: '3 min',     pauseSec: 180 },
    smalbenk: { name: 'Benkpress smalt grep',  short: 'Smal benk',  defaultWeight: 75,   defaultStep: 1.25, barbell: true,  topReps: 4, backoffSets: 3, backoffReps: 5, backoffPct: 0.88, pause: '2,5–3 min', pauseSec: 165 },
    dips:     { name: 'Dips med vekt',         short: 'Dips',       defaultWeight: 10,   defaultStep: 1.25, barbell: false, topReps: 5, workSets: 4,                                      pause: '2,5 min',   pauseSec: 150 }
  };

  const CARDIO_TYPES = {
    terskelA:       { id: 'terskelA',       label: 'Terskel A (22 min sammenhengende)', short: 'Terskel A' },
    terskelB:       { id: 'terskelB',       label: 'Terskel B (3×8 min Norsk terskel)', short: 'Terskel B' },
    intervaller4x4: { id: 'intervaller4x4', label: 'VO2-maks (NTNU 4×4)',               short: '4×4 Intervaller' },
    toppfart:       { id: 'toppfart',       label: 'Toppfart (Motbakkesprint + 6×2m)',  short: 'Toppfart/Sprint' },
    sone2:          { id: 'sone2',          label: 'Sone 2 Aerob Base (45–50 min)',     short: 'Sone 2' }
  };

  const ACCESSORIES_BY_DAY = {
    1: [
      { id: 'pause_kneboy', name: 'Pause-knebøy (3×4)' },
      { id: 'roing',        name: 'Bryststøttet roing (4×8–10)' },
      { id: 'larcurl',      name: 'Sittende lårcurl (3×10–12)' },
      { id: 'mage_man',     name: 'Mage / Kjerne (3×12–15)' }
    ],
    3: [
      { id: 'biceps',       name: 'Bicepscurl (3×8–10)' },
      { id: 'triceps_oh',   name: 'Overhead triceps (3×10–12)' },
      { id: 'facepulls',    name: 'Facepulls (3×15)' },
      { id: 'tahev',        name: 'Stående tåhev m/ 2s stopp (3×10–12)' },
      { id: 'tibialis',     name: 'Tibialis-hev (2×15–20)' }
    ],
    5: [
      { id: 'plyo',         name: 'Box Jumps / Lengdehopp (3×4)' },
      { id: 'bulgarske',    name: 'Bulgarske utfall (3×8–10/bein)' },
      { id: 'rygghev',      name: 'Rygghev / 45° hofte (3×12)' },
      { id: 'mage_fre',     name: 'Mage / Kjerne (3×12–15)' }
    ]
  };

  /* ==================== PURE HELPERS ==================== */

  function toNum(v){
    if(v === null || v === undefined || v === '') return NaN;
    return parseFloat(String(v).trim().replace(',', '.'));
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
      done: {},
      checks: {},
      dayMode: {},
      variantOverride: {},
      lifts: makeDefaultLifts(),
      liftLogs: {},
      keyLogs: {},
      cardioLogs: {},
      accessoryLogs: {},
      theme: 'violet',
      videoOn: true,
      soundOn: true,
      deloadActive: false,
      lastDeloadDate: null,
      stopwatch: { running: false, startedAt: null, accumulatedMs: 0 },
      restTimer: { running: false, endAt: null, remainingMs: 0, totalMs: 0 },
      cgTimer: { cardioTypeId: null, idx: 0, running: false, phaseEndAt: null, remainingMs: 0 }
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

  function formatStopwatch(ms){
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if(hrs > 0) return hrs + ':' + pad(mins) + ':' + pad(secs);
    return pad(mins) + ':' + pad(secs);
  }

  function speedToPace(kmh){
    const v = toNum(kmh);
    if(!isFinite(v) || v <= 0) return '';
    const totalSec = Math.round(3600 / v);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + pad(secs) + '/km';
  }

  function calcEpley1RM(kg, reps){
    const w = toNum(kg);
    const r = parseInt(reps, 10);
    if(!isFinite(w) || w <= 0 || !isFinite(r) || r <= 0) return 0;
    if(r === 1) return Math.round(w * 10) / 10;
    return Math.round(w * (1 + r / 30) * 10) / 10;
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
    if(!isFinite(top) || top <= 40) return [{ kg: 20, reps: 8 }];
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

  function migrateLegacyState(rawV8, rawV6){
    const base = makeDefaultState();
    let parsedV8 = null;
    let parsedV6 = null;
    try { if(typeof rawV8 === 'string' && rawV8) parsedV8 = JSON.parse(rawV8); else if(rawV8 && typeof rawV8 === 'object') parsedV8 = rawV8; } catch(e) { parsedV8 = null; }
    try { if(typeof rawV6 === 'string' && rawV6) parsedV6 = JSON.parse(rawV6); else if(rawV6 && typeof rawV6 === 'object') parsedV6 = rawV6; } catch(e) { parsedV6 = null; }

    if(parsedV8 && typeof parsedV8 === 'object'){
      if(parsedV8.done && typeof parsedV8.done === 'object') base.done = Object.assign({}, parsedV8.done);
      if(parsedV8.checks && typeof parsedV8.checks === 'object') base.checks = Object.assign({}, parsedV8.checks);
      if(parsedV8.dayMode && typeof parsedV8.dayMode === 'object') base.dayMode = Object.assign({}, parsedV8.dayMode);
      if(parsedV8.variantOverride && typeof parsedV8.variantOverride === 'object') base.variantOverride = Object.assign({}, parsedV8.variantOverride);
      if(parsedV8.liftLogs && typeof parsedV8.liftLogs === 'object') base.liftLogs = Object.assign({}, parsedV8.liftLogs);
      if(parsedV8.keyLogs && typeof parsedV8.keyLogs === 'object') base.keyLogs = Object.assign({}, parsedV8.keyLogs);
      if(parsedV8.cardioLogs && typeof parsedV8.cardioLogs === 'object') base.cardioLogs = Object.assign({}, parsedV8.cardioLogs);
      if(parsedV8.accessoryLogs && typeof parsedV8.accessoryLogs === 'object') base.accessoryLogs = Object.assign({}, parsedV8.accessoryLogs);
      if(['violet','azure','arcgold'].indexOf(parsedV8.theme) !== -1) base.theme = parsedV8.theme;
      if(typeof parsedV8.videoOn === 'boolean') base.videoOn = parsedV8.videoOn;
      if(typeof parsedV8.soundOn === 'boolean') base.soundOn = parsedV8.soundOn;
      if(typeof parsedV8.deloadActive === 'boolean') base.deloadActive = parsedV8.deloadActive;
      if(typeof parsedV8.lastDeloadDate === 'string') base.lastDeloadDate = parsedV8.lastDeloadDate;
      if(parsedV8.stopwatch && typeof parsedV8.stopwatch === 'object'){
        base.stopwatch = {
          running: !!parsedV8.stopwatch.running,
          startedAt: isFinite(Number(parsedV8.stopwatch.startedAt)) ? Number(parsedV8.stopwatch.startedAt) : null,
          accumulatedMs: isFinite(Number(parsedV8.stopwatch.accumulatedMs)) ? Number(parsedV8.stopwatch.accumulatedMs) : 0
        };
      }
      if(parsedV8.restTimer && typeof parsedV8.restTimer === 'object'){
        base.restTimer = {
          running: !!parsedV8.restTimer.running,
          endAt: isFinite(Number(parsedV8.restTimer.endAt)) ? Number(parsedV8.restTimer.endAt) : null,
          remainingMs: isFinite(Number(parsedV8.restTimer.remainingMs)) ? Math.max(0, Number(parsedV8.restTimer.remainingMs)) : 0,
          totalMs: isFinite(Number(parsedV8.restTimer.totalMs)) ? Math.max(0, Number(parsedV8.restTimer.totalMs)) : 0
        };
      }
      if(parsedV8.cgTimer && typeof parsedV8.cgTimer === 'object'){
        base.cgTimer = {
          cardioTypeId: typeof parsedV8.cgTimer.cardioTypeId === 'string' ? parsedV8.cgTimer.cardioTypeId : null,
          idx: isFinite(Number(parsedV8.cgTimer.idx)) ? Math.max(0, Math.floor(Number(parsedV8.cgTimer.idx))) : 0,
          running: !!parsedV8.cgTimer.running,
          phaseEndAt: isFinite(Number(parsedV8.cgTimer.phaseEndAt)) ? Number(parsedV8.cgTimer.phaseEndAt) : null,
          remainingMs: isFinite(Number(parsedV8.cgTimer.remainingMs)) ? Math.max(0, Number(parsedV8.cgTimer.remainingMs)) : 0
        };
      }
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
    const isHeavy = !!(log && log.heavyDay);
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

      if(log && !isSick && !isDeload && sessionCompleted && !log.approved){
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

  /* Recomputes Step Loading cleanly when a day's completion status or log changes */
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

    if(isHeavy && approved){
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
        message: LIFT_META[liftKey].short + ': Lagret på Tung dag (-5 %). Tung dag teller ikke mot vektøkning.'
      };
    }

    stateObj.liftLogs[logId] = {
      kg: kgClean,
      reps: repsClean,
      date: dateKey,
      lift: liftKey,
      approved: !!approved,
      deload: false,
      heavyDay: isHeavy,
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

  function getCardioVariantForDate(date, stateObj){
    const dk = keyOf(date);
    const override = stateObj.variantOverride && stateObj.variantOverride[dk];
    if(override === 'A' || override === 'B') return override;
    return (planWeek(date) % 2 === 1) ? 'A' : 'B';
  }

  function getCardioPhases(cardioTypeId){
    const phases = [];
    if(cardioTypeId === 'terskelA'){
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 600, incline: '1 %', intensity: 'easy', tip: 'Rolig pust, myk i steget' });
      phases.push({ name: 'Terskelfart (sammenhengende)', sec: 1320, incline: '1–2 %', intensity: 'hard', tip: 'Komfortabelt hard (85–88 % makspuls)' });
      phases.push({ name: 'Nedtrapping (rolig)', sec: 420, incline: '1 %', intensity: 'easy', tip: 'Senk pulsen gradvis' });
    } else if(cardioTypeId === 'terskelB'){
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 600, incline: '1 %', intensity: 'easy', tip: 'Rolig start' });
      for(let i = 1; i <= 3; i++){
        phases.push({ name: 'Terskeldrag ' + i + '/3', sec: 480, incline: '1–2 %', intensity: 'hard', tip: 'Kontrollert terskelfart (~3–4 mmol/L)' });
        if(i < 3) phases.push({ name: 'Rolig pause ' + i + '/2', sec: 90, incline: '1 %', intensity: 'easy', tip: 'Rolig jogg eller rask gange' });
      }
      phases.push({ name: 'Nedtrapping (rolig)', sec: 240, incline: '1 %', intensity: 'easy', tip: 'Rolig nedtrapping' });
    } else if(cardioTypeId === 'intervaller4x4'){
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 600, incline: '1 %', intensity: 'easy', tip: 'Varm opp bein og pust' });
      for(let s = 1; s <= 4; s++){
        phases.push({ name: 'Stigningsløp (Stride) ' + s + '/4', sec: 15, incline: '1 %', intensity: 'hard', tip: 'Gradvis opp til rask, lett fart' });
        phases.push({ name: 'Rolig gange ' + s + '/4', sec: 45, incline: '1 %', intensity: 'easy', tip: 'Hent pusten før neste stride' });
      }
      for(let d = 1; d <= 4; d++){
        phases.push({ name: '4×4 Drag ' + d + '/4', sec: 240, incline: '3–5 %', intensity: 'hard', tip: '85–95 % makspuls · tung pust siste 90 sek' });
        if(d < 4) phases.push({ name: 'Aktiv pause ' + d + '/3', sec: 180, incline: '1–2 %', intensity: 'easy', tip: 'Rolig gange/jogg (~70 % makspuls)' });
      }
      phases.push({ name: 'Nedtrapping (rolig)', sec: 420, incline: '1 %', intensity: 'easy', tip: 'Rolig nedjogg/gange' });
    } else if(cardioTypeId === 'toppfart'){
      phases.push({ name: 'Oppvarming (rolig jogg)', sec: 600, incline: '1 %', intensity: 'easy', tip: 'Varm opp gradvis' });
      for(let s = 1; s <= 3; s++){
        phases.push({ name: 'Lett stigningsløp ' + s + '/3', sec: 15, incline: '1 %', intensity: 'hard', tip: 'Rask og avslappet teknikk' });
        phases.push({ name: 'Rolig gange ' + s + '/3', sec: 45, incline: '1 %', intensity: 'easy', tip: 'Gjør klar til motbakke' });
      }
      for(let h = 1; h <= 6; h++){
        phases.push({ name: 'Motbakkesprint ' + h + '/6', sec: 12, incline: '8–10 %', intensity: 'sprint', tip: 'MAKS eksplosivt fraspark! Høy fart' });
        if(h < 6) phases.push({ name: 'Full pause (sidesteg) ' + h + '/5', sec: 65, incline: '8–10 %', intensity: 'easy', tip: 'Stå på sidestegene, hent deg 100 % inn' });
      }
      phases.push({ name: 'Rolig overgangsjogg', sec: 180, incline: '1 %', intensity: 'easy', tip: 'Senk stigning til 1 % og rist løs beina' });
      for(let f = 1; f <= 6; f++){
        phases.push({ name: 'Fartsdrag ' + f + '/6', sec: 120, incline: '1 %', intensity: 'hard', tip: 'Raskere enn 4×4 · høy stegfrekvens' });
        if(f < 6) phases.push({ name: 'Aktiv pause ' + f + '/5', sec: 90, incline: '1 %', intensity: 'easy', tip: 'Rolig jogg/gange' });
      }
      phases.push({ name: 'Nedtrapping (rolig)', sec: 300, incline: '1 %', intensity: 'easy', tip: 'Rolig nedtrapping' });
    } else {
      phases.push({ name: 'Sone 2 Langkjøring', sec: 2880, incline: '1–2 %', intensity: 'easy', tip: 'Pratetempo (65–75 % makspuls) · 45–50 min aerob base' });
    }
    return phases;
  }

  function formatWarmupText(warmups){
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
      badge = '✓ 2/2 → Neste: ' + displayKg(lift.weight) + ' kg';
      badgeClass = 'good';
    } else if(isHeavyDay){
      badge = 'TUNG DAG -5%';
      badgeClass = 'warn';
    }

    if(liftKey === 'dips'){
      const setsCount = isDeload ? 3 : m.workSets;
      return {
        id: 'ex_' + liftKey,
        liftKey: liftKey,
        title: m.name,
        badge: badge,
        badgeClass: badgeClass,
        warmup: '1×6 kroppsvekt',
        work: setsCount + '×' + m.topReps + ' med +' + displayKg(effTop) + ' kg',
        platesHtml: '',
        note: isSick
          ? 'Sykdomsdag: hopp over økten og prioriter hvile. Vekt og steg (' + approvedCount + '/2) holdes trygt.'
          : (isDeload
            ? 'Deload: ca. 10 % lettere ekstravekt og 1 færre arbeidssett. Lagret toppvekt (+' + displayKg(lift.weight) + ' kg) beholdes.'
            : (isPromotedToday
              ? 'Økt 2/2 fullført i dag! Neste onsdag øker Dips til +' + displayKg(lift.weight) + ' kg.'
              : 'Step Loading: +' + displayKg(lift.step) + ' kg etter 2 fullførte og godkjente økter. Status: ' + approvedCount + '/2.')),
        pause: 'Pause: ' + m.pause,
        pauseSec: m.pauseSec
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
      pause: 'Pause: ' + m.pause,
      pauseSec: m.pauseSec
    };
  }

  function getWorkoutPlan(date, stateObj){
    const day = date.getDay();
    const week = planWeek(date);
    const dk = keyOf(date);
    const isSick = isSickDay(stateObj, dk);
    const isDeload = !isSick && !!stateObj.deloadActive;
    const isHeavyDay = !isSick && !isDeload && isHeavyDayMode(stateObj, dk);
    const variant = getCardioVariantForDate(date, stateObj);
    const tagSuffix = isSick ? ' · SYK / HVIL' : (isDeload ? ' · DELOAD' : (isHeavyDay ? ' · TUNG DAG (-5%)' : ''));

    if(day === 1){
      const squatBase = stateObj.lifts.kneboy.weight;
      const effSquat = getEffectiveWeight(squatBase, 2.5, isDeload, isHeavyDay);
      const pauseSquatKg = roundToStep(effSquat * 0.725, 2.5);
      const pauseSquatSets = isDeload ? 2 : 3;
      const pausePlates = calcPlates(pauseSquatKg, 20);
      const cardioTypeId = (variant === 'A') ? 'terskelA' : 'terskelB';
      const cardioDesc = (variant === 'A')
        ? '10 min rolig oppvarming (1 % incline) · 22 min sammenhengende terskelfart (1–2 % incline) · 7 min rolig nedtrapping.'
        : '10 min rolig oppvarming (1 % incline) · 3 × 8 min terskeldrag (1–2 % incline) m/ 90 sek rolig jogg/gange · 4 min rolig nedtrapping.';

      return {
        type: 'training',
        day: 1,
        hasVariant: true,
        variant: variant,
        variantLabels: { title: 'Mandag terskel', A: 'Uke A · 22m', B: 'Uke B · 3×8m' },
        cardioTypeId: cardioTypeId,
        title: 'Mandag · Styrke + Terskelløp (~106 min)' + tagSuffix,
        mainLifts: ['mark', 'smalbenk'],
        keyNonStep: [],
        blocks: [
          {
            kind: 'section',
            label: 'STYRKE FØRST',
            meta: '~60 min',
            items: [
              {
                id: 'ex_man_warmup',
                title: '0. Dynamisk oppvarming (6 min)',
                work: 'Hofteåpning, ankelmobilitet, skuldersirkler og 2 lette oppvarmingsrunder med stang.',
                note: 'Ingen mage/rygghev før tunge drag – spar buktrykket og korsryggen.'
              },
              makeMainLiftBlock('mark', stateObj, dk, isDeload, isHeavyDay, isSick),
              makeMainLiftBlock('smalbenk', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_pause_kneboy',
                title: 'Pause-knebøy (teknikk & fart)',
                badge: '72,5 % av Knebøy',
                warmup: '1×5 lett (40–50 kg)',
                work: pauseSquatSets + '×4 på ' + displayKg(pauseSquatKg) + ' kg · 2 sek full kontrollert stopp i bunn uten sprett, eksplosivt rett opp',
                platesHtml: '<b>Skiver (20 kg stang):</b> ' + displayKg(pauseSquatKg) + ' kg → ' + escHtml(pausePlates.text),
                note: 'Skalerer automatisk med knebøy-toppsettet ditt for 2×/uke knebøyfrekvens uten å brenne ut beina til onsdag.',
                pause: 'Pause: 2 min',
                pauseSec: 120
              },
              {
                id: 'ex_roing',
                title: 'Bryststøttet roing',
                work: '4×8–10 (maskin, T-bar m/pute eller manualer på skråbenk)',
                note: 'Dobbel progresjon: øk vekt når 4×10 sitter rent. Avlaster korsryggen 100 % etter markløft.',
                pause: 'Pause: 90 sek',
                pauseSec: 90
              },
              {
                id: 'ex_man_superset',
                title: 'Supersett: Sittende lårcurl + Mage',
                work: 'Sittende lårcurl 3×10–12 (2–3 sek kontrollert senk) + Mage (hengende beinhev / kabelcrunch / ab-wheel) 3×12–15',
                note: 'Sittende lårcurl trener bakside lår i full strekk (Maeo et al.) og forebygger strekk ved rask løping.',
                pause: 'Pause: 60–75 sek',
                pauseSec: 75
              }
            ]
          },
          {
            kind: 'transition',
            title: 'OVERGANG (5 min · Energi & skobytte)',
            text: 'Drikk 500 ml vann (+ litt salt/elektrolytter) og få i deg 30–40 g raske karbohydrater (banan, rosiner eller sportsdrikk) før du går på mølla.'
          },
          {
            kind: 'cardio',
            label: 'KARDIO · TERSKELLØP',
            meta: variant === 'A' ? '39 min · Uke A' : '41 min · Uke B',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_man_cardio',
              title: CARDIO_TYPES[cardioTypeId].label,
              badge: 'Uke ' + variant,
              work: cardioDesc,
              note: 'MÅL: «Komfortabelt hard» fart (ca. 85–88 % makspuls, rett under melkesyreterskel). Logg km/t og % incline – øk med +0,2–0,3 km/t når økten føles kontrollert.'
            }
          }
        ]
      };
    }

    if(day === 3){
      const cardioTypeId = (variant === 'A') ? 'intervaller4x4' : 'toppfart';
      const cardioDesc = (variant === 'A')
        ? '10 min rolig oppvarming (1 %) · 4×15 sek stigningsløp (45 sek gange) · 4×4 min drag på 3–5 % incline (85–95 % makspuls) m/ 3 min aktiv pause · 7 min nedtrapping.'
        : '10 min oppvarming (1 %) + 3×15 sek strides · 6×12 sek MAKS motbakkesprinter på 8–10 % incline (65 sek full hvile på sidesteg) · 3 min jogg · 6×2 min raske fartsdrag på 1 % incline (90 sek pause) · 5 min nedtrapping.';

      const isWeightedHangups = (week % 2 === 0);
      const hangupsItem = isWeightedHangups
        ? {
            id: 'ex_hangups',
            title: 'Hangups / Chinups',
            badge: 'Vektuke',
            work: '4×3–5 med ekstra vekt',
            note: 'Partallsuke: øk kun ekstravekt når alle 4 sett sitter rent med full rekkevidde.',
            pause: 'Pause: 2,5–3 min',
            pauseSec: 165
          }
        : {
            id: 'ex_hangups',
            title: 'Hangups / Chinups',
            badge: 'Repsuke',
            work: '4 sett kroppsvekt (hold 1 rep i reserve)',
            note: 'Oddetallsuke: jobb mot flere totale repetisjoner enn forrige repsuke med stram teknikk.',
            pause: 'Pause: 2,5–3 min',
            pauseSec: 165
          };

      return {
        type: 'training',
        day: 3,
        hasVariant: true,
        variant: variant,
        variantLabels: { title: 'Onsdag mølle', A: 'Uke A · 4×4', B: 'Uke B · Sprint' },
        cardioTypeId: cardioTypeId,
        title: 'Onsdag · Løping FØRST + Overkropp (~106 min)' + tagSuffix,
        mainLifts: ['dips'],
        keyNonStep: [
          { id: 'hangups', name: 'Hangups (' + (isWeightedHangups ? 'Vektuke' : 'Repsuke') + ')', placeholderKg: isWeightedHangups ? '+kg' : '0' },
          { id: 'hantelpress', name: 'Sittende hantelpress (3×6–8)', placeholderKg: '22' }
        ],
        blocks: [
          {
            kind: 'cardio',
            label: 'KARDIO FØRST · 100 % FRISKE BEIN',
            meta: variant === 'A' ? '46 min · Uke A' : '47 min · Uke B',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_ons_cardio',
              title: CARDIO_TYPES[cardioTypeId].label,
              badge: 'Uke ' + variant,
              work: cardioDesc,
              note: 'Løping FØRST gir maks sprint- og intervallkvalitet på friske bein, null interferens på overkropp, og tryggere legger.'
            }
          },
          {
            kind: 'transition',
            title: 'OVERGANG (6 min · Påfyll & skulderaktivering)',
            text: 'Drikk 500 ml vann/elektrolytter + 30–40 g raske karbohydrater. Bruk 2 min på skuldersirkler / band pull-aparts før overkroppsstyrke.'
          },
          {
            kind: 'section',
            label: 'STYRKE ETTER LØPING',
            meta: '~54 min',
            items: [
              hangupsItem,
              makeMainLiftBlock('dips', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_hantelpress',
                title: 'Sittende hantelpress',
                warmup: '1×8 lett',
                work: '3×6–8 (start 22 kg per manual)',
                note: 'Dobbel progresjon: hold samme vekt til 3×8 er solide før du går opp til neste manualpar.',
                pause: 'Pause: 2 min',
                pauseSec: 120
              },
              {
                id: 'ex_ons_superset_a',
                title: 'Supersett A – Armer',
                work: 'Bicepscurl (stang/manual) 3×8–10 + Overhead triceps-ekstensjon (kabel/manual) 3×10–12',
                note: 'Overhead triceps treffer triceps’ lange hode i full strekk for bedre armvekst og lockout.',
                pause: 'Pause: 75 sek',
                pauseSec: 75
              },
              {
                id: 'ex_ons_superset_b',
                title: 'Supersett B – Skulderhelse & Løpelegger',
                work: 'Facepulls 3×15 + Stående tåhev 3×10–12 (tungt, 2 sek full stopp i bunn) + Tibialis-hev mot vegg 2×15–20',
                note: 'Alltid ETTER løping: bygger akillesstivhet for bedre fraspark og forebygger beinhinnebetennelse.',
                pause: 'Pause: 60 sek',
                pauseSec: 60
              }
            ]
          }
        ]
      };
    }

    if(day === 5){
      const cardioTypeId = 'sone2';
      return {
        type: 'training',
        day: 5,
        hasVariant: false,
        variant: 'A',
        cardioTypeId: cardioTypeId,
        title: 'Fredag · Spenst + Styrke + Sone 2 (~110 min)' + tagSuffix,
        mainLifts: ['kneboy', 'benk'],
        keyNonStep: [],
        blocks: [
          {
            kind: 'section',
            label: 'STYRKE & EKSPLOSIVITET FØRST',
            meta: '~58 min',
            items: [
              {
                id: 'ex_fre_plyo',
                title: '0. Oppvarming & Eksplosivitet (8 min)',
                work: 'Dynamisk hofte/ankel + 3×4 Box Jumps eller Stille lengdehopp (100 % eksplosiv innsats per hopp)',
                note: 'Trener kraftutviklingshastighet (RFD) for akselerasjon og aktiverer nervesystemet før knebøy (PAP).',
                pause: 'Pause: 75–90 sek',
                pauseSec: 90
              },
              makeMainLiftBlock('kneboy', stateObj, dk, isDeload, isHeavyDay, isSick),
              makeMainLiftBlock('benk', stateObj, dk, isDeload, isHeavyDay, isSick),
              {
                id: 'ex_bulgarske',
                title: 'Bulgarske utfall',
                work: (isDeload ? '2' : '3') + '×8–10 per bein',
                note: 'Ettbeins styrke, hoftestabilitet og sterkere fraspark i løpesteget.',
                pause: 'Pause: 90 sek',
                pauseSec: 90
              },
              {
                id: 'ex_fre_superset',
                title: 'Supersett – Bakside & Kjerne (etter baseøvelsene)',
                work: 'Rygghev / 45° hofteekstensjon 3×12 + Mage (hengende beinhev / kabelcrunch / planke) 3×12–15',
                note: 'Kjøres alltid ETTER knebøy for å holde korsrygg og kjerne frisk til tunge løft.',
                pause: 'Pause: 60 sek',
                pauseSec: 60
              }
            ]
          },
          {
            kind: 'transition',
            title: 'OVERGANG (5 min · Energi & vann)',
            text: 'Drikk 500 ml vann + 30–40 g raske karbohydrater før langkjøringen.'
          },
          {
            kind: 'cardio',
            label: 'KARDIO · SONE 2 AEROB BASE',
            meta: '45–50 min',
            cardioTypeId: cardioTypeId,
            item: {
              id: 'ex_fre_cardio',
              title: CARDIO_TYPES.sone2.label,
              badge: 'Sone 2',
              work: '45–50 min sammenhengende rolig jogg på 1–2 % incline (mølle-guiden står på 48 min).',
              note: 'MÅL: Rent pratetempo (65–75 % makspuls). Bygger kapillærer, mitokondrier og skyller gjennom tunge bein etter knebøy. IKKE jag fart!'
            }
          }
        ]
      };
    }

    return {
      type: 'rest',
      day: day,
      hasVariant: false,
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
    CARDIO_TYPES: CARDIO_TYPES,
    toNum: toNum,
    roundToStep: roundToStep,
    displayKg: displayKg,
    speedToPace: speedToPace,
    calcEpley1RM: calcEpley1RM,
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
  let cardioGuideOpen = !!(state.cgTimer && state.cgTimer.running);

  let restTimer = Object.assign({ running: false, endAt: null, remainingMs: 0, totalMs: 0 }, state.restTimer || {});
  let cgTimer = {
    cardioTypeId: (state.cgTimer && state.cgTimer.cardioTypeId) || null,
    phases: (state.cgTimer && state.cgTimer.cardioTypeId) ? getCardioPhases(state.cgTimer.cardioTypeId) : [],
    idx: (state.cgTimer && state.cgTimer.idx) || 0,
    running: !!(state.cgTimer && state.cgTimer.running),
    phaseEndAt: (state.cgTimer && state.cgTimer.phaseEndAt) || null,
    remainingMs: (state.cgTimer && state.cgTimer.remainingMs) || 0,
    lastBeepSec: null
  };
  if(cgTimer.phases.length && cgTimer.idx >= cgTimer.phases.length){
    cgTimer.idx = 0;
    cgTimer.running = false;
    cgTimer.phaseEndAt = null;
    cgTimer.remainingMs = cgTimer.phases[0].sec * 1000;
  }

  let wakeLockObj = null;
  let audioCtx = null;
  let toastTimeout = null;
  let tickInterval = null;

  function save(){
    state.restTimer = {
      running: !!restTimer.running,
      endAt: restTimer.endAt,
      remainingMs: restTimer.remainingMs,
      totalMs: restTimer.totalMs
    };
    state.cgTimer = {
      cardioTypeId: cgTimer.cardioTypeId,
      idx: cgTimer.idx,
      running: !!cgTimer.running,
      phaseEndAt: cgTimer.phaseEndAt,
      remainingMs: cgTimer.remainingMs
    };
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

  function playBeep(freq, durationMs, count){
    if(!state.soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      if(!audioCtx) audioCtx = new AC();
      if(audioCtx.state === 'suspended') audioCtx.resume().catch(function(){});
      const n = count || 1;
      for(let i = 0; i < n; i++){
        const start = audioCtx.currentTime + i * ((durationMs / 1000) + 0.11);
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq || 780, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + (durationMs / 1000));
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + (durationMs / 1000) + 0.02);
      }
    } catch(e) {}
  }

  function requestWakeLock(){
    try {
      if(navigator.wakeLock && typeof navigator.wakeLock.request === 'function'){
        navigator.wakeLock.request('screen').then(function(lock){
          wakeLockObj = lock;
          lock.addEventListener('release', function(){ wakeLockObj = null; });
        }).catch(function(){});
      }
    } catch(e) {}
  }

  function releaseWakeLock(){
    try {
      if(wakeLockObj){
        wakeLockObj.release().catch(function(){});
        wakeLockObj = null;
      }
    } catch(e) {}
  }

  function getStopwatchMs(){
    const sw = state.stopwatch || { running: false, startedAt: null, accumulatedMs: 0 };
    if(sw.running && sw.startedAt){
      return sw.accumulatedMs + Math.max(0, Date.now() - sw.startedAt);
    }
    return sw.accumulatedMs || 0;
  }

  function updateStopwatchUI(){
    const disp = $('stopwatchDisplay');
    const btn = $('swStartBtn');
    if(!disp || !btn) return;
    const ms = getStopwatchMs();
    const mins = ms / 60000;
    disp.classList.toggle('near-limit', mins >= 110 && mins < 120);
    disp.classList.toggle('over-limit', mins >= 120);
    disp.innerHTML = formatStopwatch(ms) + ' <small>/ 120m</small>';
    btn.textContent = (state.stopwatch && state.stopwatch.running) ? 'Pause' : (ms > 0 ? 'Fortsett' : 'Start økt');
  }

  function toggleStopwatch(){
    const sw = state.stopwatch;
    if(sw.running){
      sw.accumulatedMs = getStopwatchMs();
      sw.running = false;
      sw.startedAt = null;
    } else {
      sw.running = true;
      sw.startedAt = Date.now();
    }
    save();
    updateStopwatchUI();
  }

  function resetStopwatch(){
    state.stopwatch = { running: false, startedAt: null, accumulatedMs: 0 };
    save();
    updateStopwatchUI();
  }

  function startRestSeconds(sec){
    const ms = sec * 1000;
    restTimer = { running: true, endAt: Date.now() + ms, remainingMs: ms, totalMs: ms };
    const card = $('restTimerCard');
    if(card) card.classList.remove('timer-done');
    playBeep(520, 60, 1);
    save();
    updateRestTimerUI();
  }

  function toggleRestTimer(){
    const card = $('restTimerCard');
    if(card) card.classList.remove('timer-done');
    if(restTimer.running){
      restTimer.remainingMs = Math.max(0, restTimer.endAt - Date.now());
      restTimer.running = false;
      restTimer.endAt = null;
    } else {
      if(restTimer.remainingMs <= 0){
        startRestSeconds(180);
        return;
      }
      restTimer.running = true;
      restTimer.endAt = Date.now() + restTimer.remainingMs;
    }
    save();
    updateRestTimerUI();
  }

  function addRestSeconds(sec){
    const addMs = sec * 1000;
    if(restTimer.running){
      restTimer.endAt += addMs;
      restTimer.totalMs += addMs;
    } else {
      restTimer.remainingMs = Math.max(0, restTimer.remainingMs) + addMs;
      restTimer.totalMs = Math.max(restTimer.totalMs, restTimer.remainingMs);
    }
    const card = $('restTimerCard');
    if(card) card.classList.remove('timer-done');
    save();
    updateRestTimerUI();
  }

  function resetRestTimer(){
    restTimer = { running: false, endAt: null, remainingMs: 0, totalMs: 0 };
    const card = $('restTimerCard');
    if(card) card.classList.remove('timer-done');
    save();
    updateRestTimerUI();
  }

  function updateRestTimerUI(){
    const disp = $('restTimerDisplay');
    const btn = $('restToggleBtn');
    const card = $('restTimerCard');
    if(!disp || !btn) return;
    let rem = restTimer.remainingMs;
    if(restTimer.running && restTimer.endAt){
      rem = restTimer.endAt - Date.now();
      if(rem <= 0){
        rem = 0;
        restTimer.running = false;
        restTimer.endAt = null;
        restTimer.remainingMs = 0;
        save();
        if(card) card.classList.add('timer-done');
        playBeep(880, 140, 3);
        showToast('Pausen er ferdig – klart for neste sett!');
      }
    }
    disp.textContent = formatMMSS(rem / 1000);
    btn.textContent = restTimer.running ? 'Pause' : (rem > 0 ? 'Fortsett' : 'Start 3:00');
  }

  function loadCardioGuide(cardioTypeId, forceReset){
    if(!forceReset && cgTimer.cardioTypeId === cardioTypeId && cgTimer.phases.length) return;
    if(!forceReset && cgTimer.running && cgTimer.cardioTypeId && cgTimer.cardioTypeId !== cardioTypeId){
      return;
    }
    releaseWakeLock();
    const phases = getCardioPhases(cardioTypeId);
    cgTimer = {
      cardioTypeId: cardioTypeId,
      phases: phases,
      idx: 0,
      running: false,
      phaseEndAt: null,
      remainingMs: phases.length ? phases[0].sec * 1000 : 0,
      lastBeepSec: null
    };
    save();
  }

  function cgJumpPhase(newIdx){
    if(!cgTimer.phases.length) return;
    const bounded = Math.max(0, Math.min(cgTimer.phases.length - 1, newIdx));
    cgTimer.idx = bounded;
    cgTimer.remainingMs = cgTimer.phases[bounded].sec * 1000;
    cgTimer.lastBeepSec = null;
    if(cgTimer.running){
      cgTimer.phaseEndAt = Date.now() + cgTimer.remainingMs;
    }
    save();
    updateCardioGuideUI();
  }

  function cgToggle(){
    if(!cgTimer.phases.length) return;
    if(cgTimer.running){
      cgTimer.remainingMs = Math.max(0, cgTimer.phaseEndAt - Date.now());
      cgTimer.running = false;
      cgTimer.phaseEndAt = null;
      releaseWakeLock();
    } else {
      if(cgTimer.remainingMs <= 0 && cgTimer.idx >= cgTimer.phases.length - 1){
        cgTimer.idx = 0;
        cgTimer.remainingMs = cgTimer.phases[0].sec * 1000;
      }
      cgTimer.running = true;
      cgTimer.phaseEndAt = Date.now() + cgTimer.remainingMs;
      playBeep(660, 80, 1);
      requestWakeLock();
    }
    save();
    updateCardioGuideUI();
  }

  function cgReset(){
    if(!cgTimer.phases.length) return;
    cgTimer.idx = 0;
    cgTimer.running = false;
    cgTimer.phaseEndAt = null;
    cgTimer.remainingMs = cgTimer.phases[0].sec * 1000;
    cgTimer.lastBeepSec = null;
    releaseWakeLock();
    save();
    updateCardioGuideUI();
  }

  function tickCardioGuide(){
    if(!cgTimer.running || !cgTimer.phaseEndAt || !cgTimer.phases.length) return;
    let rem = cgTimer.phaseEndAt - Date.now();
    let changedPhase = false;
    while(rem <= 0){
      if(cgTimer.idx < cgTimer.phases.length - 1){
        const overshoot = -rem;
        cgTimer.idx += 1;
        cgTimer.lastBeepSec = null;
        const nextDur = cgTimer.phases[cgTimer.idx].sec * 1000;
        cgTimer.phaseEndAt = Date.now() + nextDur - overshoot;
        rem = cgTimer.phaseEndAt - Date.now();
        changedPhase = true;
        playBeep(cgTimer.phases[cgTimer.idx].intensity === 'sprint' ? 1040 : 880, 140, 2);
      } else {
        rem = 0;
        cgTimer.running = false;
        cgTimer.phaseEndAt = null;
        cgTimer.remainingMs = 0;
        changedPhase = true;
        releaseWakeLock();
        playBeep(980, 180, 3);
        showToast('Mølleøkt fullført! Rått jobba!');
        break;
      }
    }
    if(changedPhase) save();
    const secLeft = Math.ceil(rem / 1000);
    if(cgTimer.running && secLeft <= 3 && secLeft >= 1 && cgTimer.lastBeepSec !== secLeft){
      cgTimer.lastBeepSec = secLeft;
      playBeep(560, 55, 1);
    }
    updateCardioGuideUI();
  }

  function updateCardioGuideUI(){
    const box = $('cgPhaseBox');
    if(!box || !cgTimer.phases.length) return;
    const phase = cgTimer.phases[cgTimer.idx];
    const nextPhase = cgTimer.phases[cgTimer.idx + 1] || null;
    const remMs = cgTimer.running && cgTimer.phaseEndAt ? Math.max(0, cgTimer.phaseEndAt - Date.now()) : cgTimer.remainingMs;
    const pct = phase.sec > 0 ? Math.min(100, Math.max(0, (1 - remMs / (phase.sec * 1000)) * 100)) : 100;

    box.className = 'cg-phase-box phase-' + (phase.intensity || 'easy');
    const stepEl = $('cgStepTag');
    const nameEl = $('cgPhaseName');
    const timeEl = $('cgPhaseTimer');
    const metaEl = $('cgPhaseMeta');
    const fillEl = $('cgProgressFill');
    const nextEl = $('cgNextPhase');
    const btnEl = $('cgStartBtn');

    if(stepEl) stepEl.textContent = 'FASE ' + (cgTimer.idx + 1) + ' AV ' + cgTimer.phases.length + ' · INCLINE ' + phase.incline;
    if(nameEl) nameEl.textContent = phase.name;
    if(timeEl) timeEl.textContent = formatMMSS(remMs / 1000);
    if(metaEl) metaEl.textContent = phase.tip || '';
    if(fillEl) fillEl.style.width = pct.toFixed(1) + '%';
    if(nextEl) nextEl.textContent = nextPhase ? ('Neste fase: ' + nextPhase.name + ' (' + formatMMSS(nextPhase.sec) + ' · ' + nextPhase.incline + ')') : 'Siste fase i økten!';
    if(btnEl) btnEl.textContent = cgTimer.running ? 'Pause' : 'Start';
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
        if(!cgTimer.running) cardioGuideOpen = false;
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
        if(!cgTimer.running) cardioGuideOpen = false;
        render();
      });
      cal.appendChild(btn);
    }
    const stats = getMonthStats(year, month);
    $('monthPercent').textContent = stats.training ? Math.round((stats.done / stats.training) * 100) + '%' : '0%';
  }

  function renderExerciseItemHtml(item, checkedMap, extraHtml){
    const isChecked = !!(checkedMap && checkedMap[item.id]);
    const badgeCls = item.badgeClass || 'accent';
    const badgeHtml = item.badge ? '<span class="pill ' + escHtml(badgeCls) + '">' + escHtml(item.badge) + '</span>' : '';
    const pauseHtml = item.pause
      ? '<div class="ex-pause-row"><span class="ex-pause">' + escHtml(item.pause) + '</span>' +
          (item.pauseSec ? '<button type="button" class="pause-quick-btn" data-quick-rest="' + item.pauseSec + '">⏱ Start ' + formatMMSS(item.pauseSec) + '</button>' : '') +
        '</div>'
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
              (extraHtml || '') +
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
        ? (done ? 'Økten er markert som fullført.' : 'Planlagt treningsdag (maks 2 timer).')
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
    const restCard = $('restTimerCard');

    if(plan.type === 'training'){
      toggle.classList.remove('hidden');
      controls.classList.remove('hidden');
      restCard.classList.remove('hidden');
      toggle.disabled = isSick;
      toggle.textContent = isSick ? 'Sykdomsdag' : (done ? 'Angre fullført' : 'Fullfør økt');
      toggle.onclick = function(){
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
      };

      const isHeavy = !isSick && !state.deloadActive && isHeavyDayMode(state, dk);
      $('modeNormalBtn').className = 'seg-btn' + (!isHeavy && !isSick ? ' active' : '');
      $('modeHeavyBtn').className = 'seg-btn' + (isHeavy ? ' active warn-active' : '');
      $('modeHeavyBtn').disabled = !!state.deloadActive || isSick;
      const sickBtn = $('modeSickBtn');
      if(sickBtn){
        sickBtn.className = 'seg-btn' + (isSick ? ' active warn-active' : '');
      }

      const varRow = $('variantControlRow');
      if(plan.hasVariant){
        varRow.classList.remove('hidden');
        $('variantLabel').textContent = plan.variantLabels.title;
        $('variantABtn').textContent = plan.variantLabels.A;
        $('variantBBtn').textContent = plan.variantLabels.B;
        $('variantABtn').className = 'seg-btn' + (plan.variant === 'A' ? ' active' : '');
        $('variantBBtn').className = 'seg-btn' + (plan.variant === 'B' ? ' active' : '');
      } else {
        varRow.classList.add('hidden');
      }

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
            html += renderExerciseItemHtml(it, checkedMap, '');
          });
        } else if(b.kind === 'transition'){
          html += '<div class="transition-card"><b>⚡ ' + escHtml(b.title) + '</b><p>' + escHtml(b.text) + '</p></div>';
        } else if(b.kind === 'cardio'){
          loadCardioGuide(b.cardioTypeId, false);
          const mismatch = cgTimer.running && cgTimer.cardioTypeId && cgTimer.cardioTypeId !== b.cardioTypeId;
          const mismatchBanner = mismatch
            ? '<div class="cg-running-banner"><span>Kjører aktivt: <b>' + escHtml(CARDIO_TYPES[cgTimer.cardioTypeId].short) + '</b></span><button type="button" class="mini-btn" id="cgSwitchTodayBtn">Bytt til ' + escHtml(CARDIO_TYPES[b.cardioTypeId].short) + '</button></div>'
            : '';
          html += '<div class="block-divider"><span>' + escHtml(b.label) + '</span><span>' + escHtml(b.meta) + '</span></div>';
          const guideBtn =
            '<div style="margin-top:8px;">' +
              '<button type="button" class="mini-btn primary" id="toggleCardioGuideBtn">' + (cardioGuideOpen ? 'Skjul mølle-guide ▲' : '▶ Start mølle-guide (intervalltimer)') + '</button>' +
            '</div>' +
            '<div id="cardioGuidePanel" class="cardio-guide' + (cardioGuideOpen ? '' : ' hidden') + '">' +
              mismatchBanner +
              '<div class="cg-phase-box" id="cgPhaseBox">' +
                '<div class="eyebrow" id="cgStepTag"></div>' +
                '<div class="cg-phase-name" id="cgPhaseName"></div>' +
                '<div class="cg-phase-timer" id="cgPhaseTimer">00:00</div>' +
                '<div class="cg-phase-meta" id="cgPhaseMeta"></div>' +
              '</div>' +
              '<div class="cg-progress-track"><div class="cg-progress-fill" id="cgProgressFill"></div></div>' +
              '<div class="cg-next" id="cgNextPhase"></div>' +
              '<div class="cg-controls">' +
                '<button type="button" id="cgPrevBtn">‹ Forrige</button>' +
                '<button type="button" class="primary" id="cgStartBtn">Start</button>' +
                '<button type="button" id="cgNextBtn">Neste ›</button>' +
                '<button type="button" id="cgResetBtn">Nullstill</button>' +
              '</div>' +
            '</div>';
          html += renderExerciseItemHtml(b.item, checkedMap, guideBtn);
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

      $('workoutList').querySelectorAll('[data-quick-rest]').forEach(function(btn){
        btn.addEventListener('click', function(){
          const sec = parseInt(btn.dataset.quickRest, 10);
          if(isFinite(sec) && sec > 0){
            startRestSeconds(sec);
            showToast('Pausetimer startet: ' + formatMMSS(sec));
          }
        });
      });

      const cgToggleBtn = $('toggleCardioGuideBtn');
      if(cgToggleBtn){
        cgToggleBtn.addEventListener('click', function(){
          cardioGuideOpen = !cardioGuideOpen;
          const panel = $('cardioGuidePanel');
          if(panel) panel.classList.toggle('hidden', !cardioGuideOpen);
          cgToggleBtn.textContent = cardioGuideOpen ? 'Skjul mølle-guide ▲' : '▶ Start mølle-guide (intervalltimer)';
          if(cardioGuideOpen) updateCardioGuideUI();
        });
      }
      if($('cgSwitchTodayBtn')){
        $('cgSwitchTodayBtn').addEventListener('click', function(){
          loadCardioGuide(plan.cardioTypeId, true);
          renderWorkout();
        });
      }
      if($('cgStartBtn')) $('cgStartBtn').addEventListener('click', cgToggle);
      if($('cgPrevBtn')) $('cgPrevBtn').addEventListener('click', function(){ cgJumpPhase(cgTimer.idx - 1); });
      if($('cgNextBtn')) $('cgNextBtn').addEventListener('click', function(){ cgJumpPhase(cgTimer.idx + 1); });
      if($('cgResetBtn')) $('cgResetBtn').addEventListener('click', cgReset);
      updateCardioGuideUI();
      updateStopwatchUI();
      updateRestTimerUI();
    } else {
      toggle.classList.add('hidden');
      controls.classList.add('hidden');
      restCard.classList.add('hidden');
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
    const hist = $('history');

    if(plan.type !== 'training'){
      sBox.innerHTML = '<p style="margin-top:8px;">Ingen økt å logge på hviledag.</p>';
      cBox.innerHTML = '';
      accWrap.classList.add('hidden');
      hist.innerHTML = '';
      return;
    }

    const isSick = isSickDay(state, dk);
    if(isSick){
      sBox.innerHTML = '<p style="margin-top:8px;">Logging og progresjon er satt på pause på sykedagen slik at du kan fokusere på å bli frisk.</p>';
      cBox.innerHTML = '';
      accWrap.classList.add('hidden');
      hist.innerHTML = '<div class="history">Status for ' + escHtml(dayLabel(date)) + ': Markert som Syk / Uvel (ikke talt som økt).</div>';
      return;
    }

    const isDeload = !!state.deloadActive;
    const isHeavy = !isDeload && isHeavyDayMode(state, dk);
    const isDone = !!state.done[dk];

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

      const prevText = prevLog
        ? ('Forrige økt (' + shortDateNo(prevLog.date) + '): ' + displayKg(prevLog.kg) + ' kg × ' + prevLog.reps + (prevLog.deload ? ' (deload)' : (prevLog.approved ? ' ✓' : '')))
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
            ? ('2/2 fullført → Neste: ' + displayKg(lift.weight) + ' kg')
            : ('Mål: ' + displayKg(effW) + ' kg · Steg ' + count + '/2' + (isApprovedLogged && !isCountedToday ? ' (venter på Fullfør)' : ''))));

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
            '<input id="kg_' + liftKey + '" inputmode="decimal" placeholder="kg (f.eks. ' + displayKg(effW) + ')" value="' + escHtml(curLog.kg != null ? curLog.kg : '') + '">' +
            '<input id="rp_' + liftKey + '" inputmode="numeric" placeholder="reps (mål ' + m.topReps + ')" value="' + escHtml(curLog.reps != null ? curLog.reps : '') + '">' +
          '</div>' +
          actionButtonsHtml +
        '</div>';
    });

    plan.keyNonStep.forEach(function(item){
      const logId = dk + '|' + item.id;
      const cur = state.keyLogs[logId] || {};
      const prev = getPreviousKeyLog(state, item.id, dk);
      const prevText = prev
        ? ('Forrige økt (' + shortDateNo(prev.date) + '): ' + (prev.kg ? displayKg(prev.kg) + ' kg × ' : '') + (prev.reps || '–') + ' reps')
        : 'Ingen tidligere logg registrert.';

      sHtml +=
        '<div class="log-block">' +
          '<b>' + escHtml(item.name) + '</b>' +
          '<div class="log-prev">' + escHtml(prevText) + '</div>' +
          '<div class="acc-row-inputs">' +
            '<input id="key_kg_' + item.id + '" inputmode="decimal" placeholder="' + escHtml(item.placeholderKg || 'kg') + '" value="' + escHtml(cur.kg || '') + '">' +
            '<input id="key_rp_' + item.id + '" inputmode="text" placeholder="reps (f.eks. 8,8,7)" value="' + escHtml(cur.reps || '') + '">' +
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
        showToast('Logg lagret!');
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
      : ('Ingen tidligere ' + cMeta.short + '-økt logget ennå.');

    const initialPace = toNum(curC.speed) > 0
      ? (displayKg(curC.speed) + ' km/t = ' + speedToPace(curC.speed))
      : 'Skriv inn fart (0–24 km/t) for å se min/km-tempo';

    cBox.innerHTML =
      '<div class="log-block">' +
        '<div class="ex-title-row">' +
          '<b>🏃 Tredemøllelogg · ' + escHtml(cMeta.short) + '</b>' +
          '<span class="pill accent">0–24 km/t · -3 til 18 %</span>' +
        '</div>' +
        '<div class="log-prev">' + escHtml(prevCText) + '</div>' +
        '<div class="pace-readout" id="livePaceReadout">' + escHtml(initialPace) + '</div>' +
        '<div class="log-inputs three-col">' +
          '<input id="cardioSpeed" inputmode="decimal" placeholder="Fart (km/t)" value="' + escHtml(curC.speed != null ? curC.speed : '') + '">' +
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
          paceOut.textContent = 'Skriv inn fart (0–24 km/t) for å se min/km-tempo';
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
        summaryParts.push(LIFT_META[e.lift].short + ': ' + displayKg(e.kg) + ' kg × ' + e.reps + tag);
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

    $('statsKpis').innerHTML =
      '<div class="kpi-box"><b>' + totalDone + '</b><small>Fullførte økter</small></div>' +
      '<div class="kpi-box"><b>' + mPct + '%</b><small>Denne måneden</small></div>' +
      '<div class="kpi-box"><b>' + buildWeeks + '/6</b><small>Bygguker til deload</small></div>';

    const barbellLifts = ['mark', 'kneboy', 'benk', 'smalbenk'];
    let anyEst = false;
    $('e1rmGrid').innerHTML = barbellLifts.map(function(lk){
      const logs = Object.values(state.liftLogs || {})
        .filter(function(e){ return e && e.lift === lk && toNum(e.kg) > 0 && parseInt(e.reps, 10) > 0; });
      let e1rm = 0;
      let isEst = false;
      if(logs.length){
        logs.forEach(function(e){
          const v = calcEpley1RM(e.kg, e.reps);
          if(v > e1rm) e1rm = v;
        });
      } else {
        e1rm = calcEpley1RM(state.lifts[lk].weight, LIFT_META[lk].topReps);
        isEst = true;
        anyEst = true;
      }
      return '<div class="e1rm-item"><span>' + escHtml(LIFT_META[lk].short) + ' (1RM)</span><b>' + displayKg(e1rm) + ' kg' + (isEst ? '*' : '') + '</b></div>';
    }).join('');

    const fn = $('e1rmFootnote');
    if(fn) fn.classList.toggle('hidden', !anyEst);

    $('statsTabStrength').className = 'seg-btn' + (statsMode === 'strength' ? ' active' : '');
    $('statsTabCardio').className = 'seg-btn' + (statsMode === 'cardio' ? ' active' : '');

    const sel = $('statsSelect');
    if(statsMode === 'strength'){
      if(LIFT_ORDER.indexOf(statsSelection) === -1) statsSelection = 'mark';
      sel.innerHTML = LIFT_ORDER.map(function(lk){
        return '<option value="' + lk + '"' + (statsSelection === lk ? ' selected' : '') + '>' + escHtml(LIFT_META[lk].name) + ' (Estimert 1RM / Toppvekt)</option>';
      }).join('');

      const points = Object.values(state.liftLogs || {})
        .filter(function(e){ return e && e.lift === statsSelection && toNum(e.kg) > 0; })
        .sort(function(a, b){ return a.date.localeCompare(b.date); })
        .map(function(e){
          const reps = parseInt(e.reps, 10);
          const val = (statsSelection !== 'dips' && reps > 0) ? calcEpley1RM(e.kg, reps) : toNum(e.kg);
          return { date: e.date, value: Math.round(val * 10) / 10 };
        });

      const unit = statsSelection === 'dips' ? '+kg' : 'kg (1RM)';
      $('statsChartWrap').innerHTML = buildSvgChart(points, unit, LIFT_META[statsSelection].short);
    } else {
      const cKeys = Object.keys(CARDIO_TYPES);
      if(cKeys.indexOf(statsSelection) === -1) statsSelection = 'intervaller4x4';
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
    showToast('Vekter og stegstatus oppdatert!');
  }

  function openSettings(){
    $('settingsBackdrop').hidden = false;
    $('settingsPanel').hidden = false;
    $('videoToggle').checked = !!state.videoOn;
    $('deloadToggle').checked = !!state.deloadActive;
    $('soundToggle').checked = !!state.soundOn;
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

  function ensureSickButtonInControls(){
    const heavyBtn = $('modeHeavyBtn');
    if(!heavyBtn || !heavyBtn.parentElement) return;
    if(!$('modeSickBtn')){
      const btn = document.createElement('button');
      btn.id = 'modeSickBtn';
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.textContent = 'Syk / Uvel';
      heavyBtn.parentElement.appendChild(btn);
    }
  }

  function ensureWorkoutJumpButton(){
    const topActions = document.querySelector('.top-actions');
    if(!topActions || $('workoutJumpBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'workoutJumpBtn';
    btn.type = 'button';
    btn.className = 'icon-btn';
    btn.title = 'Gå til økt';
    btn.setAttribute('aria-label', 'Gå til økt');
    btn.textContent = '🏋️';
    topActions.insertBefore(btn, topActions.firstChild);
    btn.addEventListener('click', function(){
      const sec = $('workoutSection');
      if(sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth' });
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
      ensureWorkoutJumpButton();
      ensureSickButtonInControls();

      $('prevMonth').addEventListener('click', function(){ view = new Date(view.getFullYear(), view.getMonth() - 1, 1, 12); renderCalendar(); });
      $('nextMonth').addEventListener('click', function(){ view = new Date(view.getFullYear(), view.getMonth() + 1, 1, 12); renderCalendar(); });
      $('todayBtn').addEventListener('click', function(){ selected = new Date(); view = new Date(selected.getFullYear(), selected.getMonth(), 1, 12); if(!cgTimer.running) cardioGuideOpen = false; render(); });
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
      if($('modeSickBtn')){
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
      }

      $('variantABtn').addEventListener('click', function(){
        state.variantOverride[keyOf(selected)] = 'A';
        save();
        renderWorkout();
      });
      $('variantBBtn').addEventListener('click', function(){
        state.variantOverride[keyOf(selected)] = 'B';
        save();
        renderWorkout();
      });

      $('swStartBtn').addEventListener('click', toggleStopwatch);
      $('swResetBtn').addEventListener('click', resetStopwatch);

      $('restToggleBtn').addEventListener('click', toggleRestTimer);
      $('restPlusBtn').addEventListener('click', function(){ addRestSeconds(15); });
      $('restResetBtn').addEventListener('click', resetRestTimer);
      $('restPresets').querySelectorAll('[data-rest]').forEach(function(btn){
        btn.addEventListener('click', function(){ startRestSeconds(parseInt(btn.dataset.rest, 10)); });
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
      $('soundToggle').addEventListener('change', function(e){
        state.soundOn = e.target.checked;
        save();
        if(state.soundOn) playBeep(740, 80, 1);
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

      if(cgTimer.running) requestWakeLock();

      if(tickInterval) clearInterval(tickInterval);
      tickInterval = setInterval(function(){
        if(state.stopwatch && state.stopwatch.running) updateStopwatchUI();
        if(restTimer.running) updateRestTimerUI();
        if(cgTimer.running) tickCardioGuide();
      }, 250);

      document.addEventListener('visibilitychange', function(){
        if(document.visibilityState === 'visible'){
          updateStopwatchUI();
          updateRestTimerUI();
          if(cgTimer.running){
            tickCardioGuide();
            requestWakeLock();
          }
        }
      });

      if('serviceWorker' in navigator){
        navigator.serviceWorker.register('./sw.js?v=82').then(function(reg){
          if(reg && reg.update) reg.update();
        }).catch(function(){});
      }
    } catch(err){
      console.error('Styrkeplan v8.2 init error:', err);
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
