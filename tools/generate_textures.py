from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'textures'
CUBE = OUT / 'cubemap'
CUBE.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(2406100305)


def save_rgb(name, array):
    image = Image.fromarray(np.uint8(np.clip(array, 0, 255)), 'RGB')
    image.save(OUT / name, optimize=True)


def smooth_noise(size, scale, seed_rng):
    small = seed_rng.random((scale, scale)).astype(np.float32)
    image = Image.fromarray(np.uint8(small * 255), 'L').resize((size, size), Image.Resampling.BICUBIC)
    return np.asarray(image).astype(np.float32) / 255.0

size = 1024
y, x = np.mgrid[0:size, 0:size].astype(np.float32)
u, v = x / size, y / size
boards = 8
board = np.floor(v * boards).astype(int)
board_variation = rng.normal(0, 5, boards)[board]
warp = 7 * np.sin(v * 18 + np.sin(v * 5) * 2) + 3 * np.sin(v * 61)
grain = np.sin((u * 155 + warp * 0.045) * np.pi) * 5
fine = np.sin((u * 510 + np.sin(v * 34) * 2) * np.pi) * 1.8
cloud = (smooth_noise(size, 12, rng) - 0.5) * 13
value = 202 + board_variation + grain + fine + cloud + rng.normal(0, 1.4, (size, size))
seam = np.minimum(y % (size // boards), size - 1 - (y % (size // boards)))
value -= np.clip(4 - seam, 0, 4) * 8
for row in range(boards):
    seam_x = int((0.18 + (row * 0.377) % 0.66) * size)
    mask = (board == row) & (np.abs(x - seam_x) < 2)
    value[mask] -= 38
wood = np.stack([value * 1.02, value * 0.97, value * 0.89], axis=-1)
save_rgb('wood.png', wood)

# 石砖：每块固定种子的色差、细小颗粒与低矮灰缝，同时生成匹配法线。
tiles = 4
tile_size = size // tiles
tile_id = (np.floor(x / tile_size) + np.floor(y / tile_size) * tiles).astype(int)
tile_variation = rng.normal(0, 7, tiles * tiles)[tile_id]
large = (smooth_noise(size, 9, rng) - 0.5) * 20
small = (smooth_noise(size, 70, rng) - 0.5) * 9
veins = np.sin(x * 0.024 + np.sin(y * 0.018) * 3 + y * 0.006) * 2.5
stone_value = 198 + tile_variation + large + small + veins + rng.normal(0, 1.8, (size, size))
local_x, local_y = x % tile_size, y % tile_size
edge = np.minimum(np.minimum(local_x, tile_size - 1 - local_x), np.minimum(local_y, tile_size - 1 - local_y))
grout = np.clip((4.0 - edge) / 4.0, 0, 1)
stone_value -= grout * 52
stone = np.stack([stone_value * 1.015, stone_value, stone_value * 0.96], axis=-1)
save_rgb('stone.png', stone)
height = 0.65 + large * 0.004 + small * 0.006 - grout * 0.20
height += rng.normal(0, 0.003, (size, size))
dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 5.5
dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 5.5
normal = np.stack([-dx, -dy, np.ones_like(dx)], axis=-1)
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
save_rgb('stone-normal.png', (normal * 0.5 + 0.5) * 255)

plaster_size = 512
cloud = smooth_noise(plaster_size, 8, rng)
grain = rng.normal(0, 1.3, (plaster_size, plaster_size))
plaster_value = 222 + (cloud - 0.5) * 9 + grain
plaster = np.stack([plaster_value, plaster_value * 0.995, plaster_value * 0.975], axis=-1)
save_rgb('plaster.png', plaster)

# 原创六面环境图：冷色上部、暖色地面、窗框与柔光箱让金属反射具有可辨方向。
face_size = 512
for face in ['posx', 'negx', 'posz', 'negz']:
    yy, xx = np.mgrid[0:face_size, 0:face_size].astype(np.float32)
    t = yy / (face_size - 1)
    top = np.array([151, 177, 193], dtype=np.float32)
    horizon = np.array([220, 214, 195], dtype=np.float32)
    bottom = np.array([116, 103, 86], dtype=np.float32)
    upper = top[None, None, :] * (1 - np.minimum(t * 2, 1))[..., None] + horizon[None, None, :] * np.minimum(t * 2, 1)[..., None]
    lower_mix = np.maximum((t - 0.5) * 2, 0)[..., None]
    arr = upper * (1 - lower_mix) + bottom[None, None, :] * lower_mix
    arr += rng.normal(0, 0.7, (face_size, face_size, 1))
    image = Image.fromarray(np.uint8(np.clip(arr, 0, 255)), 'RGB')
    draw = ImageDraw.Draw(image)
    # 画廊高窗与结构柱
    shift = {'posx': 35, 'negx': 160, 'posz': 270, 'negz': 90}[face]
    for left in [shift - 180, shift + 40, shift + 260]:
        draw.rectangle([left, 82, left + 104, 318], fill=(204, 218, 215), outline=(76, 78, 75), width=10)
        draw.line([left + 52, 86, left + 52, 314], fill=(91, 94, 90), width=5)
        draw.line([left + 4, 202, left + 100, 202], fill=(91, 94, 90), width=5)
    if face == 'posz':
        glow = Image.new('RGBA', image.size, (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([330, 30, 430, 130], fill=(255, 239, 193, 245))
        glow = glow.filter(ImageFilter.GaussianBlur(15))
        image = Image.alpha_composite(image.convert('RGBA'), glow).convert('RGB')
    if face == 'negx':
        draw.rectangle([38, 108, 178, 266], fill=(239, 226, 195), outline=(115, 100, 79), width=7)
    image.save(CUBE / f'{face}.png', optimize=True)

posy = np.zeros((face_size, face_size, 3), dtype=np.float32)
posy[:] = [176, 198, 208]
posy += (smooth_noise(face_size, 5, rng) - 0.5)[..., None] * 8
Image.fromarray(np.uint8(np.clip(posy, 0, 255)), 'RGB').save(CUBE / 'posy.png', optimize=True)

negy = np.zeros((face_size, face_size, 3), dtype=np.float32)
negy[:] = [137, 126, 108]
negy += (smooth_noise(face_size, 14, rng) - 0.5)[..., None] * 18
Image.fromarray(np.uint8(np.clip(negy, 0, 255)), 'RGB').save(CUBE / 'negy.png', optimize=True)

print('Generated original textures:')
for path in sorted(OUT.rglob('*.png')):
    print(path.relative_to(ROOT), path.stat().st_size)
