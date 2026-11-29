// Video 3D (Three.js).
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Video 3D (Three.js) -----
  let R3 = null;

 const S3 = new WeakMap();

  function drawMeshes(sc, lt, fade) {
    const ms = (sc.elements || []).filter((e) => e.type === "mesh");
    if (!ms.length || !window.THREE) return;
    const W = cv.width, H = cv.height, T = THREE, VH = 4.97;
    if (!R3) { R3 = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R3.setClearColor(0x000000, 0); }
    R3.setSize(W, H, false);
    let S = S3.get(sc);
    if (!S) {
      S = { scene: new T.Scene(), cam: new T.PerspectiveCamera(45, W / H, 0.1, 100), objs: [] };
      S.cam.position.z = 6;
      S.scene.add(new T.AmbientLight(0xffffff, 0.6));
      const dl = new T.DirectionalLight(0xffffff, 0.9); dl.position.set(3, 4, 5); S.scene.add(dl);
      const G = { box: () => new T.BoxGeometry(1, 1, 1), sphere: () => new T.SphereGeometry(0.6, 32, 24), torus: () => new T.TorusGeometry(0.5, 0.2, 20, 48), cone: () => new T.ConeGeometry(0.6, 1.1, 32), cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1.1, 32), icosahedron: () => new T.IcosahedronGeometry(0.65, 0) };
      ms.forEach((e) => {
        const m = new T.Mesh((G[e.shape] || G.box)(), new T.MeshStandardMaterial({ color: e.color || "#4da3ff", metalness: 0.3, roughness: 0.4, wireframe: !!e.wireframe }));
        S.scene.add(m); S.objs.push([m, e]);
      });
      S3.set(sc, S);
    }
    S.cam.aspect = W / H; S.cam.updateProjectionMatrix();
    S.objs.forEach(([m, e]) => {
      const a = e.anim || {}, p = a.type && a.type !== "none" ? ease(clamp((lt - (a.delay || 0)) / (a.duration || 0.8))) : 1;
      const sp = e.spin || [0, 0.6, 0], sz = (e.size || 0.3) * VH * p * (a.loop === "pulse" ? 1 + Math.sin(lt * 4) * 0.05 : 1);
      const k3 = Array.isArray(e.scale) ? e.scale : [1, 1, 1]; m.scale.set(Math.max(sz * (Number(k3[0]) || 1), 0.001), Math.max(sz * (Number(k3[1]) || 1), 0.001), Math.max(sz * (Number(k3[2]) || 1), 0.001));
      m.rotation.set(sp[0] * lt, sp[1] * lt, (sp[2] || 0) * lt);
      m.position.set(((e.x ?? 0.5) - 0.5) * VH * (W / H), -((e.y ?? 0.5) - 0.5) * VH + (a.loop === "float" ? Math.sin(lt * 2) * 0.12 : 0), 0);
    });
    R3.render(S.scene, S.cam);
    ctx.save(); ctx.globalAlpha = clamp(fade); ctx.drawImage(R3.domElement, 0, 0, W, H); ctx.restore();
  }
