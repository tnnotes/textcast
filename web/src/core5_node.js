// ---------------------------------------------------------------------------------
// Radio drivers (port of la66.py / atradio.py) and the Node controller (node.py)
//
// A "link" is the serial connection: { write(Uint8Array): Promise, close(): Promise }
// and it calls radio.feed(Uint8Array) for every chunk it reads. The browser uses
// Web Serial; the tests use a simulated LA66.
// ---------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mono = () => performance.now() / 1000;
// soft listen-before-talk (see la66.py): guard = LISTEN_GUARD x backoff after a packet is heard
const LISTEN_GUARD = 0.25, LISTEN_MAX_HOLD = 10.0;

class Radio {
  constructor(link, baud) {
    this.link = link; this.baud = baud;
    this.onPacket = () => {}; this.onTx = () => {}; this.onLog = () => {};
    this.limiter = new RateLimiter(Protocol.profile.ratePerS, Protocol.profile.burst);
    this.meter = new AirtimeMeter();
    this.banner = {};
    this.txq = []; this.ctrlq = []; this.ids = 0;
    this.running = false; this.txBusy = false; this.paused = false;
    this.lineBuf = []; this.lastData = 0;
    this.job = null; this.readyAt = 0; this.working = false;
    this.txWaiter = null; this.lineEnding = "\r\n";
    this.heardAt = -1e9; this.queuedAt = 0;
  }
  get p() { return Protocol.profile; }

  open() {
    this.running = true;
    this.timer = setInterval(() => this._tick(), 50);
  }
  async close() {
    this.running = false;
    clearInterval(this.timer);
    try { await this.link.close(); } catch (e) { /* already gone */ }
  }

  send(frame) {
    if (frame.length > this.p.maxPayload) throw new Error(`frame ${frame.length} B exceeds ${this.p.maxPayload} B`);
    const job = ++this.ids;
    this.txq.push([job, frame]);
    return job;
  }
  queued() { return this.txq.length + (this.job ? 1 : 0); }
  async pause(timeoutS = 5) {
    this.paused = true;
    const end = mono() + timeoutS;
    while ((this.txBusy || this.working) && mono() < end) await sleep(50);
  }
  resume() { this.paused = false; }

  async write(cmd) { await this.link.write(Bytes.utf8(cmd + this.lineEnding)); }

  // bytes from the serial port
  feed(chunk) {
    this.lastData = mono();
    for (const b of chunk) {
      this.lineBuf.push(b);
      if (b === 10) this._emit();
    }
  }
  _emit() {
    const s = String.fromCharCode(...this.lineBuf);
    this.lineBuf = [];
    try { this.handleLine(s); } catch (e) { this.onLog(`radio: could not parse '${s.trim().slice(0, 60)}': ${e.message}`); }
  }

  // TX completion
  signalTxDone() { if (this.txWaiter) { const w = this.txWaiter; this.txWaiter = null; w(true); } }
  waitTxDone(timeoutS) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { if (this.txWaiter === done) this.txWaiter = null; resolve(false); }, timeoutS * 1000);
      const done = (v) => { clearTimeout(t); resolve(v); };
      this.txWaiter = done;
    });
  }

  // Soft listen-before-talk: seconds to hold a frame because the channel was just busy.
  listenHold() {
    const now = mono();
    if (now - this.queuedAt >= LISTEN_MAX_HOLD) return 0;
    const guard = LISTEN_GUARD * this.p.backoffMaxS;
    if (!this.receiving() && now - this.heardAt >= guard) return 0;
    return guard + Math.random() * this.p.backoffMaxS;
  }
  receiving() { return false; }

  dutyWait(frameLen) {
    const dc = this.p.dutyCycle;
    if (!dc || dc <= 0) return 0;
    const budget = dc * this.meter.windowS * 1000;
    const need = this.meter.totalMs() + Protocol.airtimeMs(frameLen, this.p) - budget;
    if (need <= 0) return 0;
    const oldest = this.meter.oldest();
    if (oldest === null) return 1;
    return Math.max(0.5, oldest + this.meter.windowS - this.meter.clock());
  }

  _tick() {
    if (!this.running) return;
    // a partial line with no more data for 200 ms: process it anyway
    if (this.lineBuf.length && mono() - this.lastData > 0.2) this._emit();
    try { this.checkDeadline(); } catch (e) { this.onLog("radio: " + e.message); }
    if (this.working) return;
    if (this.ctrlq.length) {
      const c = this.ctrlq.shift();
      this.working = true;
      this.write(c).catch((e) => this.onLog("serial: " + e.message)).finally(() => { this.working = false; });
      return;
    }
    if (!this.job) {
      if (!this.txq.length) return;
      this.job = this.txq.shift();
      this.readyAt = mono() + this.limiter.waitTime() + Math.random() * Math.max(this.p.backoffMaxS, 1e-9);
      this.queuedAt = mono();
    }
    if (mono() < this.readyAt || this.paused) return;
    const hold = this.listenHold();
    if (hold > 0) { this.readyAt = mono() + hold; return; }
    const wait = this.dutyWait(this.job[1].length);
    if (wait > 0) { this.readyAt = mono() + Math.min(wait, 5); return; }
    if (!this.limiter.tryConsume()) { this.readyAt = mono() + this.limiter.waitTime(); return; }
    const [id, frame] = this.job;
    this.job = null;
    this.working = true;
    this.transmit(id, frame)
      .catch((e) => { this.onLog("send failed: " + e.message); this.onTx({ jobId: id, ok: false, airtimeMs: 0, detail: e.message }); })
      .finally(() => { this.working = false; });
  }

  checkDeadline() {}
}

class La66Radio extends Radio {
  constructor(link, baud = 9600, { fetchSnr = true, settle = 0.3, resetWait = 3.0 } = {}) {
    super(link, baud);
    Object.assign(this, { fetchSnr, settle, resetWait });
    this.pending = null; this.rxOnWaiter = null;
  }
  async configure() {
    for (const cmd of La66Parser.atCommands(this.p)) { await this.write(cmd); await sleep(this.settle * 1000); }
    return this.resetAndCheck();
  }
  async resetAndCheck() {
    this.banner = {};
    await this.write("ATZ");
    await sleep(this.resetWait * 1000);
    return La66Parser.checkBanner(this.banner, this.p);
  }
  handleLine(line) { for (const ev of La66Parser.parse(line)) this._event(ev); }
  receiving() { return !!(this.pending && !this.pending.payload); }
  _event(ev) {
    const now = mono();
    if (ev[0] === "rx_start" || ev[0] === "rx_data") this.heardAt = now;
    switch (ev[0]) {
      case "banner": this.banner[ev[1]] = ev[2]; break;
      case "rx_start": this._finalize(); this.pending = { payload: null, rssi: null, snr: null, t: Crypto.nowSeconds(), deadline: now + 0.5 }; break;
      case "rx_data": {
        if (!this.pending) this.pending = { payload: null, rssi: null, snr: null, t: Crypto.nowSeconds(), deadline: now };
        this.pending.payload = ev[1];
        if (this.fetchSnr && !this.txBusy) { this.pending.deadline = now + 1.0; this.ctrlq.push("AT+RECV=0"); }
        else this.pending.deadline = now + 0.3;
        break;
      }
      case "rssi": if (this.pending && this.pending.rssi === null) this.pending.rssi = ev[1]; break;
      case "recv": {
        const pd = this.pending;
        if (pd && pd.payload) {
          const want = pd.payload, got = ev[1];
          if (Bytes.equal(got, want) || (got.length >= want.length && Bytes.equal(got.slice(0, want.length), want))) {
            pd.payload = got; pd.rssi = ev[2]; pd.snr = ev[3];
            this._finalize();
          } else this.onLog("AT+RECV returned a different packet; ignored");
        }
        break;
      }
      case "tx_done": this.signalTxDone(); break;
      case "rx_on": if (this.rxOnWaiter) { const w = this.rxOnWaiter; this.rxOnWaiter = null; w(); } break;
    }
  }
  checkDeadline() { if (this.pending && mono() >= this.pending.deadline) this._finalize(); }
  _finalize() {
    const pd = this.pending;
    this.pending = null;
    if (pd && pd.payload) this.onPacket({ payload: pd.payload, rssi: pd.rssi, snr: pd.snr, t: pd.t });
  }
  async transmit(jobId, frame) {
    const cmd = `AT+SEND=0,${Bytes.hex(frame, true)},0,0`;
    const ms = Protocol.airtimeMs(frame.length, this.p);
    const timeout = cmd.length * 10 / this.baud + ms / 1000 + 1.5;
    let rxOn = new Promise((r) => { this.rxOnWaiter = r; });
    this.txBusy = true;
    let ok = false;
    try {
      const done = this.waitTxDone(timeout);
      await this.write(cmd);
      ok = await done;
      if (ok) await Promise.race([rxOn, sleep(1000)]);
    } finally { this.txBusy = false; this.rxOnWaiter = null; }
    if (ok) this.meter.add(ms);
    this.onTx({ jobId, ok, airtimeMs: ms, detail: ok ? "" : "no txDone" });
  }
}

class GenericAtRadio extends Radio {
  constructor(link, hw, baud = hw.baud) {
    super(link, baud);
    this.hw = hw; this.lineEnding = hw.lineEnding;
    this.rx = hw.rx.map(Hardware.regex);
    this.txDoneRe = Hardware.regex(hw.txDone);
    this.txErrRe = hw.txError ? Hardware.regex(hw.txError) : null;
    this.meta = null; this.txFailed = false;
  }
  async _run(cmds) { for (const c of cmds) { await this.write(c); await sleep(this.hw.cmdDelay * 1000); } }
  handleLine(line0) {
    const line = line0.trim();
    if (!line) return;
    if (this.txDoneRe.test(line)) { this.signalTxDone(); return; }
    if (this.txBusy && this.txErrRe && this.txErrRe.test(line)) { this.txFailed = true; this.signalTxDone(); this.onLog("radio: " + line); return; }
    for (const re of this.rx) {
      const m = re.exec(line);
      if (!m) continue;
      const g = m.groups || {};
      let rssi = g.rssi !== undefined ? parseInt(g.rssi, 10) : null;
      let snr = g.snr !== undefined ? parseInt(g.snr, 10) : null;
      this.heardAt = mono();
      if (g.payload === undefined) { this.meta = [rssi, snr, mono()]; return; }
      if (rssi === null && this.meta && mono() - this.meta[2] < 2) { rssi = this.meta[0]; snr = this.meta[1]; }
      this.meta = null;
      let payload;
      try { payload = Bytes.unhex(g.payload); } catch (e) { this.onLog("radio: could not decode received hex"); return; }
      if (payload.length) this.onPacket({ payload, rssi, snr, t: Crypto.nowSeconds() });
      return;
    }
  }
  async configure() {
    await this._run(Hardware.renderAll(this.hw.init, this.p));
    await this._run(Hardware.renderAll(this.hw.rxStart, this.p));
    this.banner = { Firmware: this.hw.name };
    return [];
  }
  resetAndCheck() { return this.configure(); }
  async transmit(jobId, frame) {
    const ms = Protocol.airtimeMs(frame.length, this.p);
    const cmd = Hardware.render(this.hw.send, this.p, frame, this.hw.hexUpper);
    const timeout = cmd.length * 10 / this.baud + ms / 1000 + 2;
    this.txFailed = false; this.txBusy = true;
    let ok = false;
    try {
      await this._run(Hardware.renderAll(this.hw.preSend, this.p));
      const done = this.waitTxDone(timeout);
      await this.write(cmd);
      ok = (await done) && !this.txFailed;
    } finally {
      await this._run(Hardware.renderAll(this.hw.postSend, this.p));
      this.txBusy = false;
    }
    if (ok) this.meter.add(ms);
    this.onTx({ jobId, ok, airtimeMs: ms, detail: ok ? "" : this.txFailed ? "radio reported an error" : "no TX confirmation" });
  }
}

const makeRadio = (hw, link) => (hw.driver === "la66" ? new La66Radio(link, hw.baud) : new GenericAtRadio(link, hw));

// ---------------------------------------------------------------------------------
// Node: radio + keyring + log, as channels and messages
// Channels: all, public, <group>, <own stream>, <followed stream>, other
// ---------------------------------------------------------------------------------

class Node {
  constructor(store, keysName, nick, passphrase, logName, { logMaxRows = 5000, logMaxDays = 30, logSaveDelayMs = 400 } = {}) {
    this.keys = new Keyring(store, keysName, nick, passphrase);
    this.protected = this.keys.encrypted;
    this.cipher = this.keys.logCipher();
    this.buffer = [];                     // private packets heard while locked
    this.log = new MessageLog(store, logName, logSaveDelayMs);
    this.logMaxRows = logMaxRows; this.logMaxDays = logMaxDays;
    this.inserts = 0; this.pending = new Map();
    this.awaiting = new Map(); this.acks = new Map(); this.seenDm = new Map(); this.timers = new Set();
    this.unconfirmed = new Map();          // peer (lower case) -> direct messages with no receipt
    this.onMsg = () => {}; this.onUpdate = () => {}; this.onLog = () => {};
    this.lookups = new Map(); this.parts = new Map(); this.lastAnswer = 0;
    this.onLookup = () => {};             // {number, status: found|conflict|notfound, nick, handle}
    this.radio = null; this.firmware = "?"; this.publicTag = true;
    this.pruneLog();
    this.processPending();
  }
  static READ_ONLY = new Set(["follow", "other"]);
  static SENSITIVE = new Set(["sealed", "signed", "join", "direct"]);
  static RECEIPT_WAIT = 30;            // s after sending: no receipt -> 'unconfirmed'
  static RECEIPT_DELAY = [1, 4];       // s before confirming a direct message (random)
  static RESEND_SAME = 1800;           // s: a resent text already shown is not shown again
  static STATUS_CODE = { failed: 0, sent: 1, delivered: 2, unconfirmed: 3 };
  static LOOKUP_WAIT = 10;             // s to wait for answers to "who has this number?"
  static LOOKUP_RETRY = 4;             // s: ask once more if nobody answered yet
  static ANSWER_DELAY = [0.3, 1.5];    // s before answering a lookup for my number
  static ANSWER_GAP = 3;               // s: answer at most this often
  static QUIET = new Set(["receipt", "lookup"]);
  static AUTO_RESEND_MAX = 3;          // automatic resends of one private message, at most
  static AUTO_RESEND_GAP = 30;         // s between automatic resends (doubles each time)
  static AUTO_RESEND_AGE = 86400;      // s: older unconfirmed messages are left alone
  static AUTO_RESEND_DELAY = [2, 6];   // s after hearing them

  get nick() { return this.keys.me; }
  get handle() { return this.keys.handle; }
  get locked() { return this.keys.locked; }
  get callsign() { return this.publicTag && this.handle ? this.handle : this.nick; }

  async start(radio, { configure = false, autoApply = true } = {}) {
    // the airtime count and rate limit survive unplugging: a replug must not reset the duty cycle
    if (this.meter) { radio.meter = this.meter; radio.limiter = this.limiter; }
    else { this.meter = radio.meter; this.limiter = radio.limiter; }
    this.radio = radio;
    radio.onPacket = (p) => this._onPacket(p);
    radio.onTx = (r) => this._onTx(r);
    radio.onLog = (s) => this.onLog(s);
    radio.open();
    let problems = configure ? [] : await radio.resetAndCheck();
    if (configure || (problems.length && autoApply && Object.keys(radio.banner).length)) {
      if (problems.length) this.onLog("module settings differ from the profile - applying them…");
      problems = await radio.configure();
    }
    this.firmware = radio.banner.Firmware || "?";
    return problems;
  }
  async reconfigure(p) {
    const r = this.radio;
    this.pruneLog();
    if (!r) { Protocol.applyProfile(p); return []; }
    await r.pause();
    try { Protocol.applyProfile(p); return await r.configure(); } finally { r.resume(); }
  }
  async detachRadio() {
    const r = this.radio; this.radio = null;
    // frames still waiting fail now (sealed frames carry a time-based counter: sending
    // them much later would be refused); the user resends once the radio is back
    for (const [job, m] of this.pending) {
      this.pending.delete(job);
      if (m.status === "queued") { m.status = "failed"; if (m.row) this.log.setTxOk(m.row, false); this._keepUnconfirmed(m); this.onUpdate(m); }
    }
    if (r) await r.close();
  }
  async stop() { for (const t of this.timers) clearTimeout(t); await this.detachRadio(); this.keys.close(); this.log.flush(); }
  _later(s, fn) {
    const t = setTimeout(() => { this.timers.delete(t); try { fn(); } catch (e) { this.onLog(e.message); } }, s * 1000);
    this.timers.add(t);
  }
  pruneLog() { return this.log.prune(this.logMaxRows, this.logMaxDays); }
  _logged() { if (++this.inserts % 200 === 0) this.pruneLog(); }

  // -- channels --------------------------------------------------------------------------
  channels() {
    if (this.keys.locked) return [["all", "all"], ["public", "public"], ["other", "other"]];
    return [["all", "all"], ["public", "public"], ...this.keys.directContacts().map(([h]) => ["@" + h, "direct"]),
      ...this.keys.groups().map((g) => [g, "group"]),
      ...this.keys.own().map((g) => [g, "own"]), ...this.keys.followed().map((g) => [g, "follow"]), ["other", "other"]];
  }
  channelType(ch) { const c = this.channels().find((x) => x[0] === ch); return c ? c[1] : "other"; }
  canSend(ch) { return !Node.READ_ONLY.has(this.channelType(ch)); }
  channelTitle(ch) {
    if (!ch.startsWith("@")) return ch;
    const c = this.locked ? null : this.keys.directContacts().find(([h]) => "@" + h === ch);
    return c ? c[1] : ch.slice(1);
  }
  byteCount(ch, text) {
    if (!text.trim()) return 0;
    const t = this.channelType(ch);
    return ["group", "own", "direct"].includes(t)
      ? Bytes.utf8(Protocol.normalize(text.trim())).length + Crypto.FRAME_OVERHEAD + (t === "direct" ? 1 : 0)
      : Protocol.frameLenPlain(Protocol.compose(text, this.callsign));
  }
  get maxBytes() { return Protocol.profile.maxPayload; }

  // -- sending ---------------------------------------------------------------------------
  send(channel, text0, signed = false) {
    const r = this.radio;
    if (!r) throw new KeyException("not connected to a radio");
    const ctype = this.channelType(channel), text = text0.trim();
    if (Node.READ_ONLY.has(ctype)) throw new KeyException(`'${channel}' is read-only - switch to public, a group or your own stream`);
    if (this.locked && ["group", "own", "direct"].includes(ctype)) throw new LockedException("identity is locked - unlock first");
    if (ctype === "direct") return this._sendDirect(channel, text);
    let frame, kind;
    if (ctype === "group" || ctype === "own") { frame = this.keys.sealFor(channel, text, signed); kind = signed ? "signed" : "sealed"; }
    else { frame = Protocol.encodePlain(Protocol.compose(text, this.callsign)); kind = "plain"; }
    const job = r.send(frame);
    const m = { ts: Crypto.nowSeconds(), direction: "tx", kind, channel: ctype === "all" ? "public" : channel,
                sender: this.handle || this.nick || "me", text, size: frame.length, job, status: "queued",
                airtime: Protocol.airtimeMs(frame.length), verified: true, group: ctype === "group", rssi: null, snr: null };
    const [ch, snd] = this._logMeta(m);
    m.row = this.log.add("tx", frame, kind, this._logText(m), null, null, m.airtime, m.ts, ch, snd);
    this._logged();
    this.pending.set(job, m);
    return m;
  }
  _sendDirect(channel, text) {
    const peer = channel.slice(1);
    const [frame, i] = this.keys.sealDirect(peer, text);
    const job = this.radio.send(frame);
    const m = { ts: Crypto.nowSeconds(), direction: "tx", kind: "direct", channel, sender: this.handle || this.nick || "me",
                text, size: frame.length, job, status: "queued", airtime: Protocol.airtimeMs(frame.length), verified: true,
                group: false, rssi: null, snr: null, peer, dmId: dmId(i), tries: 0, triedAt: Crypto.nowSeconds() };
    const [ch, snd] = this._logMeta(m);
    m.row = this.log.add("tx", frame, "direct", this._logText(m), null, null, m.airtime, m.ts, ch, snd);
    this._logged();
    this.pending.set(job, m);
    return m;
  }
  // Send a direct message again (no receipt came): the receiver doesn't show it twice
  resend(m) {
    if (m.kind !== "direct" || m.direction !== "tx" || !m.peer) throw new KeyException("only direct messages can be resent");
    if (!this.radio) throw new KeyException("not connected to a radio");
    if (m.status === "queued" || m.status === "delivered") return m;
    const [frame, i] = this.keys.sealDirect(m.peer, m.text, true);
    m.job = this.radio.send(frame); m.dmId = dmId(i); m.status = "queued"; m.triedAt = Crypto.nowSeconds();
    this._keepUnconfirmed(m);                       // the copy the user resent replaces older copies
    this.pending.set(m.job, m);
    this.onUpdate(m);
    return m;
  }
  _setStatus(m, status) {
    m.status = status;
    if (m.row) this.log.setStatus(m.row, Node.STATUS_CODE[status]);
    this.onUpdate(m);
  }
  _confirm(peer, id) {
    const key = peer.toLowerCase();
    if (!this.acks.has(key)) this.acks.set(key, { peer, ids: [] });
    const a = this.acks.get(key);
    if (!a.ids.includes(id)) a.ids.push(id);
    if (a.ids.length === 1) {
      const [lo, hi] = Node.RECEIPT_DELAY;
      this._later(lo + Math.random() * (hi - lo), () => this._sendReceipts(key));
    }
  }
  _sendReceipts(key) {
    const a = this.acks.get(key); this.acks.delete(key);
    if (!a || !a.ids.length || this.locked || !this.radio) return;
    for (let k = 0; k < a.ids.length; k += 4) this.radio.send(this.keys.makeReceipt(a.peer, a.ids.slice(k, k + 4)));
  }
  _onReceipt(m) {
    for (const id of m.acks) {
      const k = `${m.peer.toLowerCase()}|${id}`;
      const sent = this.awaiting.get(k);
      this.awaiting.delete(k);
      if (sent && sent.status !== "delivered") this._setStatus(sent, "delivered");
    }
  }
  announce(group) {
    const r = this.radio;
    if (!r) throw new KeyException("not connected to a radio");
    const frame = this.keys.makeJoin(group);
    const job = r.send(frame);
    const m = { ts: Crypto.nowSeconds(), direction: "tx", kind: "join", channel: group, sender: this.handle,
                text: "announcing myself", size: frame.length, job, status: "queued", airtime: Protocol.airtimeMs(frame.length), group: true };
    this.pending.set(job, m);
    return m;
  }
  _onTx(r) {
    const m = this.pending.get(r.jobId);
    if (!m) return;
    this.pending.delete(r.jobId);
    if (m.kind === "direct" && r.ok) {
      const id = m.dmId;
      this.awaiting.set(`${m.peer.toLowerCase()}|${id}`, m);
      this._later(Node.RECEIPT_WAIT, () => {
        if (m.status === "sent" && m.dmId === id) { this._setStatus(m, "unconfirmed"); this._keepUnconfirmed(m); }
      });
    }
    if (m.status === "delivered") return;            // a receipt for an earlier copy came first
    m.status = r.ok ? "sent" : "failed";
    if (m.row) this.log.setTxOk(m.row, r.ok);
    if (!r.ok) this._keepUnconfirmed(m);
    this.onUpdate(m);
  }

  // -- resend when they are back in range ---------------------------------------------------
  _keepUnconfirmed(m) {
    if (m.kind !== "direct" || m.direction !== "tx" || !m.peer) return;
    const key = m.peer.toLowerCase();
    let lst = this.unconfirmed.get(key) || [];
    if (lst.includes(m)) return;
    if (m.row) lst = lst.filter((x) => x.row !== m.row);   // history() rebuilt it: keep the newest copy
    lst.push(m);
    this.unconfirmed.set(key, lst.slice(-5));
  }
  // Someone we have unconfirmed private messages for was just heard: send them once more.
  _heardFrom(peer) {
    if (!peer) return;
    const key = peer.toLowerCase(), now = Crypto.nowSeconds();
    const lst = (this.unconfirmed.get(key) || []).filter((x) =>
      ["unconfirmed", "failed", "queued", "sent"].includes(x.status) && now - x.ts < Node.AUTO_RESEND_AGE
      && (x.tries || 0) < Node.AUTO_RESEND_MAX);
    if (!lst.length) { this.unconfirmed.delete(key); return; }
    this.unconfirmed.set(key, lst);
    const [lo, hi] = Node.AUTO_RESEND_DELAY;
    for (const m of lst) {
      if (!["unconfirmed", "failed"].includes(m.status) || m._due) continue;
      if (now - (m.triedAt || m.ts) < Node.AUTO_RESEND_GAP * 2 ** (m.tries || 0)) continue;
      m._due = true;
      this._later(lo + Math.random() * (hi - lo), () => {
        m._due = false;
        if (!["unconfirmed", "failed"].includes(m.status) || !this.radio || this.locked) return;
        m.tries = (m.tries || 0) + 1;
        try { this.resend(m); } catch (e) { /* unplugged or locked meanwhile */ }
      });
    }
  }

  // -- TextCast numbers --------------------------------------------------------------------
  get number() { return this.keys.number; }
  // Ask nearby devices "who has this number?". Returns {status: 'known'|'searching'};
  // the result arrives through onLookup. Throws NumberException.
  lookup(text) {
    const number = Numbers.parse(text);
    if (number === this.keys.number) throw new NumberException("that is your own number");
    const c = this.locked ? null : this.keys.contactByNumber(number);
    if (c) return { number, status: "known", name: c.name, handle: c.handle, channel: "@" + c.handle };
    if (!this.radio) throw new KeyException("not connected to a radio");
    this.lookups.set(number, { found: new Map() });
    this.radio.send(Numbers.makeLookup(number));
    this._later(Node.LOOKUP_RETRY, () => {
      const st = this.lookups.get(number);
      if (st && !st.found.size && this.radio) this.radio.send(Numbers.makeLookup(number));
    });
    this._later(Node.LOOKUP_WAIT, () => {
      const st = this.lookups.get(number);
      if (st && !st.found.size) { this.lookups.delete(number); this.onLookup({ number, status: "notfound" }); }
    });
    return { number, status: "searching" };
  }
  addFound(number, name = null) {
    const st = this.lookups.get(number);
    if (!st || st.found.size !== 1) throw new KeyException("nobody (or more than one key) answered for that number");
    const [pubHex, nick] = [...st.found.entries()][0];
    const pub = Bytes.unhex(pubHex);
    this.keys.addFound(pub, nick, number, name);
    this.lookups.delete(number);
    return "@" + Ids.makeHandle(nick, pub);
  }
  setFindable(on) { this.keys.setFindable(on); }
  _onDirectory(pkt) {
    const d = Numbers.parseFrame(pkt.payload);
    if (!d) return;
    const now = Crypto.nowSeconds();
    if (d.op === "lookup") {
      if (d.number === this.keys.number && this.keys.findable && this.nick && this.radio && now - this.lastAnswer > Node.ANSWER_GAP) {
        this.lastAnswer = now;
        const [lo, hi] = Node.ANSWER_DELAY;
        this._later(lo + Math.random() * (hi - lo), () => {
          if (!this.radio) return;
          for (const f of Numbers.makeAnswer(this.keys.pub, this.nick, Math.floor(Math.random() * 256), Protocol.profile.maxPayload))
            this.radio.send(f);
        });
      }
      return;
    }
    for (const [k, v] of this.parts) if (now - v.t > 30) this.parts.delete(k);
    let st = this.parts.get(d.id);
    if (!st || st.n !== d.parts) { st = { t: now, n: d.parts, chunks: new Map() }; this.parts.set(d.id, st); }
    st.chunks.set(d.part, d.chunk);
    if (st.chunks.size < d.parts) return;
    this.parts.delete(d.id);
    const data = Bytes.concat(...Array.from({ length: d.parts }, (_, j) => st.chunks.get(j)));
    if (data.length < 33 || !this.lookups.size) return;
    const pub = data.slice(0, 32), nick = Bytes.utf8Lenient(data.slice(32));
    const number = Numbers.numberOf(pub);
    const look = this.lookups.get(number), key = Bytes.hex(pub);
    if (!look || look.found.has(key)) return;
    look.found.set(key, nick);
    if (look.found.size === 1) this.onLookup({ number, status: "found", nick, handle: Ids.makeHandle(nick, pub) });
    else this.onLookup({ number, status: "conflict", nick: [...look.found.values()].join(", ") });
  }

  // -- receiving ---------------------------------------------------------------------------
  _onPacket(pkt) {
    if (Numbers.isDirectory(pkt.payload)) {
      this.log.add("rx", pkt.payload, "lookup", null, pkt.rssi, pkt.snr, null, pkt.t);
      this._logged();
      this._onDirectory(pkt);
      return;
    }
    if (this.locked && Protocol.decode(pkt.payload).kind === "reserved" && Protocol.rawText(pkt.payload) === null) {
      const row = this.log.add("rx", pkt.payload, "pending", null, pkt.rssi, pkt.snr, null, pkt.t);
      this._logged();
      this.buffer.push([row, pkt]);
      this.onMsg({ ts: pkt.t, direction: "rx", kind: "pending", channel: "other", sender: null,
                   text: `[${pkt.payload.length} B private - unlock to read]`, rssi: pkt.rssi, snr: pkt.snr, size: pkt.payload.length });
      return;
    }
    const m = this.classify(pkt);
    this._heardFrom(m.peer || (["plain", "raw"].includes(m.kind) ? m.sender : null));
    if (m.kind === "receipt") {
      this.log.add("rx", pkt.payload, "receipt", null, pkt.rssi, pkt.snr, null, pkt.t);
      this._logged();
      this._onReceipt(m);
      return;
    }
    if (m.kind === "direct") {
      if (this.radio) this._confirm(m.peer, m.dmId);
      const key = `${m.peer.toLowerCase()}|${m.text}`, now = Crypto.nowSeconds();
      if (m.resent && now - (this.seenDm.get(key) || 0) < Node.RESEND_SAME) return;   // shown already: just confirm
      this.seenDm.set(key, now);
    }
    const [ch, snd] = this._logMeta(m);
    m.row = this.log.add("rx", pkt.payload, m.kind, this._logText(m), pkt.rssi, pkt.snr, null, pkt.t, ch, snd);
    this._logged();
    this.onMsg(m);
  }
  _protect(m, v) { return v !== null && v !== undefined && this.protected && Node.SENSITIVE.has(m.kind) && this.cipher ? this.cipher.encrypt(v) : v; }
  _logText(m) { return this._protect(m, m.text); }
  _logMeta(m) {
    const flag = m.group ? "g" : m.verified ? "v" : "u";
    return [this._protect(m, m.channel), this._protect(m, m.sender ? `${flag}:${m.sender}` : null)];
  }
  classify(pkt) {
    const d = Protocol.decode(pkt.payload);
    const mk = (kind, channel, sender, text, verified = false, group = false) =>
      ({ ts: pkt.t, direction: "rx", kind, channel, sender, text, rssi: pkt.rssi, snr: pkt.snr, size: pkt.payload.length, verified, group });
    if (d.kind === "plain") {
      const cs = d.callsign;
      let text = d.text || "";
      if (cs) text = text.slice(cs.length + 2);
      return mk("plain", "public", cs, text);
    }
    if (d.kind === "reserved") {
      const op = this.keys.open(pkt.payload);
      if (op && op.kind === "direct") {
        const peer = op.source.slice(1);
        if (op.inner === "receipt") return Object.assign(mk("receipt", op.source, op.sender, "", true), { peer, acks: op.acks });
        return Object.assign(mk("direct", op.source, op.sender, Protocol.clean(op.text), true),
                             { peer, dmId: dmId(op.counter), resent: op.inner === "resend" });
      }
      if (op) {
        if (op.group) return mk(op.kind, op.source, op.sender, Protocol.clean(op.text), false, true);
        const name = op.verified ? this.keys.display(op.sender, op.pub) : op.sender;
        return mk(op.kind, op.source, name, Protocol.clean(op.text), op.verified);
      }
      const raw = this._raw(pkt, mk, d.text !== null);
      if (raw) return raw;
      if (d.text !== null) return mk("unverified", "public", null, d.text);
      return mk("locked", "other", null, `[${pkt.payload.length} B sealed]`);
    }
    return this._raw(pkt, mk) || mk("undecoded", "other", null, `[${pkt.payload.length} B undecoded]`);
  }
  // Text from a non-TextCast device: shown in Public. Text starting with H-O looks like a
  // signed frame, so it only counts with a "nick: " in front (needName).
  _raw(pkt, mk, needName = false) {
    const t = Protocol.rawText(pkt.payload);
    if (t === null) return null;
    const m = Protocol.CALLSIGN.exec(t);
    if (needName && !m) return null;
    return m ? mk("raw", "public", m[1], t.slice(m[0].length)) : mk("raw", "public", null, t);
  }

  // -- lock / unlock -------------------------------------------------------------------------
  lockIdentity() {
    if (!this.protected) throw new KeyException("this identity has no passphrase");
    this.keys.wipe(); this.cipher = null;
  }
  unlock(passphrase) {
    this.keys.unlock(passphrase);
    this.cipher = this.keys.logCipher();
    const buffered = this.buffer; this.buffer = [];
    for (const [row, pkt] of buffered) {
      const m = this.classify(pkt);
      const [ch, snd] = this._logMeta(m);
      this.log.update(row, m.kind, this._logText(m), ch, snd);
    }
  }
  processPending() {
    if (this.locked) return;
    for (const r of this.log.list(500, "pending")) {
      const m = this.classify({ payload: Bytes.unhex(r.payload), rssi: r.rssi, snr: r.snr, t: r.ts });
      const [ch, snd] = this._logMeta(m);
      this.log.update(r.id, m.kind, this._logText(m), ch, snd);
    }
  }
  history(n = 300) {
    const out = [], c = this.cipher;
    for (const r of this.log.list(n)) {
      if (Node.QUIET.has(r.kind)) continue;
      let { text, channel, sender } = r;
      if ([text, channel, sender].some((x) => typeof x === "string" && x.startsWith(LogCipher.PREFIX))) {
        if (!c) continue;
        text = c.decrypt(text); channel = c.decrypt(channel); sender = c.decrypt(sender);
      }
      const payload = Bytes.unhex(r.payload);
      if (r.dir === "rx" && r.kind === "pending") text = `[${payload.length} B private - unlock to read]`;
      if (text === null || text === undefined) text = Protocol.decode(payload).display();
      let flag = "u", name = sender;
      if (sender && sender.length > 1 && sender[1] === ":" && "gvu".includes(sender[0])) { flag = sender[0]; name = sender.slice(2); }
      const status = r.dir === "tx" ? ({ 0: "failed", 1: "sent", 2: "delivered", 3: "unconfirmed" }[r.tx_ok] || "unknown") : null;
      const m = { ts: r.ts, direction: r.dir, kind: r.kind || "plain", channel: channel || (r.kind === "plain" ? "public" : "other"),
                 sender: name, text, rssi: r.rssi, snr: r.snr, size: payload.length, status, airtime: r.airtime_ms,
                 verified: flag === "v", group: flag === "g", row: r.id,
                 peer: channel && channel.startsWith("@") ? channel.slice(1) : undefined };
      if (m.kind === "direct" && m.direction === "tx" && ["unconfirmed", "failed"].includes(status)) {
        m.tries = 0; m.triedAt = m.ts; this._keepUnconfirmed(m);
      }
      out.push(m);
    }
    return out;
  }

  // -- keys ---------------------------------------------------------------------------------
  keyNewStream(name) { return this.keys.newOwn(name); }
  keyNewGroup(label) { return this.keys.newGroup(label); }
  keyAdd(share0, name = null) {
    const share = share0.trim(), kind = share.split(":")[0];
    if (["lts1", "lts2", "lts3"].includes(kind)) return [this.keys.follow(share, name), "follow"];
    if (kind === "lid1") return [this.keys.addContact(share, name), "contact"];
    if (kind !== "ltg1" && kind !== "ltg2") throw new KeyException("paste a string starting with lts3:, ltg2: or lid1:");
    const label = this.keys.joinGroup(share, name);
    if (this.radio) { try { this.announce(label); } catch (e) { this.onLog(`joined '${label}', but ${e.message}`); } }
    return [label, "group"];
  }
  keyShare(label) { return this.keys.share(label); }
  keyDelete(label) { return this.keys.remove(label); }
  contactDel(name) { return this.keys.removeContact(name); }

  stats() {
    const r = this.radio, lim = (Protocol.profile.dutyCycle || 0) * 100;
    if (!r) return { dutyPct: 0, queue: 0, waitS: 0, airtimeS: 0, dutyLimitPct: lim };
    const wait = Math.max(r.limiter.waitTime(), r.queued() ? r.dutyWait(Protocol.profile.maxPayload) : 0);
    return { dutyPct: r.meter.dutyCycle() * 100, queue: r.queued(), waitS: wait, airtimeS: r.meter.totalMs() / 1000, dutyLimitPct: lim };
  }
}
