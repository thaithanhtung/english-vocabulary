# Chrome Web Store Release Guide

## Listing

**Tên:** English Vocabulary Notebook

**Mô tả ngắn:** Lưu, dịch, phát âm và ôn tập từ vựng tiếng Anh ngay khi duyệt web.

**Mô tả chi tiết:**

English Vocabulary Notebook biến những từ mới bạn gặp trên web thành một bộ từ vựng cá nhân.
Bôi đen một từ, lưu cùng nghĩa, phiên âm, audio và câu ngữ cảnh; sau đó ôn lại bằng spaced
repetition, flashcard và quiz ngay trong Chrome Side Panel.

Tính năng chính:

- Lưu từ từ văn bản đang bôi đen, có loading, success và Undo.
- Dịch theo ngữ cảnh bằng AI tùy chọn, MyMemory miễn phí hoặc từ điển Anh–Anh.
- Audio Anh-Mỹ/Anh-Anh, tags, collections, search và infinite virtual list.
- Spaced repetition, quiz, streak, mục tiêu hằng ngày và lịch sử học.
- Classic/Liquid Glass, nhiều palette, dark mode và kiểm soát website hiển thị nút lưu.
- Mở nhanh bằng `Alt+Shift+E` trên Windows/Linux hoặc `Command+Shift+E` trên macOS.

## Permission justification

- `storage`: lưu Supabase session và profile settings để đồng bộ đăng nhập/cấu hình.
- `sidePanel`: cung cấp giao diện từ điển và học tập trong Chrome Side Panel.
- `<all_urls>` content script: phát hiện văn bản người dùng chủ động bôi đen. Người dùng có thể
  giới hạn domain trong Profile; extension không đọc form, mật khẩu hoặc nội dung khi không lưu từ.
- `https://*.supabase.co/*`: xác thực, lưu dữ liệu và gọi Edge Function dịch.
- `https://api.dictionaryapi.dev/*`: lấy nghĩa Anh–Anh, IPA và audio phát âm.

## Privacy form

- Không bán dữ liệu.
- Không dùng dữ liệu cho quảng cáo, credit scoring hoặc theo dõi ngoài chức năng chính.
- Dữ liệu người dùng: authentication information, website content do người dùng chủ động chọn,
  và user activity phục vụ tiến trình học.
- Privacy Policy phải được host ở một URL HTTPS công khai trước khi submit.

## Assets cần chuẩn bị

- Icon 128×128: `public/icon-128.png`.
- Ít nhất một screenshot 1280×800 hoặc 640×400 cho sidepanel.
- Screenshot gợi ý: lưu từ trên web, danh sách từ, quiz, thống kê và Liquid Glass dark mode.
- Promotional image nếu muốn: 440×280.

## Release checklist

1. Chạy phần migration mới trong `supabase/schema.sql`.
2. Deploy `translate-word` và kiểm tra secrets/rate limit.
3. Chạy `npm run verify`.
4. Chạy `npm run zip`.
5. Load `.output/chrome-mv3` ở chế độ Developer và test đăng nhập, lưu/Undo, sidebar refresh,
   phím tắt, domain allow/block, dark mode, audio, review và quiz.
6. Host `PRIVACY.md` thành URL HTTPS và điền Privacy Policy URL/Support URL.
7. Upload file ZIP trong `.output`, hoàn thành Data usage disclosure rồi submit review.
