# video_de_imagens.py - Blender 5.x
# Transforma imagens (ex.: geradas por IA) em cenas 3D com camera em movimento (parallax 2.5D).
# Uso: blender -b -P video_de_imagens.py -- <pasta_saida> <segundos_por_cena> <fps> <img1> [img2 ...]
# Saida: <pasta_saida>/shot_01/f_0001.png ... (uma sequencia por imagem)
#
# A profundidade e aproximada (gradiente vertical + luminancia + centro), NAO e estimada por IA:
# serve para um parallax sutil. Para profundidade real seria preciso um modelo de profundidade.

import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, SEG, FPS = os.path.abspath(args[0]), float(args[1]), int(args[2])
IMGS = [os.path.abspath(a) for a in args[3:]]
W, H = 1280, 720
TRANS = float(os.environ.get("VID_TRANSICAO", "0.6"))
FRAMES = int(round((SEG + TRANS) * FPS))
os.makedirs(OUT, exist_ok=True)


def box_blur(a, r, passes=3):
    k = 2 * r + 1
    for _ in range(passes):
        for ax in (0, 1):
            p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(2)], mode="edge")
            c = np.cumsum(p, axis=ax, dtype=np.float64)
            z = np.zeros_like(np.take(c, [0], axis=ax))
            c = np.concatenate([z, c], axis=ax)
            hi = np.take(c, range(k, c.shape[ax]), axis=ax)
            lo = np.take(c, range(0, c.shape[ax] - k), axis=ax)
            a = (hi - lo) / k
    return a


def pseudo_depth(img):
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1]          # origem no topo
    lum = 0.2126 * px[..., 0] + 0.7152 * px[..., 1] + 0.0722 * px[..., 2]
    bh, bw = h // 6, w // 6
    lum = lum[:bh * 6, :bw * 6].reshape(bh, 6, bw, 6).mean(axis=(1, 3))
    yy, xx = np.mgrid[0:bh, 0:bw]
    vert = yy / (bh - 1)                                       # base da imagem = mais perto
    cen = 1 - np.clip(np.hypot((xx / (bw - 1) - 0.5) * 1.2, (yy / (bh - 1) - 0.5)) / 0.7, 0, 1)
    d = 0.45 * vert + 0.35 * (1 - lum) + 0.20 * cen
    d = box_blur(d, 3, 3)
    d = (d - d.min()) / max(d.max() - d.min(), 1e-6)
    return d, bw, bh


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def build_shot(idx, path):
    clear_scene()
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, FRAMES
    scene.render.fps = FPS
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    world = bpy.data.worlds.get("W") or bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0, 0, 0, 1)

    img = bpy.data.images.load(path, check_existing=True)
    aspect = img.size[0] / img.size[1]
    pw = 4.0 * 1.25
    ph = pw / aspect

    depth, dw, dh = pseudo_depth(img)
    dimg = bpy.data.images.new("depth_%02d" % idx, dw, dh)
    d = depth[::-1]                          # volta para a convencao do Blender (origem embaixo)
    rgba = np.dstack([d, d, d, np.ones_like(d)]).astype(np.float32)
    dimg.pixels.foreach_set(rgba.ravel())
    dimg.colorspace_settings.name = "Non-Color"

    mesh = bpy.data.meshes.new("Plano")
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")          # sem a camada, calc_uvs nao gera UV e a textura vira uma cor so
    bmesh.ops.create_grid(bm, x_segments=224, y_segments=int(round(224 / aspect)), size=0.5, calc_uvs=True)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Imagem", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.scale = (pw, ph, 1)
    obj.rotation_euler = (math.radians(90), 0, 0)      # plano em XZ, de frente para a camera em -Y
    for p in mesh.polygons:
        p.use_smooth = True

    mat = bpy.data.materials.new("Img%02d" % idx)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Cubic"
    em = nt.nodes.new("ShaderNodeEmission")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    obj.data.materials.append(mat)

    dt = bpy.data.textures.new("Prof%02d" % idx, type="IMAGE")
    dt.image = dimg
    mod = obj.modifiers.new("Relevo", "DISPLACE")
    mod.texture = dt
    mod.texture_coords = "UV"
    mod.mid_level = 0.5
    mod.strength = 0.55

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 35
    cam = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    alvo = bpy.data.objects.new("Alvo", None)
    alvo.location = (0, 0.05, 0)
    scene.collection.objects.link(alvo)
    tt = cam.constraints.new("TRACK_TO")
    tt.target = alvo
    tt.track_axis = "TRACK_NEGATIVE_Z"
    tt.up_axis = "UP_Y"

    d0 = 4.0 * 35 / 36                                    # distancia em que o plano de 4 unidades preenche o quadro
    modo = idx % 3
    if modo == 0:      # dolly in + arco para a direita
        a, b = Vector((-0.30, -(d0 + 0.10), 0.05)), Vector((0.30, -(d0 - 0.65), 0.0))
    elif modo == 1:    # dolly out + arco para a esquerda
        a, b = Vector((0.30, -(d0 - 0.55), 0.0)), Vector((-0.30, -(d0 + 0.15), 0.05))
    else:              # travelling lateral com leve aproximacao
        a, b = Vector((-0.45, -(d0 - 0.15), 0.0)), Vector((0.45, -(d0 - 0.35), 0.03))
    cam.location = a
    cam.keyframe_insert("location", frame=1)
    cam.location = b
    cam.keyframe_insert("location", frame=FRAMES)

    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue
    try:
        scene.eevee.taa_render_samples = 16
    except Exception:
        pass
    scene.render.image_settings.file_format = "PNG"
    pasta = os.path.join(OUT, "shot_%02d" % (idx + 1))
    os.makedirs(pasta, exist_ok=True)
    scene.render.filepath = os.path.join(pasta, "f_")
    bpy.ops.render.render(animation=True)
    print("CENA", idx + 1, "ok:", path)


bpy.ops.wm.read_factory_settings(use_empty=True)
for i, p in enumerate(IMGS):
    build_shot(i, p)
print("FIM", len(IMGS))
