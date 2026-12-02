import { setupWebGL, resizeCanvasToDisplaySize } from '../Common/webgl-utils.js';
import { initShaders } from '../Common/initShaders.js';
import { lookAt, perspective, ortho, multiply, normalMatrix, add, scaleVec } from '../Common/MV.js';
import { mainVertexShader, mainFragmentShader, shadowVertexShader, shadowFragmentShader, pickVertexShader, pickFragmentShader } from './shaders.js';

function hexToLinear(hex) {
  const value = hex.replace('#', '');
  return new Float32Array([0, 2, 4].map(offset => {
    const c = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }));
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`无法加载纹理：${url}`));
    image.src = url;
  });
}

export class Renderer {
  constructor(canvas, objects, materials, state) {
    this.canvas = canvas;
    this.objects = objects;
    this.materials = materials;
    this.state = state;
    this.gl = setupWebGL(canvas);
    const gl = this.gl;
    this.mainProgram = initShaders(gl, mainVertexShader, mainFragmentShader, 'Phong');
    this.shadowProgram = initShaders(gl, shadowVertexShader, shadowFragmentShader, 'Shadow');
    this.pickProgram = initShaders(gl, pickVertexShader, pickFragmentShader, 'Picking');
    this.gpuMeshes = new Map();
    this.textures = {};
    this.shadowResolution = 0;
    this.pickSize = [0, 0];
    this.anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const object of objects) for (const mesh of object.meshes) this.uploadGeometry(mesh);
  }

  async loadResources() {
    const gl = this.gl;
    const [wood, stone, stoneNormal, plaster] = await Promise.all([
      loadImage('./textures/wood.png'), loadImage('./textures/stone.png'),
      loadImage('./textures/stone-normal.png'), loadImage('./textures/plaster.png')
    ]);
    this.textures.wood = this.create2DTexture(wood, true);
    this.textures.stone = this.create2DTexture(stone, true);
    this.textures.stoneNormal = this.create2DTexture(stoneNormal, false);
    this.textures.plaster = this.create2DTexture(plaster, true);
    this.textures.white = this.createDataTexture([255, 255, 255, 255]);
    this.textures.flatNormal = this.createDataTexture([128, 128, 255, 255]);
    const faceNames = ['posx', 'negx', 'posy', 'negy', 'posz', 'negz'];
    const targets = [gl.TEXTURE_CUBE_MAP_POSITIVE_X, gl.TEXTURE_CUBE_MAP_NEGATIVE_X, gl.TEXTURE_CUBE_MAP_POSITIVE_Y, gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, gl.TEXTURE_CUBE_MAP_POSITIVE_Z, gl.TEXTURE_CUBE_MAP_NEGATIVE_Z];
    const images = await Promise.all(faceNames.map(name => loadImage(`./textures/cubemap/${name}.png`)));
    this.environment = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.environment);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    images.forEach((image, index) => gl.texImage2D(targets[index], 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image));
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    this.createShadowTarget(this.state.shadow.resolution);
  }

  uploadGeometry(mesh) {
    const gl = this.gl, source = mesh.geometry;
    const count = source.positions.length / 3;
    const interleaved = new Float32Array(count * 11);
    for (let i = 0; i < count; i++) {
      interleaved.set(source.positions.subarray(i * 3, i * 3 + 3), i * 11);
      interleaved.set(source.normals.subarray(i * 3, i * 3 + 3), i * 11 + 3);
      interleaved.set(source.uvs.subarray(i * 2, i * 2 + 2), i * 11 + 6);
      interleaved.set(source.tangents.subarray(i * 3, i * 3 + 3), i * 11 + 8);
    }
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ebo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, source.indices, gl.STATIC_DRAW);
    const stride = 11 * 4;
    const attributes = [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]];
    for (const [location, size, offset] of attributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    }
    gl.bindVertexArray(null);
    this.gpuMeshes.set(mesh, { vao, count: source.indices.length, triangles: source.indices.length / 3 });
  }

  create2DTexture(image, isColor) {
    const gl = this.gl, texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, isColor ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (this.anisotropy) gl.texParameterf(gl.TEXTURE_2D, this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return texture;
  }

  createDataTexture(rgba) {
    const gl = this.gl, texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return texture;
  }

  createShadowTarget(resolution) {
    const gl = this.gl;
    if (this.shadowFramebuffer) { gl.deleteFramebuffer(this.shadowFramebuffer); gl.deleteTexture(this.shadowTexture); }
    this.shadowResolution = resolution;
    this.shadowTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, resolution, resolution, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTexture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`阴影 FBO 不完整：0x${status.toString(16)}`);
  }

  ensurePickTarget() {
    const gl = this.gl, width = this.canvas.width, height = this.canvas.height;
    if (this.pickSize[0] === width && this.pickSize[1] === height) return;
    if (this.pickFramebuffer) {
      gl.deleteFramebuffer(this.pickFramebuffer); gl.deleteTexture(this.pickTexture); gl.deleteRenderbuffer(this.pickDepth);
    }
    this.pickSize = [width, height];
    this.pickTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.pickTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.pickDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.pickDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    this.pickFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pickTexture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.pickDepth);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`拾取 FBO 不完整：0x${status.toString(16)}`);
  }

  getDirection() {
    const azimuth = this.state.dirAzimuth * Math.PI / 180, elevation = this.state.dirElevation * Math.PI / 180;
    return new Float32Array([Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth)]);
  }

  getLightMatrix() {
    const target = new Float32Array([0, 1, 0]);
    const eye = add(target, scaleVec(this.getDirection(), 18));
    const s = this.state.shadow;
    return multiply(ortho(-s.orthoSize / 2, s.orthoSize / 2, -s.orthoSize / 2, s.orthoSize / 2, s.near, s.far), lookAt(eye, target));
  }

  getCamera(aspect) {
    const c = this.state.camera;
    const cp = Math.cos(c.phi);
    const eye = new Float32Array([
      c.target[0] + c.radius * cp * Math.cos(c.theta),
      c.target[1] + c.radius * Math.sin(c.phi),
      c.target[2] + c.radius * cp * Math.sin(c.theta)
    ]);
    return {
      eye, view: lookAt(eye, c.target),
      projection: perspective(c.fov * Math.PI / 180, aspect, 0.1, 80)
    };
  }

  renderShadow(lightMatrix) {
    const gl = this.gl, p = this.shadowProgram;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFramebuffer);
    gl.viewport(0, 0, this.shadowResolution, this.shadowResolution);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    p.use(); gl.uniformMatrix4fv(p.uniform('uLightViewProj'), false, lightMatrix);
    for (const object of this.objects) for (const mesh of object.meshes) {
      const material = this.materials[mesh.material];
      if (mesh.castShadow === false || material.transparent) continue;
      const gpu = this.gpuMeshes.get(mesh);
      gl.uniformMatrix4fv(p.uniform('uModel'), false, mesh.model);
      gl.bindVertexArray(gpu.vao); gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  setCommonUniforms(camera, lightMatrix, blinn) {
    const gl = this.gl, p = this.mainProgram, s = this.state;
    p.use();
    gl.uniformMatrix4fv(p.uniform('uView'), false, camera.view);
    gl.uniformMatrix4fv(p.uniform('uProjection'), false, camera.projection);
    gl.uniformMatrix4fv(p.uniform('uLightViewProj'), false, lightMatrix);
    gl.uniform3fv(p.uniform('uCameraPosition'), camera.eye);
    gl.uniform3fv(p.uniform('uAmbientColor'), hexToLinear(s.ambientColor));
    gl.uniform1f(p.uniform('uAmbientStrength'), s.ambientStrength);
    gl.uniform1i(p.uniform('uAmbientEnabled'), s.ambientEnabled);
    gl.uniform1i(p.uniform('uDiffuseEnabled'), s.diffuseEnabled);
    gl.uniform1i(p.uniform('uSpecularEnabled'), s.specularEnabled);
    gl.uniform3fv(p.uniform('uDirLightDirection'), this.getDirection());
    const dirColor = hexToLinear(s.dirColor); for (let i = 0; i < 3; i++) dirColor[i] *= s.dirIntensity;
    const pointColor = hexToLinear(s.pointColor); for (let i = 0; i < 3; i++) pointColor[i] *= s.pointIntensity;
    gl.uniform3fv(p.uniform('uDirLightColor'), dirColor);
    gl.uniform3fv(p.uniform('uPointLightColor'), pointColor);
    gl.uniform3fv(p.uniform('uPointLightPosition'), s.pointPosition);
    gl.uniform1i(p.uniform('uBlinnPhong'), blinn);
    gl.uniform1i(p.uniform('uNormalMapEnabled'), s.normalMapEnabled);
    gl.uniform1f(p.uniform('uNormalStrength'), s.normalStrength);
    gl.uniform1i(p.uniform('uShadowsEnabled'), s.shadowsEnabled);
    gl.uniform1f(p.uniform('uShadowBias'), s.shadow.bias);
    gl.uniform1i(p.uniform('uPCFEnabled'), s.shadow.pcf);
    gl.uniform1i(p.uniform('uAlbedoMap'), 0); gl.uniform1i(p.uniform('uNormalMap'), 1);
    gl.uniform1i(p.uniform('uShadowMap'), 2); gl.uniform1i(p.uniform('uEnvironment'), 3);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.environment);
  }

  drawObject(object, camera, lightMatrix, blinn, forceOpaque = false) {
    const gl = this.gl, p = this.mainProgram;
    for (const mesh of object.meshes) {
      const material = this.materials[mesh.material];
      const transparent = material.transparent && this.state.glassEnabled && !forceOpaque;
      gl.uniformMatrix4fv(p.uniform('uModel'), false, mesh.model);
      gl.uniformMatrix3fv(p.uniform('uNormalMatrix'), false, normalMatrix(mesh.model));
      gl.uniform3fv(p.uniform('uDiffuseColor'), hexToLinear(material.diffuse));
      gl.uniform3fv(p.uniform('uSpecularColor'), hexToLinear(material.specularColor));
      gl.uniform1f(p.uniform('uSpecularStrength'), material.specularStrength);
      gl.uniform1f(p.uniform('uShininess'), material.shininess);
      gl.uniform1f(p.uniform('uOpacity'), transparent ? material.opacity : 1);
      gl.uniform1f(p.uniform('uEnvironmentReflection'), material.environmentReflection || 0);
      gl.uniform3fv(p.uniform('uEmissive'), material.emissive || [0, 0, 0]);
      gl.uniform1i(p.uniform('uSelected'), object.selectable && object.id === this.state.selectedId);
      gl.uniform1i(p.uniform('uHasAlbedoMap'), Boolean(material.albedo));
      gl.uniform1i(p.uniform('uHasNormalMap'), Boolean(material.normal));
      gl.uniform2fv(p.uniform('uUVScale'), material.uvScale || [1, 1]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, material.albedo ? this.textures[material.albedo] : this.textures.white);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, material.normal ? this.textures[material.normal] : this.textures.flatNormal);
      const gpu = this.gpuMeshes.get(mesh);
      gl.bindVertexArray(gpu.vao); gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  drawMainPass(x, width, height, aspect, lightMatrix, blinn) {
    const gl = this.gl, camera = this.getCamera(aspect);
    gl.viewport(x, 0, width, height); gl.scissor(x, 0, width, height);
    gl.clearColor(0.075, 0.088, 0.10, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.BLEND);
    this.setCommonUniforms(camera, lightMatrix, blinn);
    for (const object of this.objects) {
      if (object.meshes.some(mesh => this.materials[mesh.material].transparent && this.state.glassEnabled)) continue;
      this.drawObject(object, camera, lightMatrix, blinn);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const object of this.objects) {
      if (object.meshes.some(mesh => this.materials[mesh.material].transparent && this.state.glassEnabled)) this.drawObject(object, camera, lightMatrix, blinn);
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }

  render() {
    const gl = this.gl;
    resizeCanvasToDisplaySize(this.canvas);
    if (this.shadowResolution !== this.state.shadow.resolution) this.createShadowTarget(this.state.shadow.resolution);
    const lightMatrix = this.getLightMatrix();
    this.renderShadow(lightMatrix);
    gl.enable(gl.SCISSOR_TEST);
    if (this.state.compareBlinn) {
      const left = Math.floor(this.canvas.width / 2);
      this.drawMainPass(0, left, this.canvas.height, left / this.canvas.height, lightMatrix, false);
      this.drawMainPass(left, this.canvas.width - left, this.canvas.height, (this.canvas.width - left) / this.canvas.height, lightMatrix, true);
    } else {
      this.drawMainPass(0, this.canvas.width, this.canvas.height, this.canvas.width / this.canvas.height, lightMatrix, false);
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  pick(cssX, cssY) {
    const gl = this.gl;
    resizeCanvasToDisplaySize(this.canvas); this.ensurePickTarget();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFramebuffer);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let x = 0, width = this.canvas.width, aspect = this.canvas.width / this.canvas.height;
    if (this.state.compareBlinn) {
      const left = Math.floor(this.canvas.width / 2);
      const isLeft = cssX < this.canvas.clientWidth / 2;
      x = isLeft ? 0 : left; width = isLeft ? left : this.canvas.width - left; aspect = width / this.canvas.height;
    }
    gl.viewport(x, 0, width, this.canvas.height); gl.scissor(x, 0, width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const camera = this.getCamera(aspect), p = this.pickProgram;
    p.use(); gl.uniformMatrix4fv(p.uniform('uView'), false, camera.view); gl.uniformMatrix4fv(p.uniform('uProjection'), false, camera.projection);
    for (const object of this.objects) {
      if (!object.selectable) continue;
      gl.uniform4f(p.uniform('uPickColor'), object.pickId / 255, 0, 0, 1);
      for (const mesh of object.meshes) {
        const gpu = this.gpuMeshes.get(mesh);
        gl.uniformMatrix4fv(p.uniform('uModel'), false, mesh.model);
        gl.bindVertexArray(gpu.vao); gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    const px = Math.max(0, Math.min(this.canvas.width - 1, Math.floor(cssX * this.canvas.width / this.canvas.clientWidth)));
    const py = Math.max(0, Math.min(this.canvas.height - 1, this.canvas.height - 1 - Math.floor(cssY * this.canvas.height / this.canvas.clientHeight)));
    const pixel = new Uint8Array(4); gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST);
    return this.objects.find(object => object.selectable && object.pickId === pixel[0])?.id || null;
  }

  getStats() {
    let meshes = 0, triangles = 0;
    for (const object of this.objects) for (const mesh of object.meshes) { meshes++; triangles += this.gpuMeshes.get(mesh).triangles; }
    return { meshes, triangles, materials: Object.values(this.materials).map(material => material.name), shadowResolution: this.shadowResolution, webglVersion: this.gl.getParameter(this.gl.VERSION) };
  }
}
