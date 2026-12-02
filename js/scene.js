import { compose } from '../Common/MV.js';
import { createCube, createPlane, createSphere, createTorus, createLathe, createCylinder } from './geometry.js';

const mesh = (geometry, material, position = [0, 0, 0], rotations = [0, 0, 0], options = {}) => ({
  geometry, material, model: compose(position, rotations), ...options
});

export function createMaterials() {
  return {
    wood: { name: '胡桃木', diffuse: '#8A684D', specularColor: '#E7C39A', specularStrength: 0.35, shininess: 48, albedo: 'wood', uvScale: [1.5, 1], environmentReflection: 0, opacity: 1 },
    floor: { name: '石灰岩地面', diffuse: '#BBB4A7', specularColor: '#FFFFFF', specularStrength: 0.14, shininess: 28, albedo: 'stone', normal: 'stoneNormal', uvScale: [4, 3.5], environmentReflection: 0, opacity: 1 },
    plaster: { name: '暖灰石膏', diffuse: '#D8D0C3', specularColor: '#FFFFFF', specularStrength: 0.10, shininess: 24, albedo: 'plaster', uvScale: [3, 2], environmentReflection: 0, opacity: 1 },
    wallInset: { name: '墙面嵌板', diffuse: '#C9C0B2', specularColor: '#FFFFFF', specularStrength: 0.10, shininess: 24, albedo: 'plaster', uvScale: [1, 1.4], environmentReflection: 0, opacity: 1 },
    vase: { name: '青瓷花瓶', diffuse: '#3F8C83', specularColor: '#D9FFF4', specularStrength: 0.85, shininess: 110, environmentReflection: 0.12, opacity: 1 },
    chrome: { name: '镜面铬球', diffuse: '#CBD5DC', specularColor: '#FFFFFF', specularStrength: 1.0, shininess: 180, environmentReflection: 0.88, opacity: 1 },
    brass: { name: '黄铜圆环', diffuse: '#B9852F', specularColor: '#FFD58A', specularStrength: 0.65, shininess: 128, environmentReflection: 0.28, opacity: 1 },
    clay: { name: '哑光陶土', diffuse: '#A9573D', specularColor: '#F4C0A8', specularStrength: 0.16, shininess: 24, environmentReflection: 0, opacity: 1 },
    glass: { name: '淡蓝玻璃', diffuse: '#B7DADD', specularColor: '#FFFFFF', specularStrength: 0.95, shininess: 180, environmentReflection: 0.32, opacity: 0.30, transparent: true },
    stone: { name: '法线砂岩', diffuse: '#ADA598', specularColor: '#FFFFFF', specularStrength: 0.2, shininess: 32, albedo: 'stone', normal: 'stoneNormal', uvScale: [1, 1], environmentReflection: 0, opacity: 1 },
    lampMetal: { name: '灯具黑钢', diffuse: '#36312D', specularColor: '#D6B98C', specularStrength: 0.6, shininess: 92, environmentReflection: 0.18, opacity: 1 },
    lampShade: { name: '亚麻灯罩', diffuse: '#C89E6D', specularColor: '#F4D6AA', specularStrength: 0.18, shininess: 24, environmentReflection: 0, opacity: 1 },
    bulb: { name: '发光灯泡', diffuse: '#FFD29A', specularColor: '#FFFFFF', specularStrength: 0.2, shininess: 64, emissive: [3.2, 1.45, 0.48], environmentReflection: 0, opacity: 1 }
  };
}

export function createSceneObjects() {
  const objects = [];
  const add = (id, name, english, description, primaryMaterial, meshes, options = {}) => {
    const object = { id, name, english, description, primaryMaterial, meshes, selectable: true, ...options };
    objects.push(object); return object;
  };

  const architecture = [
    mesh(createPlane(20, 20), 'floor', [0, 0, 0], [0, 0, 0], { castShadow: false }),
    mesh(createCube(20, 9, 0.18), 'plaster', [0, 4.5, -5.5]),
    mesh(createCube(0.18, 9, 18), 'plaster', [-6.9, 4.5, 0]),
    mesh(createCube(14, 0.16, 0.12), 'stone', [0, 0.08, -5.36]),
    mesh(createCube(0.12, 0.16, 11), 'stone', [-6.76, 0.08, 0])
  ];
  for (const x of [-4.25, 0, 4.25]) {
    architecture.push(mesh(createCube(3.35, 3.65, 0.045), 'wallInset', [x, 2.85, -5.385]));
    architecture.push(mesh(createCube(3.50, 0.055, 0.08), 'plaster', [x, 4.70, -5.35]));
    architecture.push(mesh(createCube(3.50, 0.055, 0.08), 'plaster', [x, 1.00, -5.35]));
  }
  add('architecture', '陈列室', 'GALLERY SHELL', '石砖地面接收方向光阴影，石膏墙与嵌板提供柔和的漫反射背景。', 'floor', architecture, { selectable: false, center: [0, 1, 0] });

  const tableMeshes = [mesh(createCube(3.6, 0.18, 1.8), 'wood', [-1.4, 1.65, 0.3])];
  for (const x of [-2.9, 0.1]) for (const z of [-0.35, 0.95]) {
    tableMeshes.push(mesh(createCube(0.17, 1.56, 0.17), 'wood', [x, 0.78, z]));
  }
  add('table', '胡桃木桌', 'WALNUT TABLE', '原创木纹位图通过每个顶点的 UV 坐标采样；桌面和四条腿共享同一材质。', 'wood', tableMeshes, { center: [-1.4, 1.1, 0.3] });

  const vaseProfile = [[0, 0], [0.34, 0], [0.41, 0.08], [0.48, 0.43], [0.40, 0.85], [0.23, 1.15], [0.20, 1.37], [0.30, 1.42], [0.30, 1.48], [0.18, 1.48], [0.17, 1.38]];
  add('vase', '青瓷花瓶', 'CELADON VASE', '旋转剖面生成的光滑瓷面，适合观察高镜面强度与较大高光指数。', 'vase', [mesh(createLathe(vaseProfile, 64), 'vase', [-1.4, 1.74, 0.3])], { center: [-1.4, 2.45, 0.3] });

  add('pedestal', '砂岩展台', 'SANDSTONE PLINTH', '石砖颜色纹理与法线纹理共同作用；按 N 可对比扰动前后的表面细节。', 'stone', [mesh(createCube(1.45, 1.2, 1.45), 'stone', [2.35, 0.6, -0.7])], { center: [2.35, 0.6, -0.7] });
  add('chrome', '镜面铬球', 'CHROME SPHERE', '高反射金属球使用六面立方体环境贴图，反射方向由视线与法线实时计算。', 'chrome', [mesh(createSphere(0.85, 64, 40), 'chrome', [2.35, 2.05, -0.7])], { center: [2.35, 2.05, -0.7] });

  add('brass', '黄铜圆环', 'BRASS TORUS', '环形参数曲面结合染色高光与环境反射，展示非镜像金属的暖色反射。', 'brass', [
    mesh(createCylinder(0.65, 0.9, 64), 'stone', [-3.8, 0, -2.45]),
    mesh(createTorus(0.72, 0.18, 72, 28), 'brass', [-3.8, 1.8, -2.45], [0, 0.28, 0])
  ], { center: [-3.8, 1.35, -2.45] });

  add('clay', '陶土立方体', 'TERRACOTTA CUBE', '无纹理、无环境反射的哑光物体，是观察 Phong 三分量独立开关的最佳对象。', 'clay', [mesh(createCube(1.25, 1.25, 1.25), 'clay', [0.55, 0.625, 2.15], [0, -0.35, 0])], { center: [0.55, 0.7, 2.15] });
  add('glass', '玻璃球', 'GLASS SPHERE', '透明物体在最后绘制，启用 blend 并关闭深度写入；G 键可比较透明与实色效果。', 'glass', [mesh(createSphere(0.85, 56, 36), 'glass', [-3.3, 0.85, 2.3])], { center: [-3.3, 0.85, 2.3] });

  add('lamp', '暖光台灯', 'WARM POINT LIGHT', '发光灯泡与场景点光源位置一致；点光强度滑条实时改变周围表面的漫反射与高光。', 'lampMetal', [
    mesh(createCylinder(0.42, 0.12, 48), 'lampMetal', [-5.1, 0, 1.3]),
    mesh(createCylinder(0.055, 2.75, 32), 'lampMetal', [-5.1, 0.12, 1.3]),
    mesh(createLathe([[0.55, 0], [0.51, 0.08], [0.32, 0.65], [0.30, 0.72]], 48), 'lampShade', [-5.1, 2.60, 1.3]),
    mesh(createSphere(0.13, 24, 16), 'bulb', [-5.1, 2.76, 1.3])
  ], { selectable: false, center: [-5.1, 1.7, 1.3] });

  const pickIds = ['table', 'vase', 'pedestal', 'chrome', 'brass', 'clay', 'glass'];
  pickIds.forEach((id, index) => { objects.find(object => object.id === id).pickId = index + 1; });
  return objects;
}
