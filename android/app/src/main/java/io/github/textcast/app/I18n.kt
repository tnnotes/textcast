package io.github.textcast.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.TextView
import java.io.File
import java.util.Locale

/**
 * Languages: English (built in) and Vietnamese. The texts in the code and in
 * res/values are English; tr() gives the Vietnamese text when Vietnamese is on.
 * The choice is "system" (follow the phone), "en" or "vi", kept in lang.txt.
 */
object I18n {
    val LANGS = linkedMapOf("en" to "English", "vi" to "Tiếng Việt")
    @Volatile var lang = "en"
        private set

    private fun file(ctx: Context) = File(ctx.applicationContext.filesDir, "lang.txt")

    /** The saved choice: system, en or vi. */
    fun choice(ctx: Context): String =
        try { file(ctx).takeIf { it.exists() }?.readText()?.trim()?.takeIf { it in LANGS || it == "system" } ?: "system" }
        catch (e: Exception) { "system" }

    fun update(ctx: Context) {
        val c = choice(ctx)
        lang = if (c == "system") (if (Locale.getDefault().language == "vi") "vi" else "en") else c
    }

    fun choose(ctx: Context, value: String) {
        try { file(ctx).writeText(value) } catch (e: Exception) { }
        update(ctx)
    }

    fun tr(s: String, vararg args: Any?): String {
        var t = if (lang == "vi") VI[s] ?: s else s
        args.forEachIndexed { i, a -> t = t.replace("{$i}", a?.toString() ?: "") }
        return t
    }

    /** Translate the texts and hints of a view tree made from an XML layout. */
    fun translateTree(v: View?) {
        if (v == null || lang == "en") return
        if (v is TextView) {
            if (v !is EditText) v.text?.toString()?.takeIf { it.isNotEmpty() }?.let { v.text = tr(it) }
            v.hint?.toString()?.takeIf { it.isNotEmpty() }?.let { v.hint = tr(it) }
        }
        v.contentDescription?.toString()?.let { v.contentDescription = tr(it) }
        if (v is ViewGroup) for (i in 0 until v.childCount) translateTree(v.getChildAt(i))
    }

    private val VI: Map<String, String> = hashMapOf(
        // resources (res/values/strings.xml)
        "Radio settings" to "Cài đặt radio",
        "Identity" to "Danh tính",
        "Nick (1–16 characters)" to "Tên (1–16 ký tự)",
        "Passphrase" to "Mật khẩu",
        "Passphrase again" to "Nhập lại mật khẩu",
        "No passphrase (lab only)" to "Không mật khẩu (chỉ để thử nghiệm)",
        "Radio module" to "Module radio",
        "Settings" to "Cài đặt",
        "Start" to "Bắt đầu",
        "Send" to "Gửi",
        "Signed" to "Đã ký",
        "Message" to "Tin nhắn",
        "Apply" to "Áp dụng",
        "Cancel" to "Hủy",
        "OK" to "OK",
        "Keys and groups" to "Khóa và nhóm",
        "Add a key string…" to "Thêm chuỗi khóa…",
        "My identity" to "Danh tính của tôi",
        "People (private messages)" to "Mọi người (tin nhắn riêng)",
        "Lock" to "Khóa",
        "Unlock" to "Mở khóa",
        "Back up identity (.ltid)…" to "Sao lưu danh tính (.ltid)…",
        "Change passphrase…" to "Đổi mật khẩu…",
        "Log out" to "Đăng xuất",
        "Radio connection" to "Kết nối radio",
        "New chat" to "Trò chuyện mới",
        "My number" to "Số của tôi",
        "Let people find me by number" to "Cho người khác tìm tôi bằng số",
        "Groups and channels" to "Nhóm và kênh",
        "Info" to "Thông tin",
        "Radio log" to "Nhật ký radio",
        "Language" to "Ngôn ngữ",
        // chat
        "Today" to "Hôm nay",
        "Yesterday" to "Hôm qua",
        "Plug the radio in first" to "Hãy cắm radio trước",
        "Sending it again…" to "Đang gửi lại…",
        "🔒 Messages to {0} are private: only {0}'s device can read them." to "🔒 Tin nhắn gửi {0} là riêng tư: chỉ máy của {0} đọc được.",
        "✓✓ means {0}'s device got the message." to "✓✓ nghĩa là máy của {0} đã nhận.",
        "📢 Everyone within radio range can read what you write here." to "📢 Mọi người trong vùng sóng đều đọc được những gì bạn viết ở đây.",
        "🔒 Only members of {0} can read messages here." to "🔒 Chỉ thành viên của {0} đọc được tin nhắn ở đây.",
        "Your channel: you post, people with its string read." to "Kênh của bạn: bạn đăng, người có chuỗi kênh đọc.",
        "You can read this channel but not post to it." to "Bạn đọc được kênh này nhưng không đăng được.",
        "Public" to "Công khai",
        "Everyone nearby can read" to "Mọi người ở gần đều đọc được",
        "🔒 Private" to "🔒 Riêng tư",
        "🔒 Group" to "🔒 Nhóm",
        "Your channel" to "Kênh của bạn",
        "Channel · read only" to "Kênh · chỉ đọc",
        "Message everyone nearby" to "Nhắn cho mọi người ở gần",
        "Private message" to "Tin nhắn riêng",
        "{0} / {1} bytes - too long for one radio message" to "{0} / {1} byte - quá dài cho một tin radio",
        "{0} / {1} bytes" to "{0} / {1} byte",
        "Reconnecting the radio…" to "Đang kết nối lại radio…",
        "No radio · plug it in to send" to "Chưa có radio · cắm vào để gửi",
        "Radio unplugged · plug it back in" to "Đã rút radio · cắm lại để dùng",
        "{0} waiting to send" to "{0} tin đang chờ gửi",
        " (about {0} s)" to " (khoảng {0} giây)",
        "Too long for one radio message: shorten it" to "Quá dài cho một tin radio: hãy rút gọn",
        "Signal {0} dBm" to "Tín hiệu {0} dBm",
        "{0} bytes" to "{0} byte",
        " · {0} ms on air" to " · {0} ms trên sóng",
        "From a device without TextCast" to "Từ thiết bị không dùng TextCast",
        "✓ sent with a key you hold" to "✓ gửi bằng khóa bạn đang giữ",
        "Copy text" to "Chép chữ",
        "Details" to "Chi tiết",
        "Send again" to "Gửi lại",
        "TextCast number {0}" to "Số TextCast {0}",
        "✓ Added with their identity string." to "✓ Đã thêm bằng chuỗi danh tính.",
        "Added by number. To be sure it's really them, check the number with them." to "Đã thêm bằng số. Để chắc đúng người, hãy kiểm tra số với họ.",
        "Name on the radio: {0}" to "Tên trên sóng: {0}",
        "Rename" to "Đổi tên",
        "Delete" to "Xóa",
        "Delete {0}" to "Xóa {0}",
        "Remove this person? You can add them again with their number." to "Xóa người này? Bạn có thể thêm lại bằng số của họ.",
        "Close" to "Đóng",
        "Everyone within radio range, with TextCast on the same settings, reads the Public chat. Don't write anything private here: use a private chat (+ and their number)." to
            "Mọi người trong vùng sóng, dùng TextCast với cùng cài đặt, đều đọc được kênh Công khai. Đừng viết gì riêng tư ở đây: hãy nhắn riêng (+ và số của họ).",
        "You appear as {0}." to "Bạn hiện với tên {0}.",
        "Other LoRa devices can join Public too, without TextCast: same radio settings, and the text sent as 0x00 + \"nick: text\"." to
            "Thiết bị LoRa khác cũng vào được kênh Công khai mà không cần TextCast: cùng cài đặt radio, và gửi chữ dạng 0x00 + \"nick: text\".",
        "Name" to "Tên",
        "Save" to "Lưu",
        "unverified" to "chưa xác minh",
        "unknown device" to "thiết bị lạ",
        "not TextCast" to "không phải TextCast",
        "not delivered · tap to resend" to "chưa nhận · chạm để gửi lại",
        "not sent · tap to resend" to "chưa gửi · chạm để gửi lại",
        "not sent" to "chưa gửi",
        // chat list
        "🔒 Locked · tap to unlock" to "🔒 Đã khóa · chạm để mở khóa",
        "radio check: " to "kiểm tra radio: ",
        "🔒 locked" to "🔒 đã khóa",
        "My number {0}" to "Số của tôi {0}",
        "● Radio on · {0} waiting" to "● Radio đang bật · {0} đang chờ",
        "● Radio on · {0} MHz · SF{1}" to "● Radio đang bật · {0} MHz · SF{1}",
        "Everyone nearby" to "Mọi người ở gần",
        "Private chat · tap to write" to "Trò chuyện riêng · chạm để viết",
        "Group" to "Nhóm",
        "Channel" to "Kênh",
        "You: " to "Bạn: ",
        "e.g. 512 384 9076" to "ví dụ: 512 384 9076",
        "Type their TextCast number. Your phone asks nearby devices who has it." to "Nhập số TextCast của họ. Điện thoại sẽ hỏi các máy ở gần ai có số đó.",
        "Save as" to "Lưu với tên",
        "Find" to "Tìm",
        "More…" to "Thêm…",
        "Looking for {0} nearby… (up to 10 s)" to "Đang tìm {0} ở gần… (tối đa 10 giây)",
        "Found {0} nearby. Save them as:" to "Đã tìm thấy {0} ở gần. Lưu với tên:",
        "Add and chat" to "Thêm và nhắn tin",
        "⚠ Two different devices answered for this number ({0}). Someone may be pretending: add the person with their identity string instead (More…)." to
            "⚠ Có hai thiết bị khác nhau trả lời cho số này ({0}). Có thể ai đó đang giả mạo: hãy thêm người này bằng chuỗi danh tính (Thêm…).",
        "Nobody answered for {0}. Check the number. They need TextCast open with the radio plugged in, within range." to
            "Không ai trả lời cho số {0}. Kiểm tra lại số. Họ cần mở TextCast, cắm radio và ở trong vùng sóng.",
        "Plug the radio in first: the search goes over the radio." to "Hãy cắm radio trước: việc tìm kiếm đi qua sóng radio.",
        "Paste an identity string or a group invite" to "Dán chuỗi danh tính hoặc lời mời vào nhóm",
        "New group" to "Nhóm mới",
        "Your TextCast number" to "Số TextCast của bạn",
        "People nearby add you with it (+ on their phone)." to "Người ở gần thêm bạn bằng số này (+ trên điện thoại họ).",
        "Finding you by number is switched off." to "Đang tắt tìm bạn bằng số.",
        "Me" to "Tôi",
        "Copy" to "Chép",
        "Copied" to "Đã chép",
        "Identity string" to "Chuỗi danh tính",
        "Change passphrase" to "Đổi mật khẩu",
        "Passphrase changed" to "Đã đổi mật khẩu",
        "Stop listening and close the identity?" to "Ngừng nghe và đóng danh tính?",
        "not for you" to "không phải cho bạn",
        "public" to "công khai",
        "sent" to "đã gửi",
        "heard" to "nghe được",
        "Nothing heard yet." to "Chưa nghe được gì.",
        "Wrong passphrase" to "Sai mật khẩu",
        "Back up identity" to "Sao lưu danh tính",
        "The file is protected with this passphrase. Move, don't clone: use the identity on one device at a time." to
            "Tệp được bảo vệ bằng mật khẩu này. Chuyển, đừng nhân bản: mỗi lúc chỉ dùng danh tính trên một thiết bị.",
        "Identity backed up" to "Đã sao lưu danh tính",
        "Backup failed: {0}" to "Sao lưu không được: {0}",
        "New passphrase (4+ characters)" to "Mật khẩu mới (từ 4 ký tự)",
        "Again" to "Nhập lại",
        "at least 4 characters" to "ít nhất 4 ký tự",
        "the two passphrases differ" to "hai mật khẩu không khớp",
        // groups, channels, people
        "+ New group" to "+ Nhóm mới",
        "+ New stream (you post, followers read)" to "+ Kênh phát mới (bạn đăng, người theo dõi đọc)",
        "+ Add a key string…" to "+ Thêm chuỗi khóa…",
        "Share…" to "Chia sẻ…",
        "Share the key string" to "Chia sẻ chuỗi khóa",
        "Announce me to the group" to "Báo cho nhóm biết tôi đã vào",
        "Add a member by handle…" to "Thêm thành viên bằng tên đầy đủ…",
        "Anyone with this string can read and post in the group. Share it only with members." to "Ai có chuỗi này đều đọc và đăng được trong nhóm. Chỉ chia sẻ với thành viên.",
        "Followers can read your stream. The string is signed with your identity." to "Người theo dõi đọc được kênh của bạn. Chuỗi được ký bằng danh tính của bạn.",
        "This string lets others follow the same stream." to "Chuỗi này cho người khác theo dõi cùng kênh.",
        "Announcing yourself to {0}" to "Đang báo cho {0} biết bạn đã vào",
        "Handle, e.g. Lan#P2MD" to "Tên đầy đủ, ví dụ: Lan#P2MD",
        "Add member to {0}" to "Thêm thành viên vào {0}",
        "Members announce themselves when they join; add by hand only if needed." to "Thành viên tự báo khi vào nhóm; chỉ thêm tay khi cần.",
        "type a handle" to "hãy nhập tên đầy đủ",
        "Delete this key from your identity? You can add it again only with its key string." to "Xóa khóa này khỏi danh tính? Chỉ thêm lại được bằng chuỗi khóa của nó.",
        "Group name (one word)" to "Tên nhóm (một từ)",
        "Members share one key; anyone holding the group string can read and post." to "Thành viên dùng chung một khóa; ai có chuỗi nhóm đều đọc và đăng được.",
        "Create" to "Tạo",
        "Group created" to "Đã tạo nhóm",
        "Send this string to the members (in person, chat or QR)." to "Gửi chuỗi này cho các thành viên (gặp trực tiếp, nhắn tin hoặc QR).",
        "Stream name (one word)" to "Tên kênh (một từ)",
        "New stream" to "Kênh phát mới",
        "You post, followers read. Your posts are sealed; followers need the stream string." to "Bạn đăng, người theo dõi đọc. Bài đăng được niêm phong; người theo dõi cần chuỗi kênh.",
        "Stream created" to "Đã tạo kênh",
        "Give this string to your followers." to "Đưa chuỗi này cho người theo dõi.",
        "Paste lts3:…, ltg2:… or lid1:…" to "Dán lts3:…, ltg2:… hoặc lid1:…",
        "Name (optional)" to "Tên (không bắt buộc)",
        "Add a key string" to "Thêm chuỗi khóa",
        "A group string joins the group, a stream string follows a stream, an identity string saves a contact." to
            "Chuỗi nhóm để vào nhóm, chuỗi kênh để theo dõi kênh, chuỗi danh tính để lưu liên hệ.",
        "Add" to "Thêm",
        "{0} added" to "Đã thêm {0}",
        "Send {0} a private message now? They need your identity string too." to "Nhắn riêng cho {0} ngay? Họ cũng cần chuỗi danh tính của bạn.",
        "Message {0}" to "Nhắn {0}",
        "Joined group {0}" to "Đã vào nhóm {0}",
        "Following {0}" to "Đang theo dõi {0}",
        "Fingerprint {0}" to "Dấu vân tay {0}",
        "Compare the fingerprint in person before trusting a key." to "Hãy so dấu vân tay khi gặp trực tiếp trước khi tin một khóa.",
        "+ Add a person (paste their lid1: string)" to "+ Thêm người (dán chuỗi lid1: của họ)",
        "Share my identity string" to "Chia sẻ chuỗi danh tính của tôi",
        "People" to "Mọi người",
        "Send a private message" to "Nhắn riêng",
        "Remove this person? You can add them again with their identity string." to "Xóa người này? Bạn có thể thêm lại bằng chuỗi danh tính của họ.",
        // login
        "USB permission was refused" to "Quyền dùng USB bị từ chối",
        "(no passphrase)" to "(không mật khẩu)",
        "+ New identity" to "+ Danh tính mới",
        "Import from file…" to "Nhập từ tệp…",
        "Connect later (plug it in anytime)" to "Kết nối sau (cắm vào lúc nào cũng được)",
        "Choose a passphrase (4+ characters)" to "Chọn mật khẩu (từ 4 ký tự)",
        "New passphrase to protect it (optional)" to "Mật khẩu mới để bảo vệ (không bắt buộc)",
        "type a nick" to "hãy nhập tên",
        "an identity called '{0}' already exists" to "đã có danh tính tên '{0}'",
        "the passphrase needs at least 4 characters" to "mật khẩu cần ít nhất 4 ký tự",
        "choose an identity" to "hãy chọn danh tính",
        "type your passphrase" to "hãy nhập mật khẩu",
        "Allow TextCast to use the USB device…" to "Hãy cho phép TextCast dùng thiết bị USB…",
        "Unlocking and checking the radio (a few seconds)…" to "Đang mở khóa và kiểm tra radio (vài giây)…",
        "Unlocking…" to "Đang mở khóa…",
        "Type your passphrase" to "Hãy nhập mật khẩu",
        "Cannot read the file: {0}" to "Không đọc được tệp: {0}",
        "Not a TextCast identity file" to "Không phải tệp danh tính TextCast",
        "Passphrase of the file" to "Mật khẩu của tệp",
        "Import identity" to "Nhập danh tính",
        "Move, don't clone: stop using this identity on the other device." to "Chuyển, đừng nhân bản: ngừng dùng danh tính này trên thiết bị kia.",
        "Import" to "Nhập",
        "Opening the identity file…" to "Đang mở tệp danh tính…",
        "The file has no nick" to "Tệp không có tên",
        "Wrong passphrase for that file" to "Sai mật khẩu của tệp",
        "An identity called '{0}' already exists on this phone" to "Điện thoại này đã có danh tính tên '{0}'",
        "Imported {0}" to "Đã nhập {0}",
        // radio settings
        "Module" to "Module",
        "Import a module profile (.json)…" to "Nhập hồ sơ module (.json)…",
        "Preset" to "Mẫu cài đặt",
        "Region" to "Khu vực",
        "Radio (every node in a network must match)" to "Radio (mọi máy trong mạng phải giống nhau)",
        "Frequency (MHz)" to "Tần số (MHz)",
        "Spreading factor" to "Hệ số trải phổ",
        "Bandwidth" to "Băng thông",
        "Coding rate" to "Tỷ lệ mã hóa",
        "TX power (dBm)" to "Công suất phát (dBm)",
        "Preamble (symbols)" to "Preamble (ký hiệu)",
        "Limits" to "Giới hạn",
        "Max dwell time per packet (ms, or none)" to "Thời gian phát tối đa mỗi gói (ms, hoặc none)",
        "Duty cycle (% per hour, or none)" to "Chu kỳ phát (% mỗi giờ, hoặc none)",
        "Log: keep at most N messages (0 = all)" to "Nhật ký: giữ tối đa N tin (0 = tất cả)",
        "Log: delete messages older than N days (0 = never)" to "Nhật ký: xóa tin cũ hơn N ngày (0 = không xóa)",
        "Manual settings" to "Cài đặt tay",
        "Tested with TextCast." to "Đã thử với TextCast.",
        "Untested with TextCast." to "Chưa thử với TextCast.",
        "A module change takes effect at the next start." to "Đổi module có hiệu lực ở lần mở sau.",
        "Check the values: {0}" to "Kiểm tra lại các giá trị: {0}",
        "Cannot save: {0}" to "Không lưu được: {0}",
        "radio module set to {0} - it takes effect at the next start" to "đã chọn module radio {0} - có hiệu lực ở lần mở sau",
        "Applying to the radio…" to "Đang áp dụng cho radio…",
        "radio settings applied: {0}" to "đã áp dụng cài đặt radio: {0}",
        "radio settings applied with problems: {0}" to "đã áp dụng cài đặt radio nhưng có lỗi: {0}",
        "Module profile {0} added" to "Đã thêm hồ sơ module {0}",
        "Not a valid module profile" to "Hồ sơ module không hợp lệ",
        // service, session
        "{0} new" to "{0} tin mới",
        "Listening" to "Đang nghe",
        "{0} sent you a private message" to "{0} gửi bạn một tin nhắn riêng",
        "USB permission refused - the radio stays off" to "Quyền dùng USB bị từ chối - radio vẫn tắt",
        "radio not ready ({0}) - unplug it and plug it in again" to "radio chưa sẵn sàng ({0}) - hãy rút ra và cắm lại",
        "no radio yet - plug it in to send, TextCast connects by itself" to "chưa có radio - cắm vào để gửi, TextCast tự kết nối",
        "radio connected" to "radio đã kết nối",
        "radio connected, but: " to "radio đã kết nối, nhưng: ",
        "the radio is plugged in but could not be opened: {0}" to "radio đã cắm nhưng không mở được: {0}",
        "radio unplugged - plug it back in, TextCast reconnects by itself" to "đã rút radio - cắm lại là TextCast tự kết nối",
        // language
        "Use the phone's language" to "Theo ngôn ngữ điện thoại",
        // messages from the core
        "plug in the radio to send" to "hãy cắm radio để gửi",
        "plug in the radio: the search goes over the radio" to "hãy cắm radio: việc tìm kiếm đi qua sóng radio",
        "identity is locked - unlock first" to "danh tính đang khóa - hãy mở khóa trước",
        "identity is locked" to "danh tính đang khóa",
        "nick must be 1-16 characters, no spaces or : # , =" to "tên phải từ 1-16 ký tự, không có khoảng trắng hoặc : # , =",
        "a TextCast number has 10 digits" to "số TextCast có 10 chữ số",
        "that number has a typo (check digit does not match)" to "số này bị gõ sai (chữ số kiểm tra không khớp)",
        "that is your own number" to "đây là số của chính bạn",
        "paste a string starting with lts3:, ltg2: or lid1:" to "hãy dán chuỗi bắt đầu bằng lts3:, ltg2: hoặc lid1:",
        "this identity has no passphrase" to "danh tính này không có mật khẩu",
        "a name is needed" to "cần có tên",
    )
}

fun tr(s: String, vararg args: Any?): String = I18n.tr(s, *args)

/** A string resource, in the chosen language. */
fun Context.str(id: Int): String = tr(getString(id))

/** Pick English, Vietnamese or the phone's language; [done] redraws the screen. */
fun Activity.chooseLanguage(done: () -> Unit) {
    val keys = listOf("system") + I18n.LANGS.keys
    val names = listOf(tr("Use the phone's language")) + I18n.LANGS.values
    val now = keys.indexOf(I18n.choice(this)).coerceAtLeast(0)
    AlertDialog.Builder(this).setTitle(tr("Language") + " / Ngôn ngữ")
        .setItems(names.mapIndexed { i, n -> (if (i == now) "✓ " else "") + n }.toTypedArray()) { _, w ->
            I18n.choose(this, keys[w])
            done()
        }.show()
}
