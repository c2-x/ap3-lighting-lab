const data = () => ({ positions: [], normals: [], uvs: [], tangents: [], indices: [] });

function finish(g) {
  return {
    positions: new Float32Array(g.positions), normals: new Float32Array(g.normals),
    uvs: new Float32Array(g.uvs), tangents: new Float32Array(g.tangents),
    indices: new Uint16Array(g.indices)
  };
}

function vertex(g, p, n, uv, t) {
  g.positions.push(...p); g.normals.push(...n); g.uvs.push(...uv); g.tangents.push(...t);
}

export function createPlane(width = 1, depth = 1) {
  const g = data(), x = width / 2, z = depth / 2;
  vertex(g, [-x, 0, z], [0, 1, 0], [0, 0], [1, 0, 0]);
  vertex(g, [x, 0, z], [0, 1, 0], [1, 0], [1, 0, 0]);
  vertex(g, [x, 0, -z], [0, 1, 0], [1, 1], [1, 0, 0]);
  vertex(g, [-x, 0, -z], [0, 1, 0], [0, 1], [1, 0, 0]);
  g.indices.push(0, 1, 2, 0, 2, 3);
  return finish(g);
}

export function createCube(width = 1, height = 1, depth = 1) {
  const g = data(), x = width / 2, y = height / 2, z = depth / 2;
  const faces = [
    { c: [x, 0, 0], u: [0, 0, -z], v: [0, y, 0], n: [1, 0, 0], t: [0, 0, -1] },
    { c: [-x, 0, 0], u: [0, 0, z], v: [0, y, 0], n: [-1, 0, 0], t: [0, 0, 1] },
    { c: [0, y, 0], u: [x, 0, 0], v: [0, 0, -z], n: [0, 1, 0], t: [1, 0, 0] },
    { c: [0, -y, 0], u: [x, 0, 0], v: [0, 0, z], n: [0, -1, 0], t: [1, 0, 0] },
    { c: [0, 0, z], u: [x, 0, 0], v: [0, y, 0], n: [0, 0, 1], t: [1, 0, 0] },
    { c: [0, 0, -z], u: [-x, 0, 0], v: [0, y, 0], n: [0, 0, -1], t: [-1, 0, 0] }
  ];
  for (const f of faces) {
    const base = g.positions.length / 3;
    for (const [su, sv, uv] of [[-1, -1, [0, 0]], [1, -1, [1, 0]], [1, 1, [1, 1]], [-1, 1, [0, 1]]]) {
      vertex(g, [f.c[0] + su * f.u[0] + sv * f.v[0], f.c[1] + su * f.u[1] + sv * f.v[1], f.c[2] + su * f.u[2] + sv * f.v[2]], f.n, uv, f.t);
    }
    g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return finish(g);
}

export function createSphere(radius = 1, widthSegments = 48, heightSegments = 32) {
  const g = data();
  for (let iy = 0; iy <= heightSegments; iy++) {
    const theta = iy / heightSegments * Math.PI;
    for (let ix = 0; ix <= widthSegments; ix++) {
      const phi = ix / widthSegments * Math.PI * 2;
      const n = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
      vertex(g, n.map(v => v * radius), n, [ix / widthSegments, 1 - iy / heightSegments], [-Math.sin(phi), 0, Math.cos(phi)]);
    }
  }
  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < widthSegments; ix++) {
      const a = iy * (widthSegments + 1) + ix, b = a + widthSegments + 1;
      if (iy !== 0) g.indices.push(a, b, a + 1);
      if (iy !== heightSegments - 1) g.indices.push(b, b + 1, a + 1);
    }
  }
  return finish(g);
}

export function createTorus(radius = 0.75, tube = 0.2, radialSegments = 64, tubularSegments = 24) {
  const g = data();
  for (let i = 0; i <= radialSegments; i++) {
    const u = i / radialSegments * Math.PI * 2;
    for (let j = 0; j <= tubularSegments; j++) {
      const v = j / tubularSegments * Math.PI * 2;
      const cv = Math.cos(v), sv = Math.sin(v), cu = Math.cos(u), su = Math.sin(u);
      const n = [cv * cu, cv * su, sv];
      vertex(g, [(radius + tube * cv) * cu, (radius + tube * cv) * su, tube * sv], n, [i / radialSegments, j / tubularSegments], [-su, cu, 0]);
    }
  }
  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < tubularSegments; j++) {
      const a = i * (tubularSegments + 1) + j, b = a + tubularSegments + 1;
      g.indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return finish(g);
}

// profile: 自下而上的 [半径, 高度] 序列，可生成花瓶、展台和灯罩。
export function createLathe(profile, segments = 48) {
  const g = data();
  for (let j = 0; j < profile.length; j++) {
    const [r, y] = profile[j];
    const prev = profile[Math.max(0, j - 1)], next = profile[Math.min(profile.length - 1, j + 1)];
    const dr = next[0] - prev[0], dy = next[1] - prev[1];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
      const n = [dy * cu, -dr, dy * su];
      const length = Math.hypot(...n) || 1;
      vertex(g, [r * cu, y, r * su], n.map(v => v / length), [i / segments, j / (profile.length - 1)], [-su, 0, cu]);
    }
  }
  for (let j = 0; j < profile.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i, b = a + segments + 1;
      g.indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return finish(g);
}

export function createCylinder(radius = 0.5, height = 1, segments = 48) {
  return createLathe([[0, 0], [radius, 0], [radius, height], [0, height]], segments);
}
