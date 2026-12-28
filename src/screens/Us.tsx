import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Switch,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  Modal,
  TouchableOpacity,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useStore } from "../store";
import { theme, OWNER, CATEGORIES } from "../theme";
import Mascot from "../components/Mascot";
import CategoryIcon from "../components/CategoryIcon";
import {
  requestPermission,
  openExactAlarmSettings,
  openNotificationSettings,
  refreshDailyReminders,
  sendTestNotification,
  type ReminderTimes,
} from "../notifications";

const TOGGLES: { key: "morning" | "evening" | "weather"; label: string }[] = [
  { key: "morning", label: "早安简报" },
  { key: "evening", label: "待办总结" },
  { key: "weather", label: "明日天气" },
];

type ModalKind = "none" | "categories" | "members" | "export";

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const validTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s.trim());

export default function Us({ navigation }: { navigation?: any }) {
  const reminders = useStore((s) => s.reminders);
  const setReminder = useStore((s) => s.setReminder);
  const transactions = useStore((s) => s.transactions);
  const todos = useStore((s) => s.todos);

  // 本机提醒设置（不同步到云端）
  const reminderDevice = useStore((s) => s.reminderDevice);
  const setReminderDevice = useStore((s) => s.setReminderDevice);
  const reminderTimes = useStore((s) => s.reminderTimes);
  const setReminderTime = useStore((s) => s.setReminderTime);
  const city = useStore((s) => s.city);
  const setCity = useStore((s) => s.setCity);
  const [cityDraft, setCityDraft] = useState(city);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  // 共享账本配对
  const ledgerId = useStore((s) => s.ledgerId);
  const syncStatus = useStore((s) => s.syncStatus);
  const syncError = useStore((s) => s.syncError);
  const setLedgerId = useStore((s) => s.setLedgerId);
  const connect = useStore((s) => s.connect);
  const disconnect = useStore((s) => s.disconnect);
  const clearAllData = useStore((s) => s.clearAllData);

  const [modal, setModal] = useState<ModalKind>("none");

  const reschedule = async (override?: Partial<{
    enabled: boolean;
    reminders: typeof reminders;
    times: ReminderTimes;
    city: string;
  }>) => {
    const s = useStore.getState();
    const res = await refreshDailyReminders({
      enabled: override?.enabled ?? s.reminderDevice,
      reminders: override?.reminders ?? s.reminders,
      times: override?.times ?? s.reminderTimes,
      city: override?.city ?? s.city,
      todos: s.todos,
      transactions: s.transactions,
    });
    setNotice(
      res.reason
        ? res.reason
        : `已排定 ${res.scheduled} 条系统定时通知（按本机时间，仅本机生效）`
    );
    return res;
  };

  const toggleDevice = async (value: boolean) => {
    if (!value) {
      setReminderDevice(false);
      await reschedule({ enabled: false });
      setNotice("本机提醒已关闭；另一半手机不受影响");
      return;
    }
    if (Platform.OS === "android") {
      const ok = await requestPermission();
      if (!ok) {
        Alert.alert(
          "需要通知权限",
          "请在弹出的系统设置里允许「小两口记账」发送通知，并建议同时允许锁屏通知与后台运行。",
          [{ text: "去设置", onPress: openNotificationSettings }, { text: "取消", style: "cancel" }]
        );
        return;
      }
    }
    setReminderDevice(true);
    setBusy(true);
    await reschedule({ enabled: true });
    setBusy(false);
    if (Platform.OS === "android") {
      Alert.alert(
        "精确闹钟（建议开启）",
        "为保证 08:00 / 17:40 / 22:00 准时弹出，请在系统设置里允许「精确闹钟」，并把本 App 加入后台高耗电白名单。",
        [{ text: "去设置", onPress: openExactAlarmSettings }, { text: "稍后" }]
      );
    }
  };

  const changeTime = (key: keyof ReminderTimes, value: string) => {
    setReminderTime(key, value);
    if (validTime(value)) {
      setTimeout(() => reschedule({ times: { ...reminderTimes, [key]: value } }), 300);
    }
  };

  const toggleReminder = (key: "morning" | "evening" | "weather", value: boolean) => {
    setReminder(key, value);
    setTimeout(() => reschedule({ reminders: { ...reminders, [key]: value } }), 200);
  };

  const testNotify = async () => {
    const ok = await sendTestNotification(city);
    if (!ok) {
      Alert.alert("未获得通知权限", "请先在手机系统设置里允许本 App 发送通知。", [
        { text: "去设置", onPress: openNotificationSettings },
        { text: "取消", style: "cancel" },
      ]);
    } else {
      setNotice("测试通知已发出，请下拉通知栏查看");
    }
  };

  const confirmClear = () =>
    Alert.alert(
      "清空账本数据",
      "将清空本机与云端的所有记账明细和待办，不可恢复。确定继续吗？",
      [
        { text: "取消", style: "cancel" },
        { text: "确定清空", style: "destructive", onPress: clearAllData },
      ]
    );

  const statusText: Record<string, string> = {
    local: "仅本机（未同步）",
    connecting: "连接中…",
    synced: "已实时同步 · 双人共享",
    error: syncError || "同步出错",
  };

  // CSV 导出内容
  const csv = [
    "日期,收支配,分类,归属,金额,备注",
    ...transactions.map((t) =>
      [
        csvCell(t.date),
        csvCell(t.type === "income" ? "收入" : "支出"),
        csvCell(CATEGORIES.find((c) => c.key === t.category)?.label || t.category),
        csvCell(t.owner === "shared" ? "共同" : OWNER[t.owner].name),
        csvCell(t.amount),
        csvCell(t.note || ""),
      ].join(",")
    ),
    "",
    "待办,日期,状态",
    ...todos.map((d) =>
      [csvCell(d.text), csvCell(d.dueDate), csvCell(d.done ? "已完成" : "未完成")].join(",")
    ),
  ].join("\n");

  const start = new Date("2023-02-10").getTime();
  const days = Math.floor((Date.now() - start) / 86400000);

  return (
    <View style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>我们</Text>

        {/* 情侣卡 */}
        <LinearGradient colors={["#FF7EA8", "#FF9F45"]} style={styles.couple}>
          <View style={styles.coupleTop}>
            <Mascot owner="rabbit" size={56} />
            <Text style={styles.heart}>💗</Text>
            <Mascot owner="tiger" size={56} />
          </View>
          <Text style={styles.days}>在一起 {days.toLocaleString("zh-CN")} 天</Text>
          <Text style={styles.account}>共享账本 · 2 人使用中</Text>
        </LinearGradient>

        {/* 共享账本配对 */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>共享账本</Text>
          <Text style={styles.hint}>
            和另一半填同一个账本 ID，两台手机即可同步（数据存腾讯云 CloudBase，记账、待办、勾选状态都会同步）。
          </Text>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={ledgerId}
              onChangeText={setLedgerId}
              placeholder="例如 love2026"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              editable={syncStatus !== "synced"}
            />
            {syncStatus === "synced" ? (
              <Pressable style={styles.disconnectBtn} onPress={disconnect}>
                <Text style={styles.disconnectText}>断开</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.connectBtn, syncStatus === "connecting" && styles.connectBtnDisabled]}
                onPress={() => connect()}
                disabled={syncStatus === "connecting"}
              >
                <Text style={styles.connectText}>{syncStatus === "connecting" ? "连接中" : "连接"}</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.statusRow}>
            {syncStatus === "connecting" && <ActivityIndicator size="small" color={theme.rabbitPink} />}
            <Text style={[styles.statusText, syncStatus === "error" && styles.statusError]}>
              {statusText[syncStatus]}
            </Text>
          </View>
        </View>

        {/* 本机提醒（仅提醒设备开启，三星手机保持关闭） */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>本机每日提醒</Text>
          <Text style={styles.hint}>
            这是「本机设置」，不会同步给另一半。请在你的 vivo 手机上打开；老公的三星手机保持关闭，就不会弹简报、待办总结与明日天气。
          </Text>
          <View style={styles.row}>
            <Text style={styles.rowText}>本机开启系统通知</Text>
            {busy ? (
              <ActivityIndicator size="small" color={theme.rabbitPink} />
            ) : (
              <Switch
                value={reminderDevice}
                onValueChange={toggleDevice}
                trackColor={{ false: theme.border, true: theme.mint }}
                thumbColor="#fff"
              />
            )}
          </View>
          {reminderDevice && (
            <>
              {TOGGLES.map((tg) => (
                <View key={tg.key} style={styles.row}>
                  <Text style={styles.rowText}>{tg.label}</Text>
                  <View style={styles.timeRow}>
                    <TextInput
                      style={styles.timeInput}
                      value={reminderTimes[tg.key]}
                      onChangeText={(v) => changeTime(tg.key, v)}
                      placeholder="HH:MM"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                    />
                    <Switch
                      value={reminders[tg.key]}
                      onValueChange={(v) => toggleReminder(tg.key, v)}
                      trackColor={{ false: theme.border, true: theme.mint }}
                      thumbColor="#fff"
                    />
                  </View>
                </View>
              ))}
              <View style={styles.row}>
                <Text style={styles.rowText}>天气城市</Text>
                <View style={styles.timeRow}>
                  <TextInput
                    style={styles.cityInput}
                    value={cityDraft}
                    onChangeText={setCityDraft}
                    onBlur={() => {
                      setCity(cityDraft);
                      setTimeout(() => reschedule({ city: cityDraft.trim() || "北京" }), 200);
                    }}
                    placeholder="如 上海"
                    placeholderTextColor={theme.textMuted}
                  />
                  <TouchableOpacity
                    onPress={() => {
                      setCity(cityDraft);
                      reschedule({ city: cityDraft.trim() || "北京" });
                    }}
                  >
                    <Text style={styles.linkText}>应用</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.smallBtn} onPress={testNotify}>
                  <Text style={styles.smallBtnText}>发一条测试通知</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.smallBtn} onPress={openExactAlarmSettings}>
                  <Text style={styles.smallBtnText}>精确闹钟权限</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={openNotificationSettings}>
                <Text style={styles.linkText}>打开系统通知设置（锁屏通知 / 后台白名单）</Text>
              </TouchableOpacity>
            </>
          )}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
          <View style={styles.row}>
            <Text style={styles.rowText}>每日一句 · 每天自动更新</Text>
            <Text style={styles.offText}>不提醒</Text>
          </View>
          <Text style={styles.hint}>
            通知为真实系统推送，内容取自实时新闻源、Open-Meteo 天气与两人共享账本；不与其他 App 互通数据。vivo 需将本 App 加入后台白名单以保证准时。
          </Text>
        </View>

        {/* 管理区 */}
        <View style={styles.manage}>
          <TouchableOpacity style={styles.manageRow} onPress={() => navigation?.navigate("DailyPush")}>
            <Text style={styles.manageText}>每日推送 · 实时简报与天气</Text>
            <Text style={styles.manageArrow}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.manageRow} onPress={() => setModal("categories")}>
            <Text style={styles.manageText}>分类管理</Text>
            <Text style={styles.manageArrow}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.manageRow} onPress={() => setModal("members")}>
            <Text style={styles.manageText}>成员管理</Text>
            <Text style={styles.manageArrow}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.manageRow} onPress={() => setModal("export")}>
            <Text style={styles.manageText}>数据导出</Text>
            <Text style={styles.manageArrow}>›</Text>
          </TouchableOpacity>
          <Pressable style={styles.manageRow} onPress={confirmClear}>
            <Text style={[styles.manageText, styles.manageDanger]}>清空账本数据</Text>
            <Text style={styles.manageArrow}>›</Text>
          </Pressable>
        </View>
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* 分类管理弹窗 */}
      <Modal transparent animationType="fade" visible={modal === "categories"} onRequestClose={() => setModal("none")}>
        <Pressable style={styles.mask} onPress={() => setModal("none")}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>全部分类</Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>
              {(["expense", "income"] as const).map((tp) => (
                <View key={tp} style={{ gap: 10, marginBottom: 16 }}>
                  <Text style={styles.sectionTitle}>{tp === "expense" ? "支出分类" : "收入分类"}</Text>
                  <View style={styles.catGrid}>
                    {CATEGORIES.filter((c) => c.type === tp).map((c) => (
                      <View key={c.key} style={styles.catItem}>
                        <CategoryIcon categoryKey={c.key} size={18} />
                        <Text style={styles.catLabel}>{c.label}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <Text style={styles.hint}>选择「其他」分类时，建议在备注里写明具体用途。</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModal("none")}>
              <Text style={styles.closeText}>关闭</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 成员管理弹窗 */}
      <Modal transparent animationType="fade" visible={modal === "members"} onRequestClose={() => setModal("none")}>
        <Pressable style={styles.mask} onPress={() => setModal("none")}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>成员管理</Text>
            {(["rabbit", "tiger", "shared"] as const).map((k) => (
              <View key={k} style={styles.memberRow}>
                {k !== "shared" ? <Mascot owner={k} size={30} /> : <Text style={styles.memberEmoji}>💞</Text>}
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{OWNER[k].name}</Text>
                  <Text style={styles.memberSub}>
                    {k === "rabbit" ? "小兔（属兔）" : k === "tiger" ? "小虎（属虎）" : "两人共同支出"}
                  </Text>
                </View>
              </View>
            ))}
            <Text style={styles.sectionTitle}>当前账本 ID</Text>
            <Text selectable style={styles.selectableId}>{ledgerId || "未连接"}</Text>
            <Text style={styles.hint}>
              {statusText[syncStatus]}。把同一个账本 ID 告诉对方，两台手机即可共享记账与待办。
            </Text>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModal("none")}>
              <Text style={styles.closeText}>关闭</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 数据导出弹窗 */}
      <Modal transparent animationType="fade" visible={modal === "export"} onRequestClose={() => setModal("none")}>
        <Pressable style={styles.mask} onPress={() => setModal("none")}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>数据导出（CSV）</Text>
            <Text style={styles.hint}>
              共 {transactions.length} 笔明细、{todos.length} 条待办。长按下方内容可全选复制，粘贴到表格或备忘录即可。
            </Text>
            <TextInput
              style={styles.csvBox}
              value={csv}
              editable={false}
              multiline
              selectTextOnFocus
              textAlignVertical="top"
            />
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModal("none")}>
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
  title: { fontSize: 20, fontWeight: "600", color: theme.textPrimary },
  couple: {
    borderRadius: theme.radiusCard,
    padding: 24,
    gap: 16,
    alignItems: "center",
    shadowColor: "#FF7E6B",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 6,
  },
  coupleTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  heart: { fontSize: 26 },
  days: { fontSize: 18, fontWeight: "600", color: "#fff", textAlign: "center" },
  account: { fontSize: 13, color: "#fff", opacity: 0.9, textAlign: "center" },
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
  cardTitle: { fontSize: 15, fontWeight: "600", color: theme.textPrimary },
  hint: { fontSize: 12.5, color: theme.textMuted, lineHeight: 18 },
  inputRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  input: {
    flex: 1,
    backgroundColor: theme.bgScreen,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: theme.textPrimary,
  },
  connectBtn: {
    backgroundColor: theme.rabbitPink,
    borderRadius: 12,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
  connectBtnDisabled: { opacity: 0.55 },
  connectText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  disconnectBtn: {
    backgroundColor: theme.bgScreen,
    borderRadius: 12,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: theme.border,
    justifyContent: "center",
  },
  disconnectText: { color: theme.textPrimary, fontSize: 14, fontWeight: "600" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  statusText: { fontSize: 12.5, color: theme.textMuted },
  statusError: { color: theme.tigerOrange },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowText: { fontSize: 14, color: theme.textPrimary },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  timeInput: {
    width: 68,
    backgroundColor: theme.bgScreen,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 8,
    paddingVertical: 6,
    textAlign: "center",
    fontSize: 13,
    color: theme.textPrimary,
  },
  cityInput: {
    width: 100,
    backgroundColor: theme.bgScreen,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    color: theme.textPrimary,
  },
  btnRow: { flexDirection: "row", gap: 10 },
  smallBtn: {
    flex: 1,
    backgroundColor: theme.rabbitPinkSoft,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  smallBtnText: { fontSize: 12.5, fontWeight: "600", color: theme.rabbitPink },
  linkText: { fontSize: 12.5, color: theme.rabbitPink, fontWeight: "600" },
  notice: { fontSize: 12, color: theme.mint, lineHeight: 18 },
  offText: { fontSize: 12, color: theme.textMuted },
  manage: {
    backgroundColor: theme.bgCard,
    borderRadius: theme.radiusCard,
    paddingVertical: 6,
    shadowColor: "#6B6B80",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    elevation: 2,
  },
  manageRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    height: 52,
    paddingHorizontal: 16,
  },
  manageText: { fontSize: 14, color: theme.textPrimary },
  manageDanger: { color: theme.tigerOrange },
  manageArrow: { fontSize: 16, color: theme.textMuted, fontWeight: "600" },
  mask: { flex: 1, backgroundColor: "rgba(40,30,45,0.42)", justifyContent: "center", alignItems: "center", padding: 20 },
  sheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: theme.bgCard,
    borderRadius: 22,
    padding: 18,
    gap: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: "600", color: theme.textPrimary },
  sectionTitle: { fontSize: 13, fontWeight: "600", color: theme.textSecondary },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: theme.bgScreen,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  catLabel: { fontSize: 12, color: theme.textPrimary },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.bgScreen, borderRadius: 14, padding: 10 },
  memberEmoji: { fontSize: 22 },
  memberName: { fontSize: 14, fontWeight: "600", color: theme.textPrimary },
  memberSub: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
  selectableId: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.rabbitPink,
    backgroundColor: theme.bgScreen,
    borderRadius: 10,
    padding: 10,
  },
  csvBox: {
    height: 220,
    backgroundColor: theme.bgScreen,
    borderRadius: 12,
    padding: 12,
    fontSize: 11,
    color: theme.textSecondary,
  },
  closeBtn: { alignItems: "center", paddingVertical: 10 },
  closeText: { fontSize: 14, color: theme.textSecondary },
});
