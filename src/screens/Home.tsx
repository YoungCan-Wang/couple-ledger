import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { ParamListBase } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";

import { useStore } from "../store";
import { detectDeviceOwner } from "../device";
import { theme, OWNER, categoryByKey } from "../theme";
import { todayISO } from "../types";
import Mascot from "../components/Mascot";
import CategoryIcon from "../components/CategoryIcon";
import DailyBrief from "../components/DailyBrief";
import { getDailyQuote } from "../quotes";

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const fmtDate = () => {
  const d = new Date();
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`;
};

export default function Home({
  navigation,
}: {
  navigation: BottomTabNavigationProp<ParamListBase>;
}) {
  const transactions = useStore((s) => s.transactions);
  const identity = useStore((s) => s.identity);
  const myOwner = identity === "auto" ? detectDeviceOwner() : identity;
  const [quoteOffset, setQuoteOffset] = useState(0);
  const quote = getDailyQuote(quoteOffset);

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthTx = transactions.filter((t) => String(t.date).slice(0, 7) === ym);
  const income = monthTx.filter((t) => t.type === "income").reduce((a, b) => a + b.amount, 0);
  const expense = monthTx.filter((t) => t.type === "expense").reduce((a, b) => a + b.amount, 0);
  const balance = income - expense;

  const t = todayISO();
  const todayTx = transactions.filter((x) => x.date === t);
  const rabbitToday = todayTx
    .filter((x) => x.owner === "rabbit" && x.type === "expense")
    .reduce((a, b) => a + b.amount, 0);
  const tigerToday = todayTx
    .filter((x) => x.owner === "tiger" && x.type === "expense")
    .reduce((a, b) => a + b.amount, 0);
  const rabbitCount = todayTx.filter((x) => x.owner === "rabbit").length;
  const tigerCount = todayTx.filter((x) => x.owner === "tiger").length;

  const recent = [...transactions]
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 4);

  const money = (n: number) =>
    n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <View style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 顶部问候 */}
        <View style={styles.header}>
          <View>
            <Text style={styles.date}>{fmtDate()}</Text>
            <Text style={styles.greet}>你好，{OWNER[myOwner].name} ✦</Text>
          </View>
          <View style={styles.avatars}>
            <Mascot owner="rabbit" size={36} />
            <View style={{ marginLeft: -10 }}>
              <Mascot owner="tiger" size={36} />
            </View>
          </View>
        </View>

        {/* 今日速览：简报、明日天气与待办进度 */}
        <DailyBrief onOpenDetail={() => navigation.navigate("DailyPush")} />

        {/* 每日一句（按日期自动轮换） */}
        <View style={styles.quote}>
          <View style={styles.quoteHead}>
            <View style={styles.quoteTag}>
              <Text style={styles.quoteTagText}>今日一句 · 每日自动更新</Text>
            </View>
            <TouchableOpacity
              onPress={() => setQuoteOffset((n) => n + 1)}
              hitSlop={10}
              activeOpacity={0.65}
            >
              <Text style={styles.quoteMore}>换一句 ›</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.quoteText}>“{quote.text}”</Text>
          <Text style={styles.quoteAuthor}>—— {quote.author}</Text>
        </View>

        {/* 本月结余 */}
        <LinearGradient colors={["#FF8A5C", "#FF6B9E"]} style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>本月结余</Text>
            <Text style={styles.heroEye}>👁</Text>
          </View>
          <Text style={styles.heroAmount}>¥ {money(balance)}</Text>
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSub}>收入</Text>
              <Text style={styles.heroNum}>¥ {money(income)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSub}>支出</Text>
              <Text style={styles.heroNum}>¥ {money(expense)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* 今日双人支出 */}
        <View style={styles.todayRow}>
          <View style={[styles.todayCard, { backgroundColor: theme.rabbitPinkSoft }]}>
            <View style={styles.todayHead}>
              <Mascot owner="rabbit" size={22} />
              <Text style={[styles.todayName, { color: theme.rabbitPink }]}>小兔</Text>
            </View>
            <Text style={styles.todayAmount}>¥ {money(rabbitToday)}</Text>
            <Text style={styles.todayCount}>{rabbitCount} 笔</Text>
          </View>
          <View style={[styles.todayCard, { backgroundColor: theme.tigerOrangeSoft }]}>
            <View style={styles.todayHead}>
              <Mascot owner="tiger" size={22} />
              <Text style={[styles.todayName, { color: theme.tigerOrange }]}>小虎</Text>
            </View>
            <Text style={styles.todayAmount}>¥ {money(tigerToday)}</Text>
            <Text style={styles.todayCount}>{tigerCount} 笔</Text>
          </View>
        </View>

        {/* 最近明细 */}
        <View style={styles.txHead}>
          <Text style={styles.txTitle}>最近明细</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate("Ledger")}
            hitSlop={10}
            activeOpacity={0.65}
          >
            <Text style={styles.txMore}>查看全部 ›</Text>
          </TouchableOpacity>
        </View>
        {recent.length === 0 && (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>还没有明细</Text>
          </View>
        )}
        {recent.map((tx) => {
          const cat = categoryByKey(tx.category);
          const ownerName = tx.owner === "shared" ? "共同" : OWNER[tx.owner].name;
          const isIncome = tx.type === "income";
          const title = tx.note?.trim() || cat?.label || "未分类";
          const sub = tx.note?.trim()
            ? `${cat?.label || "未分类"} · ${ownerName} · ${tx.date}`
            : `${ownerName} · ${tx.date}`;
          return (
            <TouchableOpacity
              key={tx.id}
              style={styles.txItem}
              onPress={() => navigation.navigate("Add", { editId: tx.id })}
              activeOpacity={0.75}
            >
              <CategoryIcon categoryKey={tx.category} size={22} />
              <View style={styles.txInfo}>
                <Text style={styles.txCat} numberOfLines={2}>
                  {title}
                </Text>
                <Text style={styles.txTime}>{sub}</Text>
              </View>
              <Text
                style={[
                  styles.txAmount,
                  { color: isIncome ? theme.mint : theme.textPrimary },
                ]}
              >
                {isIncome ? "+" : "-"}¥ {money(tx.amount)}
              </Text>
            </TouchableOpacity>
          );
        })}
        <View style={{ height: 110 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgScreen },
  content: { padding: 20, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  date: { fontSize: 13, color: theme.textMuted },
  greet: { fontSize: 20, fontWeight: "600", color: theme.textPrimary, marginTop: 4 },
  avatars: { flexDirection: "row", alignItems: "center" },
  quote: {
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
  quoteTag: {
    alignSelf: "flex-start",
    backgroundColor: theme.lilacSoft,
    borderRadius: theme.radiusChip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quoteTagText: { fontSize: 11, fontWeight: "600", color: theme.lilac },
  quoteHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  quoteMore: { fontSize: 12, color: theme.rabbitPink, fontWeight: "600" },
  quoteText: { fontSize: 16, fontWeight: "500", color: theme.textPrimary, lineHeight: 26 },
  quoteAuthor: { fontSize: 12, color: theme.textSecondary, textAlign: "right" },
  hero: {
    borderRadius: theme.radiusCard,
    padding: 24,
    gap: 14,
    shadowColor: "#FF7E6B",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 6,
  },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroLabel: { fontSize: 14, fontWeight: "600", color: "#fff", opacity: 0.92 },
  heroEye: { fontSize: 16 },
  heroAmount: { fontSize: 40, fontWeight: "800", color: "#fff" },
  heroRow: { flexDirection: "row", gap: 16 },
  heroSub: { fontSize: 12, color: "#fff", opacity: 0.85 },
  heroNum: { fontSize: 18, fontWeight: "700", color: "#fff", marginTop: 2 },
  todayRow: { flexDirection: "row", gap: 12 },
  todayCard: { flex: 1, borderRadius: 20, padding: 16, gap: 6 },
  todayHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  todayName: { fontSize: 13, fontWeight: "600" },
  todayAmount: { fontSize: 22, fontWeight: "800", color: theme.textPrimary },
  todayCount: { fontSize: 12, color: theme.textSecondary },
  txHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  txTitle: { fontSize: 16, fontWeight: "600", color: theme.textPrimary },
  txMore: { fontSize: 13, color: theme.rabbitPink, fontWeight: "600" },
  emptyBox: {
    backgroundColor: theme.bgCard,
    borderRadius: 16,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  empty: { fontSize: 13, color: theme.textMuted, textAlign: "center" },
  txItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.bgCard,
    borderRadius: 16,
    padding: 14,
  },
  txInfo: { flex: 1, marginLeft: 12, gap: 2 },
  txCat: { fontSize: 14, fontWeight: "500", color: theme.textPrimary },
  txTime: { fontSize: 12, color: theme.textMuted },
  txAmount: { fontSize: 16, fontWeight: "700" },
});
