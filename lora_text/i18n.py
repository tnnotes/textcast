"""
Languages for the terminal app: English (built in) and Vietnamese.

    from lora_text.i18n import tr, set_lang
    set_lang("vi")
    tr("Settings")                         -> "Cài đặt"
    tr("Found {0} nearby.", "Lan")         -> "Đã tìm thấy Lan ở gần."

A text without a translation stays in English. Messages that come from the
core (errors) go through tr() too, so the common ones are translated.
"""

from __future__ import annotations

import os

LANGS = {"en": "English", "vi": "Tiếng Việt"}
_lang = "en"


def set_lang(lang: str | None) -> str:
    global _lang
    _lang = lang if lang in LANGS else "en"
    return _lang


def lang() -> str:
    return _lang


def system_lang() -> str:
    """'vi' when the computer is set to Vietnamese, else 'en'."""
    for var in ("LC_ALL", "LC_MESSAGES", "LANG", "LANGUAGE"):
        v = os.environ.get(var, "")
        if v:
            return "vi" if v.lower().startswith("vi") else "en"
    return "en"


def tr(text: str, *args) -> str:
    t = VI.get(text, text) if _lang == "vi" else text
    for i, a in enumerate(args):
        t = t.replace("{%d}" % i, str(a))
    return t


VI: dict[str, str] = {
    # common
    "Copy": "Chép",
    "Close": "Đóng",
    "Cancel": "Hủy",
    "Quit": "Thoát",
    "Delete": "Xóa",
    "Settings": "Cài đặt",
    "Start": "Bắt đầu",
    "Public": "Công khai",
    "Group": "Nhóm",
    "Channel": "Kênh",
    "Contact": "Liên hệ",
    "Name": "Tên",
    "Help": "Trợ giúp",
    "Chats": "Trò chuyện",
    "Chat info": "Thông tin",
    "Copied.": "Đã chép.",
    "Copy failed.": "Chép không được.",
    "Copy failed - select the text.": "Chép không được - hãy bôi đen để chép.",
    "Copied. Share strings contain a secret - give them only to the right people.":
        "Đã chép. Chuỗi chia sẻ chứa khóa bí mật - chỉ đưa cho đúng người.",
    "Copy failed - select the text instead.": "Chép không được - hãy bôi đen để chép.",
    "Sure? Press again": "Chắc chưa? Bấm lần nữa",
    # chat list, chat
    "everyone nearby can read": "mọi người ở gần đều đọc được",
    "🔒 private": "🔒 riêng tư",
    "🔒 group · members only": "🔒 nhóm · chỉ thành viên",
    "your channel · followers read": "kênh của bạn · người theo dõi đọc",
    "channel · read-only": "kênh · chỉ đọc",
    "everything you receive": "mọi thứ bạn nhận",
    "packets you cannot decode": "gói tin không giải mã được",
    "everyone nearby": "mọi người ở gần",
    "private chat": "trò chuyện riêng",
    "group": "nhóm",
    "your channel": "kênh của bạn",
    "channel": "kênh",
    "You: ": "Bạn: ",
    "unknown device": "thiết bị lạ",
    "not TextCast": "không phải TextCast",
    "✓ not delivered · F8 resends": "✓ chưa nhận · F8 gửi lại",
    "! not sent": "! chưa gửi",
    " · F8 resends": " · F8 gửi lại",
    "private message to {0}": "tin nhắn riêng cho {0}",
    "read-only: only the owner posts here": "chỉ đọc: chỉ chủ kênh đăng ở đây",
    "message to {0}": "tin nhắn cho {0}",
    " (signed: readable by everyone)": " (đã ký: ai cũng đọc được)",
    "message to everyone nearby": "nhắn cho mọi người ở gần",
    "connecting…": "đang kết nối…",
    "{0} / {1} bytes - too long for one radio message": "{0} / {1} byte - quá dài cho một tin radio",
    "{0} / {1} bytes": "{0} / {1} byte",
    "sent  ": "gửi  ",
    "heard ": "nghe ",
    "not for you": "không phải cho bạn",
    "public": "công khai",
    # top bar
    "(no nick)": "(chưa có tên)",
    "  LOCKED ": "  ĐÃ KHÓA ",
    "  no passphrase ": "  không mật khẩu ",
    "○ Radio unplugged - plug it back in": "○ Đã rút radio - cắm lại để dùng",
    "○ No radio - plug it in to send": "○ Chưa có radio - cắm vào để gửi",
    "Radio on · {0} MHz · SF{1}": "Radio đang bật · {0} MHz · SF{1}",
    "   {0} waiting": "   {0} đang chờ",
    " (about {0} s)": " (khoảng {0} giây)",
    # system lines
    "Starting…": "Đang khởi động…",
    "Opening {0} ({1})…": "Đang mở {0} ({1})…",
    "identity: {0}   log: {1}": "danh tính: {0}   nhật ký: {1}",
    "   (UNPROTECTED: no passphrase)": "   (KHÔNG BẢO VỆ: không mật khẩu)",
    "could not use {0}: {1}": "không dùng được {0}: {1}",
    "no radio yet: plug in the LA66 to send - TextCast connects by itself. Your number is {0}.":
        "chưa có radio: cắm LA66 vào để gửi - TextCast tự kết nối. Số của bạn là {0}.",
    "WARNING - LA66 configuration mismatch:": "CẢNH BÁO - cài đặt LA66 không khớp:",
    "check that this is the LA66 port and it runs the P2P firmware; F7 opens the radio settings":
        "kiểm tra đúng cổng LA66 và nó chạy firmware P2P; F7 mở cài đặt radio",
    "radio ready ({0} MHz · SF{1}). Your number is {2}. Ctrl+N adds a person, F1 helps.":
        "radio sẵn sàng ({0} MHz · SF{1}). Số của bạn là {2}. Ctrl+N để thêm người, F1 để xem trợ giúp.",
    "radio unplugged - plug it back in, TextCast reconnects by itself":
        "đã rút radio - cắm lại là TextCast tự kết nối",
    "radio connected ({0} MHz · SF{1})": "radio đã kết nối ({0} MHz · SF{1})",
    "radio back ({0} MHz · SF{1})": "radio đã cắm lại ({0} MHz · SF{1})",
    "radio back, but {0}": "radio đã cắm lại, nhưng {0}",
    "your TextCast number: {0}": "số TextCast của bạn: {0}",
    "unlocked": "đã mở khóa",
    "radio module set to {0} - it takes effect at the next start":
        "đã chọn module radio {0} - có hiệu lực ở lần mở sau",
    "saved: {0} {1} MHz SF{2}": "đã lưu: {0} {1} MHz SF{2}",
    "applying {0} {1} MHz SF{2} BW{3} to the LA66…": "đang áp dụng {0} {1} MHz SF{2} BW{3} cho LA66…",
    "WARNING - the LA66 did not take all settings:": "CẢNH BÁO - LA66 không nhận hết cài đặt:",
    "radio profile applied: {0}. Make sure every other node uses the same settings.":
        "đã áp dụng cài đặt radio: {0}. Mọi máy khác phải dùng cùng cài đặt.",
    "nothing to resend: every private message was confirmed": "không có gì để gửi lại: mọi tin nhắn riêng đã được xác nhận",
    "signed: readable by everyone, verifiable by key holders": "đã ký: ai cũng đọc được, người có khóa kiểm chứng được",
    "sealed: only key holders can read": "niêm phong: chỉ người có khóa đọc được",
    "no passphrase on this identity (--no-password)": "danh tính này không có mật khẩu (--no-password)",
    "unknown command {0} (F1 for help)": "lệnh không rõ {0} (F1 để xem trợ giúp)",
    "switch to a group channel first": "hãy chuyển sang một nhóm trước",
    "select a group, your stream or a followed stream first": "hãy chọn một nhóm, kênh của bạn hoặc kênh đang theo dõi trước",
    "Nothing heard yet.": "Chưa nghe được gì.",
    "Radio log (newest first)": "Nhật ký radio (mới nhất trước)",
    "Language: {0}. Restart TextCast to show everything in it.": "Ngôn ngữ: {0}. Mở lại TextCast để hiển thị toàn bộ.",
    # new chat
    "New chat": "Trò chuyện mới",
    "Their TextCast number": "Số TextCast của họ",
    "e.g. 512 384 9076": "ví dụ: 512 384 9076",
    "Find": "Tìm",
    "Save as": "Lưu với tên",
    "Add and chat": "Thêm và nhắn tin",
    "Or paste an identity string or a group invite": "Hoặc dán chuỗi danh tính hoặc lời mời vào nhóm",
    "Add": "Thêm",
    "Or start a group": "Hoặc tạo nhóm",
    "group name": "tên nhóm",
    "Create": "Tạo",
    "Found {0} nearby.": "Đã tìm thấy {0} ở gần.",
    "⚠ Two different devices answered for this number ({0}). Someone may be pretending: add the person with their identity string instead.":
        "⚠ Có hai thiết bị khác nhau trả lời cho số này ({0}). Có thể ai đó đang giả mạo: hãy thêm người này bằng chuỗi danh tính.",
    "Nobody answered for {0}. Check the number; they need TextCast running with the radio plugged in, within range.":
        "Không ai trả lời cho số {0}. Kiểm tra lại số; họ cần mở TextCast, cắm radio và ở trong vùng sóng.",
    "Looking for {0} nearby… (up to 10 s)": "Đang tìm {0} ở gần… (tối đa 10 giây)",
    "Group '{0}' created. Send this invite to the members": "Đã tạo nhóm '{0}'. Gửi lời mời này cho các thành viên",
    " (copied)": " (đã chép)",
    # chat info
    "TextCast number  {0}": "Số TextCast  {0}",
    "✓ added with their identity string": "✓ đã thêm bằng chuỗi danh tính",
    "Added by number. To be sure it's really them, check the number with them.":
        "Đã thêm bằng số. Để chắc đúng người, hãy kiểm tra số với họ.",
    "Name on the radio: {0}": "Tên trên sóng: {0}",
    "Everyone within radio range reads the Public chat. Don't write anything private here: use a private chat (Ctrl+N and their number).":
        "Mọi người trong vùng sóng đều đọc được kênh Công khai. Đừng viết gì riêng tư ở đây: hãy nhắn riêng (Ctrl+N và số của họ).",
    "Other LoRa devices can join Public too, without TextCast: same radio settings, and the text sent as 0x00 + \"nick: text\".":
        "Thiết bị LoRa khác cũng vào được kênh Công khai mà không cần TextCast: cùng cài đặt radio, và gửi chữ dạng 0x00 + \"nick: text\".",
    "You appear as {0}.": "Bạn hiện với tên {0}.",
    "Invite people with this string (it holds the key - share it only with them):":
        "Mời người khác bằng chuỗi này (chứa khóa - chỉ chia sẻ với họ):",
    "Followers need this string:": "Người theo dõi cần chuỗi này:",
    "Delete contact": "Xóa liên hệ",
    "Leave group": "Rời nhóm",
    "Delete channel": "Xóa kênh",
    "Unfollow": "Bỏ theo dõi",
    "Save name": "Lưu tên",
    # settings
    "Your TextCast number  ": "Số TextCast của bạn  ",
    "People nearby can add you with it (Ctrl+N on their side).": "Người ở gần có thể thêm bạn bằng số này (Ctrl+N bên họ).",
    "Let people find me by my number": "Cho người khác tìm tôi bằng số",
    "Copy number": "Chép số",
    "My identity string": "Chuỗi danh tính của tôi",
    "Radio settings": "Cài đặt radio",
    "Radio log": "Nhật ký radio",
    "Groups & channels": "Nhóm và kênh",
    "Lock": "Khóa",
    "Language": "Ngôn ngữ",
    # unlock
    "🔒 Locked": "🔒 Đã khóa",
    "Public messages keep arriving. Private messages are stored encrypted and appear when you unlock.":
        "Tin công khai vẫn tiếp tục đến. Tin nhắn riêng được lưu mã hóa và hiện ra khi bạn mở khóa.",
    "passphrase": "mật khẩu",
    "Unlock": "Mở khóa",
    # login
    "Automatic - use the radio when it is plugged in": "Tự động - dùng radio khi được cắm vào",
    "Other port… (type it)": "Cổng khác… (tự nhập)",
    "   (no passphrase)": "   (không mật khẩu)",
    "+ New identity": "+ Danh tính mới",
    "Identity": "Danh tính",
    "nick (1-16 characters, no spaces)": "tên (1-16 ký tự, không khoảng trắng)",
    "Passphrase": "Mật khẩu",
    "repeat the passphrase": "nhập lại mật khẩu",
    "No passphrase (lab only)": "Không mật khẩu (chỉ để thử nghiệm)",
    "Radio (you can plug it in later)": "Radio (có thể cắm vào sau)",
    "select the port": "chọn cổng",
    "e.g. /dev/cu.usbserial-0001 or COM5": "ví dụ: /dev/cu.usbserial-0001 hoặc COM5",
    "set a passphrase to protect it (optional)": "đặt mật khẩu để bảo vệ (không bắt buộc)",
    "repeat it": "nhập lại",
    "choose a passphrase (4+ characters, cannot be recovered)": "chọn mật khẩu (từ 4 ký tự, không khôi phục được)",
    "checking…": "đang kiểm tra…",
    "{0} (open Settings to choose another module)": "{0} (mở Cài đặt để chọn module khác)",
    # who am I, keys
    "Who am I": "Tôi là ai",
    "Handle        ": "Tên đầy đủ    ",
    "Fingerprint   ": "Dấu vân tay   ",
    "Your identity string - people add it as a contact (F2):": "Chuỗi danh tính của bạn - người khác thêm nó làm liên hệ (F2):",
    "To be sure it is really you, compare the fingerprint in person or by phone.":
        "Để chắc đúng là bạn, hãy so dấu vân tay khi gặp trực tiếp hoặc qua điện thoại.",
    # radio settings
    "Module": "Module",
    "Radio module": "Module radio",
    "Preset": "Mẫu cài đặt",
    "Region": "Khu vực",
    "Radio": "Radio",
    "Frequency": "Tần số",
    "Spreading factor": "Hệ số trải phổ",
    "Bandwidth": "Băng thông",
    "Coding rate": "Tỷ lệ mã hóa",
    "TX power": "Công suất phát",
    "Preamble": "Preamble",
    "symbols": "ký hiệu",
    "Limits": "Giới hạn",
    "Dwell limit": "Giới hạn thời gian phát",
    "Duty cycle": "Chu kỳ phát",
    "empty = no limit": "trống = không giới hạn",
    "Message log": "Nhật ký tin nhắn",
    "Keep messages": "Giữ số tin",
    "newest": "mới nhất",
    "Keep days": "Giữ số ngày",
    "days": "ngày",
    "0 = all": "0 = tất cả",
    "0 = forever": "0 = mãi mãi",
    "Every node must use the same radio settings. Presets are starting points, not legal advice: check your local rules and use the LA66 variant for your band.":
        "Mọi máy phải dùng cùng cài đặt radio. Mẫu cài đặt chỉ là điểm bắt đầu, không phải tư vấn pháp lý: hãy kiểm tra quy định địa phương và dùng loại LA66 đúng băng tần.",
    "Reset to preset": "Về mẫu cài đặt",
    "Apply": "Áp dụng",
    "Result": "Kết quả",
    "custom   set every value yourself": "tùy chỉnh   tự đặt từng giá trị",
    "Tested with TextCast.": "Đã thử với TextCast.",
    "Untested with TextCast. ": "Chưa thử với TextCast. ",
    "  A module change takes effect at the next start.": "  Đổi module có hiệu lực ở lần mở sau.",
    # errors from the core
    "plug in the radio to send": "hãy cắm radio để gửi",
    "plug in the radio: the search goes over the radio": "hãy cắm radio: việc tìm kiếm đi qua sóng radio",
    "identity is locked - unlock first": "danh tính đang khóa - hãy mở khóa trước",
    "wrong passphrase": "sai mật khẩu",
    "the two passphrases differ": "hai mật khẩu không khớp",
    "repeat the passphrase to protect this identity": "hãy nhập lại mật khẩu để bảo vệ danh tính này",
    "choose a passphrase of at least 4 characters": "hãy chọn mật khẩu ít nhất 4 ký tự",
    "nick must be 1-16 characters, no spaces or : # , =": "tên phải từ 1-16 ký tự, không có khoảng trắng hoặc : # , =",
    "a TextCast number has 10 digits": "số TextCast có 10 chữ số",
    "that number has a typo (check digit does not match)": "số này bị gõ sai (chữ số kiểm tra không khớp)",
    "that is your own number": "đây là số của chính bạn",
    "paste a string starting with lts3:, ltg2: or lid1:": "hãy dán chuỗi bắt đầu bằng lts3:, ltg2: hoặc lid1:",
    "type a name or paste a string first": "hãy nhập tên hoặc dán chuỗi trước",
}

HELP_VI = """[b]Trò chuyện[/b]
  Bên trái là danh sách trò chuyện; cuộc đang mở ở bên phải. Gõ ở dưới cùng
  rồi bấm Enter. Bấm chuột vào một cuộc trò chuyện, hoặc Esc rồi mũi tên và Enter.
  ◎ Công khai     mọi người ở gần đều đọc được
  ● một người     riêng tư: chỉ hai người; ✓✓ khi máy họ xác nhận
  ◆ một nhóm      chỉ thành viên đọc được
  ▲ / ▼           kênh phát bạn đăng / bạn theo dõi

[b]Thêm người[/b]
  Bấm Ctrl+N và nhập số TextCast của họ (họ xem số của mình ở F2). App của bạn
  hỏi các máy ở gần ai có số đó; khi họ trả lời, lưu lại và bắt đầu nhắn.
  Hai bên đều thêm nhau. Cũng có thể dán chuỗi danh tính (lid1:…),
  cách này chứng minh đúng là họ.

[b]Dấu tích[/b]
  🕓 đang chờ gửi    ✓ radio của bạn đã gửi    ✓✓ đã nhận (trò chuyện riêng)
  "chưa nhận": không có xác nhận trong 30 giây (ngoài vùng sóng, hoặc họ chưa
  thêm bạn). TextCast tự gửi lại khi nghe thấy họ; F8 gửi lại ngay.

[b]Radio[/b]
  Thanh trên cùng cho biết trạng thái. Nếu rút LA66 ra, cắm lại là TextCast
  tự kết nối. Cài đặt radio và nhật ký radio ở F2.

[b]Phím tắt[/b]
  Ctrl+N trò chuyện mới   F2 cài đặt   F3 thông tin   F8 gửi lại   F1 trợ giúp   Ctrl+Q thoát
  Esc danh sách           Alt+Lên / Alt+Xuống cuộc trước / sau   F5 khóa

[b]Lệnh gõ[/b]
  /add SỐ   /number   /resend   /lock   /radio   /log   /whoami   /help   /quit"""
