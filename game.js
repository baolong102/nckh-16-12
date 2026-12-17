/**
 * game.js
 * Bộ điều phối ELECTRO-QUEST 3D (Đấu trường Tĩnh điện: Phá giáp Ngụy biện)
 * - Vòng lặp 4 pha: Scan -> Lab Crafting (POE + 3D) -> Bẫy AI & Combo Phá Giáp -> Pha Hóa Cuồng & Kết liễu
 * - Ghi nhật kí hành vi (Telemetry) & xuất file .csv Rubric 4 mức độ (TC1-TC4) cho SPSS 26.0
 */

(function () {
  'use strict';

  const { LAW_CARDS, DUNGEONS } = window.ELECTRO_DATA;
  const audio = new window.LabAudio();
  const arena3d = new window.Arena3D(document.getElementById('webglCanvas'));

  const isLikelyMobile =
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 768;

  const state = {
    studentId: '',
    deviceMode: isLikelyMobile ? 'mobile' : 'desktop', // 'desktop' | 'mobile'
    learningMode: 'intro', // 'intro' (Mở đầu bài học) | 'review' (Củng cố sau bài học)
    sessionUid: 'S_' + Date.now().toString(36).toUpperCase(),
    dungeonIdx: 0,
    enemyIdx: 0,
    phase: 1, // 1: Scan, 2: Lab Crafting, 3: Sidekick & Combo, 4: Enrage & Finisher
    playerHp: 100,
    enemyHp: 100,
    simParams: {},
    prevSimParams: {},
    isAnimatingStep: false,
    isAttacking: false,
    attackLockUntil: 0,
    teacherUnlockedAll: false,
    inlineQaMode: null, // null | 'refute' | 'taunt' | 'finisher'
    poeChoice: null,
    ammoReady: false,
    ammoText: '',
    selectedLawId: null,
    sidekickHandled: false,
    comboAttempts: 0,
    scaffoldLevel: 0,
    isEnraged: false,
    lastBookRef: '',

    // Theo dõi tiến trình học tập (Mạnh / Yếu theo 5 chuyên đề chuẩn đồng bộ Firebase & Dashboard)
    mastery: {
      coulomb: { label: 'Định luật Coulomb & Điện môi', ok: 0, err: 0 },
      field: { label: 'Cường độ điện trường E = F/|q|', ok: 0, err: 0 },
      superposition: { label: 'Nguyên lý chồng chất điện trường', ok: 0, err: 0 },
      trajectory: { label: 'Quỹ đạo hạt mang điện trong ĐT đều', ok: 0, err: 0 },
      capacitor: { label: 'Tụ điện & Năng lượng tụ điện', ok: 0, err: 0 }
    },

    // Điểm & Telemetry chống nhiễu dữ liệu thử-sai cho nghiên cứu
    dungeonScores: [0, 0, 0],
    firstAttemptScores: [null, null, null],
    dungeonLogs: [],
    clearedDungeons: new Set(),
    phaseStartMs: Date.now(),
    telemetry: {
      scanMistakes: 0,
      simRuns: 0,
      poeCorrect: false,
      sidekickTrapped: false,
      comboFirstTry: false,
      enrageCleared: false,
      bossErrors: 0,
      retries: 0,
      hintsUsed: 0,
      fastGuesses: 0,
      totalThinkSec: 0
    }
  };

  const el = {
    appShell: document.getElementById('appShell'),
    activeModePill: document.getElementById('activeModePill'),
    totalScoreVal: document.getElementById('totalScoreVal'),
    dungeonTabs: document.getElementById('dungeonTabs'),
    playerIdTag: document.getElementById('playerIdTag'),
    playerHpText: document.getElementById('playerHpText'),
    playerHpBar: document.getElementById('playerHpBar'),
    playerHpDelay: document.getElementById('playerHpDelay'),
    enemyCardHud: document.getElementById('enemyCardHud'),
    enemyNameTag: document.getElementById('enemyNameTag'),
    enemyHpText: document.getElementById('enemyHpText'),
    enemyHpBar: document.getElementById('enemyHpBar'),
    enemyHpDelay: document.getElementById('enemyHpDelay'),
    enemyShieldRow: document.getElementById('enemyShieldRow'),
    phasePill: document.getElementById('phasePill'),

    phaseDock: document.getElementById('phaseDock'),
    arenaToast: document.getElementById('arenaToast'),
    resetCamBtn: document.getElementById('resetCamBtn'),

    sensorGrid: document.getElementById('sensorGrid'),
    simControls: document.getElementById('simControls'),
    runSimBtn: document.getElementById('runSimBtn'),

    ammoStatusBadge: document.getElementById('ammoStatusBadge'),
    ammoCardSlot: document.getElementById('ammoCardSlot'),
    ammoCardText: document.getElementById('ammoCardText'),
    lawDeck: document.getElementById('lawDeck'),

    switchDeviceBtn: document.getElementById('switchDeviceBtn'),
    masteryBtn: document.getElementById('masteryBtn'),
    scaffoldBtn: document.getElementById('scaffoldBtn'),
    soundBtn: document.getElementById('soundBtn'),
    labBadgeBtn: document.querySelector('.lab-badge'),
    menuBtn: document.getElementById('menuBtn'),
    teacherStatsBtn: document.getElementById('teacherStatsBtn'),
    teacherAuthModal: document.getElementById('teacherAuthModal'),
    closeTeacherAuthBtn: document.getElementById('closeTeacherAuthBtn'),
    confirmTeacherPassBtn: document.getElementById('confirmTeacherPassBtn'),
    teacherPassInput: document.getElementById('teacherPassInput'),
    teacherPassError: document.getElementById('teacherPassError'),
    pauseMenuModal: document.getElementById('pauseMenuModal'),
    closePauseMenuBtn: document.getElementById('closePauseMenuBtn'),
    lawDrawerBtn: document.getElementById('lawDrawerBtn'),
    lawDrawer: document.getElementById('lawDrawer'),
    closeLawDrawerBtn: document.getElementById('closeLawDrawerBtn'),

    introModal: document.getElementById('introModal'),
    deviceSelector: document.getElementById('deviceSelector'),
    modeSelector: document.getElementById('modeSelector'),
    studentIdInput: document.getElementById('studentIdInput'),
    startGameBtn: document.getElementById('startGameBtn'),

    masteryModal: document.getElementById('masteryModal'),
    closeMasteryBtn: document.getElementById('closeMasteryBtn'),
    masteryList: document.getElementById('masteryList'),
    masterySummaryText: document.getElementById('masterySummaryText'),

    dialogModal: document.getElementById('dialogModal'),
    dialogBadge: document.getElementById('dialogBadge'),
    closeDialogBtn: document.getElementById('closeDialogBtn'),
    dialogQuote: document.getElementById('dialogQuote'),
    dialogBody: document.getElementById('dialogBody'),

    resultModal: document.getElementById('resultModal'),
    resultEyebrow: document.getElementById('resultEyebrow'),
    resultTitle: document.getElementById('resultTitle'),
    resultStats: document.getElementById('resultStats'),
    rubricPreview: document.getElementById('rubricPreview'),
    retryDungeonBtn: document.getElementById('retryDungeonBtn'),
    nextDungeonBtn: document.getElementById('nextDungeonBtn'),

    configModal: document.getElementById('configModal'),
    firebaseUrlInput: document.getElementById('firebaseUrlInput'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    teacherUnlockBtn: document.getElementById('teacherUnlockBtn'),
    teacherExportCsvBtn: document.getElementById('teacherExportCsvBtn'),
    clearKeyBtn: document.getElementById('clearKeyBtn'),
    closeConfigBtn: document.getElementById('closeConfigBtn'),
    saveConfigBtn: document.getElementById('saveConfigBtn')
  };

  function isAttackLocked() {
    return state.isAttacking || Date.now() < state.attackLockUntil;
  }

  function syncCameraForDevice() {
    if (!arena3d || !arena3d.camera) return;
    if (state.deviceMode === 'mobile') {
      const isPortrait = window.innerWidth < window.innerHeight;
      arena3d.camera.fov = isPortrait ? 64 : 48;
      arena3d.camTarget.set(isPortrait ? -0.35 : 0.0, isPortrait ? 0.35 : 1.4, -1.35);
    } else {
      arena3d.camera.fov = 44;
      arena3d.camTarget.set(0.0, 1.9, -1.35);
    }
    arena3d.camera.updateProjectionMatrix();
    arena3d._updateCameraPos(0, 0);
  }

  function applyDeviceMode(mode) {
    state.deviceMode = mode === 'mobile' ? 'mobile' : 'desktop';
    document.body.classList.toggle('is-mobile-ui', state.deviceMode === 'mobile');
    if (el.appShell) el.appShell.dataset.device = state.deviceMode;
    if (el.deviceSelector) {
      el.deviceSelector.querySelectorAll('.device-card').forEach((card) => {
        card.classList.toggle('is-selected', card.dataset.device === state.deviceMode);
      });
    }
    if (el.switchDeviceBtn) {
      el.switchDeviceBtn.textContent =
        state.deviceMode === 'mobile' ? 'Giao diện: Điện thoại' : 'Giao diện: Máy tính';
    }
    if (typeof arena3d.setPerformanceMode === 'function') {
      arena3d.setPerformanceMode(state.deviceMode === 'mobile');
    }
    syncCameraForDevice();
    arena3d.resize();
  }

  function currentDungeon() {
    return DUNGEONS[state.dungeonIdx];
  }

  function currentEnemy() {
    return currentDungeon().enemies[state.enemyIdx];
  }

  function renderMathIn(root) {
    if (!root || typeof window.renderMathInElement !== 'function') return;
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false,
        strict: false
      });
    } catch (_) {}
  }

  function toast(msg, isError) {
    const iconSvg = isError
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;vertical-align:-2px;margin-right:6px"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;vertical-align:-2px;margin-right:6px"><polyline points="20 6 9 17 4 12"/></svg>';
    el.arenaToast.innerHTML = `${iconSvg}<span>${msg}</span>`;
    renderMathIn(el.arenaToast);
    el.arenaToast.classList.toggle('is-error', !!isError);
    el.arenaToast.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.arenaToast.classList.add('hidden'), 3400);
  }

  function getFirebaseUrl() {
    return (
      localStorage.getItem('eq_firebase_url') ||
      'https://vatly11-hue-default-rtdb.asia-southeast1.firebasedatabase.app'
    ).trim().replace(/\/+$/, '');
  }

  function syncProgressToFirebase() {
    const dbUrl = getFirebaseUrl();
    if (!dbUrl || !state.studentId) return;
    const safeId = state.studentId.replace(/[^a-zA-Z0-9_-]/g, '_') || state.sessionUid;
    const payload = {
      studentId: state.studentId,
      deviceMode: state.deviceMode,
      learningMode: state.learningMode,
      dungeonIdx: state.dungeonIdx,
      totalScore: state.dungeonScores.reduce((a, b) => a + b, 0),
      mastery: state.mastery,
      updatedAt: new Date().toISOString()
    };
    fetch(`${dbUrl}/students/${safeId}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  }

  function getDetailedStepLabel() {
    const d = currentDungeon();
    const en = currentEnemy();
    const phaseNames = {
      1: 'Bước 1: Đọc số liệu',
      2: 'Bước 2: Thí nghiệm 3D',
      3: state.sidekickHandled ? 'Bước 3: Chọn định luật' : 'Bước 3: Phản biện',
      4: 'Bước 4: Đổi trạng thái Đóng K'
    };
    return `Màn ${state.dungeonIdx + 1} – ${en ? en.name : d.title} – ${phaseNames[state.phase] || 'Đang chơi'}`;
  }

  function computeCompletionPct() {
    // 5 thử thách tổng cộng (Màn 1: 2, Màn 2: 2, Màn 3: 1)
    let flatIdx = 0;
    for (let i = 0; i < state.dungeonIdx; i++) flatIdx += DUNGEONS[i].enemies.length;
    flatIdx += state.enemyIdx;
    const stepFrac = Math.max(0, Math.min(0.95, (state.phase - 1) / 3.2));
    return Math.min(99, Math.round(((flatIdx + stepFrac) / 5) * 100));
  }

  function recordTopicOutcome(topicId, isCorrect, meta = {}) {
    const t = state.mastery[topicId];
    if (!t) return;
    if (isCorrect) t.ok += 1;
    else t.err += 1;
    try {
      localStorage.setItem('eq_mastery_' + (state.studentId || 'guest'), JSON.stringify(state.mastery));
    } catch (_) {}
    syncProgressToFirebase();
    if (window.GameDB && window.GameDB.sessionId) {
      const en = currentEnemy();
      const elapsedSec = Math.max(0.5, Number(((Date.now() - (state.phaseStartMs || Date.now())) / 1000).toFixed(1)));
      window.GameDB.logAction({
        levelId: `${en.id}_p${state.phase}`,
        stepLabel: getDetailedStepLabel(),
        topicId: topicId,
        timeOnTask: elapsedSec,
        attemptsCount: meta.attemptsCount || state.comboAttempts || 1,
        isCorrect: Boolean(isCorrect),
        wrongInput: isCorrect ? '' : (meta.wrongAnswer || `err_${en.id}_p${state.phase}`),
        feedbackShown: isCorrect ? '' : (meta.feedbackShown || ''),
        hintUsed: state.telemetry.hintsUsed,
        postHintSuccess: state.telemetry.hintsUsed > 0 ? Boolean(isCorrect) : null,
        firstTryCorrect: Boolean(isCorrect) && (meta.attemptsCount || 1) === 1 && state.telemetry.bossErrors === 0,
        simInteractionsBefore: state.telemetry.simRuns || 0,
        isTrap: Boolean(meta.isTrap),
        currentScore: state.dungeonScores.reduce((a, b) => a + b, 0),
        currentHp: state.playerHp,
        completionPct: computeCompletionPct()
      });
      state.phaseStartMs = Date.now();
    }
  }

  function renderMasteryModal() {
    const items = Object.values(state.mastery);
    const strong = [];
    const weak = [];
    el.masteryList.innerHTML = items.map((m) => {
      const total = m.ok + m.err;
      const pct = total === 0 ? 0 : Math.round((m.ok / total) * 100);
      let tag = 'Chưa làm';
      let color = '#94A3B8';
      if (total > 0 && pct >= 75) {
        tag = 'Điểm mạnh';
        color = '#10B981';
        strong.push(m.label);
      } else if (total > 0) {
        tag = 'Cần củng cố';
        color = '#F59E0B';
        weak.push(m.label);
      }
      return `
        <div class="mastery-row">
          <div class="mastery-head">
            <span>${m.label}</span>
            <span style="color:${color}">${tag} (${m.ok}/${total})</span>
          </div>
          <div class="mastery-bar"><div class="mastery-fill" style="width:${pct}%;background:${color}"></div></div>
        </div>
      `;
    }).join('');
    el.masterySummaryText.textContent = strong.length || weak.length
      ? `Mạnh: ${strong.join(', ') || 'Đang cập nhật'} | Cần rèn thêm: ${weak.join(', ') || 'Chưa có'}`
      : 'Hoàn thành các câu hỏi trong game để hệ thống đánh giá tự động điểm mạnh và điểm yếu.';
  }

  /* Trộn thứ tự phương án trả lời để chống thiên kiến vị trí (Position Bias) */
  const fmtVn = (v, d = 1) => Number(v).toFixed(d).replace('.', ',');

  function shuffleChoices(options, correctIdx, wrongFeedback = []) {
    const items = options.map((text, idx) => ({
      text,
      isCorrect: idx === correctIdx,
      fb: (wrongFeedback && wrongFeedback[idx]) || ''
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return {
      options: items.map((x) => x.text),
      feedback: items.map((x) => x.fb),
      correctIdx: items.findIndex((x) => x.isCorrect)
    };
  }

  function saveProgressToStorage() {
    try {
      const payload = {
        studentId: state.studentId,
        sessionUid: state.sessionUid,
        dungeonIdx: state.dungeonIdx,
        enemyIdx: state.enemyIdx,
        dungeonScores: state.dungeonScores,
        firstAttemptScores: state.firstAttemptScores,
        dungeonLogs: state.dungeonLogs,
        clearedDungeons: Array.from(state.clearedDungeons)
      };
      localStorage.setItem('eq3d_save_v1', JSON.stringify(payload));
    } catch (_) {}
  }

  function getApiKey() {
    try {
      return (sessionStorage.getItem('eq_gemini_key') || '').trim();
    } catch (_) {
      return '';
    }
  }

  /* ==================== CẬP NHẬT HUD & CẢM BIẾN THỜI GIAN THỰC ==================== */
  function updateHud() {
    const enemy = currentEnemy();
    if (el.appShell) el.appShell.dataset.theme = `boss-${state.dungeonIdx + 1}`;
    if (el.activeModePill) {
      el.activeModePill.textContent = state.learningMode === 'intro' ? 'Mở đầu' : 'Củng cố';
    }
    el.playerIdTag.textContent = state.studentId ? state.studentId.toUpperCase() : 'CHIẾN BINH';
    el.playerHpText.textContent = `${state.playerHp} / 100 HP`;
    const pPct = `${Math.max(0, state.playerHp)}%`;
    el.playerHpBar.style.width = pPct;
    if (el.playerHpDelay) el.playerHpDelay.style.width = pPct;

    el.enemyNameTag.textContent = enemy.name.toUpperCase();
    el.enemyHpText.textContent = `${state.enemyHp} / ${enemy.maxHp} HP`;
    const ePct = `${Math.max(0, (state.enemyHp / enemy.maxHp) * 100)}%`;
    el.enemyHpBar.style.width = ePct;
    if (el.enemyHpDelay) el.enemyHpDelay.style.width = ePct;
    el.enemyCardHud.classList.toggle('is-enraged', state.isEnraged);

    // Hiển thị lớp Lá chắn
    const shieldsLeft = state.enemyHp > 0 ? (enemy.shields === 2 ? (state.enemyHp > 100 ? 2 : 1) : 1) : 0;
    el.enemyShieldRow.innerHTML = '<span class="shield-tag">LÁ CHẮN</span>';
    for (let i = 0; i < enemy.shields; i++) {
      const pip = document.createElement('span');
      pip.className = 'shield-pip' + (i < shieldsLeft ? ' is-on' : '');
      el.enemyShieldRow.appendChild(pip);
    }

    const phaseNames = {
      1: 'BƯỚC 1: ĐỌC SỐ LIỆU',
      2: 'BƯỚC 2: THÍ NGHIỆM 3D',
      3: 'BƯỚC 3: CHỌN ĐỊNH LUẬT',
      4: 'BƯỚC 4: ĐỔI TRẠNG THÁI'
    };
    if (el.phasePill.textContent !== phaseNames[state.phase]) {
      el.phasePill.classList.remove('is-pulse');
      void el.phasePill.offsetWidth;
      el.phasePill.classList.add('is-pulse');
    }
    el.phasePill.textContent = phaseNames[state.phase];
    el.phasePill.classList.toggle('is-enrage', state.phase === 4);

    const totalScore = state.dungeonScores.reduce((a, b) => a + b, 0);
    el.totalScoreVal.textContent = String(totalScore);

    // Cập nhật tab Màn chơi & khóa tuyến tính Màn 1 -> Màn 2 -> Màn 3
    el.dungeonTabs.querySelectorAll('.d-tab').forEach((tab, idx) => {
      const unlocked = state.teacherUnlockedAll || idx === 0 || state.clearedDungeons.has(idx - 1) || state.clearedDungeons.has(idx);
      tab.classList.toggle('is-active', idx === state.dungeonIdx);
      tab.classList.toggle('is-cleared', state.clearedDungeons.has(idx));
      tab.classList.toggle('is-locked', !unlocked);
    });

    // Cập nhật Nền tảng kiến thức đã đo
    el.ammoCardSlot.classList.toggle('is-empty', !state.ammoReady);
    el.ammoCardSlot.classList.toggle('is-ready', state.ammoReady);
    el.ammoStatusBadge.textContent = state.ammoReady ? 'Đã xác nhận' : 'Chưa đo';
    el.ammoCardText.innerHTML = state.ammoReady
      ? `<div style="font-size:14.5px;font-weight:700;color:#F8FAFC">${state.ammoText}</div><div style="font-size:13px;line-height:1.5;color:#D1FAE5;margin-top:6px;font-weight:500">${enemy.bookRef || ''}</div>`
      : 'Chỉnh thông số ở bảng Điều khiển để đo trực tiếp.';
    renderMathIn(el.ammoCardSlot);

    const needsSimAction =
      (state.phase === 2 && state.poeChoice !== null && !enemy.requireParams(state.simParams)) ||
      (state.phase === 4 && !state.ammoReady);
    const ctrlPanel = el.simControls && el.simControls.closest('.panel-block');
    if (ctrlPanel) ctrlPanel.classList.toggle('is-needs-action', needsSimAction);
    el.runSimBtn.classList.remove('is-guided');
    el.runSimBtn.disabled = state.isAnimatingStep;

    const isSpotlight =
      (state.phase === 3 && state.sidekickHandled && state.ammoReady && state.enemyHp > 0 && !isAttackLocked()) ||
      (state.phase === 4 && state.ammoReady && !state._waitingPhase4Observe && state.enemyHp > 0 && !isAttackLocked());
    document.body.classList.toggle('is-combo-spotlight', isSpotlight);
    if (isSpotlight) {
      document.body.classList.remove('is-lab-spotlight', 'is-observe-spotlight');
    } else {
      const showLabSpotlight = needsSimAction && !document.body.classList.contains('is-observe-spotlight') && state.enemyHp > 0;
      document.body.classList.toggle('is-lab-spotlight', showLabSpotlight);
    }
    document.body.classList.toggle('is-law-open', !!(el.lawDrawer && !el.lawDrawer.classList.contains('hidden')));

    if (window.GameDB && window.GameDB.sessionId) {
      const stepLbl = getDetailedStepLabel();
      if (window.GameDB._lastStepSent !== stepLbl) {
        window.GameDB._lastStepSent = stepLbl;
        window.GameDB.updateStep(stepLbl, computeCompletionPct());
      }
    }
  }

  function renderSensors(overrideParams) {
    const en = currentEnemy();
    const p = overrideParams || state.simParams;
    const cells = [];

    if (en.id === 'coulomb_mirror') {
      const fRel = fmtVn(144 / (p.epsilon * p.r * p.r), 2);
      cells.push({ k: 'Điện tích cố định', v: '$q_1 = +2\\,\\mu\\text{C} \\;|\\; q_2 = -8\\,\\mu\\text{C}$', wide: true });
      cells.push({ k: 'Khoảng cách $r$', v: `${fmtVn(p.r, 1)} m` });
      cells.push({ k: 'Điện môi $\\varepsilon$', v: `${Math.round(p.epsilon)}` });
      cells.push({ k: 'Độ lớn $|\\overrightarrow{F_{12}}|$', v: `${fRel} mN` });
      cells.push({ k: 'Độ lớn $|\\overrightarrow{F_{21}}|$', v: `${fRel} mN` });
    } else if (en.id === 'field_phantom') {
      const eNum = 36 / (p.r * p.r);
      const eVal = fmtVn(eNum, 1);
      const fVal = p.qProbe === 0 ? '0,0' : fmtVn(eNum * Math.abs(p.qProbe), 1);
      cells.push({ k: 'Điện tích nguồn', v: '$Q = +4\\,\\mu\\text{C} \\;|\\; \\varepsilon = 1$', wide: true });
      cells.push({ k: 'Điện tích thử $q$', v: `${p.qProbe} nC` });
      cells.push({ k: 'Vị trí đo', v: `${fmtVn(p.r, 1)} $r_0$` });
      cells.push({ k: 'Lực điện $F$', v: `${fVal} μN` });
      cells.push({ k: 'Cường độ $E$', v: `${eVal} kV/m` });
    } else if (en.id === 'superposition_knight') {
      const safeCm = Math.abs(Math.abs(p.probeX) - 4) < 0.3 ? (p.probeX >= 0 ? 4.5 : -4.5) : p.probeX;
      const r1 = Math.abs(safeCm - -4);
      const r2 = Math.abs(safeCm - 4);
      const d1 = Math.sign(safeCm - -4);
      const d2 = -Math.sign(safeCm - 4);
      // E = k|q| / r^2 với |q| = 1,8 nC, r tính bằng cm => E = 162 / r^2 (kV/m)
      const eNet = fmtVn(d1 * (162 / (r1 * r1)) + d2 * (162 / (r2 * r2)), 1);
      const dirText = safeCm > -4 && safeCm < 4
        ? '$\\overrightarrow{E_1} \\uparrow\\uparrow \\overrightarrow{E_2}$ (Cùng chiều)'
        : '$\\overrightarrow{E_1} \\uparrow\\downarrow \\overrightarrow{E_2}$ (Ngược chiều)';
      cells.push({ k: 'Hai nguồn cố định', v: '$q_1 = +1{,}8\\text{ nC} \\;|\\; q_2 = -1{,}8\\text{ nC}$', wide: true });
      cells.push({ k: 'Tọa độ $M$', v: `${fmtVn(safeCm, 1)} cm` });
      cells.push({ k: '$r_1 / r_2$', v: `${fmtVn(r1, 1)} / ${fmtVn(r2, 1)} cm` });
      cells.push({ k: 'Quan hệ vectơ', v: state.phase >= 3 || state.ammoReady ? dirText : 'Chỉnh để đo' });
      cells.push({ k: '$E$ tổng hợp', v: state.phase >= 3 || state.ammoReady ? `${eNet} kV/m` : '— kV/m' });
    } else if (en.id === 'trajectory_gunner') {
      const deflect = fmtVn((p.U / 200) * (p.topSign > 0 ? 1 : -1) * 2.0, 1);
      cells.push({ k: 'Thông số ống phóng', v: 'Hạt $e^- \\;|\\; d = 2{,}0\\text{ cm} \\;|\\; L = 5{,}2\\text{ cm}$', wide: true });
      cells.push({ k: 'Bản trên', v: p.topSign > 0 ? 'Dương $(+)$' : 'Âm $(-)$' });
      cells.push({ k: 'Hiệu điện thế $U$', v: `${p.U} V` });
      cells.push({ k: 'Quỹ đạo hạt $e^-$', v: 'Nhánh Parabol' });
      cells.push({ k: 'Độ lệch đầu ra', v: `${deflect} cm` });
    } else if (en.id === 'sophos_capacitor') {
      const cNum = (p.epsilon * 10) / p.dScale;
      const C = fmtVn(cNum, 1);
      const lockedQ = typeof p.lockedQ === 'number' ? p.lockedQ : 1000;
      const U = p.kClosed ? 100 : Math.round(lockedQ / cNum);
      const Q = p.kClosed ? Math.round(cNum * 100) : lockedQ;
      const W = Math.round((0.5 * cNum * U * U) / 1000);
      cells.push({ k: 'Thông số ban đầu', v: '$C_0 = 10{,}0\\text{ nF} \\;|\\; U_0 = 100\\text{ V}$', wide: true });
      cells.push({ k: 'Khóa $K$', v: p.kClosed ? 'ĐÓNG | $U=100\\text{ V}$' : 'NGẮT | $Q=\\text{const}$' });
      cells.push({ k: 'Điện dung $C$', v: `${C} nF` });
      cells.push({ k: 'Điện tích $Q$', v: `${Q} nC` });
      cells.push({ k: '$U$ | Năng lượng $W$', v: `${U} V | ${W} μJ` });
    }

    el.sensorGrid.innerHTML = cells
      .map((c, idx) => {
        if (c.wide) {
          return `<div class="sensor-cell sensor-cell--wide"><span class="sensor-k">${c.k}</span><span class="sensor-v sensor-v--fixed">${c.v}</span></div>`;
        }
        const numMatch = String(c.v).replace(',', '.').match(/-?\d+(\.\d+)?/);
        const mag = numMatch ? Math.min(100, Math.max(12, Math.abs(parseFloat(numMatch[0])) * (idx === 1 ? 18 : 0.8))) : 45;
        return `<div class="sensor-cell"><span class="sensor-k">${c.k}</span><span class="sensor-v">${c.v}</span><div class="sensor-meter"><div class="sensor-meter-fill" style="width:${mag}%"></div></div></div>`;
      })
      .join('');
    renderMathIn(el.sensorGrid);
  }

  function triggerObserveSpotlight(durMs = 1600) {
    if (document.body.classList.contains('is-combo-spotlight')) return;
    document.body.classList.remove('is-lab-spotlight');
    document.body.classList.add('is-observe-spotlight');
    clearTimeout(triggerObserveSpotlight._t);
    triggerObserveSpotlight._t = setTimeout(() => {
      document.body.classList.remove('is-observe-spotlight');
      updateHud();
    }, durMs);
  }

  function renderSimControls() {
    const en = currentEnemy();
    el.simControls.innerHTML = '';

    en.controls.forEach((ctrl) => {
      const box = document.createElement('div');
      box.className = 'ctrl-box';

      if (ctrl.type === 'slider') {
        box.innerHTML = `
          <div class="ctrl-row">
            <span>${ctrl.label}</span>
            <span class="ctrl-val">${state.simParams[ctrl.key]} ${ctrl.unit}</span>
          </div>
          <input type="range" class="sim-slider" min="${ctrl.min}" max="${ctrl.max}" step="${ctrl.step}" value="${state.simParams[ctrl.key]}" />
        `;
        const valSpan = box.querySelector('.ctrl-val');
        const slider = box.querySelector('.sim-slider');
        slider.addEventListener('input', () => {
          state.simParams[ctrl.key] = Number(slider.value);
          valSpan.innerHTML = `${slider.value} ${ctrl.unit}`;
          renderMathIn(valSpan);
          const ratio = (Number(slider.value) - Number(ctrl.min)) / Math.max(0.001, Number(ctrl.max) - Number(ctrl.min));
          if (typeof audio.playSliderTick === 'function') audio.playSliderTick(ratio);
          state.telemetry.simRuns += 1;
          if (window.GameDB) window.GameDB.recordSimInteraction(ctrl.key);
          triggerObserveSpotlight(1600);
          sync3DAndSensors();
          clearTimeout(renderSimControls._progT);
          renderSimControls._progT = setTimeout(checkRealtimeLabProgression, 650);
        });
      } else if (ctrl.type === 'toggle') {
        box.innerHTML = `<div class="ctrl-row"><span>${ctrl.label}</span></div><div class="toggle-pair"></div>`;
        const pair = box.querySelector('.toggle-pair');
        ctrl.options.forEach((opt) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tgl-btn' + (state.simParams[ctrl.key] === opt.val ? ' is-active' : '');
          b.textContent = opt.label;
          b.addEventListener('click', () => {
            audio.playSwitch();
            // Bảo toàn điện tích Q khi chuyển từ Đóng K -> Ngắt K ở Boss Tụ điện
            if (en.id === 'sophos_capacitor' && ctrl.key === 'kClosed') {
              const curC = (state.simParams.epsilon * 10) / state.simParams.dScale;
              if (state.simParams.kClosed === true && opt.val === false) {
                state.simParams.lockedQ = Math.round(curC * 100);
              }
            }
            state.simParams[ctrl.key] = opt.val;
            state.telemetry.simRuns += 1;
            if (window.GameDB) window.GameDB.recordSimInteraction(ctrl.key);
            if (en.id === 'coulomb_mirror' && ctrl.key === 'epsilon') {
              if (opt.val > 1) {
                state.simParams._liquidLevel = 0;
                triggerObserveSpotlight(2600);
                renderSimControls();
                sync3DAndSensors();
                el.runSimBtn.disabled = true;
                el.runSimBtn.textContent = 'ĐANG BƠM NƯỚC...';
                if (typeof audio.playWaterPump === 'function') audio.playWaterPump(2.0);
                arena3d.animateWaterFill(state.simParams, state.isEnraged, () => {
                  el.runSimBtn.disabled = false;
                  el.runSimBtn.textContent = 'ĐẶT LẠI THÍ NGHIỆM';
                  showCenterNotice('ĐÃ BƠM ĐẦY NƯỚC CẤT — QUAN SÁT LỰC TƯƠNG TÁC TRÊN MÔ HÌNH');
                  checkRealtimeLabProgression();
                });
                return;
              }
              state.simParams._liquidLevel = 0;
            }
            triggerObserveSpotlight(1600);
            renderSimControls();
            sync3DAndSensors();
            checkRealtimeLabProgression();
          });
          pair.appendChild(b);
        });
      }
      el.simControls.appendChild(box);
    });
    renderMathIn(el.simControls);
  }

  function renderLawDeck() {
    el.lawDeck.innerHTML = '';
    const stageCards = LAW_CARDS.filter((c) => c.dungeon === state.dungeonIdx);
    stageCards.forEach((card) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'law-card' + (state.selectedLawId === card.id ? ' is-selected' : '');
      btn.innerHTML = `<span class="law-formula">${card.formula}</span><span class="law-name">${card.name}</span>`;
      btn.addEventListener('click', () => {
        if (isAttackLocked()) return;
        audio.playSwitch();
        state.selectedLawId = card.id;
        renderLawDeck();
        if (state.phase === 3 || state.phase === 4) renderPhaseDock();
      });
      el.lawDeck.appendChild(btn);
    });
    renderMathIn(el.lawDeck);
  }

  function sync3DAndSensors() {
    const en = currentEnemy();
    arena3d.updateExperimentScene(en.id, state.simParams, state.isEnraged);
    renderSensors();
  }

  /* ==================== VÒNG LẶP 4 PHA KHÉP KÍN ==================== */
  function renderPhaseDock() {
    const en = currentEnemy();
    const isIntro = state.learningMode === 'intro' && en.intro;
    const dock = el.phaseDock;
    const letters = ['A', 'B', 'C'];

    if (state.phase === 1) {
      dock.innerHTML = `
        <div class="dock-top">
          <span class="dock-title">CHIÊU 1: ĐỌC SỐ LIỆU CẢM BIẾN</span>
          <span class="dock-sub">${en.scanPrompt || (isIntro ? 'Nhìn bảng thông số bên phải và chọn dòng đúng nhất' : 'Đối chiếu thông số bên phải (chọn nhầm −10 HP)')}</span>
        </div>
        <div class="scan-grid" id="scanGrid"></div>
      `;
      const grid = dock.querySelector('#scanGrid');
      const shuffled = en.scanCards
        .map((c, idx) => ({ ...c, idx }))
        .sort(() => Math.random() - 0.5);

      shuffled.forEach((item, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'scan-card';
        b.innerHTML = `<span class="skill-key">${letters[i]}</span>${item.text}`;
        b.addEventListener('click', () => {
          if (item.isObjective) {
            grid.querySelectorAll('.scan-card').forEach((btn) => (btn.disabled = true));
            b.classList.add('is-picked-ok');
            arena3d.spawnAttackBeam(true, { skillType: 'normal', stage: state.dungeonIdx + 1, simParams: state.simParams });
            audio.playGallopStrike(state.dungeonIdx + 1, 'normal');
            setTimeout(() => audio.playBossRoar(en.id), 340);
            recordTopicOutcome(en.topicId, true);
            toast('Đo đúng số liệu khách quan!', false);
            setTimeout(() => {
              state.phase = 2;
              updateHud();
              renderPhaseDock();
            }, 850);
          } else {
            b.disabled = true;
            b.classList.add('is-picked-bad');
            state.telemetry.scanMistakes += 1;
            recordTopicOutcome(en.topicId, false);
            applyPlayerDamage(10, item.wrongReason || 'Sai số liệu thực tế (−10 HP).');
          }
        });
        grid.appendChild(b);
      });
    } else if (state.phase === 2) {
      const pPrompt = isIntro ? en.intro.poePrompt : en.poePrompt;
      const pOpts = isIntro ? en.intro.poeOptions : en.poeOptions;
      const actionHints = {
        coulomb_mirror: 'Hãy thay đổi Môi trường (chọn Nước cất) hoặc kéo Khoảng cách r ở bảng ĐIỀU KHIỂN để quan sát thí nghiệm!',
        field_phantom: 'Hãy đổi Điện tích thử q (sang −2 nC hoặc 0) hoặc kéo Khoảng cách r ở bảng ĐIỀU KHIỂN để quan sát!',
        superposition_knight: 'Hãy kéo Vị trí đầu dò M vào khoảng −3 đến +3 cm ở bảng ĐIỀU KHIỂN để quan sát!',
        trajectory_gunner: 'Hãy đặt Bản trên (+) và kéo tăng Hiệu điện thế U ở bảng ĐIỀU KHIỂN sao cho tia electron lọt vào vòng bia xanh!',
        sophos_capacitor: 'Hãy giữ Ngắt K và kéo Khoảng cách d hoặc đổi Điện môi ở bảng ĐIỀU KHIỂN để quan sát!'
      };
      const needsSimNow = state.poeChoice !== null && !en.requireParams(state.simParams);
      const actionHintText = actionHints[en.id] || 'Hãy thay đổi thông số ở bảng ĐIỀU KHIỂN để quan sát thí nghiệm!';
      dock.innerHTML = `
        <div class="dock-top">
          <span class="dock-title">ĐỌC CÂU HỎI, THỰC NGHIỆM &amp; CHỌN ĐÁP ÁN</span>
          <span class="dock-sub">${pPrompt}</span>
        </div>
        <div class="poe-row" id="poeRow"></div>
        ${needsSimNow ? `<div class="poe-action-hint" id="poeActionHint">➜ ${actionHintText}</div>` : ''}
      `;
      const row = dock.querySelector('#poeRow');
      const cacheKey = isIntro ? '_shuffledPoeIntro' : '_shuffledPoe';
      if (!en[cacheKey]) {
        en[cacheKey] = shuffleChoices(pOpts, en.poeCorrect);
      }
      en[cacheKey].options.forEach((opt, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        let extraCls = '';
        if (state.poeChoice === idx) {
          extraCls = idx === en[cacheKey].correctIdx ? ' is-picked-ok' : ' is-picked-bad';
        }
        b.className = 'poe-btn' + extraCls;
        b.innerHTML = `<span class="skill-key">${letters[idx]}</span>${opt}`;
        b.addEventListener('click', () => {
          state.poeChoice = idx;
          state.telemetry.poeCorrect = idx === en[cacheKey].correctIdx;
          const wrongText = opt;
          // Theo đúng tinh thần POE: bước Dự đoán không phạt HP — khuyến khích HS tự thực nghiệm kiểm chứng!
          const fbMsg = state.telemetry.poeCorrect
            ? 'Dự đoán rất tốt! Hãy thực nghiệm ở bảng ĐIỀU KHIỂN bên phải để xác minh trên mô hình 3D nhé!'
            : 'Dự đoán chưa trùng khớp — cùng thực nghiệm ở bảng ĐIỀU KHIỂN bên phải để xác minh dự đoán nhé!';
          if (state.telemetry.poeCorrect) {
            audio.playHit();
          } else {
            audio.playSwitch();
          }
          recordTopicOutcome(en.topicId, state.telemetry.poeCorrect, {
            wrongAnswer: state.telemetry.poeCorrect ? '' : wrongText,
            feedbackShown: state.telemetry.poeCorrect ? '' : fbMsg
          });
          renderPhaseDock();
          if (!checkRealtimeLabProgression()) {
            updateHud();
            toast(fbMsg, false);
          }
        });
        row.appendChild(b);
      });
    } else if (state.phase === 3) {
      if (!state.sidekickHandled) {
        const qQuote = isIntro ? en.intro.tauntQuote : en.sidekickTrap.quote;
        const qTitle = isIntro ? 'CHIÊU 3: RÚT RA NHẬN XÉT' : 'CHIÊU 3: PHÁ BẪY NGỤY BIỆN';
        dock.innerHTML = `
          <div class="dock-top">
            <span class="dock-title">${qTitle}</span>
            <span class="dock-sub">${qQuote}</span>
          </div>
          <div class="combo-bar">
            ${isIntro ? '' : '<button type="button" class="secondary-btn" id="followAiBtn">Làm theo gợi ý</button>'}
            <button type="button" class="primary-btn" id="refuteAiBtn">${isIntro ? 'Trả lời câu hỏi' : 'Phản bác ngay'}</button>
          </div>
        `;
        const followBtn = dock.querySelector('#followAiBtn');
        if (followBtn) {
          followBtn.addEventListener('click', () => {
            followBtn.disabled = true;
            state.telemetry.sidekickTrapped = true;
            recordTopicOutcome(en.topicId, false, { isTrap: true });
            applyPlayerDamage(25, en.sidekickTrap.consequence);
          });
        }
        dock.querySelector('#refuteAiBtn').addEventListener('click', () => {
          audio.playSwitch();
          state.inlineQaMode = 'refute';
          const qaTitle = isIntro ? 'CHỌN NHẬN XÉT ĐÚNG' : 'CHỌN LẬP LUẬN ĐÚNG ĐỂ PHẢN BÁC';
          const qaQuestion = isIntro ? en.intro.tauntQuestion : en.bossTaunt.question;
          const qaOptions = isIntro ? en.intro.tauntOptions : en.bossTaunt.options;
          const qaFeedback = isIntro ? (en.intro.tauntWrongFeedback || []) : (en.bossTaunt.wrongFeedback || []);
          renderInlineQaInDock(
            qaTitle,
            qaQuestion,
            qaOptions,
            en.bossTaunt.correctIdx,
            () => {
              state.inlineQaMode = null;
              state.sidekickHandled = true;
              recordTopicOutcome(en.topicId, true, { isTrap: true });
              arena3d.spawnAttackBeam(true, { skillType: 'evade_counter', stage: state.dungeonIdx + 1, simParams: state.simParams });
              audio.playGallopStrike(state.dungeonIdx + 1, 'evade_counter');
              if (el.lawDrawer) el.lawDrawer.classList.remove('hidden');
              toast('Né bẫy & phản đòn chuẩn bản chất! Chọn Thẻ Định Luật trong Sổ tay.', false);
              updateHud();
              renderPhaseDock();
            },
            (diagMsg) => {
              state.inlineQaMode = null;
              recordTopicOutcome(en.topicId, false, { isTrap: true, wrongAnswer: diagMsg || 'err_trap' });
              applyPlayerDamage(25, diagMsg || en.bookRef || 'Chưa đúng bản chất (−25 HP).');
              renderPhaseDock();
            },
            qaFeedback
          );
        });
      } else if (isAttackLocked()) {
        dock.innerHTML = `
          <div class="dock-top">
            <span class="dock-title" style="color:#38BDF8">ĐANG TUNG ĐÒN ĐÁNH...</span>
            <span class="dock-sub">Chiến binh đang xung kích hạ giáp ${en.name}!</span>
          </div>
        `;
      } else {
        const lawObj = LAW_CARDS.find((l) => l.id === state.selectedLawId);
        const readyCombo = state.ammoReady && !!lawObj;
        dock.innerHTML = `
          <div class="dock-top">
            <span class="dock-title">Kiến thức mà bạn vừa trả lời dựa trên nền tảng vật lý nào?</span>
            <span class="dock-sub">Mở Sổ tay Công thức để chọn 1 Định luật ghép cùng số liệu đã đo</span>
          </div>
          <div class="combo-bar">
            <div class="combo-slots">
              <span class="combo-chip ${lawObj ? 'is-ready' : ''}">${lawObj ? lawObj.formula : 'Chưa chọn công thức'}</span>
              <span>+</span>
              <span class="combo-chip ${state.ammoReady ? 'is-ready' : ''}">${state.ammoReady ? 'Dữ liệu đã đo' : 'Chưa đo'}</span>
            </div>
            <button type="button" class="fire-combo-btn" id="fireComboBtn" ${readyCombo ? '' : 'disabled'}>XÁC NHẬN ĐÒN ĐÁNH</button>
          </div>
        `;
        const fireBtn = dock.querySelector('#fireComboBtn');
        fireBtn.onclick = () => {
          if (isAttackLocked()) return;
          state.isAttacking = true;
          state.attackLockUntil = Date.now() + 2000;
          fireBtn.disabled = true;
          if (el.lawDrawer) el.lawDrawer.classList.add('hidden');
          renderPhaseDock();
          handleComboAttack();
        };
      }
    } else if (state.phase === 4) {
      if (isAttackLocked()) {
        dock.innerHTML = `
          <div class="dock-top">
            <span class="dock-title" style="color:#FBBF24">ĐANG CHUẨN BỊ ĐÒN KẾT LIỄU...</span>
            <span class="dock-sub">Hãy trả lời câu hỏi giải trình nguyên lý bên dưới để kết thúc trận!</span>
          </div>
        `;
        renderMathIn(dock);
        return;
      }
      const enr = en.enrage;
      const lawObj = LAW_CARDS.find((l) => l.id === state.selectedLawId);
      const ready = state.ammoReady && !!lawObj;
      dock.innerHTML = `
        <div class="dock-top">
          <span class="dock-title">${enr.title}</span>
          <span class="dock-sub">${isIntro && en.intro.enragePrompt ? en.intro.enragePrompt : enr.prompt}</span>
        </div>
        <div class="combo-bar">
          <div class="combo-slots">
            <span class="combo-chip ${lawObj ? 'is-ready' : ''}">${lawObj ? lawObj.formula : '[Chọn Định luật mới]'}</span>
            <span>+</span>
            <span class="combo-chip ${state.ammoReady ? 'is-ready' : ''}">${state.ammoReady ? 'Đã xác nhận Đóng K' : '[Chọn Đóng K + Thủy tinh]'}</span>
          </div>
          <button type="button" class="fire-combo-btn" id="finisherBtn" ${ready ? '' : 'disabled'}>ĐÒN KẾT LIỄU BOSS</button>
        </div>
      `;
      if (state.ammoReady && !state.selectedLawId && !state._waitingPhase4Observe && el.lawDrawer) {
        el.lawDrawer.classList.remove('hidden');
      }
      const finBtn = dock.querySelector('#finisherBtn');
      finBtn.onclick = () => {
        if (isAttackLocked()) return;
        state.isAttacking = true;
        state.attackLockUntil = Date.now() + 2000;
        finBtn.disabled = true;
        if (el.lawDrawer) el.lawDrawer.classList.add('hidden');
        openFinisherDialog();
      };
    }
    renderMathIn(dock);
  }

  /* ==================== CẬP NHẬT REAL-TIME & ĐẶT LẠI THÍ NGHIỆM ==================== */
  function checkRealtimeLabProgression() {
    const en = currentEnemy();
    if (state.phase === 2 && state.poeChoice !== null && en.requireParams(state.simParams)) {
      state.ammoReady = true;
      state.ammoText = en.craftAmmoText(state.simParams);
      state.phase = 3;
      audio.playHit();
      if (typeof arena3d.spawnExperimentPulse === 'function') {
        arena3d.spawnExperimentPulse(state.dungeonIdx + 1);
      }
      toast('Đạt trạng thái thực nghiệm chuẩn! Đã mở khóa phản biện.', false);
      updateHud();
      renderPhaseDock();
      return true;
    }
    if (state.phase === 4 && !state.ammoReady && en.enrage && en.enrage.requireParams(state.simParams)) {
      state.ammoReady = true;
      state.ammoText = en.enrage.craftAmmoText(state.simParams);
      state._waitingPhase4Observe = false;
      audio.playHit();
      renderLawDeck();
      if (el.lawDrawer) el.lawDrawer.classList.remove('hidden');
      updateHud();
      renderPhaseDock();
      toast('Đã chèn Thủy tinh! Hãy chọn Thẻ Định Luật tương ứng trong Sổ tay để kết liễu Boss!', false);
      return true;
    }
    return false;
  }

  el.runSimBtn.addEventListener('click', () => {
    if (state.isAnimatingStep) return;
    const en = currentEnemy();
    audio.playSwitch();
    if (window.GameDB) window.GameDB.recordReset();
    state.simParams = { ...en.defaultParams, _liquidLevel: 0 };
    state.prevSimParams = { ...state.simParams };
    renderSimControls();
    sync3DAndSensors();
    toast('Đã đặt lại thí nghiệm về trạng thái ban đầu.', false);
  });

  function showCenterNotice(text) {
    const stage = document.getElementById('stage3dWrap');
    if (!stage) return;
    const old = stage.querySelector('.center-notice-fx');
    if (old) old.remove();
    const box = document.createElement('div');
    box.className = 'center-notice-fx';
    box.textContent = text;
    stage.appendChild(box);
    setTimeout(() => box.remove(), 3200);
  }

  function showFloatingDamage(text, isPlayer) {
    const stage = document.getElementById('stage3dWrap');
    if (!stage) return;
    const tag = document.createElement('div');
    tag.className = 'float-dmg-fx';
    tag.style.color = isPlayer ? '#F87171' : '#38BDF8';
    tag.textContent = text;
    stage.appendChild(tag);
    setTimeout(() => tag.remove(), 920);
  }

  function applyPlayerDamage(amount, reasonMsg) {
    state.playerHp = Math.max(0, state.playerHp - amount);
    arena3d.spawnAttackBeam(false);
    setTimeout(() => {
      showFloatingDamage(`−${amount} HP`, true);
      if (typeof audio.playHeroHurt === 'function') audio.playHeroHurt();
      else audio.playDamage();
      const stage = document.getElementById('stage3dWrap');
      if (stage) {
        stage.style.boxShadow = 'inset 0 0 90px rgba(239, 68, 68, 0.72)';
        setTimeout(() => { stage.style.boxShadow = ''; }, 340);
      }
    }, 190);
    toast(reasonMsg, true);
    updateHud();
    if (state.playerHp <= 0) {
      setTimeout(() => showDungeonResult(false), 750);
    }
  }

  /* ==================== PHÁ GIÁP & BOSS PHẢN BIỆN THÍCH ỨNG ==================== */
  function handleComboAttack() {
    const en = currentEnemy();
    state.comboAttempts += 1;

    if (state.selectedLawId === en.correctLawId) {
      if (state.comboAttempts === 1) state.telemetry.comboFirstTry = true;
      recordTopicOutcome(en.topicId, true, { attemptsCount: state.comboAttempts });
      arena3d.spawnAttackBeam(true, { skillType: 'armor_break', stage: state.dungeonIdx + 1, simParams: state.simParams });
      showFloatingDamage('−100 HP (PHÁ GIÁP!)', false);
      audio.playGallopStrike(state.dungeonIdx + 1, 'armor_break');
      setTimeout(() => audio.playBossRoar(en.id), 340);

      const dmg = en.maxHp === 200 ? 100 : 100;
      state.enemyHp = Math.max(0, state.enemyHp - dmg);

      if (en.enrage && state.enemyHp > 0 && state.enemyHp <= 100) {
        state.isEnraged = true;
        state.phase = 4;
        state.isAttacking = false;
        state.attackLockUntil = 0;
        state.ammoReady = false;
        state.selectedLawId = null;
        state.simParams.kClosed = true;
        state.simParams.epsilon = 1;
        sync3DAndSensors();
        renderSimControls();
        renderLawDeck();
        toast(`CHÍ MẠNG (−100 HP)! ${en.name} HÓA CUỒNG đảo Khóa K!`, true);
        updateHud();
        renderPhaseDock();
      } else if (state.enemyHp <= 0) {
        if (typeof arena3d.triggerBossDefeat === 'function') arena3d.triggerBossDefeat();
        toast(`ĐÒN CHÍ MẠNG! Đã hạ gục ${en.name}!`, false);
        updateHud();
        setTimeout(advanceAfterEnemyDefeated, 1550);
      }
    } else {
      state.telemetry.bossErrors += 1;
      recordTopicOutcome(en.topicId, false, {
        attemptsCount: state.comboAttempts,
        wrongAnswer: `wrong_law_${state.selectedLawId || 'none'}`,
        feedbackShown: 'Chọn sai Thẻ Định Luật ở Bước 3'
      });
      openBossTauntDialog(en);
    }
  }

  /* ==================== BẢNG PHẢN BIỆN SONG SONG DƯỚI SÂN 3D (TRỘN ĐÁP ÁN & GIẢI THÍCH SAI) ==================== */
  function renderInlineQaInDock(title, question, rawOptions, rawCorrectIdx, onPass, onFail, rawFeedback = []) {
    const startQMs = Date.now();
    const shuffled = shuffleChoices(rawOptions, rawCorrectIdx, rawFeedback);
    const letters = ['A', 'B', 'C', 'D'];
    const dock = el.phaseDock;
    dock.innerHTML = `
      <div class="dock-top">
        <span class="dock-title" style="color:#FBBF24">${title}</span>
        <span class="dock-sub">${question}</span>
      </div>
      <div class="scan-grid" id="inlineQaGrid"></div>
    `;
    const grid = dock.querySelector('#inlineQaGrid');
    shuffled.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scan-card';
      btn.innerHTML = `<b style="color:#7DD3FC">${letters[idx]}.</b> ${opt}`;
      btn.addEventListener('click', () => {
        const elapsed = (Date.now() - startQMs) / 1000;
        state.telemetry.totalThinkSec += Math.round(elapsed);
        if (elapsed < 2.5) state.telemetry.fastGuesses += 1;

        grid.querySelectorAll('.scan-card').forEach((b) => (b.disabled = true));
        if (idx === shuffled.correctIdx) {
          btn.classList.add('is-picked-ok');
          audio.playHit();
          setTimeout(onPass, 750);
        } else {
          btn.classList.add('is-picked-bad');
          grid.children[shuffled.correctIdx].classList.add('is-picked-ok');
          const diagReason = shuffled.feedback && shuffled.feedback[idx] ? shuffled.feedback[idx] : '';
          const msg = diagReason
            ? `${diagReason} (Đáp án đúng: ${letters[shuffled.correctIdx]})`
            : `Sai bản chất! Đáp án đúng là ${letters[shuffled.correctIdx]}: ${shuffled.options[shuffled.correctIdx]}`;
          toast(msg, true);
          setTimeout(() => onFail(diagReason), 380);
        }
      });
      grid.appendChild(btn);
    });
    renderMathIn(dock);
  }

  function openBossTauntDialog(en) {
    const taunt = en.bossTaunt;
    renderInlineQaInDock(
      `BOSS PHẢN BIỆN: ${taunt.quote}`,
      taunt.question,
      taunt.options,
      taunt.correctIdx,
      () => {
        state.isAttacking = false;
        state.attackLockUntil = 0;
        state.selectedLawId = null;
        renderLawDeck();
        if (el.lawDrawer) el.lawDrawer.classList.remove('hidden');
        toast('Phản biện chính xác! Hãy chọn lại Thẻ Định Luật đúng trong Sổ tay.', false);
        updateHud();
        renderPhaseDock();
      },
      (diagReason) => {
        state.isAttacking = false;
        state.attackLockUntil = 0;
        applyPlayerDamage(
          35,
          diagReason ? `${diagReason} (−35 HP)` : 'Phản biện sai! Boss tung đòn xuyên giáp (−35 HP).'
        );
        state.selectedLawId = null;
        renderLawDeck();
        if (state.playerHp > 0 && el.lawDrawer) el.lawDrawer.classList.remove('hidden');
        updateHud();
        renderPhaseDock();
      },
      taunt.wrongFeedback || []
    );
  }

  function openFinisherDialog() {
    const en = currentEnemy();
    const enr = en.enrage;
    const isIntro = state.learningMode === 'intro' && en.intro;
    if (state.selectedLawId !== enr.correctLawId) {
      state.isAttacking = false;
      state.attackLockUntil = 0;
      state.telemetry.bossErrors += 1;
      recordTopicOutcome(en.topicId, false);
      if (arena3d.vfx && typeof arena3d.vfx.castKamehameha === 'function') {
        arena3d.vfx.castKamehameha(new THREE.Vector3(-2.6, 2.2, -4.6), new THREE.Vector3(3.25, 2.0, -4.4), 60, 115, 80);
      }
      applyPlayerDamage(25, 'Quá áp / Sai thẻ Đóng K (U = const)! Tụ nổ ngược trên tay (−25 HP)');
      state.selectedLawId = null;
      renderLawDeck();
      if (state.playerHp > 0 && el.lawDrawer) el.lawDrawer.classList.remove('hidden');
      updateHud();
      renderPhaseDock();
      return;
    }

    const finFeedback =
      isIntro && en.intro.finisherWrongFeedback
        ? en.intro.finisherWrongFeedback
        : enr.finisherWrongFeedback || [];

    renderInlineQaInDock(
      'ĐÒN KẾT LIỄU - GIẢI TRÌNH NGUYÊN LÝ',
      isIntro && en.intro.finisherQuestion ? en.intro.finisherQuestion : enr.finisherQuestion,
      isIntro && en.intro.finisherOptions ? en.intro.finisherOptions : enr.finisherOptions,
      enr.finisherCorrectIdx,
      () => {
        state.telemetry.enrageCleared = true;
        state.lastBookRef = en.bookRef || '';
        recordTopicOutcome(en.topicId, true);
        arena3d.spawnAttackBeam(true, { skillType: 'ultimate', stage: state.dungeonIdx + 1, simParams: state.simParams });
        if (typeof arena3d.triggerBossDefeat === 'function') arena3d.triggerBossDefeat();
        audio.playGallopStrike(state.dungeonIdx + 1, 'ultimate');
        setTimeout(() => audio.playBossRoar(en.id), 340);
        state.enemyHp = 0;
        updateHud();
        toast(`HOÀN HẢO! Đã hạ gục ${en.name}!`, false);
        setTimeout(() => {
          if (typeof arena3d.triggerHeroVictoryCenter === 'function') arena3d.triggerHeroVictoryCenter();
          if (typeof audio.playGallopStrike === 'function') audio.playGallopStrike(state.dungeonIdx + 1, 'normal');
        }, 1350);
        setTimeout(() => showDungeonResult(true), 2950);
      },
      (diagReason) => {
        state.isAttacking = false;
        state.attackLockUntil = 0;
        recordTopicOutcome(en.topicId, false);
        applyPlayerDamage(
          35,
          diagReason ? `${diagReason} (−35 HP)` : 'Giải trình chưa trúng bản chất! (−35 HP)'
        );
        updateHud();
        renderPhaseDock();
      },
      finFeedback
    );
  }

  function advanceAfterEnemyDefeated() {
    const d = currentDungeon();
    if (state.enemyIdx + 1 < d.enemies.length) {
      state.enemyIdx += 1;
      initEnemyEncounter();
    } else {
      showDungeonResult(true);
    }
  }

  /* ==================== GỢI Ý KỸ THUẬT 3 MỨC (GHI NHẬN VÀO NHẬT KÍ CHỐNG THỬ-SAI) ==================== */
  el.scaffoldBtn.addEventListener('click', () => {
    const en = currentEnemy();
    state.scaffoldLevel = Math.min(3, state.scaffoldLevel + 1);
    state.telemetry.hintsUsed = Math.max(state.telemetry.hintsUsed, state.scaffoldLevel);
    if (window.GameDB) window.GameDB.recordHint(en.topicId);
    el.dialogBadge.textContent = `GỢI Ý MỨC ${state.scaffoldLevel}/3`;
    el.dialogBadge.classList.add('is-scaffold');
    el.closeDialogBtn.classList.remove('hidden');
    el.dialogQuote.innerHTML = en.scaffolding[state.scaffoldLevel - 1];
    const bookNote = en.bookRef ? `<div class="book-verify-box" style="margin-bottom:8px">${en.bookRef}</div>` : '';
    el.dialogBody.innerHTML = bookNote + (
      state.scaffoldLevel < 3
        ? '<button type="button" class="primary-btn" id="nextHintBtn">Xem gợi ý chi tiết hơn</button>'
        : '<span style="font-size:12.5px;color:#92A4BA">Đã hiển thị công thức gốc. Hãy tự đối chiếu trên mô hình 3D.</span>'
    );

    const nextBtn = el.dialogBody.querySelector('#nextHintBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => el.scaffoldBtn.click());
    }
    el.dialogModal.classList.remove('hidden');
    renderMathIn(el.dialogModal);
  });

  el.closeDialogBtn.addEventListener('click', () => {
    el.dialogModal.classList.add('hidden');
  });

  /* ==================== TÍNH ĐIỂM & CHỐNG NHIỄU RUBRIC (DÀNH CHO CỔNG GIÁO VIÊN) ==================== */
  function computeRubricLevels() {
    const t = state.telemetry;
    let tc1 = t.scanMistakes === 0 ? 4 : t.scanMistakes === 1 ? 3 : 2;
    let tc2 = !t.sidekickTrapped && t.bossErrors === 0 ? 4 : !t.sidekickTrapped ? 3 : t.bossErrors <= 1 ? 2 : 1;
    let tc3 = t.poeCorrect && t.simRuns >= 2 ? 4 : t.simRuns >= 2 ? 3 : t.simRuns >= 1 ? 2 : 1;
    let tc4 = t.comboFirstTry && (state.dungeonIdx < 2 || t.enrageCleared) ? 4 : t.comboFirstTry ? 3 : 2;

    if (t.hintsUsed >= 2 || t.retries > 0 || t.fastGuesses > 0) {
      tc1 = Math.min(tc1, 3);
      tc2 = Math.min(tc2, 2);
      tc3 = Math.min(tc3, 3);
      tc4 = Math.min(tc4, 2);
    }
    return { tc1, tc2, tc3, tc4 };
  }

  function computeDungeonGameScore(won) {
    if (!won) return Math.max(15, state.telemetry.simRuns * 8);
    const t = state.telemetry;
    let pts = 20;
    if (t.poeCorrect) pts += 15;
    if (!t.sidekickTrapped) pts += 15;
    pts += t.comboFirstTry ? 30 : 15;
    if (state.playerHp > 50) pts += 10;
    if (state.dungeonIdx < 2 || t.enrageCleared) pts += 10;
    return Math.min(100, pts);
  }

  function showDungeonResult(won) {
    const dScore = computeDungeonGameScore(won);
    if (state.firstAttemptScores[state.dungeonIdx] === null) {
      state.firstAttemptScores[state.dungeonIdx] = dScore;
    }
    if (won) {
      state.clearedDungeons.add(state.dungeonIdx);
      state.dungeonScores[state.dungeonIdx] = Math.max(state.dungeonScores[state.dungeonIdx], dScore);
    }
    const isGrandVictory = won && state.dungeonIdx >= DUNGEONS.length - 1;
    if (window.GameDB) {
      const curTotalScore = state.dungeonScores.reduce((a, b) => a + b, 0);
      if (isGrandVictory) {
        window.GameDB.endSession('completed', curTotalScore, state.playerHp);
      } else if (!won) {
        window.GameDB.endSession('failed', curTotalScore, state.playerHp);
      } else {
        // Mới xong Màn 1 hoặc Màn 2: chỉ cập nhật tiến độ & điểm, KHÔNG chốt kết thúc phiên để vẫn bắt được abandoned
        const pct = Math.round(((state.dungeonIdx + 1) / DUNGEONS.length) * 95);
        window.GameDB.updateStep(`Hoàn thành Màn ${state.dungeonIdx + 1} – Chờ sang Màn ${state.dungeonIdx + 2}`, pct);
        if (typeof window.GameDB._patchSummary === 'function') {
          window.GameDB._patchSummary({ score: curTotalScore, hp_remaining: state.playerHp });
        }
      }
    }

    const rub = computeRubricLevels();
    const logRow = {
      sessionUid: state.sessionUid,
      studentId: state.studentId || 'ANON',
      dungeon: `PB${state.dungeonIdx + 1}`,
      won: won ? 1 : 0,
      firstAttemptScore: state.firstAttemptScores[state.dungeonIdx],
      bestScore: state.dungeonScores[state.dungeonIdx],
      playerHp: state.playerHp,
      retries: state.telemetry.retries,
      hintsUsed: state.telemetry.hintsUsed,
      fastGuesses: state.telemetry.fastGuesses,
      thinkTimeSec: state.telemetry.totalThinkSec,
      tc1: rub.tc1,
      tc2: rub.tc2,
      tc3: rub.tc3,
      tc4: rub.tc4
    };
    const existingIdx = state.dungeonLogs.findIndex((r) => r.dungeon === logRow.dungeon);
    if (existingIdx >= 0) state.dungeonLogs[existingIdx] = logRow;
    else state.dungeonLogs.push(logRow);

    saveProgressToStorage();

    const webhookUrl = getApiKey();
    if (webhookUrl && webhookUrl.startsWith('http')) {
      fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(logRow)
      }).catch(() => {});
    }
    updateHud();

    const total = state.dungeonScores.reduce((a, b) => a + b, 0);
    const rank =
      total >= 240
        ? 'Bậc thầy Chân lí Thực nghiệm'
        : total >= 150
        ? 'Kỹ sư Phản biện'
        : 'Tập sự Tĩnh điện';

    const isIntroMode = state.learningMode === 'intro';
    el.resultEyebrow.textContent = isGrandVictory
      ? 'CHÚC MỪNG CHIẾN THẮNG TOÀN BỘ CHIẾN DỊCH'
      : won
        ? 'HOÀN THÀNH PHỤ BẢN'
        : isIntroMode
          ? 'HẾT SINH LỰC (0/100 HP) — HÃY ĐỌC KỸ ĐỀ NHÉ!'
          : 'HẾT SINH LỰC (0/100 HP) — CẦN ÔN LẠI KIẾN THỨC';
    el.resultTitle.textContent = isGrandVictory
      ? 'Chúc mừng bạn đã xuất sắc vượt qua tất cả các ải của trò chơi!'
      : won
        ? `${currentDungeon().title}`
        : isIntroMode
          ? 'Thử thách mở đầu không hề khó — bạn chỉ cần đọc kỹ đề và quan sát mô hình 3D thật cẩn thận là sẽ vượt qua ngay!'
          : 'Bạn hãy xem lại kiến thức bài học để nắm vững bản chất hơn, rồi quay lại thử thách cùng trò chơi nhé!';
    el.resultStats.innerHTML = `
      <div class="r-stat"><strong>${dScore}/100</strong><span>Điểm Phụ bản</span></div>
      <div class="r-stat"><strong>${total}/300</strong><span>Tổng chiến dịch</span></div>
      <div class="r-stat"><strong>${state.playerHp} HP</strong><span>Sinh lực còn lại</span></div>
    `;
    const shortTopicNames = {
      coulomb: 'Coulomb',
      field: 'Điện trường',
      superposition: 'Chồng chất',
      trajectory: 'Quỹ đạo',
      capacitor: 'Tụ điện'
    };
    const masteryPills = Object.entries(state.mastery)
      .filter(([, m]) => m.ok + m.err > 0)
      .map(([key, m]) => {
        const pct = Math.round((m.ok / (m.ok + m.err)) * 100);
        const cls = pct >= 80 ? 'is-strong' : pct >= 50 ? 'is-mid' : 'is-weak';
        const name = shortTopicNames[key] || m.label;
        return `<span class="mastery-chip ${cls}">${name} ${pct}%</span>`;
      })
      .join('');
    const masteryStrip = masteryPills
      ? `<div class="result-mastery-strip">${masteryPills}</div>`
      : '';

    el.rubricPreview.innerHTML = won
      ? `
        <div class="rank-banner">
          <span class="rank-label">DANH HIỆU HIỆN TẠI</span>
          <strong class="rank-value">${rank}</strong>
          ${masteryStrip}
        </div>
      `
      : `
        <div class="rank-banner">
          <span class="rank-label">${isIntroMode ? 'LỜI NHẮN CHẾ ĐỘ MỞ ĐẦU' : 'LỜI NHẮN CHẾ ĐỘ CỦNG CỐ'}</span>
          <strong class="rank-value" style="font-size:16px">${
            isIntroMode
              ? 'Đừng vội chọn — hãy đọc kỹ câu hỏi và nhìn trực tiếp mũi tên, số liệu trên mô hình 3D rồi thử lại!'
              : 'Ôn lại công thức và bản chất vật lý trong Sổ tay / SGK để tự tin chinh phục lại ải này!'
          }</strong>
          ${masteryStrip}
        </div>
      `;

    el.nextDungeonBtn.classList.toggle('hidden', isGrandVictory || !won);
    el.resultModal.classList.remove('hidden');

    if (isGrandVictory) {
      if (typeof audio.playFireworks === 'function') audio.playFireworks();
      launchCelebrationFireworks(14);
    }
  }

  function launchCelebrationFireworks(shellCount) {
    const old = document.getElementById('fireworksOverlay');
    if (old) old.remove();
    const cv = document.createElement('canvas');
    cv.id = 'fireworksOverlay';
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:120;';
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');

    const colors = ['#FDE047', '#38BDF8', '#FB7185', '#34D399', '#C084FC', '#FB923C', '#FFFFFF'];
    const particles = [];
    const spawnBurst = (cx, cy) => {
      const col = colors[Math.floor(Math.random() * colors.length)];
      const col2 = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 64; i++) {
        const ang = (Math.PI * 2 * i) / 64 + (Math.random() - 0.5) * 0.14;
        const spd = 2.2 + Math.random() * 6.2;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color: i % 3 === 0 ? col2 : col,
          alpha: 1,
          size: 2.2 + Math.random() * 2.6,
          decay: 0.011 + Math.random() * 0.012
        });
      }
    };

    for (let s = 0; s < shellCount; s++) {
      setTimeout(() => {
        spawnBurst(
          cv.width * (0.14 + Math.random() * 0.72),
          cv.height * (0.12 + Math.random() * 0.45)
        );
      }, s * 360);
    }

    const startTime = performance.now();
    function tick(now) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.075;
        pt.vx *= 0.985;
        pt.alpha -= pt.decay;
        if (pt.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (now - startTime < shellCount * 360 + 2400 || particles.length > 0) {
        requestAnimationFrame(tick);
      } else {
        cv.remove();
      }
    }
    requestAnimationFrame(tick);
  }

  function exportCsvForTeacher() {
    const header =
      'Session_UUID,Student_ID,Dungeon,Won,First_Attempt_Score,Best_Score,Player_HP,Retries,Hints_Used,Fast_Guesses,Think_Time_Sec,TC1,TC2,TC3,TC4\n';
    const logs = state.dungeonLogs.length > 0 ? state.dungeonLogs : [];
    const rows = logs.map(
      (r) =>
        `${r.sessionUid},${r.studentId},${r.dungeon},${r.won},${r.firstAttemptScore},${r.bestScore},${r.playerHp},${r.retries},${r.hintsUsed},${r.fastGuesses},${r.thinkTimeSec},${r.tc1},${r.tc2},${r.tc3},${r.tc4}`
    );
    const blob = new Blob([header + rows.join('\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ElectroQuest_${state.studentId || 'HS'}_${state.sessionUid}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Đã xuất ${rows.length} dòng dữ liệu Phụ bản (.csv)!`, false);
  }

  /* ==================== KHỞI TẠO PHỤ BẢN & QUÁI ==================== */
  function initEnemyEncounter() {
    const en = currentEnemy();
    state.phase = 1;
    state.enemyHp = en.maxHp;
    state.simParams = { ...en.defaultParams };
    state.prevSimParams = { ...en.defaultParams };
    state.isAnimatingStep = false;
    state.isAttacking = false;
    state.attackLockUntil = 0;
    state.hasActiveQuestion = false;
    state.poeChoice = null;
    state.ammoReady = false;
    state.ammoText = '';
    state.selectedLawId = null;
    state.sidekickHandled = false;
    state.comboAttempts = 0;
    state.scaffoldLevel = 0;
    state.isEnraged = false;
    if (typeof arena3d.resetBattleVisuals === 'function') arena3d.resetBattleVisuals();

    updateHud();
    sync3DAndSensors();
    renderSimControls();
    renderLawDeck();
    renderPhaseDock();
  }

  function startDungeon(idx, keepEnemyIdx) {
    state.dungeonIdx = idx;
    state.enemyIdx = typeof keepEnemyIdx === 'number' ? keepEnemyIdx : 0;
    state.playerHp = 100;
    state.lastBookRef = '';
    const prevRetries = typeof keepEnemyIdx === 'number' ? state.telemetry.retries : 0;
    state.telemetry = {
      scanMistakes: 0,
      simRuns: 0,
      poeCorrect: false,
      sidekickTrapped: false,
      comboFirstTry: false,
      enrageCleared: false,
      bossErrors: 0,
      retries: prevRetries,
      hintsUsed: 0,
      fastGuesses: 0,
      totalThinkSec: 0
    };
    initEnemyEncounter();
    if (el.introModal && el.introModal.classList.contains('hidden')) {
      if (typeof audio.playBossIntro === 'function') audio.playBossIntro(state.dungeonIdx);
    }
  }

  /* ==================== SỰ KIỆN GIAO DIỆN ==================== */
  if (el.deviceSelector) {
    el.deviceSelector.querySelectorAll('.device-card').forEach((card) => {
      card.addEventListener('click', () => {
        audio.playSwitch();
        applyDeviceMode(card.dataset.device);
      });
    });
  }
  if (el.switchDeviceBtn) {
    el.switchDeviceBtn.addEventListener('click', () => {
      audio.playSwitch();
      applyDeviceMode(state.deviceMode === 'mobile' ? 'desktop' : 'mobile');
      toast(
        state.deviceMode === 'mobile'
          ? 'Đã chuyển sang giao diện Điện thoại'
          : 'Đã chuyển sang giao diện Máy tính',
        false
      );
    });
  }
  window.addEventListener('resize', () => {
    if (state.deviceMode === 'mobile') syncCameraForDevice();
  });

  // Hỗ trợ vuốt 1 ngón trên điện thoại để xoay mô hình thí nghiệm 3D
  const webglEl = document.getElementById('webglCanvas');
  if (webglEl) {
    let touchLastX = 0;
    webglEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) touchLastX = e.touches[0].clientX;
      },
      { passive: true }
    );
    webglEl.addEventListener(
      'touchmove',
      (e) => {
        if (state.deviceMode !== 'mobile' || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - touchLastX;
        touchLastX = e.touches[0].clientX;
        arena3d.autoRotate = false;
        arena3d.simView.rotY += dx * 0.012;
      },
      { passive: true }
    );
  }

  if (el.menuBtn && el.pauseMenuModal) {
    el.menuBtn.addEventListener('click', () => {
      audio.playSwitch();
      el.pauseMenuModal.classList.remove('hidden');
    });
  }
  if (el.closePauseMenuBtn && el.pauseMenuModal) {
    el.closePauseMenuBtn.addEventListener('click', () => el.pauseMenuModal.classList.add('hidden'));
  }
  if (el.lawDrawerBtn && el.lawDrawer) {
    el.lawDrawerBtn.addEventListener('click', () => {
      if (isAttackLocked()) return;
      audio.playSwitch();
      el.lawDrawer.classList.toggle('hidden');
      const isOpen = !el.lawDrawer.classList.contains('hidden');
      document.body.classList.toggle('is-law-open', isOpen);
      if (isOpen && window.GameDB) window.GameDB.recordFormulaOpen();
    });
  }
  if (el.closeLawDrawerBtn && el.lawDrawer) {
    el.closeLawDrawerBtn.addEventListener('click', () => {
      el.lawDrawer.classList.add('hidden');
      document.body.classList.remove('is-law-open');
    });
  }

  if (el.modeSelector) {
    el.modeSelector.querySelectorAll('.mode-card').forEach((card) => {
      card.addEventListener('click', () => {
        audio.playSwitch();
        state.learningMode = card.dataset.mode === 'intro' ? 'intro' : 'review';
        el.modeSelector.querySelectorAll('.mode-card').forEach((c) => c.classList.toggle('is-selected', c === card));
        updateHud();
      });
    });
  }

  function openTeacherAuthModal() {
    audio.playSwitch();
    if (el.teacherPassError) el.teacherPassError.style.display = 'none';
    if (el.teacherPassInput) {
      el.teacherPassInput.value = '';
      el.teacherPassInput.style.borderColor = '';
    }
    if (el.teacherAuthModal) {
      el.teacherAuthModal.classList.remove('hidden');
      if (el.teacherPassInput) setTimeout(() => el.teacherPassInput.focus(), 50);
    }
  }

  function submitTeacherPassword() {
    const pass = (el.teacherPassInput ? el.teacherPassInput.value : '').trim();
    if (pass === '13579') {
      audio.playHit();
      if (el.teacherPassError) el.teacherPassError.style.display = 'none';
      if (el.teacherAuthModal) el.teacherAuthModal.classList.add('hidden');
      sessionStorage.setItem('eq_teacher_auth', '13579');
      window.open('thongke.html?auth=13579', '_blank');
    } else {
      audio.playDamage();
      if (el.teacherPassError) {
        el.teacherPassError.textContent = 'Mật khẩu sai, vui lòng thử lại.';
        el.teacherPassError.style.display = 'block';
      }
      if (el.teacherPassInput) {
        el.teacherPassInput.style.borderColor = '#EF4444';
        el.teacherPassInput.focus();
        el.teacherPassInput.select();
      }
    }
  }

  if (el.teacherStatsBtn) {
    el.teacherStatsBtn.addEventListener('click', openTeacherAuthModal);
  }
  if (el.closeTeacherAuthBtn && el.teacherAuthModal) {
    el.closeTeacherAuthBtn.addEventListener('click', () => el.teacherAuthModal.classList.add('hidden'));
  }
  if (el.confirmTeacherPassBtn) {
    el.confirmTeacherPassBtn.addEventListener('click', submitTeacherPassword);
  }
  if (el.teacherPassInput) {
    el.teacherPassInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitTeacherPassword();
      }
    });
  }

  if (el.masteryBtn) {
    el.masteryBtn.addEventListener('click', () => {
      audio.playSwitch();
      renderMasteryModal();
      el.masteryModal.classList.remove('hidden');
    });
  }
  if (el.closeMasteryBtn) {
    el.closeMasteryBtn.addEventListener('click', () => el.masteryModal.classList.add('hidden'));
  }

  const studentClassInputEl = document.getElementById('studentClassInput');
  const introFormErrorEl = document.getElementById('introFormError');

  function clearIntroFieldError(inputEl) {
    if (inputEl) inputEl.style.borderColor = '';
    if (introFormErrorEl) introFormErrorEl.style.display = 'none';
  }
  if (el.studentIdInput) {
    el.studentIdInput.addEventListener('input', () => clearIntroFieldError(el.studentIdInput));
    el.studentIdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const hasClass = studentClassInputEl && (studentClassInputEl.value || '').trim().length > 0;
        if (!hasClass && studentClassInputEl) {
          studentClassInputEl.focus();
        } else {
          el.startGameBtn.click();
        }
      }
    });
  }
  if (studentClassInputEl) {
    studentClassInputEl.addEventListener('input', () => clearIntroFieldError(studentClassInputEl));
    studentClassInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.startGameBtn.click();
      }
    });
  }

  el.startGameBtn.addEventListener('click', () => {
    const rawId = (el.studentIdInput.value || '').trim();
    const rawClass = studentClassInputEl ? (studentClassInputEl.value || '').trim() : '';
    if (!rawId || !rawClass) {
      audio.playDamage();
      if (introFormErrorEl) {
        introFormErrorEl.textContent = 'Vui lòng nhập đầy đủ cả Họ tên / Mã học sinh và Lớp trước khi bắt đầu!';
        introFormErrorEl.style.display = 'block';
      }
      if (!rawId) {
        el.studentIdInput.style.borderColor = '#EF4444';
        el.studentIdInput.placeholder = 'Bắt buộc nhập Họ tên hoặc Mã số!';
      } else {
        el.studentIdInput.style.borderColor = '';
      }
      if (!rawClass && studentClassInputEl) {
        studentClassInputEl.style.borderColor = '#EF4444';
        studentClassInputEl.placeholder = 'Bắt buộc!';
      } else if (studentClassInputEl) {
        studentClassInputEl.style.borderColor = '';
      }
      if (!rawId) {
        el.studentIdInput.focus();
      } else if (studentClassInputEl) {
        studentClassInputEl.focus();
      }
      return;
    }
    el.studentIdInput.style.borderColor = '';
    if (studentClassInputEl) studentClassInputEl.style.borderColor = '';
    if (introFormErrorEl) introFormErrorEl.style.display = 'none';
    audio.playSwitch();
    if (arena3d.vfx && arena3d.vfx.audio) arena3d.vfx.audio.ensureContext();
    state.studentId = rawId;
    if (window.GameDB) {
      window.GameDB.startSession(rawId, state.learningMode, rawClass);
    }
    arena3d.autoRotate = false;
    arena3d.resetCamera();
    syncCameraForDevice();
    el.introModal.classList.add('hidden');
    startDungeon(state.dungeonIdx);
  });

  el.dungeonTabs.querySelectorAll('.d-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetIdx = parseInt(btn.dataset.dungeon, 10);
      const unlocked =
        state.teacherUnlockedAll ||
        targetIdx === 0 ||
        state.clearedDungeons.has(targetIdx - 1) ||
        state.clearedDungeons.has(targetIdx);
      if (!unlocked) {
        toast(`Cần hoàn thành Phụ bản ${targetIdx} trước khi mở khóa!`, true);
        return;
      }
      audio.playSwitch();
      if (el.pauseMenuModal) el.pauseMenuModal.classList.add('hidden');
      startDungeon(targetIdx);
    });
  });

  el.resetCamBtn.addEventListener('click', () => {
    arena3d.resetCamera();
    syncCameraForDevice();
  });

  el.retryDungeonBtn.addEventListener('click', () => {
    el.resultModal.classList.add('hidden');
    state.telemetry.retries += 1;
    if (window.GameDB) window.GameDB.recordReplay(getDetailedStepLabel());
    startDungeon(state.dungeonIdx, state.enemyIdx);
  });

  el.nextDungeonBtn.addEventListener('click', () => {
    el.resultModal.classList.add('hidden');
    startDungeon(Math.min(DUNGEONS.length - 1, state.dungeonIdx + 1));
  });

  el.soundBtn.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    if (arena3d.vfx && arena3d.vfx.audio) {
      arena3d.vfx.audio.enabled = audio.enabled;
    }
    el.soundBtn.textContent = audio.enabled ? 'Âm thanh' : 'Đã tắt tiếng';
  });

  function openTeacherPortal() {
    if (el.firebaseUrlInput) el.firebaseUrlInput.value = getFirebaseUrl();
    el.apiKeyInput.value = getApiKey();
    el.configModal.classList.remove('hidden');
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'G' || e.key === 'g')) {
      e.preventDefault();
      openTeacherPortal();
      return;
    }

    // Bỏ qua nếu đang giữ phím tổ hợp hoặc đang gõ trong ô nhập liệu
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    // Khi đang ở màn hình khởi đầu, bấm Enter (kể cả sau khi chọn chế độ) sẽ bấm BẮT ĐẦU CHƠI
    if (el.introModal && !el.introModal.classList.contains('hidden')) {
      if (e.key === 'Enter' && !isTyping) {
        e.preventDefault();
        el.startGameBtn.click();
      }
      return;
    }

    if (isTyping) return;

    // Không kích hoạt phím tắt A/B/C khi đang mở các hộp thoại tạm dừng / kết quả / cài đặt
    const blockingModals = [
      el.pauseMenuModal,
      el.masteryModal,
      el.resultModal,
      el.configModal,
      el.teacherAuthModal
    ];
    if (blockingModals.some((m) => m && !m.classList.contains('hidden'))) return;

    // Phím tắt A / B / C chọn nhanh đáp án tương ứng
    const k = (e.key || '').toUpperCase();
    if (k === 'A' || k === 'B' || k === 'C') {
      const container =
        el.dialogModal && !el.dialogModal.classList.contains('hidden')
          ? el.dialogModal
          : el.phaseDock;
      if (!container) return;
      const btns = container.querySelectorAll('button:not(:disabled)');
      for (const btn of btns) {
        const badge = btn.querySelector('.skill-key');
        if (badge && badge.textContent.trim().toUpperCase() === k) {
          e.preventDefault();
          btn.click();
          return;
        }
      }
    }
  });
  if (el.labBadgeBtn) {
    el.labBadgeBtn.addEventListener('dblclick', openTeacherPortal);
  }
  el.teacherUnlockBtn.addEventListener('click', () => {
    state.teacherUnlockedAll = true;
    updateHud();
    el.configModal.classList.add('hidden');
    toast('Chế độ Giáo viên: Đã mở khóa cả 3 Phụ bản!', false);
  });
  el.teacherExportCsvBtn.addEventListener('click', exportCsvForTeacher);
  el.closeConfigBtn.addEventListener('click', () => el.configModal.classList.add('hidden'));
  el.clearKeyBtn.addEventListener('click', () => {
    sessionStorage.removeItem('eq_gemini_key');
    localStorage.removeItem('eq_firebase_url');
    if (el.firebaseUrlInput) el.firebaseUrlInput.value = '';
    el.apiKeyInput.value = '';
  });
  el.saveConfigBtn.addEventListener('click', () => {
    const k = el.apiKeyInput.value.trim();
    if (k) sessionStorage.setItem('eq_gemini_key', k);
    else sessionStorage.removeItem('eq_gemini_key');
    if (el.firebaseUrlInput) {
      const fb = el.firebaseUrlInput.value.trim();
      if (fb) localStorage.setItem('eq_firebase_url', fb);
      else localStorage.removeItem('eq_firebase_url');
    }
    el.configModal.classList.add('hidden');
  });

  const params = new URLSearchParams(window.location.hash.replace(/^#/, '') || window.location.search);
  if (params.get('mode') === 'intro') state.learningMode = 'intro';
  if (params.get('device') === 'mobile' || params.get('device') === 'desktop') {
    state.deviceMode = params.get('device');
  }
  applyDeviceMode(state.deviceMode);

  const dParam = parseInt(params.get('dungeon') || '0', 10);
  const eParam = parseInt(params.get('enemy') || '0', 10);
  startDungeon(!Number.isNaN(dParam) && dParam >= 0 && dParam <= 2 ? dParam : 0);
  if (!Number.isNaN(eParam) && eParam > 0 && eParam < currentDungeon().enemies.length) {
    state.enemyIdx = eParam;
    initEnemyEncounter();
    if (el.introModal && el.introModal.classList.contains('hidden')) {
      if (typeof audio.playBossIntro === 'function') audio.playBossIntro(state.dungeonIdx);
    }
  }
  if (params.get('autostart') === '1') {
    state.studentId = '11A1_Test';
    state.teacherUnlockedAll = true;
    arena3d.autoRotate = false;
    updateHud();
    el.introModal.classList.add('hidden');
    if (params.get('demoqa') === '1') {
      openBossTauntDialog(currentEnemy());
    } else if (params.get('demospotlight') === '1') {
      state.phase = 3;
      state.ammoReady = true;
      state.ammoText = currentEnemy().craftAmmoText(state.simParams);
      state.sidekickHandled = true;
      if (el.lawDrawer) el.lawDrawer.classList.remove('hidden');
      updateHud();
      renderPhaseDock();
    }
  }

  window.addEventListener('load', () => {
    renderMathIn(document.body);
  });

  function loop(nowMs) {
    arena3d.renderFrame(nowMs * 0.001);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
