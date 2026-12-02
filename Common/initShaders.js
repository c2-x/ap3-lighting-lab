// initShaders.js：保留教材“编译 → 链接 → 检查”的工具函数风格。
export function compileShader(gl, type, source, label = 'shader') {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`${label} 编译失败：${log}`);
  }
  return shader;
}

export function initShaders(gl, vertexSource, fragmentSource, label = 'program') {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource, `${label} 顶点着色器`);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource, `${label} 片元着色器`);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`${label} 链接失败：${log}`);
  }
  const uniforms = new Map();
  return {
    program,
    use() { gl.useProgram(program); },
    uniform(name) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
      return uniforms.get(name);
    }
  };
}
