import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";

import { getDefaultOwner, useStore } from "../store";
import { theme, OWNER, type OwnerKey, CATEGORIES } from "../theme";
import { todayISO } from "../types";
import Mascot from "../components/Mascot";
import CategoryIcon from "../components/CategoryIcon";

const OWNERS: OwnerKey[] = ["rabbit", "tiger", "shared"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (s: string) => {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00`);
  return !Number.isNaN(d.getTime()) && d.getFullYear() === Number(s.slice(0, 4))
    && d.getMonth() + 1 === Number(s.slice(5, 7))
    && d.getDate() === Number(s.slice(8, 10));
};

export default function AddEntry() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const transactions = useStore((s) => s.transactions);
  const addTransaction = useStore((s) => s.addTransaction);
  const updateTransaction = useStore((s) => s.updateTransaction);
  const deleteTransaction = useStore((s) => s.deleteTransaction);

  const editId: string | undefined = route.params?.editId;
  const editing = editId ? transactions.find((t) => t.id === editId) : undefined;

  const [owner, setOwner] = useState<OwnerKey>(getDefaultOwner());
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayISO());

  // 每次进入「记一笔」按本机默认身份重置；进入编辑时载入该笔内容
  useFocusEffect(
    useCallback(() => {
      const tx = editId ? transactions.find((t) => t.id === editId) : undefined;
      if (tx) {
        setOwner(tx.owner);
        setType(tx.type);
        setAmount(String(tx.amount));
        setCategory(tx.category);
        setNote(tx.note || "");
        setDate(tx.date);
      } else {
        setOwner(getDefaultOwner());
        setType("expense");
        setAmount("");
        setCategory("food");
        setNote("");
        setDate(todayISO());
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editId])
  );

  const cats = CATEGORIES.filter((c) => c.type === type);

  const save = () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) {
      Alert.alert("请输入金额", "金额需要大于 0。");
      return;
    }
    if (!isValidDate(date)) {
      Alert.alert("日期格式有误", "请按 年-月-日 填写，例如 2026-12-28。");
      return;
    }
    const patch = {
      owner,
      type,
      category: cats.some((c) => c.key === category) ? category : cats[0]?.key || "other",
      amount: val,
      note: note.trim() || undefined,
      date,
    };
    if (editId) {
      updateTransaction(editId, patch);
      navigation.goBack();
    } else {
      addTransaction(patch);
      navigation.navigate("Home");
    }
  };

  const confirmDelete = () => {
    if (!editId) return;
    Alert.alert("删除明细", "确定删除这笔记录吗？", [
      { text: "取消", style: "cancel" },
      {
        text: "删除",
        style: "destructive",
        onPress: () => {
          deleteTransaction(editId);
          navigation.goBack();
        },
      },
    ]);
  };

  return (
    <View style={styles.safe}>
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.navCancel}>取消</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>{editId ? "编辑明细" : "记一笔"}</Text>
        <TouchableOpacity onPress={save}>
          <Text style={[styles.navSave, { color: theme.rabbitPink }]}>保存</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 归属选择 */}
        <View style={styles.seg}>
          {OWNERS.map((o) => {
            const sel = owner === o;
            return (
              <TouchableOpacity
                key={o}
                style={[styles.segBtn, sel && { backgroundColor: OWNER[o].soft }]}
                onPress={() => setOwner(o)}
              >
                {o !== "shared" && <Mascot owner={o} size={20} />}
                <Text style={[styles.segText, sel && { color: OWNER[o].color, fontWeight: "700" }]}>
                  {OWNER[o].name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 收支配 */}
        <View style={styles.seg}>
          {(["expense", "income"] as const).map((tp) => {
            const sel = type === tp;
            return (
              <TouchableOpacity
                key={tp}
                style={[styles.segBtn, sel && { backgroundColor: theme.rabbitPinkSoft }]}
                onPress={() => {
                  setType(tp);
                  setCategory(CATEGORIES.find((c) => c.type === tp)?.key || "");
                }}
              >
                <Text style={[styles.segText, sel && { color: theme.rabbitPink, fontWeight: "700" }]}>
                  {tp === "expense" ? "支出" : "收入"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 金额 */}
        <View style={styles.amtBox}>
          <Text style={styles.amtLabel}>金额</Text>
          <View style={styles.amtRow}>
            <Text style={styles.amtSign}>¥</Text>
            <TextInput
              style={styles.amtInput}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.textMuted}
              value={amount}
              onChangeText={setAmount}
            />
          </View>
          <View style={styles.amtLine} />
        </View>

        {/* 分类 */}
        <View style={styles.catGrid}>
          {cats.map((c) => {
            const sel = category === c.key;
            return (
              <TouchableOpacity
                key={c.key}
                style={[styles.cat, sel && { backgroundColor: c.soft, borderColor: c.color }]}
                onPress={() => setCategory(c.key)}
              >
                <CategoryIcon categoryKey={c.key} size={24} />
                <Text style={styles.catText}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 备注 */}
        <View style={styles.field}>
          <Text style={styles.fieldIcon}>✏️</Text>
          <TextInput
            style={styles.fieldInput}
            placeholder="添加备注（选「其他」时请写明具体用途）"
            placeholderTextColor={theme.textMuted}
            value={note}
            onChangeText={setNote}
            multiline
          />
        </View>

        {/* 日期（新增与编辑均可修改） */}
        <View style={styles.field}>
          <Text style={styles.fieldIcon}>📅</Text>
          <TextInput
            style={styles.fieldInput}
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.textMuted}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <TouchableOpacity onPress={() => setDate(todayISO())} hitSlop={8}>
            <Text style={styles.link}>今天</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={save} activeOpacity={0.9}>
          <LinearGradient colors={["#FF8A5C", "#FF6B9E"]} style={styles.saveBtn}>
            <Text style={styles.saveText}>保存</Text>
          </LinearGradient>
        </TouchableOpacity>

        {editId && (
          <TouchableOpacity onPress={confirmDelete} style={styles.deleteBtn}>
            <Text style={styles.deleteText}>删除这笔明细</Text>
          </TouchableOpacity>
        )}
        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgScreen },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    height: 56,
  },
  navCancel: { fontSize: 15, color: theme.textSecondary },
  navTitle: { fontSize: 17, fontWeight: "600", color: theme.textPrimary },
  navSave: { fontSize: 15, fontWeight: "600" },
  content: { padding: 20, gap: 20 },
  seg: {
    flexDirection: "row",
    backgroundColor: theme.bgCard,
    borderRadius: 16,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segText: { fontSize: 14, color: theme.textSecondary },
  amtBox: { gap: 8 },
  amtLabel: { fontSize: 13, color: theme.textMuted },
  amtRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  amtSign: { fontSize: 28, fontWeight: "700", color: theme.textPrimary },
  amtInput: { flex: 1, fontSize: 48, fontWeight: "800", color: theme.textPrimary },
  amtLine: { height: 2, backgroundColor: theme.border },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cat: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: theme.bgCard,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 2,
    borderColor: "transparent",
  },
  catText: { fontSize: 12, color: theme.textPrimary },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.bgCard,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
  },
  fieldIcon: { fontSize: 16 },
  fieldInput: { flex: 1, fontSize: 14, color: theme.textPrimary },
  link: { fontSize: 13, color: theme.rabbitPink, fontWeight: "600" },
  saveBtn: {
    height: 56,
    borderRadius: 100,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#FF7E6B",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 5,
  },
  saveText: { fontSize: 17, fontWeight: "600", color: "#fff" },
  deleteBtn: { alignItems: "center", paddingVertical: 14 },
  deleteText: { fontSize: 14, color: theme.coral },
});
