
// ARK_WEBVIEW_V6
(() => {
    "use strict";

    const $ = id => document.getElementById(id);

    const role = new URLSearchParams(
        location.search
    ).get("role");

    const admin = role === "admin";

    $("home").href = admin ? "/admin" : "/";

    let busy = false;

    function error(message) {
        $("loader").hidden = true;
        $("status").textContent = message;
        $("actions").hidden = false;
    }

    async function jsonRequest(url, options) {

        const response = await fetch(url, {
            credentials: "same-origin",
            cache: "no-store",
            ...options
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "API không trả JSON. HTTP "
                + response.status
            );
        }

        if(!response.ok || !data.ok) {
            throw new Error(
                "HTTP " + response.status
                + ": "
                + (
                    data.error
                    || "Không xác thực được phiên"
                )
            );
        }

        return data;
    }

    window.ARKAppSession = {

        async accept(incomingRole, token, expiresIn) {

            if(busy) return false;

            if(
                incomingRole !== role
                || !["admin", "user"].includes(role)
                || typeof token !== "string"
                || token.length < 10
                || token.length > 6000
                || token.startsWith("ark7d.")
            ) {
                error("Thông tin đăng nhập không hợp lệ.");
                return false;
            }

            busy = true;

            $("status").textContent =
                "Đang xác minh tài khoản Google...";

            try {

                const headers = {
                    "Content-Type": "application/json",
                    "x-google-id": token
                };

                if(admin) {

                    // Dùng API tạo phiên chính thức của web.
                    // Cookie HttpOnly được lưu trong WebView.

                    await jsonRequest(
                        "/api/admin/session",
                        {
                            method: "POST",
                            headers,
                            body: "{}"
                        }
                    );

                    const who = await jsonRequest(
                        "/api/admin/session",
                        {
                            method: "GET"
                        }
                    );

                    if(!who.email) {
                        throw new Error(
                            "Cookie Admin chưa được xác nhận"
                        );
                    }

                    sessionStorage.removeItem("adm_gid");

                    sessionStorage.setItem(
                        "adm_email",
                        who.email
                    );

                } else {

                    const who = await jsonRequest(
                        "/api/ark-native-auth-v5",
                        {
                            method: "POST",
                            headers,
                            body: JSON.stringify({
                                role: "user"
                            })
                        }
                    );

                    if(!who.email || who.role !== "user") {
                        throw new Error(
                            "Tài khoản User không hợp lệ"
                        );
                    }

                    const ttl = Math.min(
                        3600,
                        Number(expiresIn)
                    ) - 15;

                    if(!Number.isFinite(ttl) || ttl <= 0) {
                        throw new Error(
                            "Phiên Google đã hết hạn"
                        );
                    }

                    // Tương thích với auth-ui.js hiện tại.

                    localStorage.setItem(
                        "ptv_guser",
                        JSON.stringify({
                            email: who.email,
                            name: who.name || who.email,
                            picture: who.picture || ""
                        })
                    );

                    localStorage.setItem(
                        "ptv_gexp",
                        String(Date.now() + ttl * 1000)
                    );

                    localStorage.setItem(
                        "ptv_gid",
                        token
                    );
                }

                $("status").textContent =
                    "Đăng nhập thành công.";

                location.replace(
                    admin ? "/admin" : "/"
                );

                return true;

            } catch(e) {

                error(
                    "Không đăng nhập được: "
                    + String(e.message || e)
                );

                return false;

            } finally {
                token = "";
                busy = false;
            }
        }
    };

    setTimeout(() => {
        if(!busy) {
            error(
                "Chưa nhận được phiên từ ứng dụng. "
                + "Vui lòng đăng nhập lại."
            );
        }
    }, 20000);

})();
