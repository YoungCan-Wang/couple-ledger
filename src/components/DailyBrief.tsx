import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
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

export default function DailyBrief({ onOpenDetail }: { onOpenDetail?: () => void }) {
  const todos = useStore((s) => s.todos);
  const transactions = useStore((s) => s.transactions);
  const city = useStore((s) => s.city);
  const [brief, setBrief] = useState<BriefResult | null>(null);
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [b, w] = await Promise.all([fetchMorningBrief(), fetchTomorrowWeather(city)]);
    setBrief(b);
    setWeather(w);
    setLoading(false);
  }, [city]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const summary = buildEveningSummary(todos, transactions);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>今日速览</Text>
        <TouchableOpacity onPress={refresh} disabled={loading} hitSlop={8} style={styles.refresh}>
          {loading ? (
            <ActivityIndicator size="small" color={theme.rabbitPink} />
          ) : (
            <Text style={styles.refreshText}>刷新</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>今日简报</Text>
        {brief?.available ? (
          brief.items.slice(0, 3).map((x, i) => (
            <Text key={i} style={styles.line} numberOfLines={2}>
              {i + 1}. {x}
            </Text>
          ))
        ) : (
          <Text style={styles.line}>{brief ? "暂未获取到简报" : "正在获取…"}</Text>
        )}
      </View>

      <LinearGradient colors={["#6FB2F5", "#7B6CD9"]} style={styles.weather}>
        <Text style={styles.wxIcon}>{weather?.emoji || "⛅"}</Text>
        <View style={styles.wxText}>
          {weather?.available ? (
            <>
              <Text style={styles.wxTemp}>
                {weather.city} · {weather.date} · {weather.desc} {weather.tempMin}~{weather.tempMax}°C
              </Text>
              <Text style={styles.wxTip}>{weather.tip}</Text>
            </>
          ) : (
            <Text style={styles.wxTemp}>{weather ? "暂未获取到明日天气" : "正在获取明日天气…"}</Text>
          )}
        </View>
      </LinearGradient>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>待办进度</Text>
        <Text style={styles.line} numberOfLines={3}>{summary.body}</Text>
      </View>

      {onOpenDetail && (
        <TouchableOpacity onPress={onOpenDetail} hitSlop={8}>
          <Text style={styles.more}>查看全部 ›</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.bgCard,
    borderRadius: theme.radiusCard,
    padding: 18,
    gap: 14,
    shadowColor: "#6B6B80",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    elevation: 3,
  },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15, fontWeight: "600", color: theme.textPrimary },
  refresh: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.bgScreen },
  refreshText: { fontSize: 12, color: theme.rabbitPink, fontWeight: "600" },
  block: { gap: 6 },
  blockTitle: { fontSize: 12, fontWeight: "600", color: theme.tigerOrange },
  line: { fontSize: 12.5, color: theme.textSecondary, lineHeight: 19 },
  weather: {
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  wxIcon: { fontSize: 30 },
  wxText: { flex: 1, gap: 3 },
  wxTemp: { fontSize: 13.5, fontWeight: "600", color: "#fff", lineHeight: 19 },
  wxTip: { fontSize: 11.5, color: "#fff", opacity: 0.9, lineHeight: 17 },
  more: { fontSize: 12.5, color: theme.rabbitPink, fontWeight: "600", textAlign: "right" },
});
