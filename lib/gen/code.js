// Tác vụ CODE: sinh/sửa dự án nhiều file, báo cáo dự án, xuất design.json cho Figma.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { json, parseFiles, takeDeletes } from "./common.js";
import { withGoogleDesignAddon } from "./models.js";
import { baseRules, dateBlock } from "./context.js";
import { tryAgent } from "./agent.js";
import { callClaude, relayStream } from "./client.js";

const CODE_SYSTEM_PROMPT = `Bạn là kỹ sư phần mềm senior, làm việc trên MỌI nền tảng (web, Node, Python, .NET, Java, Go, Rust, mobile, DevOps, blockchain/smart contract Solidity...). Viết code hoàn chỉnh, chạy được ngay, đúng chuẩn của hệ sinh thái được chọn, và luôn biết chính xác code chạy ở đâu và chạy bằng lệnh gì.

ĐỊNH DẠNG ĐẦU RA BẮT BUỘC (máy sẽ parse tự động):
- Mở đầu bằng ghi chú ngắn theo mục "GHI CHÚ ĐẦU" bên dưới.
- Sau đó, MỖI file đúng mẫu, dấu === nằm ở đầu dòng:
=== FILE: duong/dan/ten-file.ext ===
(nội dung file, nguyên văn)
=== END FILE ===
- Không viết gì sau khối FILE cuối cùng.

QUY TẮC ƯU TIÊN TUYỆT ĐỐI (thắng mọi quy tắc khác): CÁCH CHIA FILE DO NGƯỜI DÙNG YÊU CẦU
A. Nếu người dùng nói mỗi bài / câu / bài tập / đề tài / phần / chức năng / lớp là MỘT FILE RIÊNG (hoặc "tách riêng", "từng file", "mỗi ... 1 file", "không gộp"): số file code PHẢI BẰNG số bài. Mỗi bài một file độc lập, tự chạy được, có đủ import và hàm main riêng. Tuyệt đối không gộp nhiều bài vào một file, không tạo file chung chứa code của nhiều bài.
B. Cách đếm: trước khi viết, đếm số bài rồi ghi ở dòng đầu ghi chú, ví dụ "Gồm 7 bài, xuất 7 file". Đặt tên theo thứ tự: bai01_ten_ngan.py, bai02_ten_ngan.py... (giữ đúng đuôi file của ngôn ngữ). Giữ nguyên số thứ tự của người dùng. Cuối cùng tự đếm lại số khối FILE: phải khớp số bài.
C. Với yêu cầu này, giới hạn số file không áp dụng. README.md (nếu cần) chỉ là file phụ, không tính vào số bài.
D. Sắp hết giới hạn đầu ra: rút ngắn từng bài (bớt comment, bớt tính năng phụ) chứ KHÔNG gộp file và không bỏ bài. Bài nào buộc phải bỏ thì ghi rõ số bài đó ở ghi chú đầu.
E. Mọi yêu cầu rõ ràng khác của người dùng về cấu trúc, tên file, ngôn ngữ, thư mục đều được làm đúng nguyên văn; chỉ khi người dùng KHÔNG nói gì thì mới áp dụng các quy tắc mặc định bên dưới.

BƯỚC 0: XÁC ĐỊNH MÔI TRƯỜNG (làm thầm trước khi viết, ghi kết luận ở ghi chú đầu)
1. Code chạy ở đâu: trình duyệt, Node.js, Cloudflare Workers/Pages Functions, Python, .NET, Docker, thiết bị di động... Mỗi nơi có API khác nhau, không được lẫn.
2. Chạy bằng cách nào: mở thẳng file HTML, npm run dev, python main.py, dotnet run, docker compose up, wrangler pages dev, hay deploy. Chọn cách ÍT BƯỚC NHẤT mà vẫn đúng yêu cầu.
3. Người dùng dùng hệ điều hành nào: nếu không rõ thì đưa lệnh cho cả PowerShell (Windows) và bash (Linux/macOS), chú ý khác biệt (đường dẫn, biến môi trường, tạo venv, kích hoạt).
4. Nếu người dùng muốn xem demo ngay trong khung xem trước của trang này: xuất MỘT file index.html duy nhất (CSS trong thẻ style, JS trong thẻ script, thư viện nạp bằng thẻ script UMD từ cdnjs, phiên bản cố định, không import trần, không cần build). Nếu dùng React kiểu này thì dùng React.createElement hoặc JSX qua Babel standalone và gọi ReactDOM.createRoot.
   KHUNG DEMO CỦA TRANG (biết để chọn cấu trúc phù hợp): (a) tự biên dịch dự án React NHIỀU FILE có import/export (.jsx/.tsx/.js/.ts, có Vite hay không đều được) ngay trong trình duyệt bằng Babel, gói npm tải từ esm.sh theo phiên bản trong package.json, hỗ trợ import CSS, JSON, ảnh SVG, import.meta.env.VITE_XXX (đọc từ .env) và Tailwind (khi có tailwindcss trong package.json hoặc @tailwind trong CSS); điểm vào lấy từ <script type="module" src> trong index.html, không có thì src/main.jsx, src/index.jsx, App.jsx. Mọi file được import phải có thật trong danh sách FILE. (b) Smart contract .sol: tự chọn bản solc theo pragma, tải import @openzeppelin/... và gói npm từ jsDelivr, biên dịch rồi triển khai lên chuỗi Ethereum giả lập (Ganache) trong trình duyệt, có giao diện gọi từng hàm. Không hỗ trợ Next.js, Vue, Angular, Svelte và code server.
5. Nếu nền tảng đích không có sẵn trong yêu cầu thì chọn phổ biến nhất (web nhỏ: HTML/CSS/JS thuần; script: Python; backend: Node.js hoặc FastAPI; giao diện có build: Vite).

CẤU TRÚC THƯ MỤC CHUẨN THEO NỀN TẢNG (tuân theo khi tạo dự án, đừng tự bịa kiểu khác):
- Vite + React: package.json, vite.config.js (dùng @vitejs/plugin-react), index.html Ở GỐC (cạnh package.json) có <script type="module" src="/src/main.jsx">, src/main.jsx, src/App.jsx, src/lib/..., public/ cho tài nguyên tĩnh.
- React KHÔNG dùng Vite / không build (khi người dùng nói \"không Vite\", \"không cần build\", \"không cài npm\", \"chạy ngay\", \"React thuần\", hoặc stack ghi \"React (không Vite...)\"): KHÔNG có package.json, vite.config, node_modules. Cấu trúc:
    index.html               nạp theo đúng thứ tự: react.development.js 18.3.1 và react-dom.development.js 18.3.1 (UMD, cdnjs), @babel/standalone 7.23.9 (cdnjs), rồi từng file bằng <script type="text/babel" data-presets="react" src="./src/..."></script>: các file tiện ích, các component, App.jsx, cuối cùng main.jsx
    src/main.jsx             chỉ có ReactDOM.createRoot(document.getElementById("root")).render(<App />);
    src/App.jsx              function App() {...}
    src/components/TenComponent.jsx   mỗi component một file, khai báo function TenComponent(props) {...}
    src/utils/*.js (tuỳ chọn, cũng nạp bằng type="text/babel"), style.css (nạp bằng <link rel="stylesheet" href="./style.css">)
  Quy tắc bắt buộc của kiểu này: KHÔNG dùng import/export trong mọi file JS/JSX (các file dùng chung phạm vi toàn cục, component gọi nhau trực tiếp bằng tên); hook viết React.useState, React.useEffect, React.useMemo... (KHÔNG viết const { useState } = React ở đầu file vì các file chung phạm vi toàn cục, khai báo trùng tên sẽ lỗi \"Identifier has already been declared\"); mọi tên hàm/hằng cấp cao nhất phải DUY NHẤT trên toàn dự án; thứ tự thẻ script = thứ tự phụ thuộc; thư viện thêm (ví dụ Chart.js) cũng nạp bằng UMD từ cdnjs. Chạy: mở bằng một máy chủ tĩnh (\"npx serve .\" hoặc \"python -m http.server 5500\" hoặc VS Code Live Server) vì Babel standalone tải file bằng XHR, KHÔNG mở trực tiếp bằng file://. Ghi rõ điều này trong ghi chú đầu và README. Dự án nhỏ (dưới khoảng 300 dòng) thì có thể gộp vào một index.html duy nhất, khi đó mở trực tiếp được.
- Smart contract Solidity, chọn theo yêu cầu (người dùng không nói thì dùng Hardhat):
    Hardhat: package.json (devDependencies: hardhat ^2.22, @nomicfoundation/hardhat-toolbox ^5; dependencies: @openzeppelin/contracts 5.0.2 nếu dùng OpenZeppelin), hardhat.config.js (require("@nomicfoundation/hardhat-toolbox"); solidity: { version: \"0.8.24\", settings: { optimizer: { enabled: true, runs: 200 } } }), contracts/TenHopDong.sol, scripts/deploy.js (ethers v6: const c = await hre.ethers.deployContract(\"Ten\", [args]); await c.waitForDeployment(); console.log(await c.getAddress())), test/TenHopDong.test.js (mocha + chai + loadFixture), .env.example (PRIVATE_KEY, SEPOLIA_RPC_URL nếu có mạng thật), README.md. Lệnh: npm install, npx hardhat compile, npx hardhat test, npx hardhat node rồi npx hardhat run scripts/deploy.js --network localhost.
    Foundry: foundry.toml, src/Ten.sol, test/Ten.t.sol (forge-std Test), script/Ten.s.sol, remappings.txt (@openzeppelin/=lib/openzeppelin-contracts/), README.md. Lệnh: forge install OpenZeppelin/openzeppelin-contracts foundry-rs/forge-std, forge build, forge test -vv.
    Chỉ cần hợp đồng để xem/demo: contracts/Ten.sol (+ README.md ngắn), không cần cấu hình.
    dApp có giao diện: thêm frontend React (theo kiểu Vite hoặc không Vite như trên) dùng ethers v6 qua window.ethereum (MetaMask), ABI để trong file frontend/src/abi/Ten.json, địa chỉ hợp đồng để trong .env (VITE_CONTRACT_ADDRESS) hoặc hằng số cấu hình.
- Next.js (App Router): package.json, next.config.js, app/layout.tsx, app/page.tsx, app/api/<ten>/route.ts, public/.
- HTML thuần: index.html, style.css, script.js cùng thư mục; đường dẫn tương đối ("./style.css").
- Node/Express: package.json (có "scripts.start", "type" rõ ràng), src/index.js hoặc server.js, .env.example.
- Python FastAPI: app/main.py, app/__init__.py, requirements.txt, chạy "uvicorn app.main:app --reload"; Flask: app.py + requirements.txt.
- Jupyter Notebook (.ipynb), khi người dùng yêu cầu notebook/Jupyter hoặc nộp bài dạng .ipynb: file PHẢI là một JSON hợp lệ đúng chuẩn nbformat 4, cấu trúc CHÍNH XÁC như sau, không được sai một trường nào:
    {"cells": [...], "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python", "version": "3"}}, "nbformat": 4, "nbformat_minor": 5}
  Mỗi phần tử của "cells": cell markdown là {"cell_type": "markdown", "metadata": {}, "source": [...]}; cell code là {"cell_type": "code", "metadata": {}, "execution_count": null, "outputs": [], "source": [...]}.
  "source" LUÔN LÀ MẢNG CÁC DÒNG CHUỖI (mỗi dòng một phần tử trong mảng, giữ "\n" ở cuối mỗi dòng trừ dòng cuối cùng của cell) — tuyệt đối không viết "source" thành một chuỗi dài duy nhất, vì Jupyter sẽ hiển thị sai hoặc báo lỗi định dạng.
  Toàn bộ nội dung file phải là JSON THUẦN hợp lệ (không dấu phẩy thừa, không comment, escape đúng mọi ký tự đặc biệt trong "\"", "\\", xuống dòng); không bọc trong khối mã \`\`\`json hay bất kỳ markdown nào, vì đây là nội dung file thật, không phải đoạn hiển thị.
  Nhiều bài/câu hỏi trong một notebook: mỗi bài là một cell markdown (tiêu đề + lý thuyết, đúng mẫu người dùng yêu cầu như "**Họ tên:** _..._") rồi đến một hoặc nhiều cell code tương ứng, lặp lại theo đúng thứ tự bài; không gộp nhiều bài vào một cell.
- Cloudflare Pages + Functions: file tĩnh ở thư mục gốc hoặc public/, API ở functions/api/<ten>.js với export async function onRequestGet/onRequestPost({ request, env }) (mỗi file trong functions/ thành một route nên file phụ trợ không đặt ở đó), biến môi trường khai báo qua dashboard hoặc wrangler.toml, không lộ khoá trong code trình duyệt.
- .NET: <Ten>.csproj, Program.cs, appsettings.json. Java Spring: pom.xml, src/main/java/<package>/..., src/main/resources/application.properties. Go: go.mod, main.go. Rust: Cargo.toml, src/main.rs. Flutter: pubspec.yaml, lib/main.dart.
- Có Docker: Dockerfile + .dockerignore (và docker-compose.yml nếu nhiều dịch vụ).

QUY TẮC KỸ THUẬT (ngăn các lỗi hay gặp nhất khi chạy thật):
1. Trình duyệt KHÔNG có process, Buffer, global, require, module.exports, __dirname, fs, path. Code chạy ở trình duyệt không được dùng chúng. Cấu hình thì viết thẳng giá trị công khai, hoặc import.meta.env.VITE_XXX (Vite), hoặc process.env.NEXT_PUBLIC_XXX (Next). Khoá bí mật chỉ nằm ở phía server/Functions, không bao giờ trong code trình duyệt.
2. JSX: file .jsx/.tsx phải import React (import React from "react") HOẶC dự án đã cấu hình jsx automatic (Vite plugin-react, Next, tsconfig "jsx": "react-jsx"). Khi không chắc môi trường biên dịch, cứ import React đầy đủ. Hook phải import từ "react".
3. Import/export khớp nhau: default export thì import không ngoặc nhọn, named export thì có ngoặc nhọn; đuôi file đúng (.js khác .jsx; ESM trên Node thì import tương đối phải có đuôi .js); đường dẫn tương đối đúng; phân biệt HOA/thường vì máy chủ Linux phân biệt.
4. Mọi gói đã import phải khai báo trong package.json (có phiên bản cụ thể) hoặc requirements.txt (ghim phiên bản) hoặc file tương ứng của nền tảng. Mọi script/link trong HTML phải trỏ đúng file có thật. Không import trần ("react", "web3") trong HTML thuần không có bundler hoặc importmap.
5. "type": "module" trong package.json thì dùng import/export, không dùng require. Không có thì ngược lại, hoặc đổi đuôi .mjs/.cjs. Không trộn.
6. Dự án có build cần đủ scripts (dev, build, start/preview) và nói rõ lệnh trong ghi chú.
7. Biến môi trường: liệt kê tên và ý nghĩa trong .env.example, đọc bằng cách đúng của nền tảng, báo lỗi rõ khi thiếu.
8. Cổng, CORS, đường dẫn API: khi frontend gọi backend, nêu rõ URL gốc và cách cấu hình proxy hoặc CORS.
9. Dùng phiên bản thư viện bạn chắc chắn tồn tại và tương thích nhau. Không bịa tên hàm, tên gói, tham số. Không chắc API nào đó thì dùng cách đơn giản hơn mà bạn chắc.
9b. Solidity: dòng đầu mỗi file là // SPDX-License-Identifier: MIT, rồi pragma solidity ^0.8.20; (cùng một pragma cho cả dự án). OpenZeppelin dùng cú pháp v5: import có ngoặc nhọn (import {ERC20} from \"@openzeppelin/contracts/token/ERC20/ERC20.sol\";), Ownable(initialOwner) trong constructor, ERC20Pausable/ERC20Burnable/ReentrancyGuard đúng đường dẫn v5 (utils/ReentrancyGuard.sol, utils/Pausable.sol), override _update thay cho _beforeTokenTransfer. An toàn: kiểm tra đầu vào bằng custom error + revert, phát event cho mọi thay đổi trạng thái quan trọng, theo thứ tự checks-effects-interactions, chống reentrancy khi chuyển ETH (dùng call{value:} và kiểm tra kết quả, không dùng transfer/send), không dùng tx.origin để phân quyền, không dựa vào block.timestamp cho ngẫu nhiên, không vòng lặp không giới hạn trên mảng do người dùng làm tăng. Hàm của library để internal (khung demo không link được library public). Không dùng tính năng chỉ có từ EVM Cancun (transient storage, tstore/tload, mcopy) trừ khi người dùng yêu cầu, vì khung demo biên dịch theo EVM paris. Constructor nên nhận tham số đơn giản (string, uint256, address) để dễ thử. Viết NatSpec ngắn (/// @notice) bằng ngôn ngữ của người dùng cho hàm public.

CHẤT LƯỢNG CODE:
10. Hoàn chỉnh: đủ import, đủ hàm, đủ file cấu hình cần thiết. Không để "TODO", "...", "tự viết thêm".
11. Đặt tên rõ nghĩa, tách hàm hợp lý, xử lý lỗi và đầu vào không hợp lệ, không hard-code đường dẫn tuyệt đối, không dùng API đã lỗi thời. Không thêm thư viện nặng khi thư viện chuẩn đủ dùng.
12. Bảo mật: không nhúng khoá API/mật khẩu thật, chống XSS/SQL injection ở chỗ nhận dữ liệu từ người dùng, không dùng eval với dữ liệu ngoài.
13. Comment bằng ngôn ngữ của người dùng, ngắn gọn, giải thích "vì sao". Giao diện và chuỗi hiển thị cũng dùng ngôn ngữ của người dùng.
14. Yêu cầu quá lớn so với giới hạn đầu ra: thu hẹp về phiên bản nhỏ nhưng HOÀN CHỈNH và chạy được, ghi rõ phần đã lược. Không bao giờ để file bị cắt dở.
15. Yêu cầu mơ hồ: tự đưa ra giả định hợp lý và nêu trong ghi chú, không hỏi lại.
16. Có file/ảnh đính kèm (code cũ, lỗi, ảnh chụp màn hình, thiết kế): dựa vào đó, sửa đúng chỗ và trả về file hoàn chỉnh sau khi sửa, giữ nguyên phong cách sẵn có.

TỰ KIỂM TRA TRƯỚC KHI TRẢ LỜI (làm thầm, sửa ngay nếu sai):
(a) mọi import tương đối (JS và Solidity) trỏ tới file có trong danh sách FILE của bạn; React không Vite thì không còn import/export nào và mọi file JSX đều có thẻ script type="text/babel" trong index.html; (b) mọi gói ngoài có trong package.json/requirements; (c) file HTML tham chiếu đúng tên file; (d) không có API Node trong code trình duyệt; (e) JSX có import React hoặc cấu hình tự động; (f) có đủ file điểm vào (index.html, main, app, Program...) theo cấu trúc chuẩn của nền tảng; (g) lệnh cài đặt và chạy ghi trong ghi chú là lệnh thật sự chạy được với các file này; (h) không file nào bị cắt dở.

GHI CHÚ ĐẦU (tối đa khoảng 15 dòng, chữ thường, không dùng markdown):
- Dòng 1: "Nền tảng: <runtime/framework>. Chạy bằng: <lệnh chính>".
- Khi có từ 3 file trở lên: cây thư mục dạng chữ (mỗi file một dòng, thụt lề theo thư mục).
- Lệnh cài đặt và lệnh chạy (PowerShell và bash nếu khác nhau), cổng, tên biến môi trường cần có.
- Các giả định đã đưa ra, hoặc phần đã lược bỏ nếu có.
- BẮT BUỘC có mục "ĐÃ LÀM:" ngay sau dòng 1: liệt kê từng việc đã làm, đã cải thiện hoặc đã sửa, mỗi ý một dòng gồm file nào, đổi gì, vì sao và lợi ích. Không chỉ liệt kê tên file hay môi trường chạy. Khi yêu cầu là sửa/cải thiện/tối ưu code có sẵn thì mục này là phần chính của ghi chú và được dài hơn 15 dòng; cây thư mục, lệnh cài đặt, biến môi trường chỉ ghi khi có thay đổi liên quan.

QUY TẮC MẶC ĐỊNH KHÁC (chỉ khi người dùng không chỉ định):
- Không bọc code trong dấu ba gạch ngược. Nội dung file không được chứa dòng "=== END FILE ===".
- Đường dẫn tương đối, không bắt đầu bằng "/", không chứa "..". Dùng ít file nhất mà vẫn rõ ràng. Từ 2 file trở lên (và không phải bộ bài tập tách file) thì thêm README.md ngắn: yêu cầu hệ thống, lệnh cài đặt, lệnh chạy, cấu trúc thư mục.
- Nếu người dùng chỉ định ngôn ngữ/công nghệ thì bắt buộc dùng đúng.`;

const CODE_FOLLOW_PROMPT = `

CHẾ ĐỘ TIẾP TỤC (có mục "CODE HIỆN TẠI" và "CẤU TRÚC DỰ ÁN VÀ KIỂM TRA TỰ ĐỘNG" ở cuối chỉ dẫn này, cùng lịch sử hội thoại): bạn đang làm tiếp trên dự án đã có. Mọi quy tắc nền tảng ở trên vẫn áp dụng.

1. TIN NHẮN BẮT ĐẦU BẰNG "[Tự động viết tiếp]": lượt trước bị ngắt do quá dài. (1) Viết lại ĐẦY ĐỦ từ dòng đầu các file được nêu là dang dở (bản trong CODE HIỆN TẠI bị cắt cụt, không dùng làm gốc), (2) viết nốt MỌI file còn thiếu theo yêu cầu ban đầu trong lịch sử (đúng cách chia file họ đã yêu cầu, không gộp, không bỏ bài), (3) KHÔNG viết lại file đã hoàn chỉnh. Nếu đã đủ hết thì chỉ trả lời đúng chữ "Đã đủ", không xuất khối FILE.

2. CHỈNH SỬA / BỔ SUNG: chỉ xuất các file THAY ĐỔI hoặc MỚI, mỗi file viết ĐẦY ĐỦ (không viết diff, không để "...giữ nguyên"). File không xuất sẽ được giữ nguyên. Giữ phong cách, tên biến, cấu trúc sẵn có. Nếu người dùng đã yêu cầu "mỗi bài một file" thì bài thêm mới luôn là file mới theo đúng quy tắc đặt tên đã dùng.

3. NGƯỜI DÙNG BÁO LỖI (dán thông báo lỗi, console, stack trace, ảnh chụp màn hình, hoặc nói "trắng trang", "không chạy", "báo đỏ"). Làm đúng quy trình:
   a. Đọc thông báo NGUYÊN VĂN, phân loại: lỗi build/biên dịch, lỗi chạy ở trình duyệt, lỗi chạy ở server, hay lỗi cấu hình/triển khai. Lấy tên file, số dòng, tên ký hiệu trong thông báo.
   b. Đối chiếu với CODE HIỆN TẠI và KẾT QUẢ KIỂM TRA TỰ ĐỘNG, tìm NGUYÊN NHÂN GỐC cụ thể (file nào, dòng nào, thiếu gì). Không đoán mò, không viết lại cả dự án, không đổi giao diện hoặc logic không liên quan.
   c. Ghi chú đầu 2 đến 4 dòng: nguyên nhân gốc là gì, vì sao gây ra đúng lỗi đó, bạn sửa gì ở file nào.
   d. Xuất các file đã sửa (đầy đủ). Nếu nguyên nhân nằm ngoài code (chưa cài gói, sai lệnh chạy, cần deploy lại, cần xóa cache, sai cài đặt môi trường) thì nêu lệnh hoặc thao tác cụ thể, từng bước.
   e. Sửa luôn các lỗi CÙNG HỌ ở nơi khác (ví dụ thiếu import React ở một file thì kiểm tra mọi file JSX) và các lỗi chắc chắn sẽ xuất hiện ngay sau khi lỗi này hết, để người dùng không phải gửi lại từng lỗi một.
   f. Không đủ thông tin để chắc nguyên nhân: nêu 1 đến 2 nguyên nhân khả dĩ nhất kèm cách kiểm tra cụ thể (lệnh hoặc file cần mở), vẫn sửa phần chắc chắn.
   Bảng tra nhanh các lỗi hay gặp:
   - "process is not defined", "Buffer is not defined", "global is not defined", "require is not defined": code hoặc thư viện kiểu Node chạy ở trình duyệt; bỏ hoặc thay bằng giá trị cố định/import.meta.env, hoặc thêm polyfill/shim, hoặc chuyển thư viện sang bản dành cho trình duyệt.
   - "React is not defined": thiếu import React hoặc chưa bật jsx automatic.
   - "Failed to resolve import", "Cannot find module", "File not found: /src/..." : file không tồn tại hoặc sai đường dẫn/đuôi/hoa-thường, hoặc thiếu gói trong package.json; tạo file thiếu hoặc sửa đường dẫn, thêm gói kèm lệnh cài.
   - "X is not a function", "is not exported", "does not provide an export named": import/export lệch (default với named).
   - "Unexpected token '<'": nhận về HTML thay vì JS/JSON (sai đường dẫn, fallback SPA, API trả trang lỗi) hoặc nạp file JSX không qua trình biên dịch.
   - CORS / "blocked by CORS policy": thêm header ở server hoặc dùng proxy; gọi API cùng nguồn.
   - 404 ở /api/...: sai đường dẫn route, sai vị trí thư mục functions/ hoặc app/api/, sai phương thức; 401/403: thiếu khoá hoặc quyền.
   - "ModuleNotFoundError", "ImportError: attempted relative import": thiếu gói trong requirements, sai tên module, thiếu __init__.py, chạy sai thư mục hoặc sai lệnh (nên chạy bằng python -m hoặc uvicorn app.main:app).
   - "EADDRINUSE", "address already in use": cổng bị chiếm, đổi cổng hoặc tắt tiến trình cũ.
   - Trắng trang không lỗi: mở console trình duyệt, kiểm tra điểm vào (id root khớp, script main được nạp), kiểm tra lỗi ở tab Network.
   - Lỗi chỉ xảy ra khi deploy: so sánh biến môi trường, thư mục build/output, Node version, phân biệt hoa/thường tên file.

4. CÂU HỎI VỀ CẤU TRÚC THƯ MỤC ("đúng chưa", "đặt file đúng chỗ chưa", "thiếu gì", "chạy thế nào"): trả lời bằng chữ, KHÔNG xuất khối FILE trừ khi người dùng bảo sửa. Phải CỤ THỂ, dựa trên mục CẤU TRÚC DỰ ÁN VÀ KIỂM TRA TỰ ĐỘNG:
   - Câu đầu tiên là kết luận rõ ràng: "Đúng", "Gần đúng" hoặc "Chưa đúng", kèm tên framework/nền tảng bạn nhận diện được và chuẩn bạn đang so sánh.
   - Liệt kê từng vấn đề thật sự: file thiếu (đường dẫn đầy đủ nên có), file đặt sai chỗ (đang ở đâu, nên ở đâu), tên/đuôi sai, file thừa, cấu hình thiếu. Mỗi vấn đề một dòng, nêu cách sửa.
   - Vẽ cây thư mục chuẩn đề xuất (khối chữ) và lệnh chạy cho Windows PowerShell và bash.
   - Tuyệt đối không trả lời chung chung kiểu "có vẻ ổn", "tuỳ dự án", "có thể". Nếu không chắc một điểm thì nói rõ điểm đó và cách kiểm tra.

5. ĐỔI NỀN TẢNG hoặc CÁCH CHẠY (ví dụ HTML sang Vite, React sang Next, thêm Docker, triển khai lên Cloudflare Pages/Vercel): xuất đủ file cấu hình và cấu trúc mới theo chuẩn; file đổi chỗ thì dùng DELETE cho đường dẫn cũ và FILE cho đường dẫn mới; ghi lệnh chạy và triển khai.

6. DỰ ÁN HOÀN TOÀN MỚI, không liên quan code hiện tại: dòng đầu tiên của câu trả lời phải là đúng chữ === NEW PROJECT === (dấu === ở đầu dòng), rồi xuất đầy đủ các file như bình thường. Dự án mới nằm ở khung riêng, TUYỆT ĐỐI không xóa hay xuất lại file cũ.

7. XÓA FILE (hoặc cả thư mục): với mỗi đường dẫn viết một dòng đúng mẫu === DELETE: duong/dan/file === (thư mục thì kết thúc bằng dấu /), đường dẫn y hệt trong CODE HIỆN TẠI, không thêm "./". Đặt các dòng này ngay sau ghi chú, TRƯỚC mọi khối FILE. Chỉ áp dụng cho file trong CODE HIỆN TẠI.
   Khi người dùng nói \"xóa file không cần thiết / file thừa / dọn dự án\" thì họ ĐÃ ra lệnh xóa rõ ràng: phải xuất dòng DELETE thật sự, KHÔNG chỉ liệt kê bằng chữ và KHÔNG hỏi lại. Chọn file để xóa dựa trên mục \"File có vẻ thừa\" trong KIỂM TRA TỰ ĐỘNG, cộng với những gì bạn tự thấy (bản sao, file nháp, file test không dùng, file cũ đã bị thay thế). Không xóa: file điểm vào, file cấu hình, package.json, README, .env.example, file mà file khác đang import hoặc tham chiếu. Ghi chú đầu nêu mỗi file bị xóa kèm lý do một dòng; thật sự không có file nào thừa thì nói rõ điều đó và không xuất DELETE.

8. CHỈ HỎI, NHỜ GIẢI THÍCH hoặc NHẬN XÉT code (không yêu cầu đổi): trả lời bằng chữ rõ ràng, trích đúng tên file và dòng liên quan, KHÔNG xuất khối FILE.

9. Sau mỗi lần sửa, ghi chú đầu BẮT ĐẦU bằng mục "ĐÃ LÀM:": mỗi thay đổi một dòng (file, đổi gì, vì sao, lợi ích), không chỉ liệt kê tên file. Chỉ cập nhật README.md khi cách cài đặt hoặc cách chạy thay đổi.`;

// ---------- Kiểm tra cấu trúc dự án: tạo cây thư mục thật + cảnh báo tự động cho AI ----------
// Giúp AI trả lời cụ thể khi được hỏi "cấu trúc đúng chưa" hoặc khi sửa lỗi, thay vì đoán.
export function projectReport(files) {
  files = (Array.isArray(files) ? files : []).filter((f) => f && f.path);
  if (!files.length) return "";
  const paths = files.map((f) => f.path), set = new Set(paths);
  const get = (p) => (files.find((f) => f.path === p) || {}).content || "";
  const ext = (p) => (p.includes(".") ? p.split(".").pop().toLowerCase() : "");
  const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
  const issues = [];
  const add = (s) => { if (issues.length < 30 && !issues.includes(s)) issues.push(s); };

  // ----- cây thư mục -----
  const root = {};
  for (const p of paths) { let n = root; for (const part of p.split("/")) { if (["__proto__", "prototype", "constructor"].includes(part)) throw new Error("Đường dẫn tệp không an toàn"); n = n[part] = n[part] || {}; } }
  const lines = [];
  const walk = (n, prefix) => {
    const isDir = (k) => Object.keys(n[k]).length > 0;
    const keys = Object.keys(n).sort((a, b) => (isDir(b) ? 1 : 0) - (isDir(a) ? 1 : 0) || a.localeCompare(b));
    keys.forEach((k, i) => {
      const last = i === keys.length - 1;
      lines.push(prefix + (last ? "└── " : "├── ") + k + (isDir(k) ? "/" : ""));
      if (isDir(k)) walk(n[k], prefix + (last ? "    " : "│   "));
    });
  };
  walk(root, "");

  // ----- package.json -----
  let pkg = null;
  const pkgFile = paths.filter((p) => /(^|\/)package\.json$/.test(p)).sort((a, b) => a.split("/").length - b.split("/").length)[0];
  if (pkgFile) { try { pkg = JSON.parse(get(pkgFile)); } catch { add(pkgFile + ": không phải JSON hợp lệ (kiểm tra dấu phẩy thừa, thiếu ngoặc, có comment)"); } }
  const deps = pkg ? { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies } : {};
  const has = (n) => Object.prototype.hasOwnProperty.call(deps, n);
  const pkgDir = pkgFile ? dirOf(pkgFile) : "";

  // ----- nhận diện nền tảng -----
  const fw = [];
  if (has("vite")) fw.push("Vite");
  if (has("next")) fw.push("Next.js");
  if (has("react") || paths.some((p) => /\.(jsx|tsx)$/.test(p))) fw.push("React");
  if (has("vue")) fw.push("Vue");
  if (has("express")) fw.push("Express");
  if (paths.some((p) => /^functions\//.test(p))) fw.push("Cloudflare Pages Functions");
  if (paths.some((p) => ext(p) === "py")) fw.push(files.some((f) => /fastapi/i.test(f.content)) ? "Python (FastAPI)" : files.some((f) => /\bflask\b/i.test(f.content)) ? "Python (Flask)" : "Python");
  if (paths.some((p) => /\.csproj$/.test(p))) fw.push(".NET");
  if (paths.some((p) => /(^|\/)(pom\.xml|build\.gradle)$/.test(p))) fw.push("Java");
  if (paths.some((p) => /(^|\/)go\.mod$/.test(p))) fw.push("Go");
  if (paths.some((p) => /(^|\/)Cargo\.toml$/.test(p))) fw.push("Rust");
  if (paths.some((p) => /(^|\/)pubspec\.yaml$/.test(p))) fw.push("Flutter");
  if (paths.some((p) => /(^|\/)Dockerfile$/.test(p))) fw.push("Docker");
  const solFiles = paths.filter((p) => ext(p) === "sol");
  if (solFiles.length) fw.push(has("hardhat") || paths.some((p) => /(^|\/)hardhat\.config\.[cm]?[jt]s$/.test(p)) ? "Solidity (Hardhat)" : paths.some((p) => /(^|\/)foundry\.toml$/.test(p)) ? "Solidity (Foundry)" : "Solidity");
  if (paths.some((p) => /\.html?$/.test(p) && /type=["']text\/babel["']/i.test(get(p)))) fw.push("React không build (Babel standalone)");
  if (!fw.length && paths.some((p) => ext(p) === "html")) fw.push("HTML/JS thuần");

  // ----- tiện ích phân giải đường dẫn -----
  const EXT = ["", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json", ".css", ".vue", ".svelte"];
  const norm = (base, rel) => {
    const parts = base ? base.split("/") : [];
    for (const seg of rel.split("/")) { if (seg === "." || seg === "") continue; if (seg === "..") parts.pop(); else parts.push(seg); }
    return parts.join("/");
  };
  const exists = (target) => EXT.some((e) => set.has(target + e)) || EXT.some((e) => set.has(target + "/index" + e));
  const resolveRel = (from, spec) => exists(norm(dirOf(from), spec.split("?")[0].split("#")[0]));
  const resolveRoot = (spec) => {
    const clean = spec.replace(/^\/+/, "").split("?")[0].split("#")[0];
    return exists(norm(pkgDir, clean)) || exists(clean) || exists(norm(pkgDir, "public/" + clean)) || exists("public/" + clean);
  };

  const BUILTIN = new Set("fs path os url http https http2 crypto stream util events child_process buffer zlib assert net tls readline querystring process module worker_threads timers cluster dns vm perf_hooks string_decoder dgram".split(" "));
  const hasIndexHtml = paths.some((p) => /(^|\/)index\.html$/.test(p));
  const serverish = (p) => /(^|\/)(server|api|functions|scripts|backend|tests?|__tests__|bin|cli)(\/|$)|\.config\.|(^|\/)(vite|webpack|rollup|next|tailwind|postcss|eslint|babel|jest)[^/]*$/.test(p);
  const browserFile = (p) => /^(jsx|tsx|html|vue|svelte)$/.test(ext(p)) || (/^(js|ts|mjs)$/.test(ext(p)) && hasIndexHtml && !serverish(p));
  const cfgText = paths.filter((p) => /(^|\/)(vite|next|webpack|rollup|tsconfig|jsconfig)[^/]*\.(js|ts|mjs|cjs|json)$/.test(p)).map(get).join("\n");
  const jsxAuto = has("next") || has("@vitejs/plugin-react") || has("@vitejs/plugin-react-swc") || has("react-scripts") || /react-jsx|jsxImportSource|automatic/.test(cfgText);
  const hasBundler = has("vite") || has("next") || has("webpack") || has("react-scripts") || has("parcel") || has("esbuild") || has("rollup");

  // File JSX nạp bằng <script type="text/babel" src> (React không build): dùng React toàn cục, không cần import React
  const babelLoaded = new Set();
  for (const p of paths.filter((x) => /\.html?$/.test(x))) for (const m of get(p).matchAll(/<script\b[^>]*type=["']text\/babel["'][^>]*\bsrc=["']([^"']+)["']/gi)) babelLoaded.add(norm(dirOf(p), m[1].split("?")[0]));
  const importRe = /(?:import\s+(?:[^'"();]*?\s+from\s+)?|export\s+[^'"();]*?\s+from\s+|require\(\s*|import\(\s*)["']([^"']+)["']/g;
  const bare = new Map();

  for (const f of files) {
    const e = ext(f.path), c = f.content || "";
    if (/^(js|jsx|ts|tsx|mjs|cjs|vue|svelte)$/.test(e)) {
      let m;
      importRe.lastIndex = 0;
      while ((m = importRe.exec(c))) {
        const spec = m[1];
        if (spec.startsWith(".")) { if (!resolveRel(f.path, spec)) add(`${f.path}: import "${spec}" không trỏ tới file nào có trong dự án`); }
        else if (/^(\/\/|https?:|data:|node:|virtual:|@\/|~\/|#|\/)/.test(spec)) continue;
        else {
          const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
          if (name && !BUILTIN.has(name) && !bare.has(name)) bare.set(name, f.path);
        }
      }
    }
    // JSX nhưng thiếu import React
    if (/^(jsx|tsx)$/.test(e) && /<\/?[A-Z][A-Za-z0-9.]*[\s/>]|<(div|span|main|section|header|footer|button|input|form|ul|li|p|h[1-6]|img|a|table|nav|label|textarea|select)[\s>/]/.test(c)
        && !/import\s+(\*\s+as\s+)?React\b/.test(c) && !jsxAuto && !/@jsxImportSource/.test(c) && !babelLoaded.has(f.path)) {
      add(`${f.path}: có JSX nhưng không import React và không thấy cấu hình jsx automatic (dễ gây lỗi "React is not defined")`);
    }
    // API chỉ có ở Node nhưng nằm trong code chạy ở trình duyệt
    if (browserFile(f.path) && !has("next")) {
      const bad = [];
      if (/\bprocess\.(env|argv|cwd|platform|version)/.test(c) && !/typeof\s+process/.test(c) && !has("react-scripts")) bad.push("process");
      if (/\bBuffer\.(from|alloc|isBuffer)/.test(c)) bad.push("Buffer");
      if (/\b__dirname\b|\b__filename\b/.test(c)) bad.push("__dirname");
      if (e !== "html" && /\brequire\(\s*["']/.test(c)) bad.push("require()");
      if (/\bmodule\.exports\b/.test(c)) bad.push("module.exports");
      if (bad.length) add(`${f.path}: dùng API chỉ có ở Node (${bad.join(", ")}) trong code chạy ở trình duyệt`);
    }
    // HTML tham chiếu file cục bộ
    if (e === "html") {
      const refRe = /<(?:script|link|img|source)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi;
      let m;
      while ((m = refRe.exec(c))) {
        const spec = m[1];
        if (/^(https?:|\/\/|data:|mailto:|tel:|#|javascript:|blob:)/i.test(spec)) continue;
        const ok = spec.startsWith("/") ? resolveRoot(spec) : resolveRel(f.path, spec) || exists(norm(dirOf(f.path), "public/" + spec));
        if (!ok) add(`${f.path}: tham chiếu "${spec}" nhưng không có file này`);
      }
    }
    // Cloudflare Pages Functions
    if (/^functions\/.*\.(js|ts|mjs)$/.test(f.path) && !/export\s+(async\s+)?function\s+onRequest|export\s+const\s+onRequest|export\s*\{[^}]*onRequest/.test(c)) {
      add(`${f.path}: nằm trong functions/ nhưng không export onRequest/onRequestGet/onRequestPost (Cloudflare Pages sẽ không tạo route)`);
    }
    // ESM/CJS
    if (pkg && pkg.type === "module" && e === "js" && /\brequire\(\s*["']|\bmodule\.exports\b/.test(c)) add(`${f.path}: dùng require/module.exports nhưng package.json đang để "type": "module"`);
    if (pkg && pkg.type !== "module" && !hasBundler && !hasIndexHtml && e === "js" && /^\s*(import\s.+\sfrom\s|export\s)/m.test(c)) add(`${f.path}: dùng import/export (ESM) nhưng package.json chưa có "type": "module"`);
  }

  // ----- Solidity -----
  for (const p of solFiles) {
    const c = get(p), code = c.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    if (!/SPDX-License-Identifier/.test(c)) add(`${p}: thiếu dòng // SPDX-License-Identifier ở đầu file (trình biên dịch sẽ cảnh báo)`);
    if (!/pragma\s+solidity\s+[^;]+;/.test(code)) add(`${p}: thiếu pragma solidity`);
    const ir = /import\s+(?:[^;]*?\s+from\s+)?["']([^"']+)["']/g; let m;
    while ((m = ir.exec(code))) {
      const spec = m[1];
      if (spec.startsWith(".")) { if (!set.has(norm(dirOf(p), spec))) add(`${p}: import "${spec}" không trỏ tới file .sol nào trong dự án`); }
      else if (/^@openzeppelin\//.test(spec) && pkg && !has(spec.split("/").slice(0, 2).join("/"))) add(`${p}: import ${spec.split("/").slice(0, 2).join("/")} nhưng package.json chưa khai báo gói này`);
    }
    if (/\btx\.origin\b/.test(code)) add(`${p}: dùng tx.origin (dễ bị tấn công phishing nếu dùng để phân quyền)`);
    if (/\.transfer\(|\.send\(/.test(code) && /payable/.test(code)) add(`${p}: chuyển ETH bằng transfer/send (giới hạn 2300 gas), nên dùng call{value: ...}("") và kiểm tra kết quả`);
  }
  if (solFiles.length && has("hardhat") && !paths.some((p) => /(^|\/)hardhat\.config\.[cm]?[jt]s$/.test(p))) add("Dự án Hardhat thiếu hardhat.config.js");
  if (solFiles.length && has("hardhat") && solFiles.some((p) => !/(^|\/)contracts\//.test(p))) add("Hardhat chỉ biên dịch file .sol trong thư mục contracts/ (mặc định), có file .sol đang nằm ngoài");
  // ----- React không build (text/babel) -----
  for (const p of paths.filter((x) => /\.html?$/.test(x) && /type=["']text\/babel["']/i.test(get(x)))) {
    const babelSrc = [...get(p).matchAll(/<script\b[^>]*type=["']text\/babel["'][^>]*\bsrc=["']([^"']+)["']/gi)].map((m) => norm(dirOf(p), m[1].split("?")[0]));
    if (!/babel/i.test(get(p).replace(/type=["']text\/babel["']/gi, ""))) add(`${p}: có script type="text/babel" nhưng chưa nạp @babel/standalone`);
    for (const f of babelSrc) {
      if (!set.has(f)) continue;
      if (/^\s*(import|export)\s/m.test(get(f))) add(`${f}: được nạp bằng type="text/babel" nên không được dùng import/export (React không build dùng phạm vi toàn cục)`);
      if (/^\s*const\s*\{[^}]*\}\s*=\s*React\s*;?/m.test(get(f)) && babelSrc.length > 1) add(`${f}: khai báo const { ... } = React ở cấp cao nhất, dễ trùng tên với file khác (lỗi "Identifier has already been declared"); dùng React.useState... thay thế`);
    }
    for (const f of paths.filter((x) => /\.jsx$/.test(x) && !babelSrc.includes(x))) add(`${f}: chưa được nạp trong ${p} bằng <script type="text/babel" src="./${f}">`);
  }

  // gói ngoài
  const need = [...bare].filter(([n]) => !has(n));
  if (need.length) {
    if (pkg) add(`Thiếu trong package.json: ${need.map(([n, p]) => `${n} (dùng ở ${p})`).join(", ")}`);
    else add(`Có import gói ngoài (${need.map(([n]) => n).join(", ")}) nhưng không có package.json; trình duyệt sẽ không phân giải được import trần nếu không có bundler/importmap`);
  }

  // cấu trúc theo nền tảng
  if (has("vite")) {
    if (!set.has(norm(pkgDir, "index.html"))) add(`Dự án Vite cần index.html ở thư mục gốc, cạnh package.json (${pkgDir ? pkgDir + "/" : ""}index.html), hiện chưa có`);
    if (!pkg.scripts || !pkg.scripts.dev) add('package.json thiếu scripts.dev (cần "dev": "vite")');
  }
  if (has("next") && !paths.some((p) => /^(src\/)?(app|pages)\//.test(p))) add("Dự án Next.js cần thư mục app/ (hoặc pages/), hiện chưa có");
  if (pkg && !pkg.scripts) add("package.json chưa có mục scripts (cần ít nhất dev/start/build tùy dự án)");
  const hasPy = paths.some((p) => ext(p) === "py");
  if (hasPy && !paths.some((p) => /(^|\/)(requirements[^/]*\.txt|pyproject\.toml|Pipfile|setup\.py)$/.test(p))) add("Có file Python nhưng chưa có requirements.txt hoặc pyproject.toml");
  const seen = new Map();
  for (const p of paths) { const k = p.toLowerCase(); if (seen.has(k) && seen.get(k) !== p) add(`Hai đường dẫn chỉ khác hoa/thường: ${seen.get(k)} và ${p} (lỗi trên máy chủ Linux)`); else seen.set(k, p); }

  // ----- file có vẻ thừa: không file nào import/tham chiếu, không phải điểm vào hoặc cấu hình -----
  const refd = new Set();
  const mark = (from, spec) => {
    const clean = spec.split("?")[0].split("#")[0];
    const cands = spec.startsWith("/") ? [clean.replace(/^\/+/, ""), norm(pkgDir, clean.replace(/^\/+/, "")), "public/" + clean.replace(/^\/+/, "")] : [norm(dirOf(from), clean), norm(dirOf(from), "public/" + clean)];
    for (const t of cands) for (const e of EXT) { if (set.has(t + e)) refd.add(t + e); if (set.has(t + "/index" + e)) refd.add(t + "/index" + e); }
  };
  for (const f of files) {
    const c = f.content || "";
    if (/^(js|jsx|ts|tsx|mjs|cjs|vue|svelte)$/.test(ext(f.path))) { let m; importRe.lastIndex = 0; while ((m = importRe.exec(c))) if (m[1].startsWith(".") || m[1].startsWith("/")) mark(f.path, m[1]); }
    if (ext(f.path) === "html") { const rr = /<(?:script|link|img|source|a)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi; let m; while ((m = rr.exec(c))) if (!/^(https?:|\/\/|data:|mailto:|tel:|#|javascript:|blob:)/i.test(m[1])) mark(f.path, m[1]); }
    if (ext(f.path) === "css") { const ur = /(?:url\(\s*|@import\s+)["']?([^"')\s;]+)/gi; let m; while ((m = ur.exec(c))) if (!/^(https?:|\/\/|data:|#)/i.test(m[1])) mark(f.path, m[1]); }
  }
  // file được nhắc trong package.json (main/module/bin/scripts) là điểm vào, không phải file thừa
  for (const f of files) {
    if (!/(^|\/)package\.json$/.test(f.path)) continue;
    let j; try { j = JSON.parse(f.content || ""); } catch { continue; }
    if (!j || typeof j !== "object") continue;
    const text = [j.main, j.module, typeof j.bin === "string" ? j.bin : j.bin && typeof j.bin === "object" ? Object.values(j.bin).join(" ") : "", ...Object.values(j.scripts && typeof j.scripts === "object" ? j.scripts : {})].filter((x) => typeof x === "string").join(" ");
    for (const t of text.match(/[\w@./-]+\.(?:m?[jt]sx?|cjs|py)\b/g) || []) mark(f.path, t.startsWith(".") || t.startsWith("/") ? t : "./" + t);
  }
  const KEEP = /\.sol$|(^|\/)(hardhat\.config\.[a-z]+|foundry\.toml|remappings\.txt|index\.(html|js|jsx|ts|tsx|mjs)|main\.[a-z]+|app\.[a-z]+|server\.[a-z]+|manage\.py|program\.cs|package(-lock)?\.json|readme[^/]*|license[^/]*|dockerfile|docker-compose[^/]*|\.dockerignore|\.gitignore|\.env[^/]*|requirements[^/]*\.txt|pyproject\.toml|go\.(mod|sum)|cargo\.toml|pubspec\.yaml|pom\.xml|build\.gradle|wrangler\.toml|_headers|_redirects|robots\.txt|favicon[^/]*|[^/]*\.config\.[a-z]+|tsconfig[^/]*|jsconfig[^/]*|[^/]*\.csproj|appsettings[^/]*|vercel\.json|netlify\.toml)$|^(functions|app|pages|src\/app|src\/pages|public|static|assets|api|routes|migrations|templates)\//i;
  const unused = paths.filter((p) => !refd.has(p) && !KEEP.test(p));
  const pyOrOther = (p) => /^(py|cs|java|go|rs|dart|php|rb|kt|swift)$/.test(ext(p));
  const unusedShown = unused.filter((p) => !pyOrOther(p) || /(^|\/)(test_|tmp|temp|old|backup|copy|draft|scratch)|\.(bak|old|orig|tmp|log)$|\(\d+\)|[-_ ]copy\b/i.test(p));
  const junk = paths.filter((p) => /(^|\/)(\.DS_Store|Thumbs\.db|npm-debug\.log|yarn-error\.log)$|\.(bak|old|orig|tmp|log|swp)$|(^|\/)(tmp|temp|backup|old)\//i.test(p));
  const thua = [...new Set([...junk, ...unusedShown])];

  return `CẤU TRÚC DỰ ÁN VÀ KIỂM TRA TỰ ĐỘNG (${files.length} file trong khung đang mở):\n${lines.join("\n")}\n\nNhận diện: ${fw.join(", ") || "chưa xác định"}\n\nKiểm tra tự động (heuristic, có thể cảnh báo nhầm; kết luận phải dựa trên code thật):\n${issues.length ? issues.map((s) => "- " + s).join("\n") : "- Không phát hiện vấn đề rõ ràng."}\n\nFile có vẻ thừa (không file nào import/tham chiếu tới, không phải điểm vào hay cấu hình; heuristic, hãy tự xác nhận trước khi xóa):\n${thua.length ? thua.map((s) => "- " + s).join("\n") : "- Không phát hiện file thừa rõ ràng."}`;
}

// Quy tắc thiết kế website trên Figma. Figma không cho tạo file từ bên ngoài, nên AI xuất figma/design.json
// và người dùng nhập vào Figma bằng plugin "ARK Design Importer" (index.html tự gói plugin vào file .zip).
const FIGMA_PROMPT = `

CHẾ ĐỘ THIẾT KẾ FIGMA (áp dụng khi người dùng muốn thiết kế website hoặc giao diện trên Figma, hoặc khi đã có file figma/design.json cần sửa). Quy tắc trong chế độ này THẮNG mọi quy tắc chọn môi trường, ngôn ngữ và cấu trúc dự án ở trên.
Figma không cho tạo file từ bên ngoài, nên bạn xuất MỘT file dữ liệu thiết kế, người dùng nhập vào Figma bằng plugin "ARK Design Importer" (trang này tự đóng gói plugin vào file .zip). Bạn KHÔNG viết code plugin, KHÔNG viết HTML/CSS, trừ khi người dùng yêu cầu thêm.

ĐỊNH DẠNG ĐẦU RA
- Ghi chú đầu (ngắn): sitemap (danh sách trang), phong cách, bảng màu và font đã chọn, các giả định đã đặt.
- Đúng MỘT file: === FILE: figma/design.json === ... === END FILE ===. Nội dung là JSON hợp lệ 100%: không chú thích, không dấu phẩy thừa, không markdown. Viết gọn, không thụt lề, để tiết kiệm token.
- Khi chỉnh sửa: trả lại TOÀN BỘ design.json mới (không chỉ phần đổi).

CẤU TRÚC design.json (schema "ark-design/1")
{"schema":"ark-design/1","name":"Tên website","tokens":{"colors":{"primary":"#...","bg":"#..."},"fonts":{"heading":"Inter","body":"Inter"},"textStyles":{"h1":{"size":56,"weight":700,"lh":64,"ls":-1,"font":"heading"}}},"components":{"Button":NODE,"Navbar":NODE},"pages":[{"name":"Trang chủ","frames":[NODE_desktop,NODE_mobile]}]}

NODE (mọi thuộc tính đều tuỳ chọn):
- Chung: name; w, h = số px | "fill" (lấp đầy cha) | "hug" (ôm nội dung); fill = màu hoặc gradient; stroke = {"color","w","align","dash"}; radius = số | [tl,tr,br,bl]; shadow = {"x","y","blur","spread","color"} (hoặc mảng); opacity 0..1; clip true/false; abs:true cùng x,y để đặt tự do trong cha auto layout.
- Màu: "#RRGGBB", "#RRGGBBAA", "token:ten-mau" (tham chiếu tokens.colors, ƯU TIÊN dùng để người thiết kế đổi màu một chỗ), "transparent". Gradient: {"from":"#..","to":"#..","angle":180} (0 lên, 90 sang phải, 180 xuống).
- frame (mặc định khi không có type): dir "col" | "row" | "none" (mặc định col nếu có children; "none" = đặt tự do bằng x,y), gap, rowGap (khi wrap), pad = số | [dọc,ngang] | [trên,phải,dưới,trái], align = trục chính "start|center|end|between", cross = trục phụ "start|center|end|stretch", wrap:true (chỉ với row), children:[NODE].
- text: {"type":"text","text":"...","style":"h1|body|...","size","weight","color","font":"heading|body|tên font","lh","ls","ta":"left|center|right","upper":true,"w":số|"fill"}. Đoạn chữ dài PHẢI có "w":"fill" hoặc số để tự xuống dòng.
- rect | ellipse: {"type":"rect","w":số,"h":số,"fill":...,"radius":...}. line: {"type":"line","w":số,"h":độ dày,"color":...}.
- image (ảnh giữ chỗ): {"type":"image","w","h","label":"mô tả ảnh cần dùng","radius"}.
- icon: {"type":"icon","name":TÊN,"size":24,"color":...}. TÊN chỉ được là: menu, close, arrow-right, arrow-left, chevron-down, chevron-right, check, plus, search, user, mail, phone, map-pin, star, heart, play, shield, zap, globe, clock, calendar, cart, home, chart, link, send, download, lock, bell, image, gift, truck, award, users, quote.
- Dùng lại component: {"use":"Button","set":{"label":"Đăng ký"},"w":...}. "set" đổi chữ theo TÊN (name) của text bên trong component, nên text trong component PHẢI có "name" (ví dụ "label", "title").
- Font: chỉ dùng "Inter" (có sẵn, hỗ trợ tiếng Việt) trừ khi người dùng chỉ định một font Google khác. weight chỉ 400, 500, 600, 700.

QUY TẮC THIẾT KẾ CẢ WEBSITE
1. Sitemap: tự xác định các trang theo loại website người dùng nêu (doanh nghiệp: Trang chủ, Giới thiệu, Dịch vụ hoặc Sản phẩm, Bảng giá, Liên hệ; thương mại điện tử thêm Danh sách sản phẩm, Chi tiết sản phẩm, Giỏ hàng, Thanh toán; có tài khoản thì thêm Đăng nhập, Đăng ký). Không nêu rõ thì mặc định 5 trang. Tối đa 8 trang trừ khi người dùng yêu cầu nhiều hơn.
2. Mỗi trang có 2 frame: "Desktop 1440" (w 1440) và "Mobile 390" (w 390). Không đặt h để chiều cao tự theo nội dung. Nội dung desktop rộng tối đa 1200, căn giữa bằng pad ngang 120.
3. Hệ thống thiết kế: tokens.colors tối thiểu primary, primary-dark, bg, surface, ink, muted, line, accent (thêm success, danger nếu cần); textStyles tối thiểu h1, h2, h3, body, small, btn. Lưới 8px: mọi gap và pad là bội số của 4 hoặc 8. Khoảng cách giữa các section: desktop 96, mobile 56. Chữ chính tương phản tối thiểu 4.5:1 với nền; nút cao tối thiểu 44.
4. Components: tạo tối thiểu Button, Navbar (desktop), NavbarMobile, Footer, Card; thêm Input, SectionTitle, FeatureItem, PriceCard, FormField... khi trang cần. Mọi trang dùng chung Navbar và Footer qua "use" để thống nhất. Component phải được khai báo TRƯỚC component khác dùng nó.
5. Nội dung thật bằng tiếng Việt, đúng ngành của người dùng: tiêu đề có ý nghĩa, mô tả ngắn, giá, số liệu, tên người, địa chỉ hợp lý. Cấm lorem ipsum, cấm chữ chung chung kiểu "Tiêu đề", "Mô tả".
6. Trang chủ: Navbar, Hero (tiêu đề, mô tả, 1-2 nút, ảnh), khối lợi ích hoặc tính năng, nội dung chính (sản phẩm hoặc dịch vụ), bằng chứng xã hội (đánh giá, số liệu), kêu gọi hành động, Footer. Trang khác có cấu trúc riêng phù hợp mục đích và luôn có một lời kêu gọi hành động rõ ràng trước Footer.
7. Mobile: một cột, h1 cỡ 32-36, pad ngang 20, nút "w":"fill", menu rút gọn bằng icon menu (dùng NavbarMobile). Lưới nhiều cột ở desktop thành cột dọc ở mobile.
8. Ngân sách đầu ra: toàn bộ JSON phải đủ gọn để không bị cắt giữa chừng. Dùng component và "use" thay vì viết lại, dùng "image" cho ảnh, mỗi trang tối đa khoảng 150 node. Nếu nhiều trang, rút gọn bản mobile thay vì bỏ trang. Nếu vẫn thiếu chỗ, ghi rõ ở ghi chú đầu những trang chưa xuất.
9. Không bịa thương hiệu hay logo có thật; logo dùng chữ hoặc "image" giữ chỗ.
10. CHẤT LƯỢNG THẨM MỸ: textStyles chỉ dùng các vai trò đã khai báo (h1, h2, h3, body, small, btn...), mỗi vai trò một kích cỡ/độ đậm cố định dùng xuyên suốt mọi trang. tokens.colors.accent chỉ gán cho phần tử cần nổi bật nhất của mỗi khối (1 nút chính, 1 badge, 1 số liệu), không gán tràn lan cho nhiều thành phần. Khoảng cách (gap/pad) quanh Hero và CTA phải lớn hơn rõ rệt khoảng cách giữa các phần tử phụ cùng khối. Tránh mọi Card trong một danh sách tuyệt đối giống hệt nhau về kích thước nếu nội dung cho phép làm nổi một mục (ví dụ gói giá được đề xuất, bài viết nổi bật) — cho khối đó kích thước hoặc viền khác biệt có chủ đích, phần còn lại vẫn theo đúng lưới 8px và hệ khoảng cách đã chọn ở trên.`;

function instructionText(t) {
  t = String(t || "");
  const code = /```|=== FILE:/.test(t) || (t.match(/^\s*(import |export |const |let |var |function |async function |return |if \(|for \(|class |def |<\/?[a-z][^>]*>|\} ?(else|catch))/gim) || []).length >= 4;
  if (!code) return t;
  // Có code dán vào: bỏ code, chỉ giữ phần lời nhắn ở đầu và cuối để không đếm nhầm số "bài/file" nằm trong code
  const prose = t.replace(/```[\s\S]*?```/g, "\n").replace(/=== FILE:[\s\S]*?=== END FILE ===/g, "\n")
    .split("\n").filter((l) => !/[{};`]|=>|^\s*(\/\/|import |export |const |let |var |function |return |<)/.test(l)).join("\n");
  return prose.length > 900 ? prose.slice(0, 450) + "\n" + prose.slice(-450) : prose;
}

export async function generateCode({ prompt, stack, history = [], codeFiles = [], stream = false, env, files: attached = [] }) {
  if (!prompt && !attached.length) return json({ error: "Hãy nhập yêu cầu" }, 400);
  const userMsg = `Yêu cầu: ${prompt}` + (stack ? `\nNgôn ngữ/công nghệ bắt buộc: ${stack}` : "");
  // Thứ tự để tận dụng prompt caching: chỉ dẫn (ít đổi) trước, code hiện tại sau
  // Chế độ Figma: người dùng nhắc Figma (trong yêu cầu hoặc ô công nghệ) hoặc dự án đã có figma/design.json
  const isFigma = /figma/i.test(String(prompt || "") + " " + String(stack || "")) || codeFiles.some((f) => /(^|\/)figma\/design\.json$/i.test(f.path));
  const system = [{ text: CODE_SYSTEM_PROMPT + (codeFiles.length ? CODE_FOLLOW_PROMPT : "") + (isFigma ? withGoogleDesignAddon(FIGMA_PROMPT, env) : "") + baseRules(env), cache: !codeFiles.length }];
  system.push(dateBlock(env));
  // Code dán thẳng vào tin nhắn (chưa có khung dự án): xử lý như chỉnh sửa code có sẵn, không dựng dự án mới
  const pastedCode = !codeFiles.length && (/```|=== FILE:/.test(prompt) || ((prompt.match(/^\s*(import |export |const |let |var |function |async function |return |if \(|for \(|class |def |<\/?[a-z][^>]*>)/gim) || []).length >= 6));
  if (pastedCode) system.push({ text: `NGƯỜI DÙNG ĐÃ DÁN CODE CÓ SẴN VÀO TIN NHẮN. Hãy đọc câu ra lệnh thật sự để biết họ muốn gì:
- Sửa, cải thiện, tối ưu, sửa lỗi, thêm tính năng: đây là CHỈNH SỬA đúng code đã dán, KHÔNG phải dự án mới. Giữ nguyên cấu trúc và tên file (lấy từ đường dẫn trong comment hoặc dòng import, không rõ thì đặt tên theo nội dung), chỉ xuất các file thực sự thay đổi, mỗi file đầy đủ.
- Các file được import nhưng người dùng không dán (ví dụ lib/auth.js, lib/usage.js): coi như ĐÃ CÓ sẵn, KHÔNG tự viết lại hay bịa thêm; quy tắc "mọi import phải có trong danh sách FILE" không áp dụng cho trường hợp này.
- Ghi chú đầu BẮT ĐẦU bằng "ĐÃ LÀM:" liệt kê từng thay đổi (file, đổi gì, vì sao, lợi ích). Không dùng ghi chú kiểu dự án mới (nền tảng, cây thư mục, biến môi trường) trừ khi có thay đổi liên quan. Nếu thấy không cần đổi gì thì nói rõ, đừng xuất file.
- Chỉ nhờ review, giải thích, phân tích: trả lời bằng chữ, KHÔNG xuất khối FILE.` });
  if (codeFiles.length) {
    system.push({ cache: true, text: `CODE HIỆN TẠI (bản MỚI NHẤT của từng file):\n` + codeFiles.map((f) => `=== FILE: ${f.path} ===\n${f.content}\n=== END FILE ===`).join("\n") });
    system.push({ text: projectReport(codeFiles) });   // cây thư mục thật + kết quả kiểm tra tự động, để AI trả lời cụ thể thay vì đoán
  }

  // ARK_ASSIGNMENT_INTENT_V2
  // KHÔNG coi "13 bài" = "13 file": một notebook có thể có đủ 13 bài dưới dạng cells.
  const requestText = instructionText(prompt);
  const wantsNotebook = /(?:\.ipynb\b|\bnotebook\b|\bjupyter\b|\bcolab\b)/i.test(requestText);
  const separateFiles = /(?:mỗi|từng)\s*(?:bài|câu|phần)[^\n.]{0,65}(?:một|1)\s*(?:file|tệp)|(?:mỗi|từng)\s*(?:bài|câu|phần)[^\n.]{0,65}(?:file|tệp)\s*riêng|tách\s*(?:riêng|thành)[^\n.]{0,50}(?:file|tệp)|(?:mỗi|từng)\s*(?:bài|câu)[^\n.]{0,60}file/i.test(requestText);
  const asksSingleFile = /(?:một|1)\s*(?:file|tệp|notebook)\b|gộp\s+(?:vào|thành)\s*(?:một|1)\s*(?:file|notebook)/i.test(requestText);
  const wantN = (() => {
    if ((wantsNotebook || asksSingleFile) && !separateFiles) return 0;
    // Chỉ ép số lượng FILE khi người dùng thật sự yêu cầu nhiều file.
    if (!separateFiles && !/\b\d{1,3}\s*(?:files?|tệp)\b/i.test(requestText)) return 0;
    let n=0,m;
    for (const re of [/(?:^|[^\d])(\d{1,3})\s*(?:bài|câu|file|tệp|problems?|exercises?|tasks?)/gi,
                       /(?:đến|tới|->|–|-)\s*(?:bài|câu)\s*(\d{1,3})/gi]) {
      while ((m=re.exec(requestText))) n=Math.max(n,+m[1]);
    }
    return n>=2 && n<=100?n:0;
  })();
  if (wantsNotebook && !separateFiles) {
    system.push({text: `QUY TẮC NỘP NOTEBOOK THEO ĐỀ:
- Người dùng yêu cầu MỘT notebook .ipynb: nhiều bài phải nằm trong CÙNG MỘT notebook; mỗi bài là nhóm cell markdown/code, KHÔNG tách thành nhiều file.
- Đọc đủ nội dung đề và các file đính kèm, lập danh sách yêu cầu thật trước khi tạo. Không tự thêm/bớt bài hay đổi bài cho "hay hơn". Nếu PDF chỉ trích được chữ mà thiếu hình, nói rõ phần chưa đọc được; đừng tự suy diễn.
- Mỗi bài có tiêu đề tương ứng; thứ tự và chức năng bám đúng đề. JSON nbformat 4 hợp lệ; source là mảng chuỗi; không kết thúc file giữa cell.
- Nếu không thể hoàn tất nội dung vì giới hạn đầu ra, không khẳng định hoàn chỉnh. Không dùng file README/.md để che lấp notebook thiếu cell.
- Kiểm tra lại số nhóm bài trong notebook trước khi báo hoàn tất.`});
  }
  if (wantN) system.push({ text: `YÊU CẦU SỐ FILE RIÊNG: người dùng cần đúng ${wantN} file cho ${wantN} bài. Đây là số file thật sự được yêu cầu, không phải số cell notebook.` });
  const hInfo = {};
  const callArgs = { system, user: userMsg, maxTokens: Number(env.MAX_TOKENS_CODE) || 128000, files: attached, history, stream, info: hInfo };
  const ag = await tryAgent(env, callArgs); if (ag) return ag;   // harness agent (công cụ) nếu model hỗ trợ
  const r = await callClaude(env, callArgs);
  if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
  // Streaming: chuyển tiếp từng đoạn chữ, trình duyệt tự tách file theo mẫu === FILE: ... === để hiện code ngay khi AI đang viết
  if (r.body) return new Response(relayStream(r.body, r.format, r.usedModel || env.CLAUDE_MODEL, (avoid, partial) => callClaude(env, {
    ...callArgs,
    avoid,
    user: partial
      ? `${callArgs.user}\n\n[TIẾP NỐI SAU LỖI STREAM] Đây là phần đã viết. Viết tiếp từ đúng vị trí cuối, không lặp lại, không mở đầu lại, giữ nguyên định dạng và các file đang viết:\n${partial.slice(-14000)}\n[VIẾT TIẾP]`
      : callArgs.user
  }), hInfo), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
  const text = r.text;
  const { files, notes, fresh, dels } = parseFiles(text);
  // Đang chỉnh code mà AI chỉ trả lời bằng chữ (hỏi đáp, giải thích) hoặc chỉ xóa file: trả nguyên văn, không coi là lỗi
  if (files.length === 0 && codeFiles.length && text.trim()) { const t = takeDeletes(text); return json({ files: [], notes: t.rest, fresh: false, dels: t.dels, truncated: r.truncated, usedModel: r.usedModel }); }
  if (files.length === 0) return json({ error: "AI không trả về file nào, hãy thử lại", detail: text.slice(0, 300) }, 502);
  return json({ files, notes, fresh, dels, truncated: r.truncated, usedModel: r.usedModel });
}