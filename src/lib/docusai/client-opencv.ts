"use client";

type CVMat = {
  rows: number;
  cols: number;
  data?: Uint8Array;
  data32S?: Int32Array;
  intPtr: (row: number, col: number) => number[];
  clone?: () => CVMat;
  delete: () => void;
};

type CVMatVector = {
  size: () => number;
  get: (index: number) => CVMat;
  delete: () => void;
};

type CVSize = unknown;

type OpenCVRuntime = {
  imread: (canvas: HTMLCanvasElement) => CVMat;
  imshow: (canvas: HTMLCanvasElement, mat: CVMat) => void;
  Mat: new () => CVMat;
  MatVector: new () => CVMatVector;
  Size: new (width: number, height: number) => CVSize;
  cvtColor: (src: CVMat, dst: CVMat, code: number) => void;
  GaussianBlur: (src: CVMat, dst: CVMat, ksize: CVSize, sigmaX: number) => void;
  Canny: (
    src: CVMat,
    dst: CVMat,
    threshold1: number,
    threshold2: number,
  ) => void;
  findContours: (
    image: CVMat,
    contours: CVMatVector,
    hierarchy: CVMat,
    mode: number,
    method: number,
  ) => void;
  approxPolyDP: (
    curve: CVMat,
    approxCurve: CVMat,
    epsilon: number,
    closed: boolean,
  ) => void;
  arcLength: (curve: CVMat, closed: boolean) => number;
  contourArea: (contour: CVMat) => number;
  matFromArray: (
    rows: number,
    cols: number,
    type: number,
    array: number[],
  ) => CVMat;
  getPerspectiveTransform: (src: CVMat, dst: CVMat) => CVMat;
  warpPerspective: (
    src: CVMat,
    dst: CVMat,
    transform: CVMat,
    dsize: CVSize,
  ) => void;
  adaptiveThreshold: (
    src: CVMat,
    dst: CVMat,
    maxValue: number,
    adaptiveMethod: number,
    thresholdType: number,
    blockSize: number,
    c: number,
  ) => void;
  threshold?: (
    src: CVMat,
    dst: CVMat,
    thresh: number,
    maxValue: number,
    type: number,
  ) => void;
  dilate?: (src: CVMat, dst: CVMat, kernel: CVMat) => void;
  boundingRect?: (contour: CVMat) => {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  COLOR_RGBA2GRAY: number;
  COLOR_GRAY2RGBA: number;
  ADAPTIVE_THRESH_GAUSSIAN_C: number;
  THRESH_BINARY: number;
  THRESH_OTSU?: number;
  RETR_EXTERNAL: number;
  RETR_LIST?: number;
  CHAIN_APPROX_SIMPLE: number;
  CV_32FC2: number;
};

export type CropPoint = { x: number; y: number };

type Point = CropPoint;

type ImageEnhancementOptions = {
  crop?: boolean;
  binarize?: boolean;
  contrast?: number;
  rotation?: 0 | 90 | 180 | 270;
  invert?: boolean;
};

declare global {
  interface Window {
    cv?: Partial<OpenCVRuntime> | Promise<Partial<OpenCVRuntime>>;
    docusaiOpenCVLoading?: Promise<OpenCVRuntime>;
  }
}

const isReadyOpenCV = (value: unknown): value is OpenCVRuntime => {
  const cv = value as Partial<OpenCVRuntime> | undefined;

  return Boolean(
    cv?.imread &&
      cv.imshow &&
      cv.Mat &&
      cv.MatVector &&
      cv.Size &&
      cv.cvtColor &&
      cv.GaussianBlur &&
      cv.Canny &&
      cv.findContours &&
      cv.approxPolyDP &&
      cv.arcLength &&
      cv.contourArea &&
      cv.matFromArray &&
      cv.getPerspectiveTransform &&
      cv.warpPerspective &&
      cv.adaptiveThreshold,
  );
};

const sleep = (milliseconds: number) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

async function resolveWindowOpenCV() {
  const candidate = window.cv;

  if (candidate && typeof (candidate as Promise<unknown>).then === "function") {
    window.cv = await candidate;
  }

  return window.cv;
}

async function waitForOpenCVReady(timeoutMs = 30000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const cv = await resolveWindowOpenCV();

    if (isReadyOpenCV(cv)) {
      return cv;
    }

    await sleep(100);
  }

  throw new Error(
    "OpenCV no inicializó en el navegador. Revisa que /vendor/opencv.js cargue con status 200 y que el navegador no lo bloquee.",
  );
}

async function loadOpenCV() {
  if (window.docusaiOpenCVLoading) {
    return window.docusaiOpenCVLoading;
  }

  if (isReadyOpenCV(await resolveWindowOpenCV())) {
    return window.cv as OpenCVRuntime;
  }

  window.docusaiOpenCVLoading = new Promise<OpenCVRuntime>(
    (resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-docusai-opencv="true"]',
      );
      const script = existing || document.createElement("script");

      script.dataset.docusaiOpencv = "true";
      script.src = "/vendor/opencv.js";
      script.async = true;
      script.onerror = () => {
        reject(new Error("No pude cargar /vendor/opencv.js."));
      };
      script.onload = () => {
        waitForOpenCVReady().then(resolve).catch(reject);
      };

      if (!existing) {
        document.body.appendChild(script);
        return;
      }

      waitForOpenCVReady().then(resolve).catch(reject);
    },
  );

  return window.docusaiOpenCVLoading;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("No pude exportar la imagen procesada."));
          return;
        }

        resolve(blob);
      },
      type,
      0.92,
    );
  });
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function orderPoints(points: Point[]) {
  const sums = points.map((point) => point.x + point.y);
  const diffs = points.map((point) => point.y - point.x);

  return [
    points[sums.indexOf(Math.min(...sums))],
    points[diffs.indexOf(Math.min(...diffs))],
    points[sums.indexOf(Math.max(...sums))],
    points[diffs.indexOf(Math.max(...diffs))],
  ];
}

function pointsFromContour(contour: CVMat) {
  const points: Point[] = [];

  if (contour.data32S && contour.data32S.length >= contour.rows * 2) {
    for (let index = 0; index < contour.rows; index += 1) {
      points.push({
        x: contour.data32S[index * 2],
        y: contour.data32S[index * 2 + 1],
      });
    }

    return points;
  }

  for (let index = 0; index < contour.rows; index += 1) {
    const pointer = contour.intPtr(index, 0);
    points.push({ x: pointer[0], y: pointer[1] });
  }

  return points;
}

function rectToPoints(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
}

function getPointsBounds(points: Point[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function isLikelyFullDocument(points: Point[], source: CVMat) {
  if (points.length !== 4) {
    return false;
  }

  const bounds = getPointsBounds(points);
  const widthRatio = bounds.width / source.cols;
  const heightRatio = bounds.height / source.rows;
  const areaRatio =
    (bounds.width * bounds.height) / (source.cols * source.rows);
  const aspectRatio = bounds.width / Math.max(1, bounds.height);

  return (
    widthRatio >= 0.35 &&
    heightRatio >= 0.35 &&
    areaRatio >= 0.2 &&
    aspectRatio >= 0.2 &&
    aspectRatio <= 5
  );
}

function findBestDocumentPointsInContours(
  cv: OpenCVRuntime,
  contours: CVMatVector,
  source: CVMat,
  minAreaRatio: number,
) {
  const minArea = source.rows * source.cols * minAreaRatio;
  let bestQuad: Point[] | null = null;
  let bestQuadArea = 0;
  let bestRect: Point[] | null = null;
  let bestRectArea = 0;

  for (let index = 0; index < contours.size(); index += 1) {
    const contour = contours.get(index);
    const area = cv.contourArea(contour);

    if (area < minArea) {
      contour.delete();
      continue;
    }

    if (cv.boundingRect && area > bestRectArea) {
      const rect = cv.boundingRect(contour);
      const rectPoints = rectToPoints(rect);
      const rectArea = rect.width * rect.height;

      if (rectArea > minArea && isLikelyFullDocument(rectPoints, source)) {
        bestRect = rectPoints;
        bestRectArea = area;
      }
    }

    for (const epsilonRatio of [0.015, 0.02, 0.03, 0.04, 0.06, 0.08]) {
      const approx = new cv.Mat();
      cv.approxPolyDP(
        contour,
        approx,
        epsilonRatio * cv.arcLength(contour, true),
        true,
      );

      if (approx.rows === 4 && area > bestQuadArea) {
        const approxPoints = pointsFromContour(approx);

        if (isLikelyFullDocument(approxPoints, source)) {
          bestQuad = approxPoints;
          bestQuadArea = area;
        }
      }

      approx.delete();

      if (bestQuadArea === area) {
        break;
      }
    }

    contour.delete();
  }

  return bestQuad || bestRect;
}

function findContoursForMask(cv: OpenCVRuntime, mask: CVMat) {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  cv.findContours(
    mask,
    contours,
    hierarchy,
    cv.RETR_LIST ?? cv.RETR_EXTERNAL,
    cv.CHAIN_APPROX_SIMPLE,
  );

  return { contours, hierarchy };
}

function findDocumentPoints(
  cv: OpenCVRuntime,
  source: CVMat,
  options: { minAreaRatio?: number } = {},
) {
  const gray = new cv.Mat();
  const blur = new cv.Mat();
  const edges = new cv.Mat();
  const dilatedEdges = new cv.Mat();
  const binary = new cv.Mat();
  const minAreaRatio = options.minAreaRatio ?? 0.12;

  try {
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
    cv.Canny(blur, edges, 35, 120);

    const edgeMask = cv.dilate ? dilatedEdges : edges;

    if (cv.dilate) {
      const kernel = new cv.Mat();
      try {
        cv.dilate(edges, dilatedEdges, kernel);
      } finally {
        kernel.delete();
      }
    }

    const edgeContours = findContoursForMask(cv, edgeMask);
    try {
      const edgePoints = findBestDocumentPointsInContours(
        cv,
        edgeContours.contours,
        source,
        minAreaRatio,
      );

      if (edgePoints) {
        return edgePoints;
      }
    } finally {
      edgeContours.contours.delete();
      edgeContours.hierarchy.delete();
    }

    if (cv.threshold) {
      cv.threshold(
        blur,
        binary,
        0,
        255,
        cv.THRESH_BINARY + (cv.THRESH_OTSU ?? 0),
      );

      const binaryContours = findContoursForMask(cv, binary);
      try {
        return findBestDocumentPointsInContours(
          cv,
          binaryContours.contours,
          source,
          minAreaRatio,
        );
      } finally {
        binaryContours.contours.delete();
        binaryContours.hierarchy.delete();
      }
    }

    return null;
  } finally {
    gray.delete();
    blur.delete();
    edges.delete();
    dilatedEdges.delete();
    binary.delete();
  }
}

function warpDocumentFromPoints(
  cv: OpenCVRuntime,
  source: CVMat,
  points: Point[],
  options: { allowSmall?: boolean } = {},
) {
  const ordered = orderPoints(points);
  const width = Math.max(
    1,
    Math.round(
      Math.max(
        distance(ordered[0], ordered[1]),
        distance(ordered[2], ordered[3]),
      ),
    ),
  );
  const height = Math.max(
    1,
    Math.round(
      Math.max(
        distance(ordered[0], ordered[3]),
        distance(ordered[1], ordered[2]),
      ),
    ),
  );

  if (
    !options.allowSmall &&
    (width < source.cols * 0.35 || height < source.rows * 0.35)
  ) {
    return null;
  }

  const srcPoints = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    ordered.flatMap((point) => [point.x, point.y]),
  );
  const dstPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0,
    0,
    width,
    0,
    width,
    height,
    0,
    height,
  ]);
  const transform = cv.getPerspectiveTransform(srcPoints, dstPoints);
  const warped = new cv.Mat();

  try {
    cv.warpPerspective(source, warped, transform, new cv.Size(width, height));
    return warped;
  } finally {
    srcPoints.delete();
    dstPoints.delete();
    transform.delete();
  }
}

function applyCanvasAdjustments(
  canvas: HTMLCanvasElement,
  options: Required<
    Pick<ImageEnhancementOptions, "contrast" | "rotation" | "invert">
  >,
) {
  const rotation = options.rotation;
  const shouldSwapSize = rotation === 90 || rotation === 270;
  const adjustedCanvas = document.createElement("canvas");
  const context = adjustedCanvas.getContext("2d");

  if (!context) {
    return canvas;
  }

  adjustedCanvas.width = shouldSwapSize ? canvas.height : canvas.width;
  adjustedCanvas.height = shouldSwapSize ? canvas.width : canvas.height;
  context.filter = [
    `contrast(${Math.round(options.contrast * 100)}%)`,
    options.invert ? "invert(100%)" : "",
  ]
    .filter(Boolean)
    .join(" ");

  context.translate(adjustedCanvas.width / 2, adjustedCanvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

  return adjustedCanvas;
}

async function processImageFileWithCanvas(
  file: File,
  options: Required<
    Pick<ImageEnhancementOptions, "contrast" | "rotation" | "invert">
  >,
) {
  const bitmap = await createImageBitmap(file);
  const inputCanvas = document.createElement("canvas");
  const context = inputCanvas.getContext("2d");

  if (!context) {
    bitmap.close();
    throw new Error("Canvas 2D no disponible para procesar imagen.");
  }

  inputCanvas.width = bitmap.width;
  inputCanvas.height = bitmap.height;
  context.drawImage(bitmap, 0, 0);

  const finalCanvas = applyCanvasAdjustments(inputCanvas, options);
  const blob = await canvasToBlob(finalCanvas, file.type || "image/jpeg");
  bitmap.close();

  return new File([blob], file.name, {
    type: file.type || "image/jpeg",
    lastModified: Date.now(),
  });
}

function enhanceForOcr(cv: OpenCVRuntime, source: CVMat) {
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const threshold = new cv.Mat();

  try {
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(3, 3), 0);
    cv.adaptiveThreshold(
      blurred,
      threshold,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY,
      25,
      11,
    );

    return threshold;
  } finally {
    gray.delete();
    blurred.delete();
  }
}

export async function enhanceImageFileWithOpenCV(
  file: File,
  options: ImageEnhancementOptions = {},
) {
  const shouldCrop = options.crop !== false;
  const shouldBinarize = options.binarize === true;
  const contrast = Math.min(2.5, Math.max(0.8, options.contrast ?? 1));
  const rotation = options.rotation ?? 0;
  const invert = options.invert === true;

  if (!shouldCrop && !shouldBinarize) {
    return processImageFileWithCanvas(file, {
      contrast,
      rotation,
      invert,
    });
  }

  const cv = await loadOpenCV();
  const bitmap = await createImageBitmap(file);
  const inputCanvas = document.createElement("canvas");
  const outputCanvas = document.createElement("canvas");

  inputCanvas.width = bitmap.width;
  inputCanvas.height = bitmap.height;

  const context = inputCanvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D no disponible para procesar imagen.");
  }

  context.drawImage(bitmap, 0, 0);

  const source = cv.imread(inputCanvas);
  const documentPoints = shouldCrop ? findDocumentPoints(cv, source) : null;
  const warped = documentPoints
    ? warpDocumentFromPoints(cv, source, documentPoints)
    : null;
  const outputMat = shouldBinarize
    ? enhanceForOcr(cv, warped || source)
    : warped || source;

  try {
    outputCanvas.width = Math.max(1, outputMat.cols || inputCanvas.width);
    outputCanvas.height = Math.max(1, outputMat.rows || inputCanvas.height);

    cv.imshow(outputCanvas, outputMat);

    const finalCanvas = applyCanvasAdjustments(outputCanvas, {
      contrast,
      rotation,
      invert,
    });
    const blob = await canvasToBlob(finalCanvas, file.type || "image/jpeg");

    return new File([blob], file.name, {
      type: file.type || "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    source.delete();
    warped?.delete();
    if (shouldBinarize) {
      outputMat.delete();
    }
    bitmap.close();
  }
}

export async function cropImageFileWithOpenCV(input: {
  file: File;
  points: CropPoint[];
  options?: ImageEnhancementOptions;
}) {
  if (input.points.length !== 4) {
    throw new Error("Necesito cuatro esquinas para recortar la imagen.");
  }

  const cv = await loadOpenCV();
  const bitmap = await createImageBitmap(input.file);
  const inputCanvas = document.createElement("canvas");
  const outputCanvas = document.createElement("canvas");
  const contrast = Math.min(2.5, Math.max(0.8, input.options?.contrast ?? 1));
  const rotation = input.options?.rotation ?? 0;
  const invert = input.options?.invert === true;
  const shouldBinarize = input.options?.binarize === true;

  inputCanvas.width = bitmap.width;
  inputCanvas.height = bitmap.height;

  const context = inputCanvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D no disponible para procesar imagen.");
  }

  context.drawImage(bitmap, 0, 0);

  const source = cv.imread(inputCanvas);
  const pixelPoints = input.points.map((point) => ({
    x: point.x * source.cols,
    y: point.y * source.rows,
  }));
  const warped = warpDocumentFromPoints(cv, source, pixelPoints, {
    allowSmall: true,
  });

  if (!warped) {
    source.delete();
    bitmap.close();
    throw new Error("No pude aplicar el recorte.");
  }

  const outputMat = shouldBinarize ? enhanceForOcr(cv, warped) : warped;

  try {
    outputCanvas.width = Math.max(1, outputMat.cols || inputCanvas.width);
    outputCanvas.height = Math.max(1, outputMat.rows || inputCanvas.height);

    cv.imshow(outputCanvas, outputMat);

    const finalCanvas = applyCanvasAdjustments(outputCanvas, {
      contrast,
      rotation,
      invert,
    });
    const blob = await canvasToBlob(
      finalCanvas,
      input.file.type || "image/jpeg",
    );

    return new File([blob], input.file.name, {
      type: input.file.type || "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    source.delete();
    warped.delete();
    if (shouldBinarize) {
      outputMat.delete();
    }
    bitmap.close();
  }
}

export async function detectDocumentCropPoints(file: File) {
  const cv = await loadOpenCV();
  const bitmap = await createImageBitmap(file);
  const inputCanvas = document.createElement("canvas");

  inputCanvas.width = bitmap.width;
  inputCanvas.height = bitmap.height;

  const context = inputCanvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Canvas 2D no disponible para detectar bordes.");
  }

  context.drawImage(bitmap, 0, 0);

  const source = cv.imread(inputCanvas);

  try {
    const points = findDocumentPoints(cv, source);

    if (!points) {
      return null;
    }

    return orderPoints(points).map((point) => ({
      x: Math.min(0.98, Math.max(0.02, point.x / source.cols)),
      y: Math.min(0.98, Math.max(0.02, point.y / source.rows)),
    }));
  } finally {
    source.delete();
    bitmap.close();
  }
}
