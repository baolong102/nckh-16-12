// Link Firebase Realtime Database (khong co dau / o cuoi)
const DB_URL = "https://vatly11-hue-default-rtdb.asia-southeast1.firebasedatabase.app";

const GameDB = {
  sessionId: null,
  startTime: null,
  currentLevel: "menu",
  isFinished: false,
  replayCount: 0,

  getDeviceType() {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop";
  },

  async startSession(studentId, classGroup = "ChuaPhanLop") {
    this.startTime = Date.now();
    const safeName = String(studentId || "HS").replace(/[^a-zA-Z0-9_-]/g, "");
    this.sessionId = `ss_${this.startTime}_${safeName}`;
    this.isFinished = false;
    this.currentLevel = "man1_start";

    const data = {
      session_id: this.sessionId,
      student_id: studentId,
      class_group: classGroup,
      start_time: this.startTime,
      end_time: null,
      total_duration: 0,
      device_type: this.getDeviceType(),
      completion_status: "playing",
      drop_off_point: "start",
      score: 0,
      hp_remaining: 100,
      replay_count: 0
    };

    try {
      await fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PUT",
        body: JSON.stringify(data)
      });
    } catch (_) {}
  },

  async logAction({ levelId, timeOnTask, attemptsCount, wrongInput, hintUsed, postHintSuccess, firstTryCorrect, currentScore, currentHp }) {
    if (!this.sessionId) return;
    this.currentLevel = levelId;

    const logData = {
      timestamp: Date.now(),
      level_id: levelId,
      time_on_task: timeOnTask || 0,
      attempts_count: attemptsCount || 1,
      wrong_inputs_log: wrongInput || "",
      hint_used_count: hintUsed || 0,
      post_hint_success: postHintSuccess ?? null,
      first_try_correct: firstTryCorrect ?? false
    };

    try {
      fetch(`${DB_URL}/logs/${this.sessionId}.json`, {
        method: "POST",
        body: JSON.stringify(logData)
      }).catch(() => {});

      fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PATCH",
        body: JSON.stringify({
          score: currentScore,
          hp_remaining: currentHp,
          drop_off_point: levelId
        })
      }).catch(() => {});
    } catch (_) {}
  },

  async endSession(status, finalScore, finalHp) {
    if (!this.sessionId) return;
    this.isFinished = true;
    const endTime = Date.now();

    try {
      await fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PATCH",
        body: JSON.stringify({
          end_time: endTime,
          total_duration: Math.round((endTime - this.startTime) / 1000),
          completion_status: status,
          score: finalScore,
          hp_remaining: finalHp,
          drop_off_point: status === "completed" ? "none" : this.currentLevel
        })
      });
    } catch (_) {}
  },

  async recordReplay() {
    if (!this.sessionId) return;
    this.replayCount++;
    try {
      fetch(`${DB_URL}/summary/${this.sessionId}.json`, {
        method: "PATCH",
        body: JSON.stringify({ replay_count: this.replayCount })
      }).catch(() => {});
    } catch (_) {}
  }
};

window.GameDB = GameDB;

window.addEventListener("beforeunload", () => {
  if (GameDB.sessionId && !GameDB.isFinished) {
    const endTime = Date.now();
    try {
      fetch(`${DB_URL}/summary/${GameDB.sessionId}.json`, {
        method: "PATCH",
        keepalive: true,
        body: JSON.stringify({
          end_time: endTime,
          total_duration: Math.round((endTime - GameDB.startTime) / 1000),
          completion_status: "abandoned",
          drop_off_point: GameDB.currentLevel
        })
      });
    } catch (_) {}
  }
});
