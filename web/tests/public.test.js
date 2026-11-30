// Public channel from other devices, soft listen-before-talk, resend when back in range.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const TC = require("../textcast-core.js");
const { MemoryStore } = require("./helpers.js");
const { Node, Protocol, Settings, Hardware, Bytes, La66Radio } = TC;

const hw = Hardware.load(null);
Protocol.setHardwareLimits(hw.maxPayload, hw.firmwareOverhead);
Protocol.applyProfile(Settings.buildProfile({ region: "AS923-2" }));
Node.RECEIPT_DELAY = [0.02, 0.05];
Node.RECEIPT_WAIT = 0.2;
Node.AUTO_RESEND_GAP = 0.1;
Node.AUTO_RESEND_DELAY = [0.02, 0.05];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function make(nick) {
  const node = new Node(new MemoryStore(), `keys-${nick}.json`, nick, null, `log-${nick}.json`, { logSaveDelayMs: 0 });
  const air = [];
  let job = 0;
  node.radio = { send(f) { air.push(f); return ++job; }, close() {}, queued: () => 0 };
  node.msgs = [];
  node.onMsg = (m) => node.msgs.push(m);
  return { node, air, tx(ok = true) { node._onTx({ jobId: job, ok }); } };
}
const hear = (to, frame) => to.node._onPacket({ payload: frame, rssi: -80, snr: 7, t: Date.now() / 1000 });

test("raw text rules", () => {
  assert.equal(Protocol.rawText(Bytes.utf8("hello")), "hello");
  assert.equal(Protocol.rawText(Bytes.utf8("Lan: chào cả nhà")), "Lan: chào cả nhà");
  assert.equal(Protocol.rawText(Bytes.utf8("h")), null);
  assert.equal(Protocol.rawText(new Uint8Array([0, 0x67, 0x69])), null);
  assert.equal(Protocol.rawText(new Uint8Array([0x61, 0x62, 1, 0x63])), null);
  assert.equal(Protocol.rawText(new Uint8Array([0xff, 0xfe, 0x61, 0x62])), null);
  const d = Protocol.decode(Bytes.concat(new Uint8Array([0]), Bytes.utf8("Abcdefghijklmnop#K7QX: hi")));
  assert.equal(d.callsign, "Abcdefghijklmnop#K7QX");
});

test("text from a device without TextCast", async () => {
  const a = make("Tuan");
  hear(a, Bytes.utf8("heltec: xin chào"));
  hear(a, Bytes.utf8("just text"));
  hear(a, Bytes.utf8("Hello everyone"));           // looks like a signed frame: needs a name
  hear(a, Bytes.utf8("Heltec: hello"));
  const got = a.node.msgs.map((m) => [m.kind, m.channel, m.sender, m.text]);
  assert.deepEqual(got[0], ["raw", "public", "heltec", "xin chào"]);
  assert.deepEqual(got[1], ["raw", "public", null, "just text"]);
  assert.notEqual(got[2][0], "raw");
  assert.deepEqual(got[3], ["raw", "public", "Heltec", "hello"]);
  assert.deepEqual(a.node.history().filter((m) => m.kind === "raw").map((m) => m.text), ["xin chào", "just text", "hello"]);
  await a.node.stop();
});

test("my public name has its tag", async () => {
  const a = make("Tuan");
  a.node.send("public", "hi");
  assert.equal(Bytes.utf8Lenient(a.air[0].slice(1)), `${a.node.handle}: hi`);
  a.node.publicTag = false;
  a.node.send("public", "hi");
  assert.equal(Bytes.utf8Lenient(a.air[1].slice(1)), "Tuan: hi");
  await a.node.stop();
});

test("soft listen-before-talk holds after a packet", () => {
  const r = new La66Radio({ write: async () => {}, close: async () => {} });
  const now = performance.now() / 1000;
  r.queuedAt = now;
  assert.equal(r.listenHold(), 0, "quiet channel");
  r.heardAt = performance.now() / 1000;
  const h = r.listenHold();
  assert.ok(h >= 0.5 && h <= 2.5, String(h));
  r.queuedAt = now - 11;
  assert.equal(r.listenHold(), 0, "never held for ever");
  r.queuedAt = now; r.heardAt = -1e9; r.pending = { payload: null };
  assert.ok(r.listenHold() > 0, "a packet is arriving");
});

test("unconfirmed private message is resent when they are heard", async () => {
  const a = make("Tuan"), b = make("Lan");
  a.node.keyAdd(b.node.keys.lid()); b.node.keyAdd(a.node.keys.lid());
  const m = a.node.send("@" + b.node.handle, "are you back?");
  a.tx();                                          // Lan is out of range
  await sleep(350);
  assert.equal(m.status, "unconfirmed");
  hear(a, Bytes.concat(new Uint8Array([0]), Bytes.utf8("Minh#ABCD: hi")));   // someone else
  await sleep(120);
  assert.equal(a.air.length, 1);
  b.node.send("public", "I'm back");
  hear(a, b.air[0]);
  await sleep(120);
  assert.equal(a.air.length, 2, "resent");
  assert.equal(m.tries, 1);
  a.tx();
  hear(b, a.air[1]);
  await sleep(120);
  hear(a, b.air[1]);                               // her receipt
  assert.equal(m.status, "delivered");
  await a.node.stop(); await b.node.stop();
});

test("gives up after the last automatic try", async () => {
  const a = make("Tuan"), b = make("Lan");
  a.node.keyAdd(b.node.keys.lid()); b.node.keyAdd(a.node.keys.lid());
  const m = a.node.send("@" + b.node.handle, "hello?");
  a.tx();
  await sleep(350);
  m.tries = Node.AUTO_RESEND_MAX;
  hear(a, Bytes.concat(new Uint8Array([0]), Bytes.utf8(`${b.node.handle}: hi`)));
  await sleep(120);
  assert.equal(a.air.length, 1);
  await a.node.stop(); await b.node.stop();
});
