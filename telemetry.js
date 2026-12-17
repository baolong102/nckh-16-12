// Link Firebase Realtime Database (khong co dau / o cuoi)
const DB_URL = "https://vatly11-hue-default-rtdb.asia-southeast1.firebasedatabase.app";

const TOPIC_LABELS = {
  coulomb: "Định luật Coulomb & Điện môi",
  field: "Cường độ điện trường E = F/|q|",
  superposition: "Nguyên lý chồng chất điện trường",
  trajectory: "Quỹ đạo hạt mang điện trong ĐT đều",
  capacitor: "Tụ điện & Năng lượng tụ điện"
};

function detectBrowser() {
  const ua = navigator.userAgent || "";
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/") && !ua.includes("Edg/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "Safari";
  return "Khác";
}

function inferClassGroup(studentId, explicitClass) {
  const clean = String(explicitClass || "").trim();
  if (clean) return clean.toUpperCase();
  const m = String(studentId || "").trim().match(/^(1[0-2][A-Za-z]\d{1,2})/);
  return m ? m[1].toUpperCase() : "Chưa phân lớp";
}

function createEmptyTopicStats() {
  const out = {};
  Object.keys(TOPIC_LABELS).forEach((k) => {
    out[k] = {
      label: TOPIC_LABELS[k],
      ok: 0,
      err: 0,
      first_try_ok: 0,
      total_q: 0,
      think_sec_sum: 0,
      hints: 0,
      sim_before_ans: 0
    };
  });
  return out;
}

const GameDB = {
  sessionId: null,
  startTime: null,
  currentLevel: "Màn 1 – Khởi động",
  isFinished: false,
  replayCount: 0,
  replayByLevel: {},
  simInteractions: 0,
  resetCount: 0,
  hintUsedCount: 0,
  formulaOpens: 0,
  fastGuesses: 0,
  totalQuestions: 0,
  firstTryCorrectCount: 0,
  totalThinkSec: 0,
  experimentedBeforeAnswerCount: 0,
  simChangesBeforeLock: 0,
  simChangesBeforeLockSum: 0,
  trapTotal: 0,
  trapPassed: 0,
  postHintAttempts: 0,
  postHintSuccessCount: 0,
  persistenceRecoveries: 0,
  completionPct: 0,
  lastScore: 0,
  lastHp: 100,
  topicStats: createEmptyTopicStats(),

  getDeviceType() {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop";
  },

  getResolution() {
    return `${window.screen ? window.screen.width : window.innerWidth}x${window.screen ? window.screen.height : window.innerHeight}`;
  },

  computeDerivedMetrics(statusOverride) {
    const firstTryPct = this.totalQuestions > 0 ? Math.round((this.firstTryCorrectCount / this.totalQuestions) * 100) : 0;
    const avgThinkSec = this.totalQuestions > 0 ? Number((this.totalThinkSec / this.totalQuestions).toFixed(1)) : 0;
    const expBeforePct = this.totalQuestions > 0 ? Math.round((this.experimentedBeforeAnswerCount / this.totalQuestions) * 100) : 0;
    const avgSimChangesPerQ = this.totalQuestions > 0 ? Number((this.simChangesBeforeLockSum / this.totalQuestions).toFixed(1)) : 0;
    const trapPassPct = this.trapTotal > 0 ? Math.round((this.trapPassed / this.trapTotal) * 100) : null;
    const postHintPct = this.postHintAttempts > 0 ? Math.round((this.postHintSuccessCount / this.postHintAttempts) * 100) : null;
    const masteryTier = this.totalQuestions === 0 ? "Chưa đánh giá" : firstTryPct >= 75 ? "Mạnh" : firstTryPct >= 50 ? "Trung bình" : "Cần củng cố";

    // Engagement score (0-100): kết hợp thao tác thực nghiệm + độ chính xác + thời gian suy nghĩ hợp lý
    const simScore = Math.min(35, this.simInteractions * 3.5);
    const accScore = Math.round(firstTryPct * 0.45);
    const thinkScore = avgThinkSec >= 3 && avgThinkSec <= 90 ? 20 : avgThinkSec > 0 ? 8 : 0;
    const engagementScore = Math.min(100, Math.round(simScore + accScore + thinkScore));

    // Tự động phát hiện cảnh báo sư phạm
    const alerts = [];
    if (this.lastHp < 40) alerts.push("HP thấp (<40)");
    if (this.fastGuesses >= 2 || (this.totalQuestions >= 2 && avgThinkSec > 0 && avgThinkSec < 3)) {
      alerts.push("Bấm quá nhanh / đoán mò");
    }
    if (this.totalQuestions >= 2 && expBeforePct < 30) {
      alerts.push("Ít thao tác thí nghiệm");
    }
    if (this.hintUsedCount >= 3) {
      alerts.push("Dùng nhiều gợi ý (≥3)");
    }
    if (statusOverride === "abandoned") {
      alerts.push("Bỏ cuộc giữa chừng");
    } else if (statusOverride === "failed") {
      alerts.push("Thua / Kẹt màn");
    }

    return {
      first_try_pct: firstTryPct,
      avg_think_sec: avgThinkSec,
      experimented_before_answer_pct: expBeforePct,
      avg_sim_changes_per_q: avgSimChangesPerQ,
      trap_total: this.trapTotal,
      trap_passed: this.trapPassed,
      trap_pass_pct: trapPassPct,
      mastery_tier: masteryTier,
      post_hint_success_pct: postHintPct,
      engagement_score: engagementScore,
      alerts
    };
  },

  async startSession(studentId, learningMode = "intro", explicitClass = "") {
    this.startTime = Date.now();
    const safeName = String(studentId || "HS").replace(/[^a-zA-Z0-9_-]/g, "");
    this.sessionId = `ss_${this.startTime}_${safeName}`;
    this.isFinished = false;
    this.currentLevel = "Màn 1 – Bước 1: Đọc số liệu";
    this.replayCount = 0;
    this.replayByLevel = {};
    this.simInteractions = 0;
    this.resetCount = 0;
    this.hintUsedCount = 0;
    this.formulaOpens = 0;
    this.fastGuesses = 0;
    this.totalQuestions = 0;
    this.firstTryCorrectCount = 0;
    this.totalThinkSec = 0;
    this.experimentedBeforeAnswerCount = 0;
    this.simChangesBeforeLock = 0;
    this.simChangesBeforeLockSum = 0;
    this.trapTotal = 0;
    this.trapPassed = 0;
    this.postHintAttempts = 0;
    this.postHintSuccessCount = 0;
    this.persistenceRecoveries = 0;
    this.completionPct = 0;
    this.lastScore = 0;
    this.lastHp = 100;
    this.topicStats = createEmptyTopicStats();

    const classGroup = inferClassGroup(studentId, explicitClass);
    const modeLabel = learningMode === "intro" ? "Trước buổi học (Mở đầu)" : "Sau buổi học (Củng cố)";

    const data = {
      session_id: this.sessionId,
      student_id: studentId,
      class_group: classGroup,
      learning_mode: modeLabel,
      learning_mode_code: learningMode,
      start_time: this.startTime,
      end_time: null,
      total_duration: 0,
      device_type: this.getDeviceType(),
      browser: detectBrowser(),
      resolution: this.getResolution(),
      completion_status: "playing",
      completion_pct: 0,
      drop_off_point: this.currentLevel,
      score: 0,
      hp_remaining: 100,
      replay_count: 0,
      sim_interactions: 0,
      reset_count: 0,
      hint_used_count: 0,
      formula_opens: 0,
      fast_guesses: 0,
      total_questions: 0,
      first_try_correct_count: 0,
      first_try_pct: 0,
      avg_think_sec: 0,
      experimented_before_answer_pct: 0,
      post_hint_success_pct: null,
      persistence_recoveries: 0,
      engagement_score: 0,
      alerts: [],
      topic_stats: this.topicStats
    };

    try {
      await fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PUT",
        body: JSON.stringify(data)
      });
    } catch (_) {}
  },

  updateStep(stepLabel, completionPct) {
    if (!this.sessionId) return;
    if (stepLabel) this.currentLevel = stepLabel;
    if (typeof completionPct === "number") {
      this.completionPct = Math.max(this.completionPct, Math.min(100, Math.round(completionPct)));
    }
    this._patchSummary({
      drop_off_point: this.currentLevel,
      completion_pct: this.completionPct,
      total_duration: Math.round((Date.now() - this.startTime) / 1000)
    });
  },

  recordSimInteraction(paramName) {
    if (!this.sessionId) return;
    this.simInteractions += 1;
    this.simChangesBeforeLock += 1;
    // Debounce nhẹ: chỉ PATCH mỗi 2 thao tác để tránh spam REST API khi kéo thanh trượt
    if (this.simInteractions === 1 || this.simInteractions % 2 === 0) {
      const derived = this.computeDerivedMetrics();
      this._patchSummary({
        sim_interactions: this.simInteractions,
        engagement_score: derived.engagement_score
      });
    }
  },

  recordReset() {
    if (!this.sessionId) return;
    this.resetCount += 1;
    this._patchSummary({ reset_count: this.resetCount });
  },

  recordHint(topicId) {
    if (!this.sessionId) return;
    this.hintUsedCount += 1;
    if (topicId && this.topicStats[topicId]) {
      this.topicStats[topicId].hints += 1;
    }
    const derived = this.computeDerivedMetrics();
    this._patchSummary({
      hint_used_count: this.hintUsedCount,
      topic_stats: this.topicStats,
      alerts: derived.alerts
    });
  },

  recordFormulaOpen() {
    if (!this.sessionId) return;
    this.formulaOpens += 1;
    this._patchSummary({ formula_opens: this.formulaOpens });
  },

  async logAction({
    levelId,
    stepLabel,
    topicId,
    timeOnTask,
    attemptsCount,
    isCorrect,
    wrongInput,
    feedbackShown,
    hintUsed,
    postHintSuccess,
    firstTryCorrect,
    simInteractionsBefore,
    isTrap,
    currentScore,
    currentHp,
    completionPct
  }) {
    if (!this.sessionId) return;
    const label = stepLabel || levelId;
    this.currentLevel = label;
    if (typeof completionPct === "number") {
      this.completionPct = Math.max(this.completionPct, Math.min(100, Math.round(completionPct)));
    }
    this.lastScore = typeof currentScore === "number" ? currentScore : this.lastScore;
    this.lastHp = typeof currentHp === "number" ? currentHp : this.lastHp;

    const thinkSec = Math.max(0.5, Number((timeOnTask || 0).toFixed(1)));
    const changesForThisQ = this.simChangesBeforeLock;
    this.simChangesBeforeLock = 0;
    const experimentedBefore = (simInteractionsBefore || 0) > 0 || changesForThisQ > 0;
    const isFast = thinkSec < 3;

    this.totalQuestions += 1;
    this.totalThinkSec += thinkSec;
    this.simChangesBeforeLockSum += changesForThisQ;
    if (isTrap) {
      this.trapTotal += 1;
      if (isCorrect) this.trapPassed += 1;
    }
    if (isFast) this.fastGuesses += 1;
    if (firstTryCorrect) this.firstTryCorrectCount += 1;
    if (experimentedBefore) this.experimentedBeforeAnswerCount += 1;
    if (hintUsed > 0) {
      this.postHintAttempts += 1;
      if (isCorrect) this.postHintSuccessCount += 1;
    }
    if (isCorrect && (attemptsCount || 1) > 1) {
      this.persistenceRecoveries += 1;
    }

    if (topicId && this.topicStats[topicId]) {
      const ts = this.topicStats[topicId];
      ts.total_q += 1;
      if (isCorrect) ts.ok += 1;
      else ts.err += 1;
      if (firstTryCorrect) ts.first_try_ok += 1;
      ts.think_sec_sum = Number((ts.think_sec_sum + thinkSec).toFixed(1));
      if (experimentedBefore) ts.sim_before_ans += 1;
    }

    const logData = {
      timestamp: Date.now(),
      level_id: levelId || "",
      step_label: label,
      topic_id: topicId || "",
      time_on_task: thinkSec,
      attempts_count: attemptsCount || 1,
      is_correct: Boolean(isCorrect),
      wrong_inputs_log: wrongInput || "",
      feedback_shown: feedbackShown || "",
      hint_used_count: hintUsed || 0,
      post_hint_success: postHintSuccess ?? null,
      first_try_correct: Boolean(firstTryCorrect),
      sim_interactions_before: simInteractionsBefore || 0,
      sim_changes_before_lock: changesForThisQ,
      is_trap: Boolean(isTrap),
      experimented_before_answer: experimentedBefore
    };

    try {
      fetch(`${DB_URL}/logs/${this.sessionId}.json`, {
        method: "POST",
        body: JSON.stringify(logData)
      }).catch(() => {});
    } catch (_) {}

    const derived = this.computeDerivedMetrics();
    this._patchSummary({
      score: this.lastScore,
      hp_remaining: this.lastHp,
      drop_off_point: label,
      completion_pct: this.completionPct,
      total_duration: Math.round((Date.now() - this.startTime) / 1000),
      sim_interactions: this.simInteractions,
      reset_count: this.resetCount,
      hint_used_count: this.hintUsedCount,
      formula_opens: this.formulaOpens,
      fast_guesses: this.fastGuesses,
      total_questions: this.totalQuestions,
      first_try_correct_count: this.firstTryCorrectCount,
      persistence_recoveries: this.persistenceRecoveries,
      topic_stats: this.topicStats,
      ...derived
    });
  },

  async endSession(status, finalScore, finalHp) {
    if (!this.sessionId) return;
    this.isFinished = true;
    this.lastScore = typeof finalScore === "number" ? finalScore : this.lastScore;
    this.lastHp = typeof finalHp === "number" ? finalHp : this.lastHp;
    if (status === "completed") this.completionPct = 100;
    const endTime = Date.now();
    const derived = this.computeDerivedMetrics(status);

    await this._patchSummary({
      end_time: endTime,
      total_duration: Math.round((endTime - this.startTime) / 1000),
      completion_status: status,
      completion_pct: this.completionPct,
      score: this.lastScore,
      hp_remaining: this.lastHp,
      drop_off_point: status === "completed" ? "Hoàn thành toàn bộ" : this.currentLevel,
      sim_interactions: this.simInteractions,
      reset_count: this.resetCount,
      hint_used_count: this.hintUsedCount,
      formula_opens: this.formulaOpens,
      fast_guesses: this.fastGuesses,
      total_questions: this.totalQuestions,
      first_try_correct_count: this.firstTryCorrectCount,
      persistence_recoveries: this.persistenceRecoveries,
      topic_stats: this.topicStats,
      ...derived
    });
  },

  async recordReplay(levelKey) {
    if (!this.sessionId) return;
    this.replayCount += 1;
    const k = levelKey || this.currentLevel || "unknown";
    this.replayByLevel[k] = (this.replayByLevel[k] || 0) + 1;
    this._patchSummary({
      replay_count: this.replayCount,
      replay_by_level: this.replayByLevel
    });
  },

  async _patchSummary(payload) {
    if (!this.sessionId) return;
    try {
      await fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
    } catch (_) {}
  }
};

window.GameDB = GameDB;

window.addEventListener("beforeunload", () => {
  if (GameDB.sessionId && !GameDB.isFinished) {
    const endTime = Date.now();
    const derived = GameDB.computeDerivedMetrics("abandoned");
    try {
      fetch(`${DB_URL}/summary/${GameDB.sessionId}.json`, {
        method: "PATCH",
        keepalive: true,
        body: JSON.stringify({
          end_time: endTime,
          total_duration: Math.round((endTime - GameDB.startTime) / 1000),
          completion_status: "abandoned",
          completion_pct: GameDB.completionPct,
          drop_off_point: GameDB.currentLevel,
          alerts: derived.alerts
        })
      });
    } catch (_) {}
  }
});
