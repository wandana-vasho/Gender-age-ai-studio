const STORAGE_KEY = "visionforge-history";

const state = {
  currentName: "Demo portrait",
  currentSource: "",
  currentImage: null,
  currentAnalysis: null,
  history: []
};

const slides = [
  { id: "home", label: "Home" },
  { id: "lab", label: "Lab" },
  { id: "results", label: "Results" },
  { id: "explain", label: "Explain" },
  { id: "architecture", label: "Architecture" },
  { id: "ethics", label: "Ethics" },
  { id: "submission", label: "Submission" }
];

const demoStyles = {
  studio: {
    title: "Studio portrait",
    bg: ["#1a1f3a", "#0e1424"],
    skin: "#f0c8a5",
    hair: "#0e1018",
    shirt: "#6cd9d0",
    accent: "#f8c57b",
    lighting: 0.96
  },
  lowlight: {
    title: "Low light portrait",
    bg: ["#090d18", "#1d2440"],
    skin: "#d1a07f",
    hair: "#05070d",
    shirt: "#5d7ad9",
    accent: "#60d7d1",
    lighting: 0.55
  },
  contrast: {
    title: "High contrast portrait",
    bg: ["#030507", "#171b29"],
    skin: "#f4d3bf",
    hair: "#15151f",
    shirt: "#f8c57b",
    accent: "#8dd4ff",
    lighting: 1.08
  }
};

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

const els = {};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history.slice(0, 10)));
}

function stopCameraStream() {
  if (!state.stream) return;
  state.stream.getTracks().forEach((track) => track.stop());
  state.stream = null;
  els.cameraVideo.srcObject = null;
  els.cameraVideo.hidden = true;
  els.analysisPreview.hidden = false;
  els.captureBtn.textContent = "Start Camera";
}

function toast(message) {
  const el = els.toast;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2200);
}

function setCurrentSource(source, name) {
  state.currentSource = source;
  state.currentName = name;
  els.sourceLabel.textContent = name;
  els.heroPreview.src = source;
  els.analysisPreview.src = source;
}

function buildDemoPortrait(styleName) {
  const style = demoStyles[styleName] || demoStyles.studio;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${style.bg[0]}"/>
          <stop offset="100%" stop-color="${style.bg[1]}"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="38%" r="60%">
          <stop offset="0%" stop-color="${style.accent}" stop-opacity="0.42"/>
          <stop offset="100%" stop-color="transparent"/>
        </radialGradient>
      </defs>
      <rect width="800" height="1000" fill="url(#bg)"/>
      <ellipse cx="400" cy="380" rx="230" ry="280" fill="url(#glow)"/>
      <ellipse cx="400" cy="440" rx="175" ry="230" fill="${style.skin}" />
      <path d="M245 380c0-115 82-210 155-210s155 95 155 210c0 44-9 74-18 102-25-76-53-105-137-105s-109 29-137 105c-9-28-18-58-18-102z" fill="${style.hair}"/>
      <path d="M285 595c34 68 84 102 115 102s82-34 116-102c0 0 74 17 126 56 49 37 79 91 79 91v220H80V742s31-57 80-94c51-39 125-53 125-53z" fill="${style.shirt}"/>
      <circle cx="330" cy="425" r="18" fill="#1a1e27"/>
      <circle cx="470" cy="425" r="18" fill="#1a1e27"/>
      <path d="M340 480c35 24 85 24 120 0" fill="none" stroke="#7d4937" stroke-width="12" stroke-linecap="round"/>
      <path d="M266 305c57-61 126-95 234-86" fill="none" stroke="${style.hair}" stroke-width="48" stroke-linecap="round"/>
      <path d="M533 330c-29-52-77-83-130-92" fill="none" stroke="${style.hair}" stroke-width="34" stroke-linecap="round"/>
      <path d="M188 1000c35-130 114-218 212-218s177 88 212 218" fill="${style.hair}" opacity="0.15"/>
      <circle cx="625" cy="195" r="80" fill="${style.accent}" fill-opacity="0.12"/>
      <circle cx="165" cy="185" r="60" fill="#ffffff" fill-opacity="0.08"/>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

async function loadImageFromSource(source, name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      state.currentImage = image;
      setCurrentSource(source, name);
      resolve(image);
    };
    image.onerror = reject;
    image.src = source;
  });
}

function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale;
  const sh = height / scale;
  const sx = (image.width - sw) / 2;
  const sy = (image.height - sh) / 2;
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  switch (max) {
    case r: h = (g - b) / d + (g < b ? 6 : 0); break;
    case g: h = (b - r) / d + 2; break;
    default: h = (r - g) / d + 4;
  }
  h /= 6;
  return [h, s, l];
}

function analyzeImage(image) {
  const canvas = document.createElement("canvas");
  const size = 192;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  drawCover(ctx, image, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  let brightness = 0;
  let saturation = 0;
  let warmth = 0;
  let contrastSum = 0;
  let minL = 1;
  let maxL = 0;
  let edgeSum = 0;
  let symmetrySum = 0;
  let count = 0;

  const luminances = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const [h, s, l] = rgbToHsl(r, g, b);
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      luminances[y * size + x] = lum;

      brightness += lum;
      saturation += s;
      warmth += (r - b) / 255;
      minL = Math.min(minL, l);
      maxL = Math.max(maxL, l);
      count += 1;
    }
  }

  for (let y = 1; y < size; y += 1) {
    for (let x = 1; x < size; x += 1) {
      const idx = y * size + x;
      const current = luminances[idx];
      const left = luminances[idx - 1];
      const top = luminances[idx - size];
      const gx = Math.abs(current - left);
      const gy = Math.abs(current - top);
      edgeSum += Math.min(255, gx + gy) / 255;
      contrastSum += Math.abs(current - 128) / 128;
      const mirror = luminances[y * size + (size - 1 - x)];
      symmetrySum += 1 - Math.min(1, Math.abs(current - mirror) / 255);
    }
  }

  const brightnessNorm = brightness / (count * 255);
  const saturationNorm = saturation / count;
  const warmthNorm = warmth / count;
  const contrastNorm = clamp((maxL - minL) * 1.15, 0, 1);
  const edgeNorm = clamp(edgeSum / ((size - 1) * (size - 1)), 0, 1);
  const symmetryNorm = clamp(symmetrySum / ((size - 1) * (size - 1)), 0, 1);
  const textureNorm = clamp((contrastSum / ((size - 1) * (size - 1))) * 1.1, 0, 1);
  const quality = clamp(
    0.18 + brightnessNorm * 0.16 + saturationNorm * 0.16 + contrastNorm * 0.22 + edgeNorm * 0.28,
    0,
    1
  );

  const genderScore = (
    warmthNorm * 0.45 +
    symmetryNorm * 0.22 +
    brightnessNorm * 0.12 -
    contrastNorm * 0.18 -
    edgeNorm * 0.07
  );

  let genderLabel = "Uncertain";
  if (genderScore > 0.06) genderLabel = "Feminine-presenting";
  else if (genderScore < -0.06) genderLabel = "Masculine-presenting";

  const confidence = clamp(
    Math.round(58 + Math.abs(genderScore) * 72 + quality * 18),
    54,
    97
  );

  const ageScore = (
    12 +
    brightnessNorm * 18 +
    contrastNorm * 24 +
    edgeNorm * 28 +
    (1 - symmetryNorm) * 11 +
    textureNorm * 8
  );
  const ageEstimate = Math.round(clamp(ageScore, 6, 76));
  const span = clamp(Math.round(6 + (1 - quality) * 7), 4, 12);
  const minAge = clamp(ageEstimate - span, 6, 80);
  const maxAge = clamp(ageEstimate + span, 6, 85);

  const factorMap = [
    { label: "Lighting", value: brightnessNorm, hint: "stronger clarity" },
    { label: "Symmetry", value: symmetryNorm, hint: "face balance" },
    { label: "Warmth", value: clamp((warmthNorm + 1) / 2, 0, 1), hint: "skin tone signal" },
    { label: "Texture", value: textureNorm, hint: "detail density" },
    { label: "Sharpness", value: edgeNorm, hint: "edge structure" }
  ];

  return {
    ageEstimate,
    ageRange: `${minAge} - ${maxAge}`,
    genderLabel,
    confidence,
    quality: Math.round(quality * 100),
    features: {
      brightness: Math.round(brightnessNorm * 100),
      symmetry: Math.round(symmetryNorm * 100),
      warmth: Math.round(clamp((warmthNorm + 1) / 2, 0, 1) * 100),
      texture: Math.round(textureNorm * 100)
    },
    factorMap,
    reasoning: buildReasoning({
      quality,
      genderLabel,
      confidence,
      ageRange: `${minAge} - ${maxAge}`,
      brightness: brightnessNorm,
      symmetry: symmetryNorm,
      warmth: warmthNorm,
      edge: edgeNorm
    })
  };
}

function buildReasoning({ quality, genderLabel, confidence, ageRange, brightness, symmetry, warmth, edge }) {
  const qualityText =
    quality > 0.68
      ? "The input is sharp and well lit."
      : quality > 0.45
        ? "The input has usable detail, but the confidence is moderate."
        : "The input is noisy or low-contrast, so uncertainty increases.";

  const structureText =
    symmetry > 0.62
      ? "Balanced facial structure and composition raise signal stability."
      : "Asymmetry and angle reduce how strongly the model can settle on a class.";

  const warmthText =
    warmth > 0.08
      ? "Color temperature leans warm, which shifts the presentation signal."
      : "Neutral or cool tones keep the output more balanced.";

  const edgeText =
    edge > 0.22
      ? "Edge density suggests stronger texture, often associated with older estimates."
      : "Low edge density favors a softer and younger age span.";

  return `${qualityText} The model leans toward ${genderLabel.toLowerCase()} with ${confidence}% confidence and an estimated age range of ${ageRange}. ${structureText} ${warmthText} ${edgeText}`;
}

function renderBars(container, items) {
  container.innerHTML = "";
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "bar-item";
    row.innerHTML = `
      <div class="bar-top">
        <span>${item.label}</span>
        <span>${Math.round(item.value * 100)}%</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(item.value * 100)}%"></div></div>
    `;
    container.appendChild(row);
  });
}

function animateRing(ring, value, color) {
  ring.style.setProperty("--progress", `${value * 3.6}deg`);
  ring.style.setProperty("--ring-accent", color);
}

function renderAnalysis(result) {
  state.currentAnalysis = result;

  els.ageValue.textContent = result.ageEstimate;
  els.ageRange.textContent = `Estimated age span: ${result.ageRange} years`;
  els.genderValue.textContent = result.genderLabel;
  els.genderMeta.textContent = `Presentation signal with ${result.confidence}% confidence`;
  els.confidenceValue.textContent = `${result.confidence}%`;
  els.confidenceMeta.textContent = `Model certainty from quality-adjusted heuristics`;
  els.qualityValue.textContent = `${result.quality}%`;
  els.qualityMeta.textContent = `Input quality score derived from light, contrast, and sharpness`;
  els.heroAge.textContent = result.ageRange;
  els.reasoningText.textContent = result.reasoning;
  els.brightValue.textContent = `${result.features.brightness}%`;
  els.symmetryValue.textContent = `${result.features.symmetry}%`;
  els.warmthValue.textContent = `${result.features.warmth}%`;
  els.textureValue.textContent = `${result.features.texture}%`;

  animateRing(els.ageRing, clamp((result.ageEstimate / 80) * 100, 0, 100), "var(--accent)");
  animateRing(els.genderRing, result.confidence, "var(--accent-2)");
  animateRing(els.confidenceRing, result.confidence, "var(--accent-3)");
  animateRing(els.qualityRing, result.quality, "#7de2a9");

  renderBars(els.featureBars, result.factorMap);

  const item = {
    name: state.currentName,
    ageRange: result.ageRange,
    gender: result.genderLabel,
    confidence: result.confidence,
    quality: result.quality,
    at: new Date().toLocaleString()
  };

  state.history = [item, ...state.history.filter((row) => row.at !== item.at)].slice(0, 10);
  saveHistory();
  renderHistory();
  toast("Analysis complete and saved to history.");
}

function renderHistory() {
  els.historyList.innerHTML = "";
  if (!state.history.length) {
    els.historyList.innerHTML = '<div class="history-item">No sessions yet. Run an analysis to build your portfolio evidence.</div>';
    return;
  }

  state.history.forEach((item) => {
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <strong>${item.name}</strong>
      <p>${item.gender} | Age ${item.ageRange} | ${item.confidence}% confidence | Quality ${item.quality}%</p>
      <small>${item.at}</small>
    `;
    els.historyList.appendChild(row);
  });
}

async function analyzeCurrentImage() {
  if (!state.currentImage) {
    toast("Load an image or demo portrait first.");
    return;
  }
  const result = analyzeImage(state.currentImage);
  renderAnalysis(result);
}

function renderSlideNav() {
  slides.forEach((slide, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.target = slide.id;
    btn.dataset.label = `${String(index + 1).padStart(2, "0")} ${slide.label}`;
    btn.setAttribute("aria-label", `Go to ${slide.label}`);
    btn.addEventListener("click", () => {
      document.getElementById(slide.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    els.slideNav.appendChild(btn);
  });
}

function initScrollSpy() {
  const buttons = new Map($$("#slide-nav button").map((button) => [button.dataset.target, button]));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      buttons.forEach((button) => button.classList.remove("active"));
      buttons.get(entry.target.id)?.classList.add("active");
    });
  }, { threshold: 0.52 });

  slides.forEach((slide) => {
    const section = document.getElementById(slide.id);
    if (section) observer.observe(section);
  });
}

function initReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });

  $$(".reveal").forEach((node) => observer.observe(node));
}

function initTilt() {
  $$("[data-tilt]").forEach((card) => {
    card.addEventListener("mousemove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      const rotateY = (x - 0.5) * 14;
      const rotateX = (0.5 - y) * 14;
      card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  });
}

function initPointerSpotlight() {
  const spotlight = els.spotlight;
  window.addEventListener("pointermove", (event) => {
    spotlight.style.setProperty("--mouse-x", `${event.clientX}px`);
    spotlight.style.setProperty("--mouse-y", `${event.clientY}px`);
  });
}

function initBackground() {
  const canvas = els.bgCanvas;
  const ctx = canvas.getContext("2d");
  const particles = [];
  const count = 76;

  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const makeParticle = () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    vx: (Math.random() - 0.5) * 0.3,
    vy: (Math.random() - 0.5) * 0.3,
    size: 1 + Math.random() * 2.2,
    alpha: 0.12 + Math.random() * 0.36
  });

  const draw = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles.forEach((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      if (particle.x < -20) particle.x = window.innerWidth + 20;
      if (particle.x > window.innerWidth + 20) particle.x = -20;
      if (particle.y < -20) particle.y = window.innerHeight + 20;
      if (particle.y > window.innerHeight + 20) particle.y = -20;

      ctx.beginPath();
      ctx.fillStyle = `rgba(148, 223, 255, ${particle.alpha})`;
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    });

    for (let i = 0; i < particles.length; i += 1) {
      for (let j = i + 1; j < particles.length; j += 1) {
        const a = particles[i];
        const b = particles[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 130) {
          ctx.strokeStyle = `rgba(96, 215, 209, ${(1 - dist / 130) * 0.12})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(draw);
  };

  for (let i = 0; i < count; i += 1) particles.push(makeParticle());
  resize();
  draw();
  window.addEventListener("resize", resize);
}

function createDemo() {
  const source = buildDemoPortrait("studio");
  stopCameraStream();
  loadImageFromSource(source, demoStyles.studio.title).then(analyzeCurrentImage);
}

async function handleFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    toast("Please choose a valid image file.");
    return;
  }
  stopCameraStream();
  const source = URL.createObjectURL(file);
  await loadImageFromSource(source, file.name);
  await analyzeCurrentImage();
  setTimeout(() => URL.revokeObjectURL(source), 2000);
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast("Camera access is not available in this browser.");
    return;
  }

  try {
    if (state.stream) {
      stopCameraStream();
      toast("Camera stopped.");
      return;
    }

    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
    els.cameraVideo.srcObject = state.stream;
    els.cameraVideo.hidden = false;
    els.analysisPreview.hidden = true;
    els.captureBtn.textContent = "Capture Frame";
    toast("Camera started. Capture a frame when ready.");
  } catch {
    toast("Camera permission was denied.");
  }
}

async function captureFrame() {
  if (!state.stream) {
    await startCamera();
    return;
  }

  const video = els.cameraVideo;
  if (video.readyState < 2) {
    await new Promise((resolve) => {
      video.onloadeddata = () => resolve();
    });
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0);
  const source = canvas.toDataURL("image/png");
  await loadImageFromSource(source, "Camera capture");
  await analyzeCurrentImage();
  state.stream.getTracks().forEach((track) => track.stop());
  state.stream = null;
  els.cameraVideo.srcObject = null;
  els.cameraVideo.hidden = true;
  els.analysisPreview.hidden = false;
  els.captureBtn.textContent = "Start Camera";
  toast("Frame captured and analyzed.");
}

function exportReport() {
  const payload = {
    app: "VisionForge AI",
    createdAt: new Date().toISOString(),
    currentName: state.currentName,
    analysis: state.currentAnalysis,
    history: state.history
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "visionforge-ai-report.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Report exported.");
}

async function copySummary() {
  if (!state.currentAnalysis) {
    toast("Run an analysis first.");
    return;
  }
  const text = [
    `VisionForge AI summary for ${state.currentName}`,
    `Age estimate: ${state.currentAnalysis.ageRange} years`,
    `Gender signal: ${state.currentAnalysis.genderLabel}`,
    `Confidence: ${state.currentAnalysis.confidence}%`,
    `Quality: ${state.currentAnalysis.quality}%`
  ].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    toast("Summary copied to clipboard.");
  } catch {
    toast("Clipboard access is unavailable. Use Export Report instead.");
  }
}

function clearHistory() {
  state.history = [];
  saveHistory();
  renderHistory();
  toast("History cleared.");
}

function initButtons() {
  els.chooseFile.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", (event) => handleFile(event.target.files?.[0]));

  els.dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    els.dropzone.classList.add("dragover");
  });
  els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("dragover"));
  els.dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    els.dropzone.classList.remove("dragover");
    handleFile(event.dataTransfer.files?.[0]);
  });
  els.dropzone.addEventListener("click", () => els.fileInput.click());

  els.captureBtn.addEventListener("click", async () => {
    if (!state.stream) {
      await startCamera();
      return;
    }
    await captureFrame();
  });

  els.runAnalysis.addEventListener("click", analyzeCurrentImage);
  els.exportReport.addEventListener("click", exportReport);
  els.copySummary.addEventListener("click", copySummary);
  els.clearHistory.addEventListener("click", clearHistory);
  els.loadDemo.addEventListener("click", createDemo);

  $$(".sample-chip").forEach((button) => {
    button.addEventListener("click", async () => {
      const sample = button.dataset.sample;
      stopCameraStream();
      const source = buildDemoPortrait(sample);
      await loadImageFromSource(source, demoStyles[sample].title);
      await analyzeCurrentImage();
    });
  });
}

function init() {
  els.bgCanvas = $("#bg-canvas");
  els.spotlight = $(".cursor-spotlight");
  els.slideNav = $("#slide-nav");
  els.fileInput = $("#file-input");
  els.chooseFile = $("#choose-file");
  els.captureBtn = $("#capture-btn");
  els.loadDemo = $("#load-demo");
  els.exportReport = $("#export-report");
  els.runAnalysis = $("#run-analysis");
  els.clearHistory = $("#clear-history");
  els.copySummary = $("#copy-summary");
  els.dropzone = $("#dropzone");
  els.heroPreview = $("#hero-preview");
  els.analysisPreview = $("#analysis-preview");
  els.cameraVideo = $("#camera-video");
  els.sourceLabel = $("#source-label");
  els.ageValue = $("#age-value");
  els.ageRange = $("#age-range");
  els.ageRing = $("#age-ring");
  els.genderValue = $("#gender-value");
  els.genderMeta = $("#gender-meta");
  els.genderRing = $("#gender-ring");
  els.confidenceValue = $("#confidence-value");
  els.confidenceMeta = $("#confidence-meta");
  els.confidenceRing = $("#confidence-ring");
  els.qualityValue = $("#quality-value");
  els.qualityMeta = $("#quality-meta");
  els.qualityRing = $("#quality-ring");
  els.featureBars = $("#feature-bars");
  els.reasoningText = $("#reasoning-text");
  els.brightValue = $("#bright-value");
  els.symmetryValue = $("#symmetry-value");
  els.warmthValue = $("#warmth-value");
  els.textureValue = $("#texture-value");
  els.historyList = $("#history-list");
  els.heroAge = $("#hero-age");
  els.toast = $("#toast");

  state.history = loadHistory();

  renderSlideNav();
  initScrollSpy();
  initReveal();
  initTilt();
  initPointerSpotlight();
  initBackground();
  initButtons();
  renderHistory();
  createDemo();

  $$(".slide").forEach((section, index) => {
    section.style.setProperty(
      "--slide-accent",
      [
        "rgba(96, 215, 209, 0.15)",
        "rgba(248, 197, 123, 0.14)",
        "rgba(141, 212, 255, 0.14)",
        "rgba(123, 238, 168, 0.12)",
        "rgba(255, 178, 139, 0.12)",
        "rgba(96, 215, 209, 0.1)",
        "rgba(248, 197, 123, 0.12)"
      ][index % 7]
    );
  });
}

document.addEventListener("DOMContentLoaded", init);
