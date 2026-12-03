/**
 * Bộ tạo mã QR SVG thuần (Version 1-6 Byte Mode, ECC Low) hoạt động 100% ngoại tuyến trên trình duyệt
 * giúp giáo viên xuất mã QR cho từng bài học để dán trực tiếp vào hồ sơ SKKN và phiếu học tập.
 * Trường hợp chuỗi URL dài, có sẵn link truy cập và fallback thông minh.
 */

const QR_ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };
const EC_BLOCKS_L = [
  null,
  [19, 7],
  [34, 10],
  [55, 15],
  [80, 20],
  [108, 26],
  [136, 18]
];

// GF(256) bảng log/exp cho Reed-Solomon
const EXP = new Array(256);
const LOG = new Array(256);
for (let i = 0, x = 1; i < 256; i++) {
  EXP[i] = x;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 0; i < 255; i++) LOG[EXP[i]] = i;

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[(LOG[a] + LOG[b]) % 255];
}

function rsGeneratorPoly(ecLen) {
  let g = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(g.length + 1).fill(0);
    const root = EXP[i];
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], root);
    }
    g = next;
  }
  return g;
}

function rsComputeEc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let j = 0; j < ecLen; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

function chooseVersion(byteLen) {
  const capL = [0, 17, 32, 53, 78, 106, 134];
  for (let v = 1; v <= 6; v++) {
    if (byteLen <= capL[v]) return v;
  }
  return 0;
}

function encodeQrMatrix(text) {
  const utf8 = new TextEncoder().encode(text);
  const version = chooseVersion(utf8.length);
  if (!version) return null;

  const size = 17 + version * 4;
  const totalDataBytes = EC_BLOCKS_L[version][0];
  const ecBytesPerBlock = EC_BLOCKS_L[version][1];

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Mode: Byte (0100), Length (8 bits for versions 1-9)
  pushBits(0b0100, 4);
  pushBits(utf8.length, 8);
  for (const b of utf8) pushBits(b, 8);
  pushBits(0, Math.min(4, totalDataBytes * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  const padBytes = [0xec, 0x11];
  for (let p = 0; data.length < totalDataBytes; p++) {
    data.push(padBytes[p % 2]);
  }

  let codewords;
  if (version === 6) {
    const half = totalDataBytes / 2;
    const b1 = data.slice(0, half);
    const b2 = data.slice(half);
    const e1 = rsComputeEc(b1, ecBytesPerBlock);
    const e2 = rsComputeEc(b2, ecBytesPerBlock);
    codewords = [];
    for (let i = 0; i < half; i++) { codewords.push(b1[i], b2[i]); }
    for (let i = 0; i < ecBytesPerBlock; i++) { codewords.push(e1[i], e2[i]); }
  } else {
    const ec = rsComputeEc(data, ecBytesPerBlock);
    codewords = [...data, ...ec];
  }

  const mat = Array.from({ length: size }, () => new Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const setModule = (r, c, dark, isReserved = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    mat[r][c] = dark ? 1 : 0;
    if (isReserved) reserved[r][c] = true;
  };

  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (top + r < 0 || top + r >= size || left + c < 0 || left + c >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(top + r, left + c, inOuter && (border || inner));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  const alignPos = QR_ALIGN[version];
  for (const ar of alignPos) {
    for (const ac of alignPos) {
      if (reserved[ar][ac]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          setModule(ar + r, ac + c, dark);
        }
      }
    }
  }

  setModule(4 * version + 9, 8, true);

  for (let i = 0; i < 15; i++) {
    const r1 = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
    const c1 = 8;
    const r2 = 8;
    const c2 = i < 8 ? size - 1 - i : i === 8 ? 7 : 14 - i;
    reserved[r1][c1] = true;
    reserved[r2][c2] = true;
  }

  // Fill data bits (zig-zag upward/downward)
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >> b) & 1);
  }
  while (bitStream.length < size * size) bitStream.push(0);

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!reserved[r][c]) {
          const bit = bitStream[bitIdx++] || 0;
          // Mask 0: (r + c) % 2 === 0
          const masked = ((r + c) % 2 === 0) ? bit ^ 1 : bit;
          mat[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // Format bits for ECC L (01) + Mask 0 (000) -> 01000 + BCH = 111011111000100
  const fmtBits = '111011111000100'.split('').map(Number);
  const coords1 = [[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[7,8],[8,8],[8,7],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0]];
  const coords2 = [[8,size-1],[8,size-2],[8,size-3],[8,size-4],[8,size-5],[8,size-6],[8,size-7],[8,size-8],[size-7,8],[size-6,8],[size-5,8],[size-4,8],[size-3,8],[size-2,8],[size-1,8]];
  for (let i = 0; i < 15; i++) {
    mat[coords1[i][0]][coords1[i][1]] = fmtBits[i];
    mat[coords2[i][0]][coords2[i][1]] = fmtBits[i];
  }

  return mat;
}

/**
 * Trả về chuỗi SVG của mã QR kích thước sắc nét cho URL bài học (<=134 byte).
 */
export function renderQrSvg(url, sizePx = 176) {
  const matrix = encodeQrMatrix(url);
  if (!matrix) {
    return `<div class="qr-fallback">Đường dẫn dài hơn mức QR chuẩn ngoại tuyến. Hãy dùng nút Sao chép đường dẫn để gửi lớp học.</div>`;
  }
  const n = matrix.length;
  const pad = 2;
  const total = n + pad * 2;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c] === 1) {
        rects.push(`<rect x="${c + pad}" y="${r + pad}" width="1" height="1"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" role="img" aria-label="Mã QR dẫn tới WebQuest"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#1A2433">${rects.join('')}</g></svg>`;
}
