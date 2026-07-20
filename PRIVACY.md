# Chính sách quyền riêng tư — English Vocabulary Notebook

Ngày hiệu lực: 19/07/2026

English Vocabulary Notebook giúp người dùng lưu và ôn tập từ vựng tiếng Anh khi duyệt web.
Extension không bán dữ liệu cá nhân và không sử dụng dữ liệu để quảng cáo hoặc theo dõi hành vi.

## Dữ liệu được xử lý

- Email và thông tin định danh tài khoản do Supabase Auth quản lý.
- Từ vựng, nghĩa, phiên âm, audio, tags, collections, lịch ôn và tiến trình học.
- Câu hoặc đoạn văn được chọn, URL, tiêu đề và domain nguồn khi người dùng chủ động lưu từ.
- Cài đặt giao diện, nguồn dịch, giọng phát âm và danh sách website cho phép/chặn.

## Mục đích sử dụng

Dữ liệu chỉ được dùng để cung cấp các chức năng lưu từ, dịch nghĩa, phát âm, đồng bộ,
ôn tập, quiz, thống kê tiến trình và tùy chỉnh trải nghiệm của chính người dùng.

## Dịch vụ bên thứ ba

- **Supabase:** xác thực, cơ sở dữ liệu, cache và Edge Function.
- **Dictionary API:** định nghĩa, phiên âm và audio tiếng Anh.
- **MyMemory:** dịch tiếng Việt miễn phí khi người dùng chọn chế độ tương ứng.
- **OpenAI:** chỉ được gọi khi người dùng chọn AI theo ngữ cảnh; API key được giữ trong
  Supabase secrets và không được gửi tới extension hoặc website đang mở.

Đoạn ngữ cảnh chỉ được gửi tới dịch vụ dịch khi người dùng chủ động lưu từ và chọn chế độ cần nó.

## Lưu trữ và bảo mật

Dữ liệu học tập được lưu trong dự án Supabase của ứng dụng và được bảo vệ bằng Row Level Security.
Cài đặt cần dùng nhanh được cache trong `chrome.storage.local`. Edge Function giới hạn tối đa
20 yêu cầu dịch mỗi phút cho mỗi tài khoản và cache kết quả để giảm việc gửi lặp lại.

## Quyền của extension

- `storage`: lưu phiên đăng nhập và cài đặt cục bộ.
- `sidePanel`: hiển thị từ điển và khu vực học tập trong Chrome Side Panel.
- Quyền truy cập Supabase và Dictionary API: đồng bộ dữ liệu, dịch và lấy thông tin từ điển.
- Content script trên website: chỉ đọc phần văn bản người dùng chủ động bôi đen để hiện nút lưu.

Người dùng có thể cấu hình extension chỉ hoạt động trên một danh sách domain hoặc loại trừ
các domain không mong muốn trong Profile & cài đặt.

## Xóa dữ liệu

Người dùng có thể xóa từng từ, dùng Hoàn tác ngay sau khi lưu, hoặc xóa tài khoản và dữ liệu
liên quan thông qua kênh hỗ trợ được công bố trên trang Chrome Web Store.

## Thay đổi chính sách

Khi chính sách thay đổi, ngày hiệu lực ở đầu tài liệu sẽ được cập nhật. Phiên bản mới sẽ được
công bố cùng bản phát hành extension.

## Liên hệ

Các yêu cầu về dữ liệu và quyền riêng tư được tiếp nhận qua Support URL của English Vocabulary
Notebook trên Chrome Web Store.
