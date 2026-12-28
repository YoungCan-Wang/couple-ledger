import { useEffect, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

import Home from "./src/screens/Home";
import Ledger from "./src/screens/Ledger";
import AddEntry from "./src/screens/AddEntry";
import Todos from "./src/screens/Todos";
import Us from "./src/screens/Us";
import DailyPush from "./src/screens/DailyPush";
import BottomNav from "./src/components/BottomNav";
import { useStore } from "./src/store";
import { isCloudBaseConfigured } from "./src/cloudbase";
import { configureNotifications, refreshDailyReminders } from "./src/notifications";

const Tab = createBottomTabNavigator();

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export default function App() {
  const navRef = useRef<any>(null);

  useEffect(() => {
    configureNotifications();

    const reschedule = (debounce = 0) => {
      if (refreshTimer) clearTimeout(refreshTimer);
      const run = () => {
        const s = useStore.getState();
        refreshDailyReminders({
          enabled: s.reminderDevice,
          reminders: s.reminders,
          times: s.reminderTimes,
          city: s.city,
          todos: s.todos,
          transactions: s.transactions,
        }).catch(() => {});
      };
      if (debounce > 0) refreshTimer = setTimeout(run, debounce);
      else run();
    };

    const afterHydrate = () => {
      const st = useStore.getState();
      st.carryOverTodos();
      if (isCloudBaseConfigured && st.ledgerId.trim()) {
        st.connect();
      }
      reschedule(800);
    };
    if (useStore.persist.hasHydrated()) {
      afterHydrate();
    } else {
      return useStore.persist.onFinishHydration(afterHydrate);
    }
  }, []);

  // 回到前台或账本数据变动时，用最新真实内容重排每日定时通知
  useEffect(() => {
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        const s = useStore.getState();
        refreshDailyReminders({
          enabled: s.reminderDevice,
          reminders: s.reminders,
          times: s.reminderTimes,
          city: s.city,
          todos: s.todos,
          transactions: s.transactions,
        }).catch(() => {});
      }
    });
    const storeSub = useStore.subscribe((s, prev) => {
      if (
        s.todos !== prev.todos ||
        s.transactions !== prev.transactions ||
        s.reminderDevice !== prev.reminderDevice ||
        s.reminderTimes !== prev.reminderTimes ||
        s.reminders !== prev.reminders ||
        s.city !== prev.city
      ) {
        refreshDailyReminders({
          enabled: s.reminderDevice,
          reminders: s.reminders,
          times: s.reminderTimes,
          city: s.city,
          todos: s.todos,
          transactions: s.transactions,
        }).catch(() => {});
      }
    });
    const notifSub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const screen = resp.notification.request.content.data?.screen;
      if (screen === "Todos") navRef.current?.navigate("Todos");
      else if (screen === "DailyPush" || screen === "morning" || screen === "weather") {
        navRef.current?.navigate("DailyPush");
      }
    });
    return () => {
      appSub.remove();
      storeSub();
      notifSub.remove();
    };
  }, []);

  return (
    <NavigationContainer ref={navRef}>
      <Tab.Navigator
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <BottomNav {...props} />}
      >
        <Tab.Screen name="Home" component={Home} />
        <Tab.Screen name="Ledger" component={Ledger} />
        <Tab.Screen name="Add" component={AddEntry} />
        <Tab.Screen name="Todos" component={Todos} />
        <Tab.Screen name="Us" component={Us} />
        <Tab.Screen name="DailyPush" component={DailyPush} options={{ tabBarStyle: { display: "none" } }} />
      </Tab.Navigator>
      {/* 全屏沉浸：隐藏系统状态栏 */}
      <StatusBar hidden style="dark" />
    </NavigationContainer>
  );
}
