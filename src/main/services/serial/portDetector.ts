import { SerialPort } from "serialport";

export interface PortInfo {
  path: string;
  manufacturer?: string;
  vendorId?: string;
  productId?: string;
  friendlyName?: string;
  isEsp32Likely: boolean;
}

// Known ESP32 USB-UART bridge identifiers
const ESP32_VENDOR_IDS = ["10c4", "1a86", "0403"]; // CP210x, CH340, FTDI
const ESP32_PRODUCT_IDS = ["ea60", "7523", "6001"];

export async function listPorts(): Promise<PortInfo[]> {
  const ports = await SerialPort.list();
  return ports
    .filter(p => {
      // On macOS, filter to /dev/cu.* ports
      if (process.platform === "darwin") return p.path.startsWith("/dev/cu.");
      // On Windows, filter to COM*
      if (process.platform === "win32") return /^COM\d+$/i.test(p.path);
      // On Linux, include ttyUSB* and ttyACM*
      return /tty(USB|ACM)\d+/.test(p.path);
    })
    .map(p => ({
      path: p.path,
      manufacturer: p.manufacturer,
      vendorId: p.vendorId,
      productId: p.productId,
      friendlyName: p.friendlyName ?? p.path,
      isEsp32Likely: !!(
        (p.vendorId && ESP32_VENDOR_IDS.includes(p.vendorId.toLowerCase())) ||
        (p.productId && ESP32_PRODUCT_IDS.includes(p.productId.toLowerCase())) ||
        (p.manufacturer && /silicon.lab|cp210|ch340|ftdi|espressif/i.test(p.manufacturer))
      ),
    }));
}
