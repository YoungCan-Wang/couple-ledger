import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import { type Transaction, type Todo, type Reminders, todayISO, uid } from "./types";
import {
  anonymousSignIn,
  clearCloudBaseSession,
  createLedger,
  getLedger,
  isCloudBaseConfigured,
  updateLedger,
} from "./cloudbase";

export type SyncStatus = "local" | "connecting" | "synced" | "error";

interface State {
  transactions: Transaction[];
  todos: Todo[];
  reminders: Reminders;
  quote: string; // 旧版常驻金句（已由 src/quotes.ts 按日期动态轮换替代）
  ledgerId: string; // 共享账本 ID（双人配对用）
  /** 以下三项仅保存在本机，不同步给另一半：只让 vivo 手机弹通知 */
  reminderDevice: boolean;
  reminderTimes: { morning: string; evening: string; weather: string };
  city: string;
  syncStatus: SyncStatus;
  syncError: string;
  // 操作
  setLedgerId: (id: string) => void;
  connect: () => Promise<void>;
  disconnect: () => void;
  addTransaction: (t: Omit<Transaction, "id" | "createdAt">) => void;
  deleteTransaction: (id: string) => void;
  addTodo: (text: string, dueDate?: string) => void;
  toggleTodo: (id: string) => void;
  deleteTodo: (id: string) => void;
  carryOverTodos: () => void;
  setReminder: (key: keyof Reminders, value: boolean) => void;
  setReminderDevice: (value: boolean) => void;
  setReminderTime: (key: keyof State["reminderTimes"], value: string) => void;
  setCity: (city: string) => void;
  clearAllData: () => void;
}

// 模块级：当前云端账本与轮询（不进 store，避免重复渲染）
// HTTP API 无 .watch()，用短间隔 GET 近似实时
const POLL_MS = 2500;
let activeLedgerId: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastAppliedAt = 0;
let lastPushedAt = 0;
let pollFails = 0;

/** 全新安装从空账本开始，不预置任何示例流水或待办 */
const initialData = () => ({
  transactions: [] as Transaction[],
  todos: [] as Todo[],
  reminders: { morning: true, evening: true, weather: true, quote: false } as Reminders,
  quote: "从前的日色变得慢，车，马，邮件都慢，一生只够爱一个人。",
});

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const stopWatch = () => {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        activeLedgerId = null;
        lastAppliedAt = 0;
        lastPushedAt = 0;
        pollFails = 0;
      };

      // 已同步时把最新数组写回云端（PATCH 只更新对应字段）
      const pushLedger = (partial: { transactions?: Transaction[]; todos?: Todo[] }) => {
        const id = activeLedgerId;
        if (id && get().syncStatus === "synced") {
          const updatedAt = Date.now();
          lastPushedAt = updatedAt;
          updateLedger(id, { ...partial, updatedAt }).catch(() => {
            set({ syncStatus: "error", syncError: "同步写入失败，请检查网络" });
          });
        }
      };

      const applyRemote = async (id: string, isFirst: boolean) => {
        const doc = await getLedger(id);
        if (!doc) {
          if (isFirst) {
            const s = get();
            const updatedAt = Date.now();
            lastPushedAt = updatedAt;
            await createLedger(id, {
              transactions: s.transactions,
              todos: s.todos,
              updatedAt,
            });
            const again = await getLedger(id);
            if (again) {
              lastAppliedAt = again.updatedAt || updatedAt;
              set({
                transactions: again.transactions,
                todos: again.todos,
                syncStatus: "synced",
                syncError: "",
              });
            } else {
              lastAppliedAt = updatedAt;
              set({ syncStatus: "synced", syncError: "" });
            }
          }
          return;
        }
        if (doc.updatedAt && doc.updatedAt < lastPushedAt) return;
        if (doc.updatedAt && doc.updatedAt === lastAppliedAt) return;
        lastAppliedAt = doc.updatedAt || lastAppliedAt;
        set({
          transactions: doc.transactions,
          todos: doc.todos,
          syncStatus: "synced",
          syncError: "",
        });
      };

      return {
        ...initialData(),
        ledgerId: "",
        reminderDevice: false,
        reminderTimes: { morning: "08:00", evening: "17:40", weather: "22:00" },
        city: "北京",
        syncStatus: "local",
        syncError: "",

        setLedgerId: (id) => set({ ledgerId: id.trim() }),

        connect: async () => {
          const id = get().ledgerId.trim();
          if (!id) {
            set({ syncStatus: "error", syncError: "请先填写共享账本 ID" });
            return;
          }
          if (!isCloudBaseConfigured) {
            set({ syncStatus: "error", syncError: "CloudBase 未配置（见 src/cloudbase.ts）" });
            return;
          }
          stopWatch();
          set({ syncStatus: "connecting", syncError: "" });
          try {
            await anonymousSignIn();
            activeLedgerId = id;
            await applyRemote(id, true);
            if (get().syncStatus === "error") return;
            pollTimer = setInterval(() => {
              applyRemote(id, false)
                .then(() => {
                  pollFails = 0;
                })
                .catch((err: { message?: string }) => {
                  pollFails += 1;
                  if (pollFails >= 3) {
                    set({
                      syncStatus: "error",
                      syncError: err?.message || "云端同步失败",
                    });
                  }
                });
            }, POLL_MS);
            if (get().syncStatus === "connecting") {
              set({ syncStatus: "synced", syncError: "" });
            }
          } catch (e: any) {
            stopWatch();
            set({ syncStatus: "error", syncError: e?.message || "连接失败" });
          }
        },

        disconnect: () => {
          stopWatch();
          clearCloudBaseSession();
          set({ syncStatus: "local", syncError: "" });
        },

        addTransaction: (t) => {
          const transactions = [{ ...t, id: uid(), createdAt: Date.now() }, ...get().transactions];
          set({ transactions });
          pushLedger({ transactions });
        },

        deleteTransaction: (id) => {
          const transactions = get().transactions.filter((x) => x.id !== id);
          set({ transactions });
          pushLedger({ transactions });
        },

        addTodo: (text, dueDate) => {
          const todos = [
            ...get().todos,
            { id: uid(), text, done: false, dueDate: dueDate || todayISO(), createdAt: Date.now() },
          ];
          set({ todos });
          pushLedger({ todos });
        },

        toggleTodo: (id) => {
          const todos = get().todos.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
          set({ todos });
          pushLedger({ todos });
        },

        deleteTodo: (id) => {
          const todos = get().todos.filter((x) => x.id !== id);
          set({ todos });
          pushLedger({ todos });
        },

        // 把"昨天没完成"的待办顺延到今天
        carryOverTodos: () => {
          const t = todayISO();
          let changed = false;
          const todos = get().todos.map((x) => {
            if (!x.done && x.dueDate < t) {
              changed = true;
              return { ...x, dueDate: t, carriedOver: true };
            }
            return x;
          });
          if (changed) {
            set({ todos });
            pushLedger({ todos });
          }
        },

        setReminder: (key, value) =>
          set((s) => ({ reminders: { ...s.reminders, [key]: value } })),

        setReminderDevice: (value) => set({ reminderDevice: value }),
        setReminderTime: (key, value) =>
          set((s) => ({ reminderTimes: { ...s.reminderTimes, [key]: value } })),
        setCity: (city) => set({ city: city.trim() || "北京" }),

        // 一键清空账本（本地 + 云端已同步的账本）
        clearAllData: () => {
          set({ transactions: [], todos: [] });
          pushLedger({ transactions: [], todos: [] });
        },
      };
    },
    {
      name: "couple-ledger-store",
      storage: createJSONStorage(() => AsyncStorage),
      // v2：清除旧版示例流水与待办；v3：新增本机提醒设置（默认不提醒，由 vivo 手机手动开启）
      version: 3,
      migrate: (persisted: unknown, version: number): State => {
        const old = (persisted || {}) as Partial<State>;
        const base = version < 2 ? { ...old, transactions: [], todos: [] } : old;
        return {
          ...base,
          reminderDevice: false,
          reminderTimes: { morning: "08:00", evening: "17:40", weather: "22:00" },
          city: "北京",
        } as unknown as State;
      },
      // syncStatus 不落盘；reminderDevice/reminderTimes/city 只存本机，不写入云端账本
      partialize: (s) => ({
        transactions: s.transactions,
        todos: s.todos,
        reminders: s.reminders,
        ledgerId: s.ledgerId,
        reminderDevice: s.reminderDevice,
        reminderTimes: s.reminderTimes,
        city: s.city,
      }),
    }
  )
);
