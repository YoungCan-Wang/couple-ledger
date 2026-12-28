import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useStore } from "../store";
import { theme, OWNER, CATEGORIES, categoryByKey } from "../theme";
import CategoryIcon from "../components/CategoryIcon";

const money = (n: number) =>
  n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type YM = { year: number; month: number };

const ymKey = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

const shiftMonth = (y: number, m: number, delta: number): YM => {
  const d = new Date(y, m - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

export default function Ledger() {
  const transactions = useStore((s) => s.transactions);
  const deleteTransaction = useStore((s) => s.deleteTransaction);
  const now = new Date();
  const nowY = now.getFullYear();
  const nowM = now.getMonth() + 1;
  const nowKey = ymKey(nowY, nowM);

  const [cursor, setCursor] = useState<YM>({ year: nowY, month: nowM });
  const [pickerOpen, setPickerOpen] = useState(false);

  const key = ymKey(cursor.year, cursor.month);
  const isThisMonth = key === nowKey;
  const canNext = cursor.year < nowY || (cursor.year === nowY && cursor.month < nowM);
  const monthTx = transactions.filter((t) => String(t.date).slice(0, 7) === key);

  const income = monthTx.filter((t) => t.type === "income").reduce((a, b) => a + b.amount, 0);
  const expense = monthTx.filter((t) => t.type === "expense").reduce((a, b) => a + b.amount, 0);
  const balance = income - expense;

  const rabbitExp = monthTx
    .filter((t) => t.owner === "rabbit" && t.type === "expense")
    .reduce((a, b) => a + b.amount, 0);
  const tigerExp = monthTx
    .filter((t) => t.owner === "tiger" && t.type === "expense")
    .reduce((a, b) => a + b.amount, 0);
  const bothExp = rabbitExp + tigerExp;

  // 支出分类：展示本月所有出现过的分类，按金额从高到低（不再限制 TOP5）
  const byCat: Record<string, number> = {};
  monthTx
    .filter((t) => t.type === "expense")
    .forEach((t) => (byCat[t.category] = (byCat[t.category] || 0) + t.amount));
  const expenseCats = Object.entries(byCat)
    .map(([k, val]) => ({ key: k, val }))
    .sort((a, b) => b.val - a.val);
  const max = Math.max(1, ...expenseCats.map((x) => x.val));

  // 收入来源：同样展示全部
  const byInc: Record<string, number> = {};
  monthTx
    .filter((t) => t.type === "income")
    .forEach((t) => (byInc[t.category] = (byInc[t.category] || 0) + t.amount));
  const incomeCats = Object.entries(byInc)
    .map(([k, val]) => ({ key: k, val }))
    .sort((a, b) => b.val - a.val);

  // 本月明细：按日期、创建时间倒序
  const sortedTx = [...monthTx].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  const months: YM[] = [];
  for (let i = 0; i < 24; i++) months.push(shiftMonth(nowY, nowM, -i));

  const goPrev = () => setCursor((c) => shiftMonth(c.year, c.month, -1));
  const goNext = () => {
    if (canNext) setCursor((c) => shiftMonth(c.year, c.month, 1));
  };
  const backToNow = () => {
    setCursor({ year: nowY, month: nowM });
    setPickerOpen(false);
  };

  const confirmDelete = (tx: (typeof sortedTx)[number]) => {
    const cat = categoryByKey(tx.category);
    const title = tx.note?.trim() || cat?.label || "未分类";
    Alert.alert("删除明细", `确定删除「${title}」 ¥ ${money(tx.amount)} 吗？`, [
      { text: "取消", style: "cancel" },
      { text: "删除", style: "destructive", onPress: () => deleteTransaction(tx.id) },
    ]);
  };

  return (
    <View style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>{isThisMonth ? "本月账单" : "月度账单"}</Text>
          <View style={styles.monthControl}>
            <TouchableOpacity style={styles.arrowBtn} onPress={goPrev} hitSlop={8} activeOpacity={0.7}>
              <Text style={styles.arrow}>‹</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.monthChip}
              onPress={() => setPickerOpen(true)}
              activeOpacity={0.7}
              hitSlop={6}
            >
              <Text style={styles.monthText}>{cursor.year}年{cursor.month}月 ▾</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.arrowBtn, !canNext && styles.arrowDisabled]}
              onPress={goNext}
              disabled={!canNext}
              hitSlop={8}
              activeOpacity={0.7}
            >
              <Text style={[styles.arrow, !canNext && styles.arrowTextDisabled]}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 结余卡片 */}
        <LinearGradient colors={["#6FB2F5", "#7B6CD9"]} style={styles.hero}>
          <Text style={styles.heroLabel}>{isThisMonth ? "本月结余" : `${cursor.month}月结余`}</Text>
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

        {monthTx.length === 0 && (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>{cursor.year}年{cursor.month}月还没有记录</Text>
            <Text style={styles.emptySub}>点底部「＋」记下第一笔吧～</Text>
          </View>
        )}

        {/* 双人对比 */}
        <View style={styles.card}>
          <View style={styles.cmpHead}>
            <Text style={styles.cmpTitle}>谁花得更多？</Text>
            <Text style={styles.cmpSub}>{cursor.month}月支出对比</Text>
          </View>
          <View style={styles.track}>
            {bothExp > 0 && (
              <View
                style={[
                  styles.bar,
                  {
                    width: `${Math.min(100, (rabbitExp / bothExp) * 100)}%`,
                    backgroundColor: theme.rabbitPink,
                  },
                ]}
              />
            )}
          </View>
          <View style={styles.legend}>
            <View style={styles.legItem}>
              <View style={[styles.dot, { backgroundColor: theme.rabbitPink }]} />
              <Text style={styles.legText}>{OWNER.rabbit.name} ¥ {money(rabbitExp)}</Text>
            </View>
            <View style={styles.legItem}>
              <View style={[styles.dot, { backgroundColor: theme.tigerOrange }]} />
              <Text style={styles.legText}>{OWNER.tiger.name} ¥ {money(tigerExp)}</Text>
            </View>
          </View>
        </View>

        {/* 支出分类：全部展示 */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>支出分类</Text>
          {expenseCats.length === 0 ? (
            <Text style={styles.empty}>本月暂无支出</Text>
          ) : (
            <View style={{ gap: 12 }}>
              {expenseCats.map((c) => {
                const cat = CATEGORIES.find((x) => x.key === c.key);
                return (
                  <View key={c.key}>
                    <View style={[styles.barTrack, { backgroundColor: cat?.soft }]}>
                      <View style={[styles.bar, { width: `${(c.val / max) * 100}%`, backgroundColor: cat?.color }]} />
                    </View>
                    <View style={styles.barLabel}>
                      <Text style={styles.barName}>{cat?.label || "未分类"}</Text>
                      <Text style={styles.barVal}>¥ {money(c.val)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 收入来源 */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>收入来源</Text>
          {incomeCats.length === 0 ? (
            <Text style={styles.empty}>本月暂无收入</Text>
          ) : (
            <View style={styles.chips}>
              {incomeCats.map((c) => {
                const cat = CATEGORIES.find((x) => x.key === c.key);
                return (
                  <View key={c.key} style={[styles.chip, { backgroundColor: cat?.soft }]}>
                    <Text style={[styles.chipText, { color: cat?.color }]}>
                      {cat?.label || "未分类"} ¥ {money(c.val)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 本月明细：完整内容与备注 */}
        <View style={styles.card}>
          <View style={styles.cmpHead}>
            <Text style={styles.cardTitle}>本月明细</Text>
            <Text style={styles.cmpSub}>共 {sortedTx.length} 笔 · 点条目可删除</Text>
          </View>
          {sortedTx.length === 0 ? (
            <Text style={styles.empty}>本月暂无明细</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {sortedTx.map((tx) => {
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
                    onPress={() => confirmDelete(tx)}
                    activeOpacity={0.75}
                  >
                    <CategoryIcon categoryKey={tx.category} size={20} />
                    <View style={styles.txInfo}>
                      <Text style={styles.txTitle} numberOfLines={2}>
                        {title}
                      </Text>
                      <Text style={styles.txSub}>{sub}</Text>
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
            </View>
          )}
        </View>
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* 月份选择器 */}
      <Modal transparent animationType="fade" visible={pickerOpen} onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.mask} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>选择月份</Text>
              <TouchableOpacity onPress={backToNow} hitSlop={8}>
                <Text style={styles.sheetLink}>回到本月</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.grid}>
              {months.map((m) => {
                const selected = m.year === cursor.year && m.month === cursor.month;
                return (
                  <TouchableOpacity
                    key={`${m.year}-${m.month}`}
                    style={[styles.monthCell, selected && styles.monthCellOn]}
                    onPress={() => {
                      setCursor(m);
                      setPickerOpen(false);
                    }}
                  >
                    <Text style={[styles.monthCellText, selected && styles.monthCellTextOn]}>
                      {m.month}月
                    </Text>
                    <Text style={[styles.monthCellYear, selected && styles.monthCellTextOn]}>
                      {m.year}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setPickerOpen(false)}>
              <Text style={styles.closeText}>关闭</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgScreen },
  content: { padding: 20, gap: 18 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 20, fontWeight: "600", color: theme.textPrimary },
  monthControl: { flexDirection: "row", alignItems: "center", gap: 4 },
  arrowBtn: { paddingHorizontal: 6, paddingVertical: 6, justifyContent: "center", alignItems: "center" },
  arrowDisabled: { opacity: 0.35 },
  arrow: { fontSize: 24, color: theme.textPrimary, lineHeight: 24, marginTop: -3 },
  arrowTextDisabled: { color: theme.textMuted },
  monthChip: {
    backgroundColor: theme.bgCard,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  monthText: { fontSize: 13, color: theme.rabbitPink, fontWeight: "600" },
  hero: {
    borderRadius: theme.radiusCard,
    padding: 24,
    gap: 14,
    shadowColor: "#6FB2F5",
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 6,
  },
  heroLabel: { fontSize: 14, fontWeight: "600", color: "#fff", opacity: 0.9 },
  heroAmount: { fontSize: 36, fontWeight: "800", color: "#fff" },
  heroRow: { flexDirection: "row", gap: 16 },
  heroSub: { fontSize: 12, color: "#fff", opacity: 0.85 },
  heroNum: { fontSize: 16, fontWeight: "700", color: "#fff", marginTop: 2 },
  card: {
    backgroundColor: theme.bgCard,
    borderRadius: theme.radiusCard,
    padding: 18,
    gap: 14,
    shadowColor: "#6B6B80",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    elevation: 2,
  },
  cmpHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cmpTitle: { fontSize: 15, fontWeight: "600", color: theme.textPrimary },
  cmpSub: { fontSize: 12, color: theme.textMuted },
  track: { height: 12, borderRadius: 6, backgroundColor: theme.tigerOrangeSoft, overflow: "hidden" },
  bar: { height: 12, borderRadius: 6 },
  legend: { flexDirection: "row", gap: 20 },
  legItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legText: { fontSize: 12, color: theme.textSecondary },
  cardTitle: { fontSize: 15, fontWeight: "600", color: theme.textPrimary },
  barTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  barLabel: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  barName: { fontSize: 12, color: theme.textSecondary },
  barVal: { fontSize: 12, fontWeight: "600", color: theme.textPrimary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { fontSize: 12 },
  txItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.bgScreen,
    borderRadius: 14,
    padding: 12,
  },
  txInfo: { flex: 1, marginLeft: 10, gap: 2 },
  txTitle: { fontSize: 14, fontWeight: "500", color: theme.textPrimary },
  txSub: { fontSize: 11, color: theme.textMuted },
  txAmount: { fontSize: 15, fontWeight: "700", marginLeft: 8 },
  emptyBox: {
    backgroundColor: theme.bgCard,
    borderRadius: 16,
    paddingVertical: 22,
    alignItems: "center",
    gap: 4,
  },
  empty: { fontSize: 13, color: theme.textMuted, textAlign: "center" },
  emptySub: { fontSize: 12, color: theme.textMuted, textAlign: "center" },
  mask: { flex: 1, backgroundColor: "rgba(40,30,45,0.42)", justifyContent: "center", alignItems: "center", padding: 20 },
  sheet: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: theme.bgCard,
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { fontSize: 16, fontWeight: "600", color: theme.textPrimary },
  sheetLink: { fontSize: 13, color: theme.rabbitPink, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  monthCell: {
    width: "22%",
    borderRadius: 12,
    backgroundColor: theme.bgScreen,
    paddingVertical: 10,
    alignItems: "center",
  },
  monthCellOn: { backgroundColor: theme.rabbitPink },
  monthCellText: { fontSize: 14, fontWeight: "600", color: theme.textPrimary },
  monthCellYear: { fontSize: 10, color: theme.textMuted, marginTop: 2 },
  monthCellTextOn: { color: "#fff" },
  closeBtn: { alignItems: "center", paddingVertical: 10 },
  closeText: { fontSize: 14, color: theme.textSecondary },
});
