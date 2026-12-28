import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useStore } from "../store";
import { theme } from "../theme";
import {
  fetchMorningBrief,
  fetchTomorrowWeather,
  buildEveningSummary,
  type BriefResult,
  type WeatherResult,
} from "../dailyData";

export default function DailyPush() {
  const todos = useStore((s) => s.todos);
  const transactions = useStore((s) => s.transactions);
  const city = useStore((s) => s.city);
  const reminderDevice = useStore((s) => s.reminderDevice);
  const reminderTimes = useStore((s) => s.reminderTimes);
  const reminders = useStore((s) => s.reminders);

  const [brief, setBrief] = useState<BriefResult | null>(null);
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [b, w] = await Promise.all([fetchMorningBrief(), fetchTomorrowWeather(city)]);
    setBrief(b);
    setWeather(w);
    setLoading(false);
  }, [city]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = buildEveningSummary(todos, transactions);
  const d = new Date();
  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const today = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`;

  return (
    <View style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>每日推送</Text>
            <Text style={styles.sub}>{today} · 真实数据</Text>
          </View>
          <TouchableOpacity onPress={load} hitSlop={10} disabled={loading} style={styles.refresh}>
            {loading ? <ActivityIndicator size="small" color={theme.rabbitPink} /> : <Text style={styles.refreshText}>刷新</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>
            {reminderDevice ? "✅ 本机已开启定时通知" : "⚠️ 本机未开启定时通知"}
          </Text>
          <Text style={styles.statusBody}>
            {reminderDevice
              ? `按本机时间推送：${reminders.morning ? `早安简报 ${reminderTimes.morning}` : ""}${
                  reminders.morning && reminders.evening ? " · " : ""
                }${reminders.evening ? `待办总结 ${reminderTimes.evening}` : ""}${
                  (reminders.morning || reminders.evening) && reminders.weather ? " · " : ""
                }${reminders.weather ? `明日天气 ${reminderTimes.weather}` : ""}。仅本机生效，另一半的手机不会收到。`
              : "提醒只在本机生效，需在「我们」页打开「本机每日提醒」并授予通知权限，另一半手机不会弹出。"}
          </Text>
        </View>

        {/* 早安简报 */}
        <View style={styles.card}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>☀ {reminderTimes.morning} 早安简报</Text>
          </View>
          <Text style={styles.newsTitle}>5 分钟看懂今天</Text>
          {brief?.available ? (
            <>
              {brief.items.map((x, i) => (
                <Text key={i} style={styles.newsBody}>
                  {i + 1}. {x}
                </Text>
              ))}
              <Text style={styles.source}>实时来源：{brief.source}</Text>
            </>
          ) : (
            <Text style={styles.newsBody}>
              {brief ? "新闻源暂不可用（不展示编造内容），请稍后点右上角「刷新」重试。" : "正在获取今日简报…"}
            </Text>
          )}
        </View>

        {/* 明日天气 */}
        <LinearGradient colors={["#6FB2F5", "#7B6CD9"]} style={styles.weather}>
          <Text style={styles.wxIcon}>{weather?.emoji || "⛅"}</Text>
          <View style={styles.wxText}>
            {weather?.available ? (
              <>
                <Text style={styles.wxTemp}>
                  {weather.city} · {weather.date} · {weather.desc} {weather.tempMin}~{weather.tempMax}°C
                </Text>
                <Text style={styles.wxTip}>
                  {weather.tip}（降水概率 {weather.rainProb}% · {weather.source}）
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.wxTemp}>{city || "北京"} · 明日天气</Text>
                <Text style={styles.wxTip}>
                  {weather ? weather.reason || "天气数据暂不可用" : "正在获取实时预报…"}
                </Text>
              </>
            )}
          </View>
        </LinearGradient>

        {/* 待办总结 */}
        <View style={styles.card}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>🌙 {reminderTimes.evening} 待办总结</Text>
          </View>
          <Text style={styles.remTitle}>今天的真实进度</Text>
          <Text style={styles.remBody}>{summary.body}</Text>
          <Text style={styles.source}>数据来自两人共享的云端账本</Text>
        </View>

        {/* 每日一句说明 */}
        <View style={styles.card}>
          <Text style={styles.remTitle}>每日一句</Text>
          <Text style={styles.remBody}>
            首页顶部每天自动换一句，按日期同步，两台手机同一天看到同一句。按你的要求不弹通知。
          </Text>
        </View>
        <View style={{ height: 110 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgScreen },
  content: { padding: 20, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 20, fontWeight: "600", color: theme.textPrimary },
  sub: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
  refresh: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: theme.bgCard },
  refreshText: { fontSize: 13, color: theme.rabbitPink, fontWeight: "600" },
  statusCard: {
    backgroundColor: theme.rabbitPinkSoft,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  statusTitle: { fontSize: 13, fontWeight: "600", color: theme.textPrimary },
  statusBody: { fontSize: 12, color: theme.textSecondary, lineHeight: 18 },
  card: {
    backgroundColor: theme.bgCard,
    borderRadius: theme.radiusCard,
    padding: 20,
    gap: 12,
    shadowColor: "#6B6B80",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    elevation: 3,
  },
  tag: {
    alignSelf: "flex-start",
    backgroundColor: theme.tigerOrangeSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagText: { fontSize: 11, fontWeight: "600", color: theme.tigerOrange },
  newsTitle: { fontSize: 16, fontWeight: "600", color: theme.textPrimary },
  newsBody: { fontSize: 13, color: theme.textSecondary, lineHeight: 22 },
  source: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
  weather: {
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  wxIcon: { fontSize: 40 },
  wxText: { flex: 1, gap: 4 },
  wxTemp: { fontSize: 16, fontWeight: "600", color: "#fff", lineHeight: 22 },
  wxTip: { fontSize: 12.5, color: "#fff", opacity: 0.9, lineHeight: 18 },
  remTitle: { fontSize: 14, fontWeight: "600", color: theme.textPrimary },
  remBody: { fontSize: 13, color: theme.textSecondary, lineHeight: 22 },
});
