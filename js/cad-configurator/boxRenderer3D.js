const MATERIALS = {
  black: { color: "#465564", alpha: 1 },
  white: { color: "#dcebf5", alpha: 1 },
  transparent: { color: "#83bfdf", alpha: 0.38 },
};

function shadeColor(hex, factor) {
  const channels = hex.slice(1).match(/.{2}/g).map((part) => Number.parseInt(part, 16));
  const shaded = channels.map((channel) => Math.round(Math.min(255, channel * factor)));
  return `rgb(${shaded.join(" ")})`;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function createFaces(spec, lidOpen) {
  const faces = [];
  const { widthMm: width, depthMm: depth, heightMm: height } = spec;
  const wall = Math.min(spec.wallThicknessMm, width / 10, depth / 10, height / 5);
  const body = MATERIALS[spec.bodyColor];
  const inner = { color: "#a9cce3", alpha: 1 };

  function addCuboid(x0, y0, z0, x1, y1, z1, material, outline = true) {
    const point = (x, y, z) => ({ x, y, z });
    const a = point(x0, y0, z0);
    const b = point(x1, y0, z0);
    const c = point(x1, y1, z0);
    const d = point(x0, y1, z0);
    const e = point(x0, y0, z1);
    const f = point(x1, y0, z1);
    const g = point(x1, y1, z1);
    const h = point(x0, y1, z1);
    const surfaces = [
      [[a, b, f, e], 0.82],
      [[b, c, g, f], 0.68],
      [[c, d, h, g], 0.9],
      [[d, a, e, h], 0.75],
      [[e, f, g, h], 1.12],
      [[a, d, c, b], 0.55],
    ];
    for (const [points, shade] of surfaces) {
      faces.push({
        points,
        fill: shadeColor(material.color, shade),
        alpha: material.alpha,
        outline,
      });
    }
  }

  addCuboid(0, 0, 0, width, depth, wall, body);
  addCuboid(0, 0, wall, width, wall, height, body);
  addCuboid(0, depth - wall, wall, width, depth, height, body);
  addCuboid(0, wall, wall, wall, depth - wall, height, body);
  addCuboid(width - wall, wall, wall, width, depth - wall, height, body);
  addCuboid(wall, wall, wall, width - wall, depth - wall, wall, inner, false);

  const innerWidth = width - 2 * wall;
  const innerDepth = depth - 2 * wall;
  const columnTotal = sum(spec.columnWidthsMm);
  const rowTotal = sum(spec.rowDepthsMm);
  let accumulated = 0;
  for (const columnWidth of spec.columnWidthsMm.slice(0, -1)) {
    accumulated += columnWidth;
    const x = wall + innerWidth * (accumulated / columnTotal);
    addCuboid(x - wall / 2, wall, wall, x + wall / 2, depth - wall, height, body);
  }

  accumulated = 0;
  for (const rowDepth of spec.rowDepthsMm.slice(0, -1)) {
    accumulated += rowDepth;
    const y = wall + innerDepth * (accumulated / rowTotal);
    addCuboid(wall, y - wall / 2, wall, width - wall, y + wall / 2, height, body);
  }

  if (spec.hasLid) {
    const lidMaterial = MATERIALS[spec.lidColor];
    const thickness = Math.max(1.2, wall * 0.8);
    const openingAngle = lidOpen ? 1.08 : 0;
    const cosine = Math.cos(openingAngle);
    const sine = Math.sin(openingAngle);
    const x0 = wall;
    const x1 = width - wall;
    const lidCorners = [];
    for (const y of [0, depth]) {
      for (const zOffset of [0, thickness]) {
        lidCorners.push({
          x: x0,
          y: y * cosine - zOffset * sine,
          z: height + y * sine + zOffset * cosine,
        });
        lidCorners.push({
          x: x1,
          y: y * cosine - zOffset * sine,
          z: height + y * sine + zOffset * cosine,
        });
      }
    }
    const [backBottomLeft, backBottomRight, backTopLeft, backTopRight,
      frontBottomLeft, frontBottomRight, frontTopLeft, frontTopRight] = lidCorners;
    const lidSurfaces = [
      [backBottomLeft, frontBottomLeft, frontBottomRight, backBottomRight],
      [backTopLeft, backTopRight, frontTopRight, frontTopLeft],
      [backBottomLeft, backTopLeft, frontTopLeft, frontBottomLeft],
      [backBottomRight, frontBottomRight, frontTopRight, backTopRight],
      [backBottomLeft, backBottomRight, backTopRight, backTopLeft],
      [frontBottomLeft, frontTopLeft, frontTopRight, frontBottomRight],
    ];
    for (const points of lidSurfaces) {
      faces.push({
        points,
        fill: shadeColor(lidMaterial.color, 1.04),
        alpha: lidMaterial.alpha,
        outline: true,
      });
    }
  }

  return { faces, wall };
}

export function createBoxRenderer(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError("O visualizador 3D precisa de um elemento canvas.");
  }
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Este navegador não oferece suporte ao canvas 2D.");

  let spec = null;
  let lidOpen = false;
  let yaw = -0.75;
  let pitch = 0.72;
  let zoom = 1;
  let dragPoint = null;

  function render() {
    const bounds = canvas.getBoundingClientRect();
    const cssWidth = bounds.width;
    const cssHeight = bounds.height;
    if (!spec || cssWidth <= 0 || cssHeight <= 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(cssWidth * pixelRatio);
    const pixelHeight = Math.round(cssHeight * pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);

    const { faces, wall } = createFaces(spec, lidOpen);
    const center = {
      x: spec.widthMm / 2,
      y: spec.depthMm / 2,
      z: spec.heightMm / 2,
    };
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const transform = (point) => {
      const x = point.x - center.x;
      const y = point.y - center.y;
      const z = point.z - center.z;
      const horizontal = x * cosYaw - y * sinYaw;
      const depthAxis = x * sinYaw + y * cosYaw;
      return {
        x: horizontal,
        y: depthAxis * sinPitch - z * cosPitch,
        depth: depthAxis * cosPitch + z * sinPitch,
      };
    };
    const projectedFaces = faces.map((face) => {
      const points = face.points.map(transform);
      return {
        ...face,
        points,
        depth: sum(points.map((point) => point.depth)) / points.length,
      };
    }).sort((left, right) => left.depth - right.depth);
    const allPoints = projectedFaces.flatMap((face) => face.points);
    const minX = Math.min(...allPoints.map((point) => point.x));
    const maxX = Math.max(...allPoints.map((point) => point.x));
    const minY = Math.min(...allPoints.map((point) => point.y));
    const maxY = Math.max(...allPoints.map((point) => point.y));
    const padding = Math.max(22, wall * 2);
    const scale = Math.min(
      ((cssWidth - 2 * padding) / Math.max(1, maxX - minX)) * zoom,
      ((cssHeight - 2 * padding) / Math.max(1, maxY - minY)) * zoom,
    );
    const projectedCenterX = (minX + maxX) / 2;
    const projectedCenterY = (minY + maxY) / 2;

    context.save();
    context.translate(cssWidth / 2, cssHeight / 2);
    context.scale(scale, scale);
    context.translate(-projectedCenterX, -projectedCenterY);
    context.shadowColor = "rgba(17, 43, 74, 0.13)";
    context.shadowBlur = 7 / scale;
    context.shadowOffsetY = 3 / scale;

    for (const face of projectedFaces) {
      context.beginPath();
      face.points.forEach((point, index) => {
        const x = point.x;
        const y = -point.y;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
      context.globalAlpha = face.alpha;
      context.fillStyle = face.fill;
      context.fill();
      context.shadowColor = "transparent";
      if (face.outline) {
        context.strokeStyle = spec.bodyColor === "black" ? "#263746" : "#547a96";
        context.lineWidth = 0.85 / scale;
        context.stroke();
      }
    }
    context.restore();

    if (spec.hasFingerNotch) drawFingerNotches(cssWidth, cssHeight, scale, transform, spec);
    if (spec.hasLid && spec.lidText.trim()) {
      const thickness = Math.max(1.2, wall * 0.8);
      const openingAngle = lidOpen ? 1.08 : 0;
      const textCenter = transform({
        x: spec.widthMm / 2,
        y: spec.depthMm * Math.cos(openingAngle) / 2 - thickness * Math.sin(openingAngle) / 2,
        z: spec.heightMm + spec.depthMm * Math.sin(openingAngle) / 2 + thickness * Math.cos(openingAngle) / 2,
      });
      context.save();
      context.translate(
        (textCenter.x - projectedCenterX) * scale + cssWidth / 2,
        -(textCenter.y - projectedCenterY) * scale + cssHeight / 2,
      );
      context.rotate(Math.atan2(-sinYaw * sinPitch, cosYaw));
      context.fillStyle = spec.lidColor === "black" ? "#f5faff" : "#254965";
      context.font = `700 ${Math.max(8, Math.min(18, spec.widthMm * scale * 0.045))}px Nunito, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(spec.lidText.trim(), 0, 0, spec.widthMm * scale * 0.72);
      context.restore();
    }
  }

  function drawFingerNotches(cssWidth, cssHeight, scale, transform, currentSpec) {
    const columnTotal = sum(currentSpec.columnWidthsMm);
    const innerWidth = currentSpec.widthMm - 2 * currentSpec.wallThicknessMm;
    let accumulated = 0;
    const projectedFaces = [];
    for (let column = 0; column < currentSpec.dividerCols; column += 1) {
      const cellWidth = currentSpec.columnWidthsMm[column];
      const centerX = currentSpec.wallThicknessMm + innerWidth * ((accumulated + cellWidth / 2) / columnTotal);
      const halfWidth = Math.min(cellWidth * 0.2, 12);
      const notchDepth = Math.min(currentSpec.heightMm * 0.2, 7);
      const points = [
        transform({ x: centerX - halfWidth, y: currentSpec.depthMm, z: currentSpec.heightMm }),
        transform({ x: centerX, y: currentSpec.depthMm - notchDepth, z: currentSpec.heightMm - notchDepth }),
        transform({ x: centerX + halfWidth, y: currentSpec.depthMm, z: currentSpec.heightMm }),
      ];
      projectedFaces.push(points);
      accumulated += cellWidth;
    }

    const fullBounds = createFaces(currentSpec, lidOpen).faces.flatMap((face) => face.points).map(transform);
    const overallMinX = Math.min(...fullBounds.map((point) => point.x));
    const overallMaxX = Math.max(...fullBounds.map((point) => point.x));
    const overallMinY = Math.min(...fullBounds.map((point) => point.y));
    const overallMaxY = Math.max(...fullBounds.map((point) => point.y));
    const centerX = (overallMinX + overallMaxX) / 2;
    const centerY = (overallMinY + overallMaxY) / 2;
    const xOffset = cssWidth / 2 - centerX * scale;
    const yOffset = cssHeight / 2 + centerY * scale;

    context.save();
    context.strokeStyle = currentSpec.bodyColor === "black" ? "#718293" : "#f7fbff";
    context.fillStyle = "#a9cce3";
    context.lineWidth = Math.max(1.4, scale * 1.7);
    for (const points of projectedFaces) {
      context.beginPath();
      context.moveTo(points[0].x * scale + xOffset, -points[0].y * scale + yOffset);
      context.quadraticCurveTo(
        points[1].x * scale + xOffset,
        -points[1].y * scale + yOffset,
        points[2].x * scale + xOffset,
        -points[2].y * scale + yOffset,
      );
      context.closePath();
      context.fill();
      context.stroke();
    }
    context.restore();
  }

  function setSpec(nextSpec) {
    spec = nextSpec;
    if (!spec.hasLid) lidOpen = false;
    render();
  }

  function reset() {
    yaw = -0.75;
    pitch = 0.72;
    zoom = 1;
    render();
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragPoint = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragPoint) return;
    const deltaX = event.clientX - dragPoint.x;
    const deltaY = event.clientY - dragPoint.y;
    yaw += deltaX * 0.009;
    pitch = Math.max(0.18, Math.min(1.35, pitch + deltaY * 0.008));
    dragPoint = { x: event.clientX, y: event.clientY };
    render();
  });
  const stopDragging = () => {
    dragPoint = null;
    canvas.classList.remove("is-dragging");
  };
  canvas.addEventListener("pointerup", stopDragging);
  canvas.addEventListener("pointercancel", stopDragging);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom = Math.max(0.65, Math.min(2.4, zoom * Math.exp(-event.deltaY * 0.001)));
    render();
  }, { passive: false });
  canvas.addEventListener("keydown", (event) => {
    const increments = {
      ArrowLeft: [-0.12, 0],
      ArrowRight: [0.12, 0],
      ArrowUp: [0, -0.08],
      ArrowDown: [0, 0.08],
    };
    const change = increments[event.key];
    if (!change) return;
    event.preventDefault();
    yaw += change[0];
    pitch = Math.max(0.18, Math.min(1.35, pitch + change[1]));
    render();
  });

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(render).observe(canvas);
  } else {
    window.addEventListener("resize", render);
  }

  return {
    setSpec,
    rotate(amount) {
      yaw += amount;
      render();
    },
    tilt(amount) {
      pitch = Math.max(0.18, Math.min(1.35, pitch + amount));
      render();
    },
    zoomIn() {
      zoom = Math.min(2.4, zoom * 1.15);
      render();
    },
    zoomOut() {
      zoom = Math.max(0.65, zoom / 1.15);
      render();
    },
    reset,
    toggleLid() {
      lidOpen = !lidOpen;
      render();
      return lidOpen;
    },
  };
}
