// 教材 MV.js 风格的精简列主序矩阵/向量工具；本项目独立实现。
export const vec3 = (x = 0, y = 0, z = 0) => new Float32Array([x, y, z]);
export const add = (a, b) => vec3(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
export const subtract = (a, b) => vec3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const scaleVec = (a, s) => vec3(a[0] * s, a[1] * s, a[2] * s);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => vec3(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
export const normalize = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return scaleVec(a, 1 / length);
};

export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function multiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      out[column * 4 + row] =
        a[row] * b[column * 4] +
        a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] +
        a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

export const translation = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const scaling = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);

export function rotation(axis, radians) {
  const [x, y, z] = normalize(axis);
  const c = Math.cos(radians), s = Math.sin(radians), t = 1 - c;
  return new Float32Array([
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    0, 0, 0, 1
  ]);
}

export function compose(position = [0, 0, 0], rotations = [0, 0, 0], scale = [1, 1, 1]) {
  let out = translation(...position);
  if (rotations[1]) out = multiply(out, rotation([0, 1, 0], rotations[1]));
  if (rotations[0]) out = multiply(out, rotation([1, 0, 0], rotations[0]));
  if (rotations[2]) out = multiply(out, rotation([0, 0, 1], rotations[2]));
  return multiply(out, scaling(...scale));
}

export function perspective(fovRadians, aspect, near, far) {
  const f = 1 / Math.tan(fovRadians / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect; out[5] = f; out[11] = -1;
  out[10] = (far + near) / (near - far);
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function ortho(left, right, bottom, top, near, far) {
  const out = identity();
  out[0] = 2 / (right - left); out[5] = 2 / (top - bottom); out[10] = -2 / (far - near);
  out[12] = -(right + left) / (right - left);
  out[13] = -(top + bottom) / (top - bottom);
  out[14] = -(far + near) / (far - near);
  return out;
}

export function lookAt(eye, center, up = [0, 1, 0]) {
  const z = normalize(subtract(eye, center));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
  ]);
}

// 3×3 逆转置矩阵，输出仍为列主序，直接传给 GLSL mat3。
export function normalMatrix(m) {
  const a = m[0], b = m[4], c = m[8];
  const d = m[1], e = m[5], f = m[9];
  const g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const invDet = Math.abs(det) < 1e-12 ? 1 : 1 / det;
  return new Float32Array([
    A * invDet, (c * h - b * i) * invDet, (b * f - c * e) * invDet,
    B * invDet, (a * i - c * g) * invDet, (c * d - a * f) * invDet,
    C * invDet, (b * g - a * h) * invDet, (a * e - b * d) * invDet
  ]);
}

export function transformPoint(m, p) {
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15] || 1;
  return [
    (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w,
    (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w,
    (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w
  ];
}
