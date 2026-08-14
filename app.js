/**
 * GoodGYM Clone - AI Fitness Counter (Web / PWA)
 * 使用 MediaPipe Pose Landmarker 实现实时姿态检测与动作计数
 */

import {
  PoseLandmarker,
  FilesetResolver,
  DrawingUtils
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

// ==================== 配置 ====================
const EXERCISES = {
  squat: {
    name: "深蹲",
    // 使用左右髋-膝-踝的平均角度
    left: [23, 25, 27],   // left hip, knee, ankle
    right: [24, 26, 28],
    downAngle: 100,
    upAngle: 160,
    isLeg: true
  },
  pushup: {
    name: "俯卧撑",
    left: [11, 13, 15],   // shoulder, elbow, wrist
    right: [12, 14, 16],
    downAngle: 90,
    upAngle: 160,
    isLeg: false
  },
  bicep_curl: {
    name: "二头弯举",
    left: [11, 13, 15],
    right: [12, 14, 16],
    downAngle: 160,
    upAngle: 50,
    isLeg: false
  },
  overhead_press: {
    name: "推举",
    left: [11, 13, 15],
    right: [12, 14, 16],
    downAngle: 90,
    upAngle: 160,
    isLeg: false
  },
  lateral_raise: {
    name: "侧平举",
    left: [23, 11, 13],   // hip, shoulder, elbow
    right: [24, 12, 14],
    downAngle: 30,
    upAngle: 80,
    isLeg: false
  },
  knee_raise: {
    name: "提膝",
    left: [23, 25, 27],
    right: [24, 26, 28],
    downAngle: 160,
    upAngle: 90,
    isLeg: true
  },
  crunch: {
    name: "卷腹",
    left: [11, 23, 25],   // shoulder, hip, knee
    right: [12, 24, 26],
    downAngle: 140,
    upAngle: 100,
    isLeg: false
  },
  glute_bridge: {
    name: "臀桥",
    left: [11, 23, 25],
    right: [12, 24, 26],
    downAngle: 150,
    upAngle: 170,
    isLeg: true
  }
};

// ==================== 状态 ====================
let poseLandmarker = null;
let drawingUtils = null;
let webcamRunning = false;
let isCounting = false;
let currentExercise = "squat";
let repCount = 0;
let stage = null; // "up" | "down"
let lastAngle = 0;
let lastSpeakCount = -1;
let history = JSON.parse(localStorage.getItem("goodgym_history") || "[]");
let settings = {
  voice: true,
  skeleton: true,
  mirror: true,
  privacy: false,
  dailyGoal: 50
};

// DOM
const loadingScreen = document.getElementById("loading-screen");
const progressEl = document.getElementById("progress");
const loadingText = document.getElementById("loading-text");
const app = document.getElementById("app");
const video = document.getElementById("webcam");
const canvas = document.getElementById("output-canvas");
const ctx = canvas.getContext("2d");
const privacyMask = document.getElementById("privacy-mask");

const repCountEl = document.getElementById("rep-count");
const exerciseNameEl = document.getElementById("exercise-name");
const angleDisplay = document.getElementById("angle-display");
const stageDisplay = document.getElementById("stage-display");

const btnStartStop = document.getElementById("btn-start-stop");
const btnReset = document.getElementById("btn-reset");
const btnPrivacy = document.getElementById("btn-privacy");
const exerciseList = document.getElementById("exercise-list");

// ==================== 工具函数 ====================
function calculateAngle(a, b, c) {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return angle;
}

function getLandmark(landmarks, idx) {
  return landmarks[idx];
}

function speak(text) {
  if (!settings.voice || !window.speechSynthesis) return;
  const utter = new SpeechSynthesisUtterance(String(text));
  utter.lang = "zh-CN";
  utter.rate = 1.1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

function saveHistory() {
  localStorage.setItem("goodgym_history", JSON.stringify(history));
}

function loadSettings() {
  const saved = localStorage.getItem("goodgym_settings");
  if (saved) Object.assign(settings, JSON.parse(saved));
  document.getElementById("toggle-voice").checked = settings.voice;
  document.getElementById("toggle-skeleton").checked = settings.skeleton;
  document.getElementById("toggle-mirror").checked = settings.mirror;
  document.getElementById("toggle-privacy").checked = settings.privacy;
  document.getElementById("daily-goal").value = settings.dailyGoal;
}

function saveSettings() {
  localStorage.setItem("goodgym_settings", JSON.stringify(settings));
}

// ==================== 计数逻辑 ====================
function updateCounter(angle, cfg) {
  const down = cfg.downAngle;
  const up = cfg.upAngle;

  // 针对不同动作方向做适配（二头弯举是越小越“起”）
  const isReverse = up < down;

  if (!isReverse) {
    if (angle > up) stage = "up";
    if (angle < down && stage === "up") {
      stage = "down";
      repCount++;
      onRepComplete();
    }
  } else {
    // 反向动作（如弯举）
    if (angle < up) stage = "up";
    if (angle > down && stage === "up") {
      stage = "down";
      repCount++;
      onRepComplete();
    }
  }

  lastAngle = angle;
  return repCount;
}

function onRepComplete() {
  repCountEl.textContent = repCount;
  if (repCount !== lastSpeakCount) {
    lastSpeakCount = repCount;
    if (repCount % 5 === 0 || repCount <= 3) {
      speak(repCount);
    }
  }
  // 达到每日目标提示
  if (repCount === settings.dailyGoal) {
    speak("恭喜完成今日目标");
  }
}

// ==================== MediaPipe 初始化 ====================
async function createPoseLandmarker() {
  loadingText.textContent = "加载 AI 模型中...";
  progressEl.style.width = "30%";

  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );

  progressEl.style.width = "60%";

  poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numPoses: 1
  });

  drawingUtils = new DrawingUtils(ctx);
  progressEl.style.width = "100%";
  loadingText.textContent = "准备就绪！";
}

// ==================== 摄像头 ====================
async function enableCam() {
  if (!poseLandmarker) return;

  const constraints = {
    video: {
      facingMode: "user",
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = stream;
    video.addEventListener("loadeddata", () => {
      webcamRunning = true;
      predictWebcam();
    });
  } catch (err) {
    console.error(err);
    alert("无法打开摄像头，请检查权限或使用 HTTPS / localhost 访问");
  }
}

let lastVideoTime = -1;

function predictWebcam() {
  if (!webcamRunning) return;

  const now = performance.now();
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;

    // 调整 canvas 尺寸
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const results = poseLandmarker.detectForVideo(video, now);

    // 清空并绘制
    ctx.save();
    if (settings.mirror) {
      ctx.scale(-1, 1);
      ctx.translate(-canvas.width, 0);
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 不绘制视频本身，只画骨骼（视频已经在底层）
    // 如果想画视频也可以：ctx.drawImage(video, 0, 0);

    if (results.landmarks && results.landmarks.length > 0) {
      const landmarks = results.landmarks[0];

      if (settings.skeleton) {
        drawingUtils.drawLandmarks(landmarks, {
          radius: 4,
          color: "#22c55e",
          fillColor: "#22c55e"
        });
        drawingUtils.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
          color: "#94a3b8",
          lineWidth: 2
        });
      }

      // 计算角度并计数
      if (isCounting) {
        const cfg = EXERCISES[currentExercise];
        const leftPts = cfg.left.map(i => landmarks[i]);
        const rightPts = cfg.right.map(i => landmarks[i]);

        // 取左右平均角度（更稳定）
        let angleL = calculateAngle(leftPts[0], leftPts[1], leftPts[2]);
        let angleR = calculateAngle(rightPts[0], rightPts[1], rightPts[2]);
        let angle = (angleL + angleR) / 2;

        updateCounter(angle, cfg);

        angleDisplay.textContent = Math.round(angle) + "°";
        stageDisplay.textContent = stage || "—";
      }
    }
    ctx.restore();
  }

  requestAnimationFrame(predictWebcam);
}

// ==================== UI 事件 ====================
function initExerciseList() {
  exerciseList.innerHTML = "";
  Object.entries(EXERCISES).forEach(([key, cfg]) => {
    const chip = document.createElement("button");
    chip.className = "exercise-chip" + (key === currentExercise ? " active" : "");
    chip.textContent = cfg.name;
    chip.dataset.key = key;
    chip.addEventListener("click", () => {
      if (isCounting) stopCounting();
      currentExercise = key;
      document.querySelectorAll(".exercise-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      exerciseNameEl.textContent = cfg.name;
      resetCounter();
    });
    exerciseList.appendChild(chip);
  });
  exerciseNameEl.textContent = EXERCISES[currentExercise].name;
}

function resetCounter() {
  repCount = 0;
  stage = null;
  lastSpeakCount = -1;
  repCountEl.textContent = "0";
  angleDisplay.textContent = "—°";
  stageDisplay.textContent = "—";
}

function startCounting() {
  isCounting = true;
  btnStartStop.textContent = "暂停";
  btnStartStop.classList.add("primary");
  speak("开始");
}

function stopCounting() {
  isCounting = false;
  btnStartStop.textContent = "开始";
  // 保存本次记录
  if (repCount > 0) {
    history.unshift({
      exercise: EXERCISES[currentExercise].name,
      count: repCount,
      date: new Date().toLocaleString("zh-CN"),
      timestamp: Date.now()
    });
    // 只保留最近 100 条
    if (history.length > 100) history = history.slice(0, 100);
    saveHistory();
  }
}

function togglePrivacy(force) {
  settings.privacy = typeof force === "boolean" ? force : !settings.privacy;
  privacyMask.classList.toggle("hidden", !settings.privacy);
  document.getElementById("toggle-privacy").checked = settings.privacy;
  saveSettings();
}

// 侧边菜单 & 历史
document.getElementById("btn-menu").addEventListener("click", () => {
  document.getElementById("side-menu").classList.add("open");
  document.getElementById("overlay").classList.remove("hidden");
});
document.getElementById("btn-close-menu").addEventListener("click", closeMenu);
document.getElementById("overlay").addEventListener("click", () => {
  closeMenu();
  closeHistory();
});

function closeMenu() {
  document.getElementById("side-menu").classList.remove("open");
  document.getElementById("overlay").classList.add("hidden");
}

document.getElementById("btn-history").addEventListener("click", () => {
  renderHistory();
  document.getElementById("history-modal").classList.remove("hidden");
  document.getElementById("overlay").classList.remove("hidden");
});
document.getElementById("btn-close-history").addEventListener("click", closeHistory);

function closeHistory() {
  document.getElementById("history-modal").classList.add("hidden");
  document.getElementById("overlay").classList.add("hidden");
}

function renderHistory() {
  const list = document.getElementById("history-list");
  if (history.length === 0) {
    list.innerHTML = '<p class="empty">暂无记录</p>';
    return;
  }
  list.innerHTML = history
    .map(
      (h) => `
    <div class="history-item">
      <div class="left">
        <span class="name">${h.exercise}</span>
        <span class="date">${h.date}</span>
      </div>
      <span class="count">${h.count}</span>
    </div>`
    )
    .join("");
}

// 设置开关
document.getElementById("toggle-voice").addEventListener("change", (e) => {
  settings.voice = e.target.checked;
  saveSettings();
});
document.getElementById("toggle-skeleton").addEventListener("change", (e) => {
  settings.skeleton = e.target.checked;
  saveSettings();
});
document.getElementById("toggle-mirror").addEventListener("change", (e) => {
  settings.mirror = e.target.checked;
  saveSettings();
});
document.getElementById("toggle-privacy").addEventListener("change", (e) => {
  togglePrivacy(e.target.checked);
});
document.getElementById("daily-goal").addEventListener("change", (e) => {
  settings.dailyGoal = parseInt(e.target.value) || 50;
  saveSettings();
});
document.getElementById("btn-clear-history").addEventListener("click", () => {
  if (confirm("确定清空所有训练记录？")) {
    history = [];
    saveHistory();
    renderHistory();
  }
});

// 主按钮
btnStartStop.addEventListener("click", () => {
  if (isCounting) stopCounting();
  else startCounting();
});
btnReset.addEventListener("click", () => {
  resetCounter();
  speak("已重置");
});
btnPrivacy.addEventListener("click", () => togglePrivacy());

// ==================== 启动 ====================
async function main() {
  try {
    loadSettings();
    initExerciseList();
    await createPoseLandmarker();
    await enableCam();

    // 隐藏 loading
    setTimeout(() => {
      loadingScreen.classList.add("hidden");
      app.classList.remove("hidden");
    }, 400);
  } catch (err) {
    console.error(err);
    loadingText.textContent = "加载失败：" + err.message;
    progressEl.style.background = "#ef4444";
  }
}

// 注册 Service Worker（PWA）
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

main();
