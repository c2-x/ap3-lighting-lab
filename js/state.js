export function createState() {
  return {
    selectedId: 'vase',
    camera: { theta: 0.64, phi: 0.39, radius: 15.2, target: [0, 1.35, 0], fov: 43 },
    ambientEnabled: true,
    diffuseEnabled: true,
    specularEnabled: true,
    ambientStrength: 0.18,
    ambientColor: '#C5D0DC',
    dirIntensity: 1.45,
    dirColor: '#FFF0D8',
    dirAzimuth: 38,
    dirElevation: 54,
    pointIntensity: 2.4,
    pointColor: '#FFAD68',
    pointPosition: [-5.1, 2.76, 1.3],
    shadowsEnabled: true,
    shadow: { resolution: 1024, bias: 0.0015, orthoSize: 16, near: 1, far: 35, pcf: true },
    normalMapEnabled: true,
    normalStrength: 0.85,
    compareBlinn: false,
    glassEnabled: true
  };
}

export function resetCamera(state) {
  Object.assign(state.camera, { theta: 0.64, phi: 0.39, radius: 15.2, target: [0, 1.35, 0], fov: 43 });
}
