"""Orthavel: a suit of stone plates over the same skeleton as everybody else, so he
moves with the same clips. Every plate follows one bone, rigid, as stone does.

    python scripts/assets/blender/sentinel.py       (needs bpy)
"""
import math
import os


import bpy  # First: the other modules of Blender come with it.
import bmesh
from mathutils import Matrix, Vector, noise

BUILD = os.path.abspath(".cache/assets/build")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f"{BUILD}/traveller.glb")
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    bpy.data.objects.remove(o)
J = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones}

stone = bpy.data.materials.new("sentinel_stone")
core = bpy.data.materials.new("sentinel_core")
heart = bpy.data.materials.new("sentinel_heart")
parts = []
seed = 0


def frame(a, b, forward=Vector((0, -1, 0))):
    """Axes for something that goes from a to b: across, front, along."""
    along = (b - a).normalized()
    across = along.cross(forward)
    if across.length < 1e-3:
        across = Vector((1, 0, 0))
    across.normalize()
    return across, across.cross(along).normalized() * -1, along


def finish(bm, bone, material, rough=0.012, lift=0.0):
    """Wears the edges, tints the stone and ties the whole piece to one bone."""
    global seed
    seed += 1
    mesh = bpy.data.meshes.new(f"part_{seed}")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    off = Vector((seed * 3.17, seed * 1.3, seed * 7.7))
    for v in bm.verts:
        n = noise.noise(v.co * 9 + off) * 0.7 + noise.noise(v.co * 23 + off) * 0.3
        # Chips: here and there a bite is missing.
        bite = max(0, noise.noise(v.co * 6.5 - off) - 0.42) * 0.09 if rough > 0.01 else 0
        v.co += v.normal * (n * rough + lift - bite)
    bm.normal_update()
    tint = bm.loops.layers.color.new("Col")
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            p, n = l.vert.co, l.vert.normal
            spot = noise.noise(p * 5 + off) * 0.5 + 0.5
            fine = noise.noise(p * 31 + off) * 0.5 + 0.5
            sharp = max((e.calc_face_angle(0) for e in l.vert.link_edges), default=0)
            worn = min(1, max(0, sharp - 0.25) / 0.8) * 0.3
            k = 0.52 + spot * 0.26 + fine * 0.12 + worn
            c = Vector((0.60, 0.585, 0.55)) * k
            moss = max(0, n.z - 0.35) * max(0, noise.noise(p * 7 - off) + 0.25) * 1.5
            c = c.lerp(Vector((0.27, 0.31, 0.15)), min(0.8, moss))
            l[tint] = (*c, 1)
            axis = max(range(3), key=lambda i: abs(f.normal[i]))
            q = [p[i] for i in range(3) if i != axis]
            l[uv].uv = (q[0] * 1.6, q[1] * 1.6)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    mesh.materials.append(material)
    ob.vertex_groups.new(name=bone).add(range(len(mesh.vertices)), 1, "REPLACE")
    parts.append(ob)


def plate(bone, a, b, w0, w1, d0, d1, shift=(0, 0), bevel=0.02, material=None, over=(0, 0), cuts=4, rough=0.018):
    """A block from a to b that is w0 x d0 where it begins and w1 x d1 where it ends."""
    a, b = Vector(a), Vector(b)
    x, y, z = frame(a, b)
    a, b = a - z * over[0] + x * shift[0] + y * shift[1], b + z * over[1] + x * shift[0] + y * shift[1]
    bm = bmesh.new()
    rings = []
    for c, w, d in ((a, w0, d0), (b, w1, d1)):
        rings.append([bm.verts.new(c + x * sx * w / 2 + y * sy * d / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[1])
    for i in range(4):
        bm.faces.new((rings[0][i], rings[0][(i + 1) % 4], rings[1][(i + 1) % 4], rings[1][i]))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    if cuts:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    finish(bm, bone, material or stone, rough)


def dome(bone, at, size, tilt=0.0, cut=-0.25, axis="Y"):
    """Half a boulder: shoulders, knees and the crown of the helm."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for v in bm.verts:
        v.co.z = max(cut, v.co.z)
        # Flat facets, as left by a chisel.
        v.co = Vector((round(v.co.x * 5) / 5 * 0.35 + v.co.x * 0.65, round(v.co.y * 5) / 5 * 0.35 + v.co.y * 0.65, v.co.z))
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ Matrix.Rotation(tilt, 4, axis) @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    finish(bm, bone, stone)


def rod(bone, a, b, r0, r1):
    """What is inside: a dark stem the letters run along."""
    a, b = Vector(a), Vector(b)
    x, y, z = frame(a, b)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    n = 10
    rings = [
        [bm.verts.new(c + (x * math.cos(t) + y * math.sin(t)) * r) for t in (i / n * math.tau for i in range(n))]
        for c, r in ((a, r0), (b, r1))
    ]
    long = (b - a).length
    for i in range(n):
        f = bm.faces.new((rings[0][i], rings[0][(i + 1) % n], rings[1][(i + 1) % n], rings[1][i]))
        for l, (u, v) in zip(f.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
            l[uv].uv = (u / n * 2, v * long * 5)
    mesh = bpy.data.meshes.new("rod")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new("rod", mesh)
    bpy.context.scene.collection.objects.link(ob)
    mesh.materials.append(core)
    mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    ob.vertex_groups.new(name=bone).add(range(len(mesh.vertices)), 1, "REPLACE")
    parts.append(ob)


V = Vector
up = V((0, 0, 1))
front = V((0, -1, 0))
pelvis, chest, neck, head = J["pelvis"], J["spine_03"], J["neck_01"], J["Head"]
belly = J["spine_01"]

# Body: hips, belt, belly and a breastplate as wide as a door, with the hollow of the stone.
rod("spine_01", pelvis, chest, 0.1, 0.12)
rod("spine_03", chest, neck, 0.12, 0.07)
rod("neck_01", neck, head + up * 0.05, 0.06, 0.06)
plate("pelvis", pelvis - up * 0.12, pelvis + up * 0.05, 0.34, 0.42, 0.25, 0.3)
plate("spine_01", belly + up * 0.02, belly + up * 0.13, 0.33, 0.36, 0.25, 0.27)
plate("spine_02", J["spine_02"] + up * 0.03, J["spine_02"] + up * 0.14, 0.37, 0.43, 0.28, 0.32)
low, high = chest + up * 0.02, neck - up * 0.02
plate("spine_03", low, high, 0.46, 0.60, 0.33, 0.30, bevel=0.045, cuts=5)
plate("spine_03", low + front * 0.13 + up * 0.03, high + front * 0.1 - up * 0.02, 0.15, 0.24, 0.13, 0.14, shift=(-0.155, 0), bevel=0.03)
plate("spine_03", low + front * 0.13 + up * 0.03, high + front * 0.1 - up * 0.02, 0.15, 0.24, 0.13, 0.14, shift=(0.155, 0), bevel=0.03)
plate("spine_03", high - V((0, -0.05, 0.03)), high + V((0, 0.05, 0.10)), 0.42, 0.3, 0.2, 0.12, bevel=0.03)
mid = (low + high) / 2
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.062)
bmesh.ops.transform(bm, matrix=Matrix.Translation(mid + front * 0.185) @ Matrix.Diagonal((1, 0.7, 1.35, 1)), verts=bm.verts)
finish(bm, "spine_03", heart, 0.004)
# A broken slab on the back, like half a cape.
plate("spine_03", high + V((0.02, 0.19, 0.02)), low + V((0.05, 0.26, -0.28)), 0.5, 0.3, 0.07, 0.05, bevel=0.015, cuts=5)

# Helm: narrow, with a slit and a broken crest.
hb = head - up * 0.01 + front * 0.01
plate("Head", hb, hb + up * 0.2, 0.2, 0.25, 0.22, 0.27, bevel=0.03, cuts=5)
dome("Head", hb + up * 0.19, (0.135, 0.145, 0.12), 0, -0.2)
plate("Head", hb + front * 0.12 + up * -0.03, hb + front * 0.15 + up * 0.105, 0.09, 0.16, 0.05, 0.07, bevel=0.015)
plate("Head", hb + front * 0.145 + up * 0.145, hb + front * 0.12 + up * 0.235, 0.22, 0.17, 0.06, 0.06, bevel=0.015)
plate("Head", hb + up * 0.24 + front * 0.13, hb + up * 0.31 + front * -0.12, 0.045, 0.05, 0.12, 0.17, bevel=0.012)
for side in (-1, 1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.016)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(hb + V((side * 0.05, -0.135, 0.125))) @ Matrix.Diagonal((1.5, 0.6, 0.55, 1)), verts=bm.verts)
    finish(bm, "Head", heart, 0)

for s, side in (("l", 1), ("r", -1)):
    ua, la, hand = J[f"upperarm_{s}"], J[f"lowerarm_{s}"], J[f"hand_{s}"]
    grip = J[f"middle_01_{s}"]
    big = 1.18 if s == "l" else 1
    rod(f"upperarm_{s}", ua, la, 0.05, 0.045)
    rod(f"lowerarm_{s}", la, hand, 0.045, 0.04)
    out = (la - ua).normalized()
    dome(f"upperarm_{s}", ua + out * 0.03 + up * 0.03, (0.155 * big, 0.17 * big, 0.15 * big), side * 0.55, -0.3)
    plate(f"upperarm_{s}", ua.lerp(la, 0.38), ua.lerp(la, 0.86), 0.135, 0.15, 0.14, 0.15)
    plate(f"lowerarm_{s}", la.lerp(hand, 0.14), la.lerp(hand, 0.95), 0.13, 0.19, 0.14, 0.18, bevel=0.028, cuts=5)
    plate(f"hand_{s}", hand.lerp(grip, 0.1), grip + (grip - hand) * 0.55, 0.12, 0.14, 0.1, 0.12, bevel=0.028)
    th, calf, foot, ball = J[f"thigh_{s}"], J[f"calf_{s}"], J[f"foot_{s}"], J[f"ball_{s}"]
    rod(f"thigh_{s}", th, calf, 0.07, 0.055)
    rod(f"calf_{s}", calf, foot, 0.055, 0.045)
    plate(f"thigh_{s}", th + V((side * 0.05, -0.05, 0.02)), th.lerp(calf, 0.5) + V((side * 0.05, -0.07, 0)), 0.2, 0.24, 0.09, 0.07, bevel=0.018)
    plate(f"thigh_{s}", th.lerp(calf, 0.42), th.lerp(calf, 0.86), 0.17, 0.15, 0.18, 0.17)
    dome(f"calf_{s}", calf + front * 0.045, (0.085, 0.09, 0.1), 0, -0.9)
    plate(f"calf_{s}", calf.lerp(foot, 0.14), calf.lerp(foot, 0.96), 0.15, 0.2, 0.17, 0.2, bevel=0.03, cuts=5)
    plate(f"foot_{s}", foot + V((0, 0.07, -0.03)), ball + V((0, -0.1, 0.015)), 0.15, 0.17, 0.11, 0.08, bevel=0.025)

# The sword: a slab with a notch, along the way the fist closes.
hand, index, pinky = J["hand_r"], J["index_01_r"], J["pinky_01_r"]
along = (index - pinky).normalized()
hold = J["middle_01_r"].lerp(hand, 0.25) + (J["middle_02_r"] - J["middle_01_r"]).normalized() * 0.02
palm = (J["middle_01_r"] - hand).normalized()
rod("hand_r", hold - along * 0.2, hold + along * 0.16, 0.024, 0.024)
plate("hand_r", hold + along * 0.14, hold + along * 0.2, 0.3, 0.26, 0.09, 0.09, bevel=0.015)
plate("hand_r", hold + along * 0.2, hold + along * 0.72, 0.15, 0.165, 0.045, 0.045, bevel=0.016, cuts=5, rough=0.008)
plate("hand_r", hold + along * 0.7, hold + along * 1.12, 0.16, 0.06, 0.045, 0.03, shift=(0.012, 0), bevel=0.012, cuts=5, rough=0.008)
plate("hand_r", hold - along * 0.25, hold - along * 0.18, 0.07, 0.07, 0.07, 0.07, bevel=0.015)

bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = parts[0]
body.name = "sentinel"
body.data.color_attributes.active_color_name = "Col"
body.data.color_attributes.render_color_index = 0
body.parent = rig
body.modifiers.new("rig", "ARMATURE").object = rig
for p in body.data.polygons:
    p.use_smooth = False
bpy.ops.export_scene.gltf(
    filepath=f"{BUILD}/sentinel.glb", export_format="GLB", export_animations=False,
    export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
)
body.data.calc_loop_triangles()
print("sentinel", len(body.data.loop_triangles), "triángulos")
