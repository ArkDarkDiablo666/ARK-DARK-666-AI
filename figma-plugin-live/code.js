
figma.showUI(__html__, {
  width: 410,
  height: 530,
  themeColors: true
});

// Giảm việc duyệt instance ẩn trong file lớn.
figma.skipInvisibleInstanceChildren = true;

function num(value) {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? Math.round(value * 100) / 100
    : null;
}

function toHex(paint) {
  if (!paint || paint.type !== "SOLID") {
    return null;
  }

  const color = paint.color;

  return "#" + [
    color.r,
    color.g,
    color.b
  ].map(value =>
    Math.round(value * 255)
      .toString(16)
      .padStart(2, "0")
  ).join("").toUpperCase();
}

function summary(node) {
  const result = {
    id: node.id,
    name: String(node.name || "").slice(0, 120),
    type: node.type,
    parentId: node.parent?.id || null
  };

  if ("x" in node) result.x = num(node.x);
  if ("y" in node) result.y = num(node.y);

  if (node.absoluteBoundingBox) {
    result.absX = num(
      node.absoluteBoundingBox.x
    );

    result.absY = num(
      node.absoluteBoundingBox.y
    );
  }

  if ("width" in node) {
    result.width = num(node.width);
  }

  if ("height" in node) {
    result.height = num(node.height);
  }

  if (node.type === "TEXT") {
    result.text = String(
      node.characters || ""
    ).slice(0, 500);
  }

  if (
    "fills" in node &&
    Array.isArray(node.fills)
  ) {
    result.fills = node.fills
      .slice(0, 3)
      .map(toHex)
      .filter(Boolean);
  }

  if ("children" in node) {
    result.children = node.children.length;
  }

  return result;
}

// ===================================================
// TIM LAYER TRONG PAGE HOAC SELECTION
// ===================================================

async function findLayers(args) {
  const query = String(args.query || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!query) {
    throw Error("Thiếu từ khóa tìm kiếm.");
  }

  const roots = args.scope === "selection"
    ? figma.currentPage.selection
    : [figma.currentPage];

  const stack = [...roots];
  const matches = [];

  let scanned = 0;

  while (
    stack.length &&
    scanned < 6000 &&
    matches.length < 50
  ) {
    const node = stack.pop();

    scanned++;

    const name = String(node.name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    if (name.includes(query)) {
      matches.push(summary(node));
    }

    if ("children" in node) {
      for (
        let i = node.children.length - 1;
        i >= 0;
        i--
      ) {
        stack.push(node.children[i]);
      }
    }

    // Nhường lượt cho UI, giảm đứng hình.
    if (scanned % 250 === 0) {
      await new Promise(resolve =>
        setTimeout(resolve, 0)
      );
    }
  }

  return {
    page: figma.currentPage.name,
    matches,
    scanned,
    complete: stack.length === 0,
    remainingKnown: stack.length,
    note: stack.length
      ? "Chưa quét hết. Hãy chọn Frame và tìm trong Selection."
      : "Đã quét xong phạm vi."
  };
}

// ===================================================
// THUC THI LENH DUOC PHE DUYET
// ===================================================

async function run(job) {
  const {
    action,
    args
  } = job;

  if (action === "find") {
    return findLayers(args);
  }

  if (action === "selection") {
    return {
      page: figma.currentPage.name,
      nodes: figma.currentPage.selection
        .slice(0, 50)
        .map(summary)
    };
  }

  const node = await figma.getNodeByIdAsync(
    args.nodeId
  );

  if (!node) {
    throw Error(
      "Không tìm thấy node " + args.nodeId
    );
  }

  if (action === "inspect") {
    const children = "children" in node
      ? node.children.slice(0, 100).map(summary)
      : [];

    return {
      node: summary(node),
      children,
      truncated:
        "children" in node &&
        node.children.length > 100
    };
  }

  if (figma.editorType !== "figma") {
    throw Error(
      "Chỉ được chỉnh sửa trong Figma Design."
    );
  }

  if (action === "set_text") {
    if (node.type !== "TEXT") {
      throw Error("Node phải là TEXT.");
    }

    const fonts = node.characters.length
      ? node.getRangeAllFontNames(
          0,
          node.characters.length
        )
      : [node.fontName];

    for (const font of fonts) {
      if (font !== figma.mixed) {
        await figma.loadFontAsync(font);
      }
    }

    node.characters = args.text;

  } else if (action === "set_fill") {
    if (
      !("fills" in node) ||
      node.type === "INSTANCE"
    ) {
      throw Error(
        "Node này không hỗ trợ thay fill trực tiếp."
      );
    }

    const hex = args.color.slice(1);

    node.fills = [{
      type: "SOLID",
      color: {
        r: parseInt(hex.slice(0, 2), 16) / 255,
        g: parseInt(hex.slice(2, 4), 16) / 255,
        b: parseInt(hex.slice(4, 6), 16) / 255
      }
    }];

  } else if (action === "move") {
    if (!("x" in node && "y" in node)) {
      throw Error("Node không hỗ trợ di chuyển.");
    }

    node.x = args.x;
    node.y = args.y;

  } else if (action === "resize") {
    if (typeof node.resize !== "function") {
      throw Error("Node không hỗ trợ resize.");
    }

    node.resize(
      args.width,
      args.height
    );

  } else if (action === "rename") {
    node.name = args.name;

  } else {
    throw Error(
      "Lệnh không hỗ trợ: " + action
    );
  }

  return {
    changed: true,
    action,
    node: summary(node)
  };
}

// ===================================================
// GIAO TIEP VOI PLUGIN UI
// ===================================================

figma.ui.onmessage = async message => {
  if (message.type === "identity") {
    figma.ui.postMessage({
      type: "identity",
      fileKey: figma.fileKey || "",
      fileName: figma.root.name,
      page: figma.currentPage.name
    });

    return;
  }

  if (
    message.type !== "run" ||
    !message.job
  ) {
    return;
  }

  try {
    const result = await run(message.job);

    figma.ui.postMessage({
      type: "result",
      jobId: message.job.id,
      ok: true,
      result
    });

  } catch (error) {
    figma.ui.postMessage({
      type: "result",
      jobId: message.job.id,
      ok: false,
      result: {
        error: String(error.message || error)
      }
    });
  }
};

figma.ui.postMessage({
  type: "identity",
  fileKey: figma.fileKey || "",
  fileName: figma.root.name,
  page: figma.currentPage.name
});
