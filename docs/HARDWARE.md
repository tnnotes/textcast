# Hardware

TextCast works with LoRa radios that can send and receive **raw LoRa packets**
and that a computer or phone controls over a **USB serial port**. Everything
above the radio (protocol, encryption, identities, apps) is the same for all
of them.

- [Which hardware works, by category](#which-hardware-works-by-category)
- [Supported modules and profiles](#supported-modules-and-profiles)
- [Build your own TextCast radio (for developers)](#build-your-own-textcast-radio-for-developers)
- [Dragino LA66: the tested setup](#dragino-la66-the-tested-setup)

## Which hardware works, by category

LoRa hardware sold in Vietnam and online falls into four groups. Buy for the
**920–923 MHz band** (sold as "915 MHz", "923 MHz" or "AS923"), not 433 or
868 MHz.

| Category | Examples | Works with TextCast? | What you do |
|---|---|---|---|
| **A. USB LoRa sticks with P2P AT firmware** | Dragino **LA66 USB** (tested) | ✅ out of the box | Flash the P2P firmware once (LA66), plug in, use any app |
| **B. LoRa modules with vendor AT firmware** | RAK3172 / RAK3272 / RAK3372 (RUI3), Seeed Wio-E5 / LoRa-E5; RAK WisBlock **RAK4631** with RAK's **RUI3** firmware | 🟡 built-in profile, untested | Connect through USB (dev board or USB-serial adapter), choose the profile in Settings → Module. Flash RUI3 on a RAK4631 first |
| **C. Microcontroller + LoRa chip boards** | **Heltec WiFi LoRa 32 V3 / V4** (ESP32-S3 + SX1262); **MKE S3 + Ra-01SH** (SX1262); **Seeed XIAO** ESP32-S3 / ESP32-C3 / nRF52840 + **Wio-SX1262**; RAK4631 with Arduino; LilyGO boards | 🛠 with a small firmware you write (or someone shares) | See [Build your own TextCast radio](#build-your-own-textcast-radio-for-developers): about 200 lines of Arduino code |
| **D. Transparent-UART modules** | Ebyte E22 / E32, Reyax RYLR896 / RYLR998 | ❌ | They add their own packet format, so they can't exchange raw LoRa packets |

The category C boards are the ones the MeshCore and Meshtastic communities use.
They run one firmware at a time: flashing TextCast firmware replaces MeshCore
(you can flash MeshCore back at any time). A TextCast board doesn't join a
MeshCore network, and the two networks should use **different frequencies**
so they don't collide (TextCast's default is 920.8 MHz).

**Power:** most of these boards can transmit at 22 dBm. Vietnam allows 25 mW
ERP in 920–923 MHz, about **14 dBm** into a typical 1–2 dBi antenna, which is
TextCast's default. Keep it there (this is not legal advice; check your local
rules).

## Supported modules and profiles

Modules differ in their AT commands, so each kind is described by a **hardware
profile**. Modules running different profiles can talk to each other as long
as the radio settings and the on-air format match (see
[Mixing different radios](#mixing-different-radios)).

| Profile | Module | Status |
|---|---|---|
| `dragino-la66-p2p` | Dragino LA66 / LA66 USB, P2P firmware v1.2.4 | tested (default) |
| `rak3172-rui3` | RAKwireless RAK3172 / RAK3272 / RAK3372 (and RAK4631) with RUI3 firmware (115200 baud) | from vendor docs, untested |
| `seeed-wio-e5` | Seeed Wio-E5 / LoRa-E5, factory AT firmware, TEST mode | from vendor docs, untested |
| *custom* | any radio with raw LoRa P2P over AT commands | your JSON file |

Choose the module in **Settings** (terminal app: login panel → Settings → Module;
Android: Settings → Module), or on the command line:
```bash
python3 settings.py hardware list                 # profiles, incl. custom ones
python3 settings.py set hardware rak3172-rui3     # saved in config.json
python3 chat.py --hardware seeed-wio-e5           # one session only
```
The web app has the built-in profiles; a custom profile needs the terminal or
Android app (or a pull request that adds it to the web app's built-in list).

### A custom profile (JSON)

```bash
python3 settings.py hardware new hardware/my-module.json   # starts from the RAK profile
# edit the file, then:
python3 settings.py set hardware hardware/my-module.json
```
Profiles in the `hardware/` folder also appear in the Module list. On Android,
use Settings → *Import a module profile (.json)*.

| Key | Meaning |
|---|---|
| `baud`, `line_ending`, `cmd_delay` | serial speed, `"\r\n"`, pause after each setup command (s) |
| `init` | commands that set mode, frequency, SF, bandwidth, CR, power, sync word |
| `rx_start` | commands that enter continuous receive |
| `pre_send` / `send` / `post_send` | sequence for one transmission; `send` must contain `{hex}` |
| `tx_done` / `tx_error` | regex for "transmission finished" / "failed" |
| `rx` | regexes for received packets: named groups `payload` (hex), `rssi`, `snr`. A regex with only rssi/snr is a line that comes before the payload line |
| `max_payload` | firmware payload limit, e.g. `{"*": 255}` or per SF `{"7": 230, "9": 123}` |
| `firmware_overhead` | extra bytes counted in the airtime estimate (LA66 profile: 1 as a safety margin; your own firmware: 0) |

Fields usable in commands: `{freq_mhz}` `{freq_hz}` `{sf}` `{bw_khz}` `{bw_hz}`
`{bw_code}` `{cr}` (1–4) `{cr_index}` (0–3) `{cr_denom}` (5–8) `{preamble}`
`{power}` `{sync16}` (1424) `{sync8}` (12) `{public}` (OFF) `{public01}` (0)
`{hex}` `{len}`.

## Build your own TextCast radio (for developers)

A category C board becomes a TextCast radio with a small firmware that turns
the LoRa chip into a **USB serial modem**: the app sends commands over USB, the
board sends and receives raw LoRa packets. The apps do everything else
(encryption, identities, rate limits), so the firmware stays simple and never
needs to know about TextCast messages.

```
 web / Android / terminal app  ──USB serial──▶  your firmware  ──SPI──▶  SX1262  ))) air
        (all the TextCast logic)                 (~200 lines)           (LoRa chip)
```

### Two ways to talk to the apps

| | **Way 1: your own simple commands + a JSON profile** | **Way 2: behave like an LA66** |
|---|---|---|
| Effort | smallest: 5 commands | more: the LA66 command set and its reset banner |
| Works in | terminal app, Android app (import the profile) | **all apps, including the web app**, with no profile |
| Choose it when | you are experimenting | you want to share the board with other people |

Start with Way 1. Move to Way 2 when it works.

### Way 1: a minimal command set

Pick your own command names; this set fits the JSON profile below.

| App sends | Firmware does | Firmware answers |
|---|---|---|
| `AT` | nothing | `OK` |
| `AT+CFG=<freq_hz>,<sf>,<bw_hz>,<cr 5-8>,<preamble>,<power>` | configure the radio (fixed: private sync word, CRC on, explicit header, normal IQ) | `OK`, or `ERROR` |
| `AT+RX` | start continuous receive | `OK` |
| `AT+TX=<hex>` | send the bytes once, then go back to receive | `OK`, then `+TXDONE` when sent (or `+TXERR`) |
| *(a packet arrives)* | | `+RX=<rssi>,<snr>,<hex>` (unsolicited line) |

Matching profile (save as `hardware/textcast-sx1262.json`):

```json
{
  "name": "textcast-sx1262",
  "description": "SX1262 board with the TextCast serial firmware",
  "driver": "at",
  "baud": 115200,
  "line_ending": "\r\n",
  "cmd_delay": 0.1,
  "init": ["AT", "AT+CFG={freq_hz},{sf},{bw_hz},{cr_denom},{preamble},{power}"],
  "rx_start": ["AT+RX"],
  "pre_send": [],
  "send": "AT+TX={hex}",
  "post_send": [],
  "tx_done": "\\+TXDONE",
  "tx_error": "\\+TXERR|ERROR",
  "rx": ["\\+RX=(?P<rssi>-?\\d+),(?P<snr>-?\\d+),(?P<payload>[0-9A-Fa-f]+)"],
  "max_payload": {"*": 255},
  "firmware_overhead": 0
}
```

### The radio settings the firmware must use

Every node must match on all of these, or they won't hear each other:

| Setting | Value | RadioLib (SX1262) |
|---|---|---|
| Frequency, SF, bandwidth, coding rate, preamble, power | what the app sends (default 920.8 MHz, SF7, 125 kHz, 4/5, 8, 14 dBm) | `setFrequency`, `setSpreadingFactor`, `setBandwidth`, `setCodingRate(5..8)`, `setPreambleLength`, `setOutputPower` |
| Sync word | **private**: 0x1424 on SX126x, 0x12 on SX127x | `setSyncWord(0x12)` (RadioLib maps it to 0x1424) |
| Header | explicit | `explicitHeader()` |
| CRC | on | `setCRC(2)` (SX126x) / `setCRC(true)` (SX127x) |
| IQ | normal (not inverted), TX and RX | `invertIQ(false)` |

Also, always:
- **Send one packet at a time**, and report when it is done.
- **Never acknowledge, repeat or relay** packets on your own. TextCast is one
  hop by design; the apps send receipts themselves when needed.
- **Pass the payload byte for byte**, in both directions (hex over serial).
- **Cap the power** at what your country allows (default 14 dBm).

### A firmware skeleton (Arduino + RadioLib)

Use [PlatformIO](https://platformio.org/) or the Arduino IDE with the
[RadioLib](https://github.com/jgromes/RadioLib) library. The outline:

```cpp
#include <RadioLib.h>
// Pins for your board (see "Pin maps" below). Example: Heltec WiFi LoRa 32 V3.
SX1262 radio = new Module(/*NSS*/ 8, /*DIO1*/ 14, /*RST*/ 12, /*BUSY*/ 13);
volatile bool rxFlag = false;
void onDio1() { rxFlag = true; }

void setup() {
  Serial.begin(115200);
  SPI.begin(/*SCK*/ 9, /*MISO*/ 11, /*MOSI*/ 10, /*NSS*/ 8);
  radio.begin(920.8, 125.0, 7, 5, 0x12, 14, 8, /*TCXO volts*/ 1.8);
  radio.setDio2AsRfSwitch(true);
  radio.setCRC(2);
  radio.explicitHeader();
  radio.invertIQ(false);
  radio.setDio1Action(onDio1);
}

void loop() {
  // 1. read a line from Serial; handle AT, AT+CFG=..., AT+RX, AT+TX=<hex>
  //    AT+TX: hex -> bytes, radio.transmit(buf, len), print "+TXDONE",
  //    then radio.startReceive()
  // 2. if (rxFlag): rxFlag = false; len = radio.getPacketLength();
  //    radio.readData(buf, len); if CRC ok print
  //    "+RX=<radio.getRSSI()>,<radio.getSNR()>,<hex>"; radio.startReceive()
}
```

Tips:
- Boards with native USB (ESP32-S3, ESP32-C3, nRF52840) appear as a standard
  USB serial port (CDC ACM); boards with a USB-serial chip (Heltec V3: CP2102)
  appear as that chip. Both work in browsers (Web Serial), on Android (USB OTG)
  and in the terminal app.
- Print nothing else on the serial port while running (no debug logs), or put
  debug lines behind a command.
- Check the TCXO voltage and RF-switch wiring of your board: a wrong value
  gives a radio that "works" but with very poor range.

### Pin maps

Take the exact pins for your board from its vendor's pin diagram, or from the
board definitions that MeshCore and Meshtastic publish (for example
[MeshCore's `variants/<board>/platformio.ini`](https://github.com/IoTThinks/MeshCore/blob/PowerSaving-v17/variants/mke_s3/platformio.ini#L12)
for the MKE S3 + Ra-01SH). Those files list NSS, DIO1, RESET, BUSY, the SPI
pins, the TCXO voltage and RF-switch pins for each board.

| Board | LoRa chip | USB | Notes |
|---|---|---|---|
| Heltec WiFi LoRa 32 **V3** | SX1262 | CP2102 | pins in the skeleton above; TCXO 1.8 V; has an OLED |
| Heltec WiFi LoRa 32 **V4** | SX1262 + power amplifier | native USB | like V3, plus an amplifier with its own control pins: keep the output at your legal limit |
| MKE S3 + Ra-01SH | SX1262 | native USB | pins in the MeshCore link above |
| XIAO ESP32-S3 / ESP32-C3 / nRF52840 + Wio-SX1262 | SX1262 | native USB | cheapest; pins in Seeed's Wio-SX1262 docs |
| RAK4631 (WisBlock) | SX1262 | native USB | or skip the coding: flash RAK's RUI3 firmware and use the `rak3172-rui3` profile |

### Way 2: behave like an LA66

To work in every app without a profile, the firmware answers the Dragino LA66
P2P command set instead. The exact behaviour the apps expect is in the code:

- `lora_text/la66.py`: the commands sent (`at_commands()`), the reset banner
  checked (`expected_banner()`), and the lines parsed (`RE_DATA`, `RE_RSSI`,
  `RE_RECV`, `RE_TXDONE`, `RE_RXON`, `RE_FW`).
- `tests/test_core.py`, class `FakeLA66`: a complete simulated LA66 in about
  50 lines of Python. **Port it to C++ and you have the firmware's command
  layer.** Run the Python tests against your fake first to check your reading
  of it.

In short: answer `AT+RXMOD`, `AT+FRE`, `AT+SF`, `AT+BW`, `AT+CR`, `AT+CRC`,
`AT+HEADER`, `AT+IQ`, `AT+PREAMBLE`, `AT+SYNCWORD`, `AT+POWER`, `AT+GROUPMOD`
with `OK`; on `ATZ` print the LA66-style banner with the current settings
(including `LA66 P2P Firmware v1.2.4`); on `AT+SEND=0,<HEX>,0,0` transmit and
print `txDone` then `RX on freq …`; for each received packet print `rxDone`,
`Data: (HEX:) 48 65 …` and `Rssi= -101`; and answer `AT+RECV=0` with
`<hex bytes> ,<rssi>,<snr>`.

### Mixing different radios

All radios on one TextCast network must put the **same bytes on air**: the
TextCast frame exactly as the app hands it over, with nothing added in front
or behind. The LA66 P2P firmware does exactly that, so **a board that sends
and receives the raw payload talks to LA66 sticks with no special handling**.

This was checked with a standard LoRa receiver (an SX1302 gateway, which
passes on the exact bytes it hears): it decodes plain and encrypted packets
from LA66 sticks, and the sticks decode packets it sends.

The `firmware_overhead: 1` in the LA66 profile is only a safety margin in the
airtime estimate; it is not a byte on air. Use `0` for your own firmware.

### Test it

1. **Bench, two of your boards:** both on the same settings, a few metres
   apart, terminal app on each laptop (or two browser windows on two
   computers). Public messages both ways, then a private chat with ✓✓.
2. **Your board ↔ an LA66 stick:** the same tests.
3. **Range:** `python3 fieldtest.py beacon …` on one, `listen` on the other,
   then walk (see [USER_GUIDE.md](USER_GUIDE.md#field-test-range--loss--rssi--snr)).
4. **Share it:** a pull request with your profile JSON or firmware (with the
   board and pin map in its README) helps the next person. Mark it untested
   until someone has run steps 1–3.

### Writing a driver in the app instead

Most radios only need a JSON profile, or a firmware that speaks one of the two
command sets above. Write a driver in the app only when a radio needs logic a
profile can't express. A driver has this interface (Python;
`Node(radio_factory=YourRadio)`); the Android app (`core/Radio.kt`) and the web
app (`web/src/core5_node.js`) have the same structure:

```python
class YourRadio:
    def __init__(self, port, baud, on_packet, on_tx, on_log, fetch_snr, serial_obj=None): ...
    #   on_packet(Packet(payload: bytes, rssi: int|None, snr: int|None, t: float))
    #   on_tx(TxResult(job_id: int, ok: bool, airtime_ms: float, detail: str))
    #   on_log(text: str)
    banner: dict          # at least {"Firmware": "..."} after reset_and_check()
    limiter: RateLimiter  # from lora_text.protocol
    meter: AirtimeMeter   # own airtime, for the duty-cycle cap
    def open(self) -> None: ...
    def close(self) -> None: ...
    def send(self, frame: bytes) -> int: ...          # queue; returns a job id
    def queued(self) -> int: ...
    def configure(self) -> list[str]: ...             # apply PROFILE; return problems ([] = ok)
    def reset_and_check(self) -> list[str]: ...       # verify settings without changing them
    def duty_wait(self, frame_len: int) -> float: ... # seconds until the duty budget allows a frame
    def pause(self) -> None: ...
    def resume(self) -> None: ...
```

## Using a radio with a phone

The Android app talks to the radio through **USB OTG**. It supports the common
USB-serial chips (WCH CH340/CH9102, Silicon Labs CP210x, FTDI, Prolific PL2303)
and standard USB serial (CDC ACM: ESP32-S3/C3 native USB, nRF52840, STM32)
through [usb-serial-for-android](https://github.com/mik3y/usb-serial-for-android).

- The phone powers the radio. A LoRa stick draws little current, but long
  sessions use battery; an OTG adapter with power pass-through lets you charge
  at the same time.
- Keep the radio and its antenna away from the phone body: a short USB
  extension cable helps.
- iPhones cannot use USB-serial radios. A Bluetooth bridge (for example on an
  ESP32 board above) is the way there; it isn't built yet.

## Dragino LA66: the tested setup

| Item | Detail |
|---|---|
| Radio | Dragino **LA66 USB LoRaWAN Adapter** (ASR6601 chip: SX1262-class LoRa radio plus MCU) |
| Firmware | Dragino **LA66 P2P firmware v1.2.4**: `LA66_P2P_v1.2.4_application_withbootloder.bin` |
| Host | computer (macOS, Windows, Linux) or Android phone |
| Connection | USB serial, 9600 baud |
| Band tested | AS923-2 (Vietnam), 920.8 MHz |

The LA66 ships with **LoRaWAN** firmware. That does not work here: LoRaWAN
nodes cannot hear each other. Flash the **P2P** firmware first.

### Flashing the P2P firmware (LA66 USB)

1. Download the P2P firmware from Dragino's LA66 "Peer to Peer firmware"
   instructions page.
2. Use the `…_withbootloder.bin` file (the full image, written from address
   0x08000000) with Dragino's LA66 USB upgrade method/tool. The
   `…_application.bin` file is only for devices that already have Dragino's
   bootloader.
3. Reset the device. The banner should show `LA66 P2P Firmware v1.2.4`.

You can always flash the LoRaWAN firmware back.

### What the app does with the LA66

It sends these commands at start whenever the LA66 settings differ from the
active radio profile, then checks the reset banner:

```
AT+RXMOD=65535,0        receive always on, NO auto-ACK  (the factory default auto-ACKs!)
AT+FRE=920.800,920.800  frequency (from the profile)
AT+SF=7,7  AT+BW=0,0  AT+CR=1,1  AT+CRC=1,1  AT+HEADER=0,0  AT+IQ=0,0
AT+PREAMBLE=8,8  AT+SYNCWORD=0  AT+POWER=14  AT+GROUPMOD=0,0
ATZ                     reset, then the banner is parsed and verified
```

### Firmware behaviour (verified on the bench)

- **Defaults to change:** frequency 868.1 (EU), SF12, CRC off, and
  `RXMOD=65535,2`, which auto-ACKs every packet and would flood a broadcast
  network.
- **Manual errors:** `AT+SYNCWORD=0` is **0x1424 (private)**, and
  `AT+HEADER=0` is **explicit** header. The manual contradicts itself on both.
- **Receive output is unsolicited:** `rxDone` / `Data: (HEX:) 48 65 …` /
  `Rssi= -101`. The RSSI line can be truncated, so the driver treats the data
  line as authoritative.
- `AT+RECV=0` returns `<hex> ,<rssi>,<snr>` and clears the buffer. The driver
  uses it to get SNR.
- **One transmission at a time.** A second `AT+SEND` sent before `txDone` is
  **silently dropped**. The driver queues sends and waits for `txDone` and
  `RX on freq`.
- The payload goes on air byte-for-byte, with nothing added (checked against
  a standard LoRa receiver).
- Maximum payload: 230 B at SF7/8, 123 B at SF9, 59 B at SF10–12.
- **No channel-activity detection**, so no listen-before-talk.

### Practical notes

- Weak RSSI (about −100 dBm) with sticks close together: check antennas, and
  keep sticks away from laptops (USB extension cable). Two sticks side by side
  can also overload each other's receivers.
- On macOS each port appears as both `/dev/tty.*` and `/dev/cu.*`. The app uses
  `cu`.
- On Windows the port is `COMx`. Install the USB-serial driver named in Device
  Manager (CP210x or CH340) if it is missing.
- Several sticks on one computer work: run one app per stick, each with its
  own identity.
