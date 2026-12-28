import * as Device from "expo-device";
import type { OwnerKey } from "./theme";

/** 按手机厂商识别本机默认身份：三星 = 小虎，vivo = 小兔 */
export const detectDeviceOwner = (): OwnerKey => {
  const maker = String(Device.manufacturer || "").toLowerCase();
  const model = String(Device.modelName || "").toLowerCase();
  const text = `${maker} ${model}`;
  if (text.includes("samsung") || text.includes("三星")) return "tiger";
  return "rabbit";
};

export const deviceLabel = (): string => {
  const maker = Device.manufacturer || "";
  const model = Device.modelName || "";
  return [maker, model].filter(Boolean).join(" ") || "本机";
};
