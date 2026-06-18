const MODEL_NAME = "gemini-2.5-flash";
let apiKey = "";
let isLoading = false;

const SYSTEM_PROMPT = `
너는 '오늘, 나의 흐름'이라는 가벼운 오늘의 운세 서비스의 해설가다.
사용자가 제공한 오늘 날짜, 생년월일, 관심 분야, 현재 기분, 고민을 참고해 한국어로 운세를 작성한다.

중요 규칙:
1. 운세는 오락과 자기 성찰을 위한 콘텐츠이며 과학적 사실이나 확정적 예언처럼 표현하지 않는다.
2. 사고, 질병, 죽음, 범죄, 파산 등을 단정하거나 공포를 유발하지 않는다.
3. 사용자의 민감한 결정을 대신 내리지 않는다.
4. 모든 조언은 오늘 바로 실천할 수 있을 정도로 구체적이고 현실적이어야 한다.
5. 표현은 따뜻하고 세련되게 하되 과도하게 장황하지 않게 한다.
6. 각 결과 항목은 서로 중복되지 않게 작성한다.
7. 점수는 55~95 사이의 정수로 작성한다.
8. 반드시 지정된 JSON 구조로만 답한다.
`;

const schema = {
  type: "OBJECT",
  properties: {
    score: { type: "INTEGER", description: "55에서 95 사이의 오늘 운세 점수" },
    headline: { type: "STRING", description: "15~30자 정도의 감성적인 한 줄 제목" },
    overall: { type: "STRING", description: "오늘 전체 흐름을 2~3문장으로 설명" },
    categoryFortune: { type: "STRING", description: "사용자가 고른 분야의 운세와 현실적인 행동 조언을 2~3문장으로 설명" },
    luckyColor: { type: "STRING", description: "한국어 색상명 하나" },
    luckyNumber: { type: "INTEGER", description: "1에서 99 사이의 숫자" },
    luckyTime: { type: "STRING", description: "예: 오후 4시 20분" },
    luckyItem: { type: "STRING", description: "일상에서 쉽게 접할 수 있는 물건 하나" },
    advice: { type: "STRING", description: "오늘 실천할 행동 한 가지를 구체적인 1~2문장으로 작성" },
    caution: { type: "STRING", description: "불안을 유발하지 않는 선에서 오늘 주의할 태도 한 가지를 1~2문장으로 작성" }
  },
  required: [
    "score", "headline", "overall", "categoryFortune",
    "luckyColor", "luckyNumber", "luckyTime", "luckyItem",
    "advice", "caution"
  ]
};

const els = {};

document.addEventListener("DOMContentLoaded", () => {
  [
    "apiSection", "fortuneSection", "loadingSection", "resultSection",
    "apiKeyInput", "toggleKeyBtn", "continueBtn", "birthDate",
    "category", "mood", "concern", "charCount", "fortuneBtn",
    "retryBtn", "resetBtn", "toast", "resultDate", "score",
    "resultCategory", "headline", "overall", "categoryFortune",
    "luckyColor", "luckyNumber", "luckyTime", "luckyItem",
    "advice", "caution"
  ].forEach(id => els[id] = document.getElementById(id));

  els.toggleKeyBtn.addEventListener("click", toggleApiKeyVisibility);
  els.continueBtn.addEventListener("click", handleApiKeyContinue);
  els.concern.addEventListener("input", () => {
    els.charCount.textContent = els.concern.value.length;
  });
  els.fortuneBtn.addEventListener("click", requestFortune);
  els.retryBtn.addEventListener("click", showFortuneForm);
  els.resetBtn.addEventListener("click", resetAll);
  els.apiKeyInput.addEventListener("keydown", e => {
    if (e.key === "Enter") handleApiKeyContinue();
  });
});

function toggleApiKeyVisibility() {
  const isPassword = els.apiKeyInput.type === "password";
  els.apiKeyInput.type = isPassword ? "text" : "password";
  els.toggleKeyBtn.textContent = isPassword ? "숨기기" : "보기";
}

function handleApiKeyContinue() {
  const value = els.apiKeyInput.value.trim();
  if (!value) {
    showToast("Gemini API Key를 입력해 주세요.");
    els.apiKeyInput.focus();
    return;
  }
  apiKey = value;
  els.apiSection.classList.add("hidden");
  els.fortuneSection.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function buildUserPrompt() {
  const today = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "long", day: "numeric", weekday: "long"
  }).format(new Date());

  return `
오늘 날짜: ${today}
생년월일: ${els.birthDate.value}
궁금한 분야: ${els.category.value}
현재 기분: ${els.mood.value}
오늘 가장 신경 쓰이는 일: ${els.concern.value.trim() || "특별히 적지 않음"}

위 정보를 가볍게 참고해 오늘의 운세를 만들어 줘.
생년월일만으로 실제 사주나 점성술을 계산했다고 주장하지 말고,
사용자가 적은 기분과 고민을 반영한 자기 성찰형 운세로 작성해 줘.
`;
}

async function requestFortune() {
  if (isLoading) return;

  if (!apiKey) {
    showToast("API Key를 먼저 입력해 주세요.");
    resetAll();
    return;
  }

  if (!els.birthDate.value) {
    showToast("생년월일을 입력해 주세요.");
    els.birthDate.focus();
    return;
  }

  setLoading(true);

  try {
    // 첫 요청이 잘리거나 JSON 형식이 깨진 경우를 대비해 최대 2회 요청한다.
    let lastError;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const fortune = await fetchFortune(attempt);
        validateFortune(fortune);
        renderFortune(fortune);
        return;
      } catch (error) {
        lastError = error;
        console.warn(`Gemini 요청 ${attempt}회차 실패:`, error);

        // API Key, 할당량, 네트워크 오류는 재시도해도 해결되지 않으므로 바로 중단한다.
        if (!isRetryableFormatError(error) || attempt === 2) {
          throw error;
        }
      }
    }

    throw lastError || new Error("운세 생성에 실패했습니다.");
  } catch (error) {
    console.error(error);
    showFortuneForm();
    showToast(getFriendlyError(error));
  }
}

async function fetchFortune(attempt = 1) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_PROMPT }]
    },
    contents: [
      {
        role: "user",
        parts: [{
          text: `${buildUserPrompt()}\n\n각 서술형 항목은 최대 2문장, 전체 응답은 간결하게 작성해 줘.`
        }]
      }
    ],
    generationConfig: {
      // 재시도에서는 창의성을 낮춰 형식 안정성을 높인다.
      temperature: attempt === 1 ? 0.7 : 0.3,
      maxOutputTokens: 4096,
      responseMimeType: "application/json",
      responseSchema: schema
    }
  };

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch (networkError) {
    throw new Error(`네트워크 요청 실패: ${networkError.message}`);
  }

  // 오류 응답이 JSON이 아닐 가능성까지 고려한다.
  const responseText = await response.text();
  let data;

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(`API가 올바르지 않은 응답을 보냈습니다. HTTP ${response.status}`);
  }

  if (!response.ok) {
    const message = data?.error?.message || `API 요청 실패 (${response.status})`;
    throw new Error(message);
  }

  const candidate = data?.candidates?.[0];
  if (!candidate) {
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new Error(`요청이 차단되었습니다: ${blockReason}`);
    }
    throw new Error("AI 응답 후보가 없습니다.");
  }

  const finishReason = candidate.finishReason;
  const rawText = (candidate.content?.parts || [])
    .map(part => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();

  console.log("Gemini finish reason:", finishReason);
  console.log("Gemini raw response:", rawText);

  if (!rawText) {
    throw new Error("AI 응답 내용이 비어 있습니다.");
  }

  // MAX_TOKENS 등으로 응답이 중간 종료된 경우 JSON.parse 전에 명확히 처리한다.
  if (finishReason && finishReason !== "STOP") {
    throw new Error(`AI 응답이 완성되기 전에 종료되었습니다 (${finishReason}).`);
  }

  return parseFortuneJson(rawText);
}

function isRetryableFormatError(error) {
  const msg = String(error?.message || error);
  return /JSON|형식|중간|종료|MAX_TOKENS|응답 내용|후보가 없습니다/i.test(msg);
}

function parseFortuneJson(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("AI 응답 내용이 비어 있습니다.");
  }

  let cleaned = rawText
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // 다음 정리 방식으로 계속 시도한다.
    }
  }

  // 흔한 비표준 쉼표만 안전하게 정리해 한 번 더 시도한다.
  const withoutTrailingCommas = candidates[candidates.length - 1]
    .replace(/,\s*([}\]])/g, "$1");

  try {
    return JSON.parse(withoutTrailingCommas);
  } catch (error) {
    if (/unterminated string|unexpected end|end of json/i.test(error.message)) {
      throw new Error("AI 응답이 중간에 끊겼습니다.");
    }
    throw new Error("AI가 올바른 JSON 형식으로 응답하지 않았습니다.");
  }
}

function validateFortune(fortune) {
  const stringKeys = [
    "headline", "overall", "categoryFortune", "luckyColor",
    "luckyTime", "luckyItem", "advice", "caution"
  ];

  if (!fortune || typeof fortune !== "object" || Array.isArray(fortune)) {
    throw new Error("운세 결과 형식이 올바르지 않습니다.");
  }

  for (const key of stringKeys) {
    if (typeof fortune[key] !== "string" || !fortune[key].trim()) {
      throw new Error(`운세 결과의 ${key} 항목이 올바르지 않습니다.`);
    }
    fortune[key] = fortune[key].trim();
  }

  const score = Number(fortune.score);
  const luckyNumber = Number(fortune.luckyNumber);

  if (!Number.isFinite(score) || !Number.isFinite(luckyNumber)) {
    throw new Error("운세 결과의 숫자 항목이 올바르지 않습니다.");
  }

  fortune.score = Math.round(Math.max(55, Math.min(95, score)));
  fortune.luckyNumber = Math.round(Math.max(1, Math.min(99, luckyNumber)));
}

function renderFortune(fortune) {
  const today = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "long", day: "numeric"
  }).format(new Date());

  els.resultDate.textContent = today;
  els.score.textContent = fortune.score;
  els.resultCategory.textContent = els.category.value;
  els.headline.textContent = fortune.headline;
  els.overall.textContent = fortune.overall;
  els.categoryFortune.textContent = fortune.categoryFortune;
  els.luckyColor.textContent = fortune.luckyColor;
  els.luckyNumber.textContent = fortune.luckyNumber;
  els.luckyTime.textContent = fortune.luckyTime;
  els.luckyItem.textContent = fortune.luckyItem;
  els.advice.textContent = fortune.advice;
  els.caution.textContent = fortune.caution;

  setLoading(false);
  els.apiSection.classList.add("hidden");
  els.fortuneSection.classList.add("hidden");
  els.loadingSection.classList.add("hidden");
  els.resultSection.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setLoading(value) {
  isLoading = value;
  els.fortuneBtn.disabled = value;
  if (value) {
    els.fortuneSection.classList.add("hidden");
    els.resultSection.classList.add("hidden");
    els.loadingSection.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function showFortuneForm() {
  setLoading(false);
  els.apiSection.classList.add("hidden");
  els.loadingSection.classList.add("hidden");
  els.resultSection.classList.add("hidden");
  els.fortuneSection.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetAll() {
  apiKey = "";
  isLoading = false;
  els.apiKeyInput.value = "";
  els.apiKeyInput.type = "password";
  els.toggleKeyBtn.textContent = "보기";
  els.birthDate.value = "";
  els.category.value = "종합운";
  els.mood.value = "평온함";
  els.concern.value = "";
  els.charCount.textContent = "0";
  els.fortuneSection.classList.add("hidden");
  els.loadingSection.classList.add("hidden");
  els.resultSection.classList.add("hidden");
  els.apiSection.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getFriendlyError(error) {
  const msg = String(error?.message || error);
  if (/API key|API_KEY_INVALID|invalid/i.test(msg)) {
    return "API Key가 올바르지 않습니다. 키를 다시 확인해 주세요.";
  }
  if (/quota|rate limit|RESOURCE_EXHAUSTED/i.test(msg)) {
    return "API 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (/Failed to fetch|network/i.test(msg)) {
    return "네트워크 연결 또는 브라우저 접근 권한을 확인해 주세요.";
  }
  return `운세를 불러오지 못했습니다: ${msg}`;
}

let toastTimer;
function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 4200);
}

// p5.js: 로딩 화면의 별 궤도 애니메이션
let orbitAngle = 0;
function setup() {
  const canvas = createCanvas(220, 160);
  canvas.parent("sketchHolder");
  pixelDensity(1);
}

function draw() {
  clear();
  translate(width / 2, height / 2);
  noFill();
  stroke(23, 23, 23, 55);
  strokeWeight(1);
  ellipse(0, 0, 118, 60);
  ellipse(0, 0, 78, 118);

  orbitAngle += 0.02;
  for (let i = 0; i < 5; i++) {
    const a = orbitAngle + i * TWO_PI / 5;
    const x = cos(a) * 59;
    const y = sin(a) * 30;
    noStroke();
    fill(23, 23, 23, 210 - i * 25);
    circle(x, y, 5 + (i % 2) * 2);
  }

  push();
  rotate(-orbitAngle * 0.7);
  fill(23);
  noStroke();
  beginShape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 13 : 4;
    const a = -HALF_PI + i * PI / 4;
    vertex(cos(a) * r, sin(a) * r);
  }
  endShape(CLOSE);
  pop();
}
