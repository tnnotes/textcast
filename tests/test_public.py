"""Public channel from other devices, soft listen-before-talk, and resending
private messages when the other person is back in range."""

import dataclasses
import os
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_core import FakeLA66  # noqa: E402
from test_node import deliver, make, wait_sent  # noqa: E402
import lora_text.la66 as L  # noqa: E402
import lora_text.node as N  # noqa: E402
from lora_text.la66 import Packet  # noqa: E402
from lora_text.protocol import AirProfile, decode, raw_text  # noqa: E402


def wait_for(cond, timeout=8.0):
    t = time.time()
    while not cond() and time.time() - t < timeout:
        time.sleep(0.05)
    return cond()


class RawTextTests(unittest.TestCase):
    def test_raw_text_rules(self):
        self.assertEqual(raw_text("hello".encode()), "hello")
        self.assertEqual(raw_text("Lan: chào cả nhà".encode()), "Lan: chào cả nhà")
        self.assertIsNone(raw_text(b"h"), "too short")
        self.assertIsNone(raw_text(b"\x00git: test"), "TextCast plain frames are decoded normally")
        self.assertIsNone(raw_text(b"ab\x01cd"), "control characters")
        self.assertIsNone(raw_text(b"\xff\xfeab"), "not UTF-8")
        self.assertIsNone(raw_text(b"   "), "blank")

    def test_long_handle_is_a_callsign(self):
        d = decode(b"\x00" + "Abcdefghijklmnop#K7QX: hi".encode())
        self.assertEqual(d.callsign, "Abcdefghijklmnop#K7QX")


class PublicFromOtherDevicesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.a, self.fa, self.ma, _ = make(self.tmp, "Tuan")

    def tearDown(self):
        self.a.stop()

    def heard(self, payload):
        self.fa.inject_rx(payload)
        time.sleep(0.6)
        return self.ma[-1] if self.ma else None

    def test_sketch_without_the_mode_byte(self):
        m = self.heard("heltec: xin chào".encode())
        self.assertEqual((m.kind, m.channel, m.sender, m.text), ("raw", "public", "heltec", "xin chào"))
        m = self.heard(b"just text")
        self.assertEqual((m.kind, m.channel, m.sender, m.text), ("raw", "public", None, "just text"))
        hist = [(x.kind, x.channel, x.sender, x.text) for x in self.a.history() if x.kind == "raw"]
        self.assertEqual(hist, [("raw", "public", "heltec", "xin chào"), ("raw", "public", None, "just text")])

    def test_text_that_looks_signed_needs_a_name(self):
        m = self.heard(b"Hello everyone")          # 'H' = a signed frame's first byte
        self.assertNotEqual(m.kind, "raw")
        m = self.heard(b"Heltec: hello")
        self.assertEqual((m.kind, m.sender, m.text), ("raw", "Heltec", "hello"))

    def test_with_the_mode_byte_it_is_plain(self):
        m = self.heard(b"\x00heltec: hi")
        self.assertEqual((m.kind, m.sender, m.text), ("plain", "heltec", "hi"))

    def test_my_name_has_its_tag(self):
        self.a.send("public", "hi")
        wait_sent(self.fa, 1)
        self.assertEqual(self.fa.sent[0], b"\x00" + f"{self.a.handle}: hi".encode())


class ListenBeforeTalkTests(unittest.TestCase):
    def radio(self):
        r = L.LA66Radio("fake", serial_obj=FakeLA66(),
                        profile=dataclasses.replace(AirProfile(), backoff_max_s=2.0))
        return r

    def test_hold_after_hearing(self):
        r = self.radio()
        now = time.monotonic()
        self.assertEqual(r.listen_hold(now), 0.0, "quiet channel: no hold")
        r.heard_at = time.monotonic()
        h = r.listen_hold(now)
        self.assertTrue(0.5 <= h <= 2.5, h)
        r.heard_at = time.monotonic() - 0.6
        self.assertEqual(r.listen_hold(now), 0.0, "guard (0.5 s) is over")
        r.heard_at = time.monotonic()
        self.assertEqual(r.listen_hold(now - L.LISTEN_MAX_HOLD), 0.0, "never held for ever")
        r._pending = {"payload": None}
        r.heard_at = -1e9
        self.assertGreater(r.listen_hold(now), 0.0, "a packet is arriving")

    def test_frame_waits_for_the_channel(self):
        fake = FakeLA66()
        r = L.LA66Radio("fake", serial_obj=fake,
                        profile=dataclasses.replace(AirProfile(), backoff_max_s=0.4, rate_per_s=100, burst=10))
        r.open()
        try:
            r.heard_at = time.monotonic()
            t = time.monotonic()
            r.send(b"\x00x: y")
            self.assertTrue(wait_for(lambda: fake.sent, 5))
            self.assertGreaterEqual(time.monotonic() - t, 0.1, "held for the guard (0.1 s) at least")
        finally:
            r.close()


class ResendWhenBackTests(unittest.TestCase):
    def setUp(self):
        self.saved = (N.RECEIPT_DELAY, N.RECEIPT_WAIT, N.AUTO_RESEND_GAP, N.AUTO_RESEND_DELAY)
        N.RECEIPT_DELAY, N.RECEIPT_WAIT, N.AUTO_RESEND_GAP, N.AUTO_RESEND_DELAY = (0.1, 0.2), 1.0, 0.5, (0.1, 0.2)
        self.tmp = tempfile.mkdtemp()
        self.a, self.fa, self.ma, _ = make(self.tmp, "Tuan")
        self.b, self.fb, self.mb, _ = make(self.tmp, "Lan")
        self.a.key_add(self.b.whoami()[1])
        self.b.key_add(self.a.whoami()[1])
        self.ch = "@" + self.b.handle

    def tearDown(self):
        N.RECEIPT_DELAY, N.RECEIPT_WAIT, N.AUTO_RESEND_GAP, N.AUTO_RESEND_DELAY = self.saved
        self.a.stop()
        self.b.stop()

    def test_resent_when_heard_and_then_delivered(self):
        m = self.a.send(self.ch, "are you back?")
        wait_sent(self.fa, 1)                              # Lan is out of range: nothing delivered
        self.assertTrue(wait_for(lambda: m.status == "unconfirmed", 6), m.status)
        time.sleep(0.6)
        self.b.send("public", "I'm back")                   # Lan talks in Public
        wait_sent(self.fb, 1)
        deliver(self.fb, self.fa)
        self.assertTrue(wait_for(lambda: len(self.fa.sent) >= 2, 8), "not resent")
        self.assertEqual(m.tries, 1)
        deliver(self.fa, self.fb, start=1)
        self.assertEqual([x.text for x in self.mb if x.kind == "direct"], ["are you back?"])
        self.assertTrue(wait_for(lambda: len(self.fb.sent) >= 2))   # her receipt
        deliver(self.fb, self.fa, start=1)
        self.assertTrue(wait_for(lambda: m.status == "delivered"), m.status)

    def test_not_resent_for_someone_else_or_too_often(self):
        m = self.a.send(self.ch, "hello?")
        wait_sent(self.fa, 1)
        self.assertTrue(wait_for(lambda: m.status == "unconfirmed", 6), m.status)
        self.fa.inject_rx(b"\x00Minh#ABCD: hi")             # someone else
        time.sleep(1.0)
        self.assertEqual(len(self.fa.sent), 1)
        m.tries = N.AUTO_RESEND_MAX
        self.fa.inject_rx(b"\x00" + f"{self.b.handle}: hi".encode())
        time.sleep(1.0)
        self.assertEqual(len(self.fa.sent), 1, "gave up after the last automatic try")


if __name__ == "__main__":
    unittest.main()
