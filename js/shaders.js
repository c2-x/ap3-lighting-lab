export const mainVertexShader = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUV;
layout(location=3) in vec3 aTangent;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat4 uLightViewProj;
uniform mat3 uNormalMatrix;
out vec3 vWorldPosition;
out vec3 vWorldNormal;
out vec3 vWorldTangent;
out vec2 vUV;
out vec4 vShadowPosition;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPosition = world.xyz;
  vWorldNormal = normalize(uNormalMatrix * aNormal);
  vWorldTangent = normalize(uNormalMatrix * aTangent);
  vUV = aUV;
  vShadowPosition = uLightViewProj * world;
  gl_Position = uProjection * uView * world;
}`;

export const mainFragmentShader = `#version 300 es
precision highp float;
in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec3 vWorldTangent;
in vec2 vUV;
in vec4 vShadowPosition;
out vec4 outColor;

uniform vec3 uCameraPosition;
uniform vec3 uDiffuseColor;
uniform vec3 uSpecularColor;
uniform float uSpecularStrength;
uniform float uShininess;
uniform float uOpacity;
uniform vec3 uEmissive;
uniform bool uSelected;
uniform bool uHasAlbedoMap;
uniform bool uHasNormalMap;
uniform bool uNormalMapEnabled;
uniform float uNormalStrength;
uniform vec2 uUVScale;
uniform sampler2D uAlbedoMap;
uniform sampler2D uNormalMap;
uniform samplerCube uEnvironment;
uniform float uEnvironmentReflection;
uniform vec3 uAmbientColor;
uniform float uAmbientStrength;
uniform bool uAmbientEnabled;
uniform bool uDiffuseEnabled;
uniform bool uSpecularEnabled;
uniform vec3 uDirLightDirection;
uniform vec3 uDirLightColor;
uniform vec3 uPointLightPosition;
uniform vec3 uPointLightColor;
uniform bool uBlinnPhong;
uniform sampler2D uShadowMap;
uniform float uShadowBias;
uniform bool uPCFEnabled;
uniform bool uShadowsEnabled;

float shadowVisibility(vec3 normal, vec3 lightDirection) {
  if (!uShadowsEnabled) return 1.0;
  vec3 projected = vShadowPosition.xyz / vShadowPosition.w;
  projected = projected * 0.5 + 0.5;
  if (projected.z > 1.0 || projected.z < 0.0 || projected.x < 0.0 || projected.x > 1.0 || projected.y < 0.0 || projected.y > 1.0) return 1.0;
  float ndotl = max(dot(normal, lightDirection), 0.0);
  float bias = uShadowBias * (1.0 + 2.0 * (1.0 - ndotl));
  float currentDepth = projected.z - bias;
  float visibility = 0.0;
  if (uPCFEnabled) {
    vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        float closest = texture(uShadowMap, projected.xy + vec2(x, y) * texel).r;
        visibility += currentDepth <= closest ? 1.0 : 0.0;
      }
    }
    return visibility / 9.0;
  }
  float closest = texture(uShadowMap, projected.xy).r;
  return currentDepth <= closest ? 1.0 : 0.0;
}

vec3 lightContribution(vec3 normal, vec3 viewDirection, vec3 lightDirection, vec3 lightColor, vec3 baseColor, float visibility) {
  float ndotl = max(dot(normal, lightDirection), 0.0);
  vec3 diffuse = uDiffuseEnabled ? baseColor * ndotl : vec3(0.0);
  float specular = 0.0;
  if (uSpecularEnabled && ndotl > 0.0) {
    if (uBlinnPhong) {
      vec3 halfway = normalize(lightDirection + viewDirection);
      specular = pow(max(dot(normal, halfway), 0.0), uShininess);
    } else {
      vec3 reflectedLight = reflect(-lightDirection, normal);
      specular = pow(max(dot(reflectedLight, viewDirection), 0.0), uShininess);
    }
  }
  vec3 specularTerm = uSpecularColor * uSpecularStrength * specular;
  return lightColor * visibility * (diffuse + specularTerm);
}

vec3 acesToneMap(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 baseColor = uDiffuseColor;
  if (uHasAlbedoMap) baseColor *= texture(uAlbedoMap, vUV * uUVScale).rgb;
  vec3 normal = normalize(vWorldNormal);
  if (uHasNormalMap && uNormalMapEnabled) {
    vec3 tangent = normalize(vWorldTangent - normal * dot(normal, vWorldTangent));
    vec3 bitangent = normalize(cross(normal, tangent));
    mat3 tbn = mat3(tangent, bitangent, normal);
    vec3 mapped = texture(uNormalMap, vUV * uUVScale).xyz * 2.0 - 1.0;
    mapped.xy *= uNormalStrength;
    normal = normalize(tbn * mapped);
  }
  vec3 viewDirection = normalize(uCameraPosition - vWorldPosition);
  vec3 color = uEmissive;
  if (uAmbientEnabled) color += uAmbientStrength * uAmbientColor * baseColor;

  vec3 dirDirection = normalize(uDirLightDirection);
  float visibility = shadowVisibility(normal, dirDirection);
  color += lightContribution(normal, viewDirection, dirDirection, uDirLightColor, baseColor, visibility);

  vec3 toPoint = uPointLightPosition - vWorldPosition;
  float distanceToPoint = length(toPoint);
  vec3 pointDirection = toPoint / max(distanceToPoint, 0.0001);
  float attenuation = 1.0 / (1.0 + 0.09 * distanceToPoint + 0.032 * distanceToPoint * distanceToPoint);
  color += lightContribution(normal, viewDirection, pointDirection, uPointLightColor * attenuation, baseColor, 1.0);

  if (uEnvironmentReflection > 0.0) {
    vec3 reflected = texture(uEnvironment, reflect(-viewDirection, normal)).rgb;
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 4.0);
    float amount = clamp(uEnvironmentReflection + fresnel * 0.18, 0.0, 1.0);
    color = mix(color, reflected, amount);
  }
  if (uSelected) {
    float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.0);
    color = mix(color, vec3(1.0, 0.58, 0.16), 0.04 + rim * 0.35);
  }
  color = pow(acesToneMap(max(color, vec3(0.0))), vec3(1.0 / 2.2));
  outColor = vec4(color, uOpacity);
}`;

export const shadowVertexShader = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uLightViewProj;
void main() { gl_Position = uLightViewProj * uModel * vec4(aPosition, 1.0); }
`;

export const shadowFragmentShader = `#version 300 es
precision highp float;
void main() { }
`;

export const pickVertexShader = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
void main() { gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0); }
`;

export const pickFragmentShader = `#version 300 es
precision highp float;
uniform vec4 uPickColor;
out vec4 outColor;
void main() { outColor = uPickColor; }
`;
