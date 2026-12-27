<div align="center">
  <img src="docs/public/icon.png" alt="ICTC Photo Logo" width="120" style="border-radius: 24px">
  <h1>ICTC Photo</h1>
  <h3>Ứng dụng xem và quản lý ảnh hiện đại, nhanh, riêng tư trên PC (Windows)</h3>
  <p>
    <a href="https://github.com/huyictc-source/ictc-photo/releases"><img src="https://img.shields.io/github/v/release/huyictc-source/ictc-photo" alt="GitHub release"></a>
    <a href="https://github.com/huyictc-source/ictc-photo/releases"><img src="https://img.shields.io/github/downloads/huyictc-source/ictc-photo/total" alt="GitHub downloads"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg" alt="License"></a>
  </p>
</div>

**ICTC Photo** là ứng dụng xem và quản lý ảnh cục bộ (local-first) dành cho máy tính PC, phát triển bởi **ICTC**. Ứng dụng kết hợp lõi xử lý native bằng **Rust + Tauri 2** với giao diện hiện đại bằng **Vue 3 + Tailwind CSS**, hỗ trợ hơn 60 định dạng ảnh, RAW và video, tìm kiếm bằng AI ngay trên máy và tự động thông báo cập nhật phiên bản mới.

## Tính năng nổi bật

- **Mở ảnh trực tiếp từ Windows Explorer**: Đăng ký định dạng ảnh phổ biến (JPG, PNG, WebP, HEIC, AVIF, JXL, RAW, PSD...) để nhấp đúp mở nhanh bằng ICTC Photo.
- **Giao diện hiện đại, mặc định Tiếng Việt**: Hỗ trợ chế độ sáng/tối, nhiều kiểu hiển thị (Lưới, Dải phim, Bản đồ, So sánh 4 khung ảnh kèm biểu đồ Histogram).
- **Trình chiếu (Slideshow) & Đặt làm hình nền Windows nhanh**: Hỗ trợ nhiều hiệu ứng chuyển cảnh mượt mà và đặt ảnh làm hình nền desktop chỉ bằng 1 cú nhấp chuột.
- **Quản lý thư mục trực tiếp, không cần tải lên đám mây**: Giữ nguyên cấu trúc thư mục ảnh của bạn, hỗ trợ đồng bộ metadata EXIF/IPTC/XMP, tìm ảnh trùng lặp, gộp cặp RAW + JPEG.
- **Tìm kiếm AI & Nhận diện khuôn mặt cục bộ**: Tìm ảnh theo mô tả, tìm ảnh tương tự và gom nhóm khuôn mặt hoàn toàn trên thiết bị bằng ONNX Runtime (DirectML trên Windows).
- **Chỉnh sửa & Ghép ảnh (Collage) tích hợp**: Cắt, xoay, cân chỉnh góc, thay đổi kích thước, điều chỉnh màu sắc và tạo ảnh ghép nhiều bố cục.
- **Tự động cập nhật (Auto-Update)**: Tự động kiểm tra phiên bản mới từ GitHub Releases, xác thực chữ ký số an toàn, tải và cài đặt cập nhật ngay trong ứng dụng.

## Tải và cài đặt (Windows)

Tải bộ cài đặt `.exe` (khuyên dùng) hoặc `.msi` tại mục [GitHub Releases](https://github.com/huyictc-source/ictc-photo/releases):

| Nền tảng | Bộ cài đặt `.exe` (Khuyên dùng) | Bộ cài đặt `.msi` | Ghi chú |
| :-- | :-- | :-- | :-- |
| **Windows 10/11 (x64)** | `ICTC.Photo_<version>_x64-setup.exe` | `ICTC.Photo_<version>_x64_en-US.msi` | Phổ biến cho hầu hết PC/Laptop Intel & AMD |
| **Windows 10/11 (ARM64)** | `ICTC.Photo_<version>_arm64-setup.exe` | `ICTC.Photo_<version>_arm64_en-US.msi` | Dành cho PC chạy chip ARM (Snapdragon) |

Sau khi cài đặt, mỗi khi có phiên bản mới được phát hành trên GitHub Releases, **ICTC Photo** sẽ tự động thông báo để người dùng cập nhật nhanh chóng.

## Phát triển & Đóng gói từ mã nguồn

Yêu cầu: Node.js 20+, pnpm 9+, Rust stable, MSVC Build Tools (Windows), CMake, NASM.

```powershell
# 1. Clone mã nguồn kèm submodules
git clone --recursive https://github.com/huyictc-source/ictc-photo.git
cd ictc-photo

# 2. Tải AI models và FFmpeg sidecar
.\scripts\download_models.ps1
.\scripts\download_ffmpeg_sidecar.ps1

# 3. Cài đặt dependencies frontend
cd src-vite
pnpm install
cd ..

# 4. Chạy chế độ phát triển
cargo tauri dev
```

### Phát hành phiên bản mới (GitHub Actions tự động)

Mỗi khi bạn đẩy một git tag dạng `v*` (ví dụ `git tag v1.0.0 && git push origin v1.0.0`), GitHub Actions sẽ tự động:
1. Build gói cài đặt Windows MSI (`x64` và `arm64`).
2. Ký gói cập nhật bằng khóa `TAURI_SIGNING_PRIVATE_KEY`.
3. Tạo tệp `latest.json` chứa thông tin phiên bản, URL tải và chữ ký.
4. Xuất bản lên GitHub Releases để toàn bộ người dùng **ICTC Photo** nhận thông báo cập nhật tự động.

## Ghi nhận & Giấy phép

**ICTC Photo** được phát triển dựa trên dự án mã nguồn mở [Lap](https://github.com/julyx10/lap) của tác giả `julyx10`, tuân thủ giấy phép **GPL-3.0-or-later**. Xem chi tiết tại [LICENSE](LICENSE) và [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
