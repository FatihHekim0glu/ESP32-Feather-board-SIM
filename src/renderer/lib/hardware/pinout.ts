// ── ESP32 HUZZAH32 Feather Pinout ───────────────────────────────────────
// Spec Section 4.4 - Exact pin mapping for the Adafruit HUZZAH32 Feather.
//
// Left header:  16 pins (top to bottom, 0-indexed)
// Right header: 12 pins (top to bottom, 0-indexed)

import type { Esp32PinDef } from "../../types/shared";

// ── Helper to build pin definitions with sensible defaults ──────────────

function pin(
  overrides: Partial<Esp32PinDef> & { label: string }
): Esp32PinDef {
  return {
    gpio: null,
    inputOnly: false,
    adcUnit: null,
    dacChannel: null,
    bootCaveat: false,
    i2cRole: null,
    spiRole: null,
    uartRole: null,
    aliases: [],
    ...overrides,
  };
}

// ── Left Header (16 pins, top to bottom) ────────────────────────────────

export const LEFT_HEADER: Esp32PinDef[] = [
  /* 0  */ pin({ label: "~RST", gpio: null, aliases: ["RST", "RESET"] }),
  /* 1  */ pin({ label: "3V", gpio: null, aliases: ["3V3", "3.3V"] }),
  /* 2  */ pin({ label: "NC", gpio: null, aliases: [] }),
  /* 3  */ pin({ label: "GND", gpio: null, aliases: ["GROUND"] }),
  /* 4  */ pin({
    label: "A0/GPIO26/DAC2",
    gpio: 26,
    dacChannel: 2,
    adcUnit: 2,
    aliases: ["A0", "GPIO26", "DAC2"],
  }),
  /* 5  */ pin({
    label: "A1/GPIO25/DAC1",
    gpio: 25,
    dacChannel: 1,
    adcUnit: 2,
    aliases: ["A1", "GPIO25", "DAC1"],
  }),
  /* 6  */ pin({
    label: "A2/GPIO34",
    gpio: 34,
    inputOnly: true,
    adcUnit: 1,
    aliases: ["A2", "GPIO34"],
  }),
  /* 7  */ pin({
    label: "A3/GPIO39",
    gpio: 39,
    inputOnly: true,
    adcUnit: 1,
    aliases: ["A3", "GPIO39", "VN"],
  }),
  /* 8  */ pin({
    label: "A4/GPIO36",
    gpio: 36,
    inputOnly: true,
    adcUnit: 1,
    aliases: ["A4", "GPIO36", "VP"],
  }),
  /* 9  */ pin({
    label: "A5/GPIO4",
    gpio: 4,
    adcUnit: 2,
    aliases: ["A5", "GPIO4"],
  }),
  /* 10 */ pin({
    label: "SCK/GPIO5",
    gpio: 5,
    spiRole: "SCK",
    aliases: ["SCK", "GPIO5"],
  }),
  /* 11 */ pin({
    label: "MOSI/GPIO18",
    gpio: 18,
    spiRole: "MOSI",
    aliases: ["MOSI", "GPIO18"],
  }),
  /* 12 */ pin({
    label: "MISO/GPIO19",
    gpio: 19,
    spiRole: "MISO",
    aliases: ["MISO", "GPIO19"],
  }),
  /* 13 */ pin({
    label: "RX/GPIO16",
    gpio: 16,
    uartRole: "RX",
    aliases: ["RX", "GPIO16", "RX2"],
  }),
  /* 14 */ pin({
    label: "TX/GPIO17",
    gpio: 17,
    uartRole: "TX",
    aliases: ["TX", "GPIO17", "TX2"],
  }),
  /* 15 */ pin({
    label: "GPIO21",
    gpio: 21,
    aliases: ["GPIO21"],
  }),
];

// ── Right Header (12 pins, top to bottom) ───────────────────────────────

export const RIGHT_HEADER: Esp32PinDef[] = [
  /* 0  */ pin({
    label: "VBAT/A13/GPIO35",
    gpio: 35,
    inputOnly: true,
    aliases: ["VBAT", "A13", "GPIO35"],
  }),
  /* 1  */ pin({ label: "EN", gpio: null, aliases: ["ENABLE"] }),
  /* 2  */ pin({ label: "VUSB", gpio: null, aliases: ["USB", "5V"] }),
  /* 3  */ pin({
    label: "GPIO13/A12",
    gpio: 13,
    adcUnit: 2,
    aliases: ["A12", "GPIO13", "BUILTIN_LED"],
  }),
  /* 4  */ pin({
    label: "GPIO12/A11",
    gpio: 12,
    adcUnit: 2,
    bootCaveat: true,
    aliases: ["A11", "GPIO12"],
  }),
  /* 5  */ pin({
    label: "GPIO27/A10",
    gpio: 27,
    adcUnit: 2,
    aliases: ["A10", "GPIO27"],
  }),
  /* 6  */ pin({
    label: "GPIO33/A9",
    gpio: 33,
    adcUnit: 1,
    aliases: ["A9", "GPIO33"],
  }),
  /* 7  */ pin({
    label: "GPIO15/A8",
    gpio: 15,
    adcUnit: 2,
    bootCaveat: true,
    aliases: ["A8", "GPIO15"],
  }),
  /* 8  */ pin({
    label: "GPIO32/A7",
    gpio: 32,
    adcUnit: 1,
    aliases: ["A7", "GPIO32"],
  }),
  /* 9  */ pin({
    label: "GPIO14/A6",
    gpio: 14,
    adcUnit: 2,
    aliases: ["A6", "GPIO14"],
  }),
  /* 10 */ pin({
    label: "GPIO22/SCL",
    gpio: 22,
    i2cRole: "SCL",
    aliases: ["SCL", "GPIO22"],
  }),
  /* 11 */ pin({
    label: "GPIO23/SDA",
    gpio: 23,
    i2cRole: "SDA",
    aliases: ["SDA", "GPIO23"],
  }),
];

// ── Combined pin list ───────────────────────────────────────────────────

export const ALL_PINS: Esp32PinDef[] = [...LEFT_HEADER, ...RIGHT_HEADER];

// ── GPIO whitelists ─────────────────────────────────────────────────────

/** All GPIO numbers available for general use on the HUZZAH32. */
export const GPIO_WHITELIST: number[] = [
  4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34,
  35, 36, 39,
];

/** GPIO pins that can only be used as inputs (no output driver). */
export const INPUT_ONLY_PINS: number[] = [34, 35, 36, 39];

/**
 * ADC2 pins - cannot use analogRead() when WiFi is active because
 * the WiFi driver uses ADC2 internally.
 */
export const ADC2_PINS: number[] = [4, 12, 13, 14, 15, 25, 26, 27];

// ── Lookup functions ────────────────────────────────────────────────────

/**
 * Returns true if the given GPIO number is in the whitelist
 * (i.e., available for general use on the HUZZAH32).
 */
export function isValidGpio(gpio: number): boolean {
  return GPIO_WHITELIST.includes(gpio);
}

/**
 * Returns true if the given GPIO number is input-only
 * (cannot drive output).
 */
export function isInputOnly(gpio: number): boolean {
  return INPUT_ONLY_PINS.includes(gpio);
}

/**
 * Returns the pin definition for a given GPIO number,
 * or undefined if no pin with that GPIO exists.
 */
export function getPinByGpio(gpio: number): Esp32PinDef | undefined {
  return ALL_PINS.find((p) => p.gpio === gpio);
}
