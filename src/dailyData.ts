import type { Todo, Transaction } from "./types";
import { todayISO } from "./types";
import { CATEGORIES } from "./theme";

/** 免费、免密钥的真实数据源；取不到时如实说明，绝不编造新闻或天气 */

export interface BriefResult {
  items: string[];
  source: string;
  available: boolean;
}

export interface WeatherResult {
  available: boolean;
  city: string;
  date: string;
  tempMin: number;
  tempMax: number;
  desc: string;
  emoji: string;
  rainProb: number;
  tip: string;
  source: string;
  reason?: string;
}

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const withTimeout = async (url: string, ms = 5000): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

/** 早安简报：优先 60s 每日简报，失败备用知乎热榜，均失败则返回 unavailable */
export const fetchMorningBrief = async (): Promise<BriefResult> => {
  try {
    const j = await withTimeout("https://60s.viki.moe/v2/60s", 4500);
    const raw = Array.isArray(j?.data?.news) ? j.data.news : Array.isArray(j?.news) ? j.news : [];
    const items = raw
      .map((x: any) => (typeof x === "string" ? x : x?.title || x?.content || ""))
      .filter(Boolean)
      .slice(0, 5);
    if (items.length) return { items, source: "60s 每日简报", available: true };
  } catch (_) {}

  try {
    const j = await withTimeout("https://api.vvhan.com/api/hotlist?type=zhihuHot", 4500);
    const raw = Array.isArray(j?.data) ? j.data : [];
    const items = raw
      .map((x: any) => (typeof x === "string" ? x : x?.title || ""))
      .filter(Boolean)
      .slice(0, 5);
    if (items.length) return { items, source: "知乎热榜", available: true };
  } catch (_) {}

  return { items: [], source: "网络暂不可用", available: false };
};

const WMO: Record<number, { desc: string; emoji: string }> = {
  0: { desc: "晴", emoji: "☀️" },
  1: { desc: "多云转晴", emoji: "🌤️" },
  2: { desc: "局部多云", emoji: "⛅" },
  3: { desc: "阴", emoji: "☁️" },
  45: { desc: "有雾", emoji: "🌫️" },
  48: { desc: "雾凇", emoji: "🌫️" },
  51: { desc: "小毛毛雨", emoji: "🌦️" },
  53: { desc: "毛毛雨", emoji: "🌦️" },
  55: { desc: "浓毛毛雨", emoji: "🌦️" },
  56: { desc: "冻毛毛雨", emoji: "🌧️" },
  57: { desc: "强冻毛毛雨", emoji: "🌧️" },
  61: { desc: "小雨", emoji: "🌧️" },
  63: { desc: "中雨", emoji: "🌧️" },
  65: { desc: "大雨", emoji: "🌧️" },
  66: { desc: "冻雨", emoji: "🌧️" },
  67: { desc: "强冻雨", emoji: "🌧️" },
  71: { desc: "小雪", emoji: "🌨️" },
  73: { desc: "中雪", emoji: "🌨️" },
  75: { desc: "大雪", emoji: "❄️" },
  77: { desc: "雪粒", emoji: "🌨️" },
  80: { desc: "阵雨", emoji: "🌦️" },
  81: { desc: "强阵雨", emoji: "🌧️" },
  82: { desc: "暴雨", emoji: "⛈️" },
  85: { desc: "阵雪", emoji: "🌨️" },
  86: { desc: "强阵雪", emoji: "❄️" },
  95: { desc: "雷阵雨", emoji: "⛈️" },
  96: { desc: "雷阵雨伴冰雹", emoji: "⛈️" },
  99: { desc: "强雷暴伴冰雹", emoji: "⛈️" },
};

const weatherOf = (code: number) => WMO[code] || { desc: "天气变化", emoji: "🌤️" };

/** 明日天气：Open-Meteo 免费免密钥，先地理编码再取预报 */
export const fetchTomorrowWeather = async (city: string): Promise<WeatherResult> => {
  const name = (city || "").trim() || "北京";
  try {
    let lat: number | undefined;
    let lon: number | undefined;
    let resolved = name;

    try {
      const g = await withTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=zh&format=json`,
        4500
      );
      const hit = g?.results?.[0];
      if (hit) {
        lat = hit.latitude;
        lon = hit.longitude;
        resolved = hit.name || name;
      }
    } catch (_) {}

    // 常见城市兜底坐标（地理编码失败时仍可出真实预报）
    if (lat === undefined || lon === undefined) {
      const fallback: Record<string, [number, number]> = {
        北京: [39.9042, 116.4074],
        上海: [31.2304, 121.4737],
        广州: [23.1291, 113.2644],
        深圳: [22.5431, 114.0579],
        杭州: [30.2741, 120.1551],
        成都: [30.5728, 104.0668],
        武汉: [30.5928, 114.3055],
        西安: [34.3416, 108.9398],
        南京: [32.0603, 118.7969],
        苏州: [31.2989, 120.5853],
        天津: [39.3434, 117.3616],
        重庆: [29.563, 106.5516],
        长沙: [28.2282, 112.9388],
        郑州: [34.7466, 113.6254],
        青岛: [36.0671, 120.3826],
        合肥: [31.8206, 117.2272],
      };
      const c = fallback[name];
      if (c) {
        [lat, lon] = c;
      } else {
        return {
          available: false,
          city: name,
          date: "",
          tempMin: 0,
          tempMax: 0,
          desc: "",
          emoji: "🌤️",
          rainProb: 0,
          tip: "",
          source: "",
          reason: "未能定位该城市，请检查城市名或网络",
        };
      }
    }

    const f = await withTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`,
      5000
    );
    const d = f?.daily;
    const idx = d?.time?.length > 1 ? 1 : 0;
    const code = Number(d?.weather_code?.[idx] ?? 0);
    const info = weatherOf(code);
    const rain = Number(d?.precipitation_probability_max?.[idx] ?? 0);
    const min = Math.round(Number(d?.temperature_2m_min?.[idx] ?? 0));
    const max = Math.round(Number(d?.temperature_2m_max?.[idx] ?? 0));
    const dateStr = String(d?.time?.[idx] || "");
    const dd = dateStr ? new Date(dateStr + "T12:00:00") : new Date(Date.now() + 86400000);
    const readable = `${dd.getMonth() + 1}月${dd.getDate()}日 ${WEEK[dd.getDay()]}`;
    const tip =
      rain >= 50
        ? "降水概率较高，出门记得带伞"
        : max - min >= 10
        ? "昼夜温差大，记得添件外套"
        : min <= 5
        ? "气温偏低，注意保暖"
        : "天气尚好，适合一起出门走走";

    return {
      available: true,
      city: resolved,
      date: readable,
      tempMin: min,
      tempMax: max,
      desc: info.desc,
      emoji: info.emoji,
      rainProb: rain,
      tip,
      source: "Open-Meteo",
    };
  } catch (e: any) {
    return {
      available: false,
      city: name,
      date: "",
      tempMin: 0,
      tempMax: 0,
      desc: "",
      emoji: "🌤️",
      rainProb: 0,
      tip: "",
      source: "",
      reason: e?.message || "天气接口暂不可用",
    };
  }
};

const money = (n: number) =>
  n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 晚间待办总结：完全基于云端同步的真实待办与今日账本 */
export const buildEveningSummary = (todos: Todo[], transactions: Transaction[]) => {
  const t = todayISO();
  const undone = todos.filter((x) => x.dueDate === t && !x.done);
  const done = todos.filter((x) => x.dueDate === t && x.done);
  const todayTx = transactions.filter((x) => x.date === t);
  const expense = todayTx
    .filter((x) => x.type === "expense")
    .reduce((a, b) => a + b.amount, 0);
  const income = todayTx
    .filter((x) => x.type === "income")
    .reduce((a, b) => a + b.amount, 0);
  const topCat = (() => {
    const m = new Map<string, number>();
    todayTx
      .filter((x) => x.type === "expense")
      .forEach((x) => m.set(x.category, (m.get(x.category) || 0) + x.amount));
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    return sorted.length
      ? `${CATEGORIES.find((c) => c.key === sorted[0][0])?.label || sorted[0][0]} ¥${money(sorted[0][1])}`
      : "";
  })();

  const body = [
    `今日完成 ${done.length} 项，还有 ${undone.length} 项待办`,
    undone.length ? `未完成：${undone.slice(0, 6).map((x) => x.text).join("、")}` : "今天的待办都完成啦，辛苦了",
    `今日支出 ¥${money(expense)} · 收入 ¥${money(income)}`,
    topCat ? `主要支出：${topCat}` : "",
    undone.length ? "未完成事项会自动顺延到明天。" : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { title: "17:40 待办总结", body, undoneCount: undone.length };
};

/** 早安简报通知正文：真实新闻 + 本机真实待办/结余摘要（不编造内容） */
export const buildMorningText = (
  brief: BriefResult,
  todos: Todo[],
  transactions: Transaction[]
) => {
  const t = todayISO();
  const undone = todos.filter((x) => x.dueDate === t && !x.done).length;
  const month = t.slice(0, 7);
  const monthTx = transactions.filter((x) => String(x.date).slice(0, 7) === month);
  const balance = monthTx
    .filter((x) => x.type === "income")
    .reduce((a, b) => a + b.amount, 0)
    - monthTx
        .filter((x) => x.type === "expense")
        .reduce((a, b) => a + b.amount, 0);

  const lines: string[] = [];
  if (brief.available) {
    lines.push(`早安，今日简报（${brief.source}）：`);
    brief.items.slice(0, 3).forEach((x, i) => lines.push(`${i + 1}. ${x}`));
  } else {
    lines.push("早安！今日新闻源暂不可用，先看看两个人的账本：");
  }
  lines.push(`本月结余 ¥${money(balance)} · 今日待办 ${undone} 项`);
  return { title: "08:00 早安简报", body: lines.join("\n") };
};

export const buildWeatherText = (w: WeatherResult) => {
  if (!w.available) {
    return {
      title: "22:00 明日天气",
      body: `暂时取不到「${w.city}」的天气数据（${w.reason || "网络不可用"}），请在「我们」页检查城市或网络。`,
    };
  }
  return {
    title: "22:00 明日天气",
    body: `${w.city} ${w.date} ${w.emoji} ${w.desc} ${w.tempMin}~${w.tempMax}°C，降水概率 ${w.rainProb}%。${w.tip}（数据源：${w.source}）`,
  };
};
