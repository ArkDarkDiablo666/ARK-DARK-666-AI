# ARK_BROWSER_COMPILER_MULTI_REPO_V9_20261117

Phần mềm chạy code trong trình duyệt, không sử dụng Worker/Container backend.

## Nguồn, giấy phép
- Pyodide: https://github.com/pyodide/pyodide (MPL-2.0)
- esbuild: https://github.com/evanw/esbuild (MIT)
- SQLite WASM: https://github.com/sqlite/sqlite-wasm (Apache-2.0)
- fflate: https://github.com/101arrowz/fflate (MIT)
- v86: https://github.com/copy/v86 (BSD-2-Clause; BIOS/guest OS licenses separately)
- WASM-OJ: https://github.com/wasm-oj/forge (MIT source; toolchain terms differ; see THIRD_PARTY_NOTICES.md)

## Lưu ý bảo mật
Không chạy mã không đáng tin cậy trong phiên Admin. Pyodide/SQLite/WASM không bảo đảm cách ly như máy ảo OS.

## Triển khai
Chỉ upload file tĩnh trong thư mục gốc ARK AI lên Pages. Không cần deploy compiler/worker. Trang Compiler là /ark-browser-compiler-v9.html.

## Giới hạn
Cloudflare Pages cấm tệp tĩnh >25 MiB. Các WASM-OJ toolchain lớn sẽ bị bỏ qua có thông báo. Linux v86 cần BIOS/VGA BIOS/ISO do bạn tự cung cấp và chỉ giả lập x86 32-bit.
