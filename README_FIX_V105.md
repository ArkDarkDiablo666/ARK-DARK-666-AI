# ARK AI V105 — Controlled Upgrade Loop

Một installer tích lũy V104, giữ 11 tab User, Workspace Admin, CSS/toast hiện có. V105 nối protected source snapshot → milestone → review → candidate hash → Draft PR → CI → staging → verified learning. Chỉ một job active; checkpoint, idempotency, dừng khi publish không rõ kết quả. Các công cụ dependency, benchmark, healing, canary/rollback tách riêng quyền. Không tự sửa quyền, CI, chính sách, secret hoặc production.

`python FIX_ARK_FULL_V105.py --check` / `python FIX_ARK_FULL_V105.py` / `--self-test` / `--docs manual` / `--docs env` / `--docs server`. Migration mới 0105_upgrade.sql, áp staging trước. Các tính năng phụ thuộc server mặc định chưa bật. Đọc phần V105 ở cuối ba tài liệu để cấu hình. Đây là cumulative patch, không phải checkout hoàn chỉnh. Cần repo nền, model/CI/staging/GitHub/VPS thực để nghiệm thu. Chưa tích hợp full production tự động. Các template CI chỉ được bật sau review và provision adapter, scanner và staging fixtures.
