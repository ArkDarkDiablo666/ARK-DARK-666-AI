const API =
  "https://ark-dark-666-ai.pages.dev/api/figma-bridge";

figma.showUI(__html__, {
  width: 400,
  height: 440,
  title: "ARK AI · Sửa thiết kế",
  themeColors: true
});

let token = "";
let active = null;
let polling = false;

const send = (type, data = {}) =>
  figma.ui.postMessage({
    type,
    ...data
  });

async function api(body) {
  const response = await fetch(API, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const result = await response.json();

  if (!response.ok) {
    throw Error(
      result.error || "HTTP " + response.status
    );
  }

  return result;
}

async function start() {
  const result = await api({
    op: "start"
  });

  token = result.token;

  send("pair", {
    code: result.code,
    fileName: figma.root.name
  });
}

async function poll() {
  if (!token || active || polling) {
    return;
  }

  polling = true;

  try {
    const result = await api({
      op: "poll",
      token
    });

    if (!result.paired) {
      send("state", {
        text:
          "Đợi bạn nhập mã ghép trên ARK AI…"
      });
      return;
    }

    send("linked", {
      fileKey: result.fileKey,
      fileName: figma.root.name
    });

    if (
      figma.fileKey &&
      figma.fileKey !== result.fileKey
    ) {
      send("state", {
        text:
          "SAI FILE: fileKey không trùng file đang mở."
      });
      return;
    }

    if (result.job) {
      active = result.job;
      send("job", {
        job: result.job
      });
    }

  } catch (error) {
    send("state", {
      text:
        "Không tải được lệnh: " +
        error.message
    });
  } finally {
    polling = false;
  }
}

const solid = hex => ({
  type: "SOLID",
  color: {
    r: parseInt(hex.slice(1, 3), 16) / 255,
    g: parseInt(hex.slice(3, 5), 16) / 255,
    b: parseInt(hex.slice(5, 7), 16) / 255
  }
});

async function fontReady(node) {
  if (node.fontName !== figma.mixed) {
    await figma.loadFontAsync(node.fontName);
    return;
  }

  if (node.characters.length > 2000) {
    throw Error(
      "Text nhiều font quá dài."
    );
  }

  const fonts = node.getRangeAllFontNames(
    0,
    node.characters.length
  );

  await Promise.all(
    fonts.map(font =>
      figma.loadFontAsync(font)
    )
  );
}

async function parentNode(id) {
  if (!id) {
    return figma.currentPage;
  }

  const node = await figma.getNodeByIdAsync(id);

  if (
    !node ||
    typeof node.appendChild !== "function"
  ) {
    throw Error(
      "parentId không phải frame/group/page: " +
      id
    );
  }

  return node;
}

async function modify(operation) {
  const type = operation.op;

  if (type === "create_text") {
    const parent = await parentNode(
      operation.parentId
    );

    const node = figma.createText();

    parent.appendChild(node);

    await figma.loadFontAsync({
      family: "Inter",
      style: "Regular"
    });

    node.fontName = {
      family: "Inter",
      style: "Regular"
    };

    node.characters = operation.text;
    node.x = operation.x;
    node.y = operation.y;
    return;
  }

  if (type === "create_frame") {
    const parent = await parentNode(
      operation.parentId
    );

    const node = figma.createFrame();
    parent.appendChild(node);

    node.name = operation.name;
    node.resize(
      operation.width,
      operation.height
    );

    node.x = operation.x;
    node.y = operation.y;

    node.fills = [
      solid(operation.color)
    ];

    return;
  }

  const node = await figma.getNodeByIdAsync(
    operation.nodeId
  );

  if (!node) {
    throw Error(
      "Không tìm thấy node: " +
      operation.nodeId
    );
  }

  if (type === "set_text") {
    if (node.type !== "TEXT") {
      throw Error(
        "Node không phải TEXT: " +
        operation.nodeId
      );
    }

    await fontReady(node);
    node.characters = operation.text;
    return;
  }

  if (type === "set_fill") {
    if (!("fills" in node)) {
      throw Error(
        "Node không có fills: " +
        operation.nodeId
      );
    }

    node.fills = [
      solid(operation.color)
    ];
    return;
  }

  if (type === "rename") {
    node.name = operation.name;
    return;
  }

  if (type === "move") {
    if (
      !("x" in node) ||
      !("y" in node)
    ) {
      throw Error(
        "Node không thể di chuyển."
      );
    }

    node.x = operation.x;
    node.y = operation.y;
    return;
  }

  if (type === "resize") {
    if (
      typeof node.resize !== "function"
    ) {
      throw Error(
        "Node không thể resize."
      );
    }

    node.resize(
      operation.width,
      operation.height
    );
    return;
  }

  throw Error(
    "Lệnh không hỗ trợ: " + type
  );
}

figma.ui.onmessage = async message => {
  if (
    message.type === "apply" &&
    active
  ) {
    const job = active;
    active = null;

    try {
      await api({
        op: "reserve",
        token,
        id: job.id
      });

      let completed = 0;

      try {
        for (const operation of job.operations) {
          await modify(operation);
          completed++;
        }

        await api({
          op: "finish",
          token,
          id: job.id,
          success: true,
          result:
            "Đã áp dụng " +
            completed +
            " lệnh."
        });

        figma.notify(
          "ARK AI đã sửa " +
          completed +
          " mục."
        );

        send("state", {
          text:
            "Hoàn tất " +
            completed +
            " thao tác."
        });

      } catch (error) {
        await api({
          op: "finish",
          token,
          id: job.id,
          success: false,
          result:
            "Đã chạy " +
            completed +
            " lệnh, lỗi: " +
            error.message
        }).catch(() => {});

        send("state", {
          text:
            "Lỗi sau " +
            completed +
            " lệnh: " +
            error.message +
            ". Kiểm tra canvas trước khi thử lại."
        });
      }

    } catch (error) {
      send("state", {
        text:
          "Không duyệt được: " +
          error.message
      });
    }
  }

  if (
    message.type === "reject" &&
    active
  ) {
    const job = active;
    active = null;

    try {
      await api({
        op: "reject",
        token,
        id: job.id
      });

      send("state", {
        text: "Đã từ chối thao tác."
      });

    } catch (error) {
      send("state", {
        text: error.message
      });
    }
  }
};

start().catch(error =>
  send("state", {
    text:
      "Không tạo mã: " +
      error.message
  })
);

setInterval(poll, 2500);
