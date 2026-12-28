import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";

import type { Todo, Transaction, Reminders } from "./types";
import {
  fetchMorningBrief,
  fetchTomorrowWeather,
  buildEveningSummary,
  buildMorningText,
  buildWeatherText,
  type BriefResult,
  type WeatherResult,
} from "./dailyData";

const CHANNEL_ID = "couple-daily";
export const IDS = {
  morning: "daily-morning",
  evening: "daily-evening",
  weather: "daily-weather",
} as const;

export interface ReminderTimes {
  morning: string;
  evening: string;
  weather: string;
}

export interface RefreshResult {
  scheduled: number;
  permission: boolean;
  reason?: string;
  brief?: BriefResult;
  weather?: WeatherResult;
}

let configured = false;

/** 配置前台弹出行为与 Android 通知渠道（只在本机生效，不与其他 App 共享数据） */
export const configureNotifications = () => {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "每日提醒",
      description: "早安简报、晚间待办总结、明日天气",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF7EA8",
      sound: "default",
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
};

export const getPermission = async (): Promise<boolean> => {
  const p = await Notifications.getPermissionsAsync();
  return Boolean(p.granted);
};

export const requestPermission = async (): Promise<boolean> => {
  configureNotifications();
  const p = await Notifications.requestPermissionsAsync();
  return Boolean(p.granted);
};

/** 打开系统通知设置（vivo 需在此允许通知、锁屏通知与后台运行） */
export const openNotificationSettings = async () => {
  try {
    await Linking.openSettings();
  } catch (_) {}
};

/** Android 12+ 精确闹钟授权页，保证定时通知按时弹出 */
export const openExactAlarmSettings = async () => {
  try {
    await Linking.openURL("android.settings.REQUEST_SCHEDULE_EXACT_ALARM");
    return true;
  } catch (_) {
    return openNotificationSettings().then(() => false);
  }
};

const parseTime = (s: string): { hour: number; minute: number } | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec((s || "").trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
};

export const cancelDailyReminders = async () => {
  await Promise.all(
    Object.values(IDS).map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    )
  );
};

export const sendTestNotification = async (city: string) => {
  configureNotifications();
  const ok = await requestPermission();
  if (!ok) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: "daily-test",
    content: {
      title: "小两口记账 · 提醒测试",
      body: `本机每日提醒已开启（天气城市：${city || "北京"}）。早安简报、待办总结与明日天气会按设定时间弹出。`,
      sound: "default",
      data: { screen: "DailyPush" },
    },
    trigger: { seconds: 1, channelId: CHANNEL_ID },
  });
  return true;
};

/**
 * 按本机设置重排每日提醒：
 * - reminderDevice=false（三星手机）时清空全部定时通知，绝不打扰
 * - 内容由真实云端账本 + 免费实时数据生成，不使用写死的假新闻/假天气
 * - 每次 App 回到前台或数据变化时重排，保持内容新鲜
 */
export const refreshDailyReminders = async (params: {
  enabled: boolean;
  reminders: Reminders;
  times: ReminderTimes;
  city: string;
  todos: Todo[];
  transactions: Transaction[];
}): Promise<RefreshResult> => {
  configureNotifications();
  await cancelDailyReminders();

  if (!params.enabled) {
    return { scheduled: 0, permission: false, reason: "本机未开启提醒（仅 vivo 手机开启）" };
  }

  const granted = await requestPermission();
  if (!granted) {
    return { scheduled: 0, permission: false, reason: "系统通知权限未授予" };
  }

  const want = {
    morning: params.reminders.morning,
    evening: params.reminders.evening,
    weather: params.reminders.weather,
  };
  if (!want.morning && !want.evening && !want.weather) {
    return { scheduled: 0, permission: true, reason: "没有开启的提醒项" };
  }

  // 只在需要时请求网络数据
  const [brief, weather] = await Promise.all([
    want.morning ? fetchMorningBrief() : Promise.resolve(undefined),
    want.weather ? fetchTomorrowWeather(params.city) : Promise.resolve(undefined),
  ]);

  const items: {
    key: keyof typeof IDS;
    content: { title: string; body: string };
  }[] = [];
  if (want.morning && brief) {
    items.push({
      key: "morning",
      content: buildMorningText(brief, params.todos, params.transactions),
    });
  }
  if (want.evening) {
    items.push({ key: "evening", content: buildEveningSummary(params.todos, params.transactions) });
  }
  if (want.weather && weather) {
    items.push({ key: "weather", content: buildWeatherText(weather) });
  }

  let count = 0;
  for (const item of items) {
    const t = parseTime(params.times[item.key]);
    if (!t) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: IDS[item.key],
      content: {
        title: item.content.title,
        body: item.content.body,
        sound: "default",
        data: { screen: item.key === "evening" ? "Todos" : "DailyPush" },
      },
      trigger: { hour: t.hour, minute: t.minute, repeats: true, channelId: CHANNEL_ID },
    });
    count += 1;
  }

  return { scheduled: count, permission: true, brief, weather };
};
