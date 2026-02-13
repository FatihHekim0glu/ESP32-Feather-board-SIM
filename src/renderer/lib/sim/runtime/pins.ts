// ── GPIO Pin State Manager for ESP32 ──────────────────────────────────────
// Manages the state of all GPIO pins during simulation, including:
//   - Pin modes (INPUT, OUTPUT, INPUT_PULLUP)
//   - Digital values (HIGH/LOW)
//   - Analog values (0-4095 for ADC)
//   - PWM channels (LEDC for ESP32)
//
// Provides change notification callbacks for the UI layer.

// ── Types ─────────────────────────────────────────────────────────────────

/** Pin mode: 0 = INPUT, 1 = OUTPUT, 2 = INPUT_PULLUP */
export type PinMode = 0 | 1 | 2;

/** Complete state of a single GPIO pin */
export interface PinInfo {
  /** Pin mode: INPUT(0), OUTPUT(1), INPUT_PULLUP(2) */
  mode: PinMode;
  /** Digital value: 0 (LOW) or 1 (HIGH) */
  digitalValue: number;
  /** Analog value: 0-4095 (12-bit ADC resolution for ESP32) */
  analogValue: number;
  /** PWM channel this pin is attached to (null if not attached) */
  pwmChannel: number | null;
}

/** PWM channel configuration */
export interface PwmChannelConfig {
  /** PWM frequency in Hz */
  freq: number;
  /** PWM resolution in bits (e.g., 8 = 0-255, 10 = 0-1023) */
  resolution: number;
  /** Current duty cycle value (0 to 2^resolution - 1) */
  duty: number;
}

// ── Constants ─────────────────────────────────────────────────────────────

/** ESP32 GPIO pins that support ADC input */
const ADC_PINS = new Set([
  32, 33, 34, 35, 36, 39, // ADC1
  0, 2, 4, 12, 13, 14, 15, 25, 26, 27, // ADC2
]);

/** ESP32 GPIO pins that are input-only (no output capability) */
const INPUT_ONLY_PINS = new Set([34, 35, 36, 39]);

/** Maximum number of LEDC channels on ESP32 */
const MAX_LEDC_CHANNELS = 16;

/** Maximum 12-bit ADC value */
const MAX_ADC_VALUE = 4095;

// ── PinManager Class ──────────────────────────────────────────────────────

export class PinManager {
  /** Map of GPIO pin numbers to their state */
  private pins: Map<number, PinInfo> = new Map();

  /** Map of LEDC channel numbers to their configuration */
  private pwmChannels: Map<number, PwmChannelConfig> = new Map();

  /** Optional callback invoked on any pin state change */
  private onChange: (() => void) | null = null;

  /**
   * Registers a callback that fires whenever any pin state changes.
   * Used by the UI to trigger re-renders.
   *
   * @param cb - Callback function
   */
  setOnChange(cb: () => void): void {
    this.onChange = cb;
  }

  /**
   * Sets the mode of a GPIO pin.
   * Equivalent to Arduino's pinMode(pin, mode).
   *
   * @param pin - GPIO pin number
   * @param mode - Pin mode: 0 (INPUT), 1 (OUTPUT), 2 (INPUT_PULLUP)
   */
  setMode(pin: number, mode: PinMode): void {
    // Validate output mode for input-only pins
    if (mode === 1 && INPUT_ONLY_PINS.has(pin)) {
      // Silently ignore - mimics ESP32 behavior
      return;
    }

    const info = this.ensurePin(pin);
    info.mode = mode;

    // Set initial values based on mode
    if (mode === 2) {
      // INPUT_PULLUP: pin reads HIGH when not externally driven
      info.digitalValue = 1;
    } else if (mode === 0) {
      // INPUT: pin is floating (default LOW)
      info.digitalValue = 0;
    }
    // OUTPUT: keep whatever value was set

    this.notifyChange();
  }

  /**
   * Writes a digital value to an output pin.
   * Equivalent to Arduino's digitalWrite(pin, value).
   *
   * @param pin - GPIO pin number
   * @param value - 0 (LOW) or 1 (HIGH)
   */
  write(pin: number, value: number): void {
    const info = this.ensurePin(pin);
    info.digitalValue = value ? 1 : 0;

    // If the pin is attached to a PWM channel, update the duty cycle accordingly
    if (info.pwmChannel !== null) {
      const channel = this.pwmChannels.get(info.pwmChannel);
      if (channel) {
        const maxDuty = (1 << channel.resolution) - 1;
        channel.duty = value ? maxDuty : 0;
      }
    }

    this.notifyChange();
  }

  /**
   * Reads the digital value of a pin.
   * Equivalent to Arduino's digitalRead(pin).
   *
   * @param pin - GPIO pin number
   * @returns 0 (LOW) or 1 (HIGH)
   */
  read(pin: number): number {
    const info = this.ensurePin(pin);
    return info.digitalValue;
  }

  /**
   * Reads the analog value of an ADC-capable pin.
   * Equivalent to Arduino's analogRead(pin).
   *
   * @param pin - GPIO pin number (must be ADC-capable)
   * @returns Analog value 0-4095 (12-bit resolution)
   */
  analogRead(pin: number): number {
    const info = this.ensurePin(pin);

    if (!ADC_PINS.has(pin)) {
      // Non-ADC pin: return digital value scaled to ADC range
      return info.digitalValue ? MAX_ADC_VALUE : 0;
    }

    return info.analogValue;
  }

  /**
   * Writes an analog (PWM) value to a pin.
   * Equivalent to Arduino's analogWrite(pin, value).
   * This is a simplified PWM that maps 0-255 to duty cycle.
   *
   * @param pin - GPIO pin number
   * @param value - PWM duty value 0-255
   */
  analogWrite(pin: number, value: number): void {
    const info = this.ensurePin(pin);
    const clamped = Math.max(0, Math.min(255, Math.round(value)));

    // Set digital value based on duty cycle
    info.digitalValue = clamped > 0 ? 1 : 0;

    // If a PWM channel is attached, use it
    if (info.pwmChannel !== null) {
      const channel = this.pwmChannels.get(info.pwmChannel);
      if (channel) {
        // Scale 0-255 to channel resolution
        const maxDuty = (1 << channel.resolution) - 1;
        channel.duty = Math.round((clamped / 255) * maxDuty);
      }
    }

    this.notifyChange();
  }

  /**
   * Sets the external analog value for an ADC pin.
   * Used by the circuit model to feed voltage divider results.
   *
   * @param pin - GPIO pin number
   * @param value - Analog value 0-4095
   */
  setAnalogValue(pin: number, value: number): void {
    const info = this.ensurePin(pin);
    info.analogValue = Math.max(0, Math.min(MAX_ADC_VALUE, Math.round(value)));
    this.notifyChange();
  }

  /**
   * Configures a LEDC PWM channel.
   * Equivalent to ESP32's ledcSetup(channel, freq, resolution).
   *
   * @param channel - LEDC channel number (0-15)
   * @param freq - PWM frequency in Hz
   * @param resolution - Resolution in bits (1-16)
   */
  ledcSetup(channel: number, freq: number, resolution: number): void {
    if (channel < 0 || channel >= MAX_LEDC_CHANNELS) {
      return; // Silently ignore invalid channels
    }
    this.pwmChannels.set(channel, {
      freq: Math.max(1, freq),
      resolution: Math.max(1, Math.min(16, resolution)),
      duty: 0,
    });
    this.notifyChange();
  }

  /**
   * Attaches a GPIO pin to a LEDC PWM channel.
   * Equivalent to ESP32's ledcAttachPin(pin, channel).
   *
   * @param pin - GPIO pin number
   * @param channel - LEDC channel number (0-15)
   */
  ledcAttachPin(pin: number, channel: number): void {
    if (channel < 0 || channel >= MAX_LEDC_CHANNELS) return;
    if (INPUT_ONLY_PINS.has(pin)) return;

    const info = this.ensurePin(pin);

    // Detach from previous channel if attached
    if (info.pwmChannel !== null && info.pwmChannel !== channel) {
      info.pwmChannel = null;
    }

    info.pwmChannel = channel;

    // Ensure the channel exists
    if (!this.pwmChannels.has(channel)) {
      this.pwmChannels.set(channel, { freq: 5000, resolution: 8, duty: 0 });
    }

    this.notifyChange();
  }

  /**
   * Writes a duty cycle value to a LEDC PWM channel.
   * Equivalent to ESP32's ledcWrite(channel, duty).
   *
   * @param channel - LEDC channel number
   * @param duty - Duty cycle value (0 to 2^resolution - 1)
   */
  ledcWrite(channel: number, duty: number): void {
    const config = this.pwmChannels.get(channel);
    if (!config) return;

    const maxDuty = (1 << config.resolution) - 1;
    config.duty = Math.max(0, Math.min(maxDuty, Math.round(duty)));

    // Update digital value of all pins attached to this channel
    for (const [, info] of this.pins) {
      if (info.pwmChannel === channel) {
        info.digitalValue = config.duty > 0 ? 1 : 0;
      }
    }

    this.notifyChange();
  }

  /**
   * Returns the state of a specific pin.
   * Creates a default pin state if the pin hasn't been accessed yet.
   *
   * @param pin - GPIO pin number
   * @returns Pin state information
   */
  getPin(pin: number): PinInfo {
    return this.ensurePin(pin);
  }

  /**
   * Returns a read-only copy of all pin states.
   */
  getAllPins(): Map<number, PinInfo> {
    return new Map(this.pins);
  }

  /**
   * Returns the configuration of a specific PWM channel.
   *
   * @param channel - LEDC channel number
   * @returns Channel configuration or null if not configured
   */
  getPwmChannel(channel: number): PwmChannelConfig | null {
    return this.pwmChannels.get(channel) ?? null;
  }

  /**
   * Returns the PWM duty cycle for a pin as a fraction (0.0 to 1.0).
   * Returns 0 if the pin is not attached to any PWM channel.
   *
   * @param pin - GPIO pin number
   * @returns Duty cycle fraction
   */
  getPwmDutyFraction(pin: number): number {
    const info = this.pins.get(pin);
    if (!info || info.pwmChannel === null) return 0;

    const config = this.pwmChannels.get(info.pwmChannel);
    if (!config) return 0;

    const maxDuty = (1 << config.resolution) - 1;
    if (maxDuty === 0) return 0;

    return config.duty / maxDuty;
  }

  /**
   * Resets all pin states and PWM channels to defaults.
   */
  reset(): void {
    this.pins.clear();
    this.pwmChannels.clear();
    this.notifyChange();
  }

  // ── Private helpers ───────────────────────────────────────────────────

  /**
   * Ensures a PinInfo entry exists for the given pin number.
   * Creates a default (INPUT, LOW, 0 analog) entry if missing.
   */
  private ensurePin(pin: number): PinInfo {
    let info = this.pins.get(pin);
    if (!info) {
      info = {
        mode: 0, // INPUT
        digitalValue: 0, // LOW
        analogValue: 0,
        pwmChannel: null,
      };
      this.pins.set(pin, info);
    }
    return info;
  }

  /** Notifies the onChange listener if one is registered */
  private notifyChange(): void {
    if (this.onChange) {
      try {
        this.onChange();
      } catch {
        // Ignore callback errors
      }
    }
  }
}
