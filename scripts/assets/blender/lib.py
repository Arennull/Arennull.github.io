"""Common tools of the structure builders: materials, pack pieces, modelled stone and wood, export."""
import glob
import json
import math
import os
import random

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
CACHE = os.path.join(ROOT, '.cache', 'assets')
OUT = os.path.join(CACHE, 'build', 'structures')

# name: (texture, roughness, metallic)
MATERIALS = {
    'stone': ('stone', 0.95, 0), 'ashlar': ('ashlar', 0.95, 0), 'rocktrim': ('rocktrim', 0.95, 0),
    'block': ('block', 0.95, 0), 'plaster': ('plaster', 0.98, 0), 'wood': ('wood', 0.85, 0),
    'roof': ('roof', 0.8, 0), 'roof_moss': ('roof_moss', 0.9, 0), 'vine': ('vine', 0.9, 0),
    'furniture': ('furniture', 0.8, 0), 'iron': ('iron', 0.55, 0.6), 'iron_orn': ('iron_orn', 0.55, 0.6),
    'props': ('props', 0.8, 0), 'rune_panel': ('rune', 0.85, 0),
    'paint': (None, 0.9, 0), 'window_glow': (None, 0.35, 0),
}
PACK = {
    'MI_UnevenBrick': 'stone', 'MI_Brick': 'ashlar', 'MI_RedBrick': 'ashlar', 'MI_RockTrim': 'rocktrim',
    'MI_Plaster': 'plaster', 'MI_WoodTrim': 'wood', 'MI_WoodTrim_Wear': 'wood', 'MI_RoundTiles': 'roof',
    'MI_Vine': 'vine', 'MI_MetalOrnaments': 'iron_orn', 'MI_WindowGlass': 'window_glow',
    'MI_Trim_Furniture': 'furniture', 'MI_Trim_Metal': 'iron', 'MI_Trim_Props': 'props',
    'MI_Trim_Props_Vertex': 'props', 'MI_Trim_Cloth': 'paint', 'MI_Banner': 'paint',
    'Rocks': 'block', 'PathRocks': 'block',
}

rng = random.Random(1)
templates = {}
boxes, circles = [], []


def reset(seed):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    templates.clear()
    boxes.clear()
    circles.clear()
    rng.seed(seed)


# ---------------------------------------------------------------- materials

def mat(name):
    found = bpy.data.materials.get(name)
    if found:
        return found
    texture, roughness, metallic = MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = name != 'vine'
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if name == 'window_glow':
        shader.inputs['Base Color'].default_value = (0.035, 0.03, 0.022, 1)
        return m
    colour = nodes.new('ShaderNodeVertexColor')
    colour.layer_name = 'Col'
    if texture is None:
        links.new(colour.outputs['Color'], shader.inputs['Base Color'])
        return m
    image = nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(os.path.join(OUT, 'textures', texture + '.png'), check_existing=True)
    mix = nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    links.new(image.outputs['Color'], mix.inputs[6])
    links.new(colour.outputs['Color'], mix.inputs[7])
    links.new(mix.outputs[2], shader.inputs['Base Color'])
    if name == 'vine':
        cut = nodes.new('ShaderNodeMath')
        cut.operation = 'ROUND'
        links.new(image.outputs['Alpha'], cut.inputs[0])
        links.new(cut.outputs[0], shader.inputs['Alpha'])
    return m


# ---------------------------------------------------------------- mesh plumbing

def link(mesh, name='part'):
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def set_colour(mesh, colour):
    layer = mesh.color_attributes.get('Col') or mesh.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for d in layer.data:
        d.color = (*colour, 1)


def box_uv(mesh, scale=2.0, shift=(0, 0), only=None):
    """Projects each face along its main axis: one texture every `scale` metres."""
    uv = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
    for p in mesh.polygons:
        if only is not None and p.material_index != only:
            continue
        n = p.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            u, v = (co.y, co.z) if axis == 0 else (co.x, co.z) if axis == 1 else (co.x, co.y)
            uv.data[li].uv = (u / scale + shift[0], v / scale + shift[1])


def panel_uv(mesh, faces):
    """One inscribable face spans 0..1: left to right and bottom to top, seen from its front (-Y)."""
    uv = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
    loops = [li for p in faces for li in p.loop_indices]
    points = [mesh.vertices[mesh.loops[li].vertex_index].co for li in loops]
    x0, x1 = min(p.x for p in points), max(p.x for p in points)
    z0, z1 = min(p.z for p in points), max(p.z for p in points)
    for li, p in zip(loops, points):
        uv.data[li].uv = ((p.x - x0) / (x1 - x0), (p.z - z0) / (z1 - z0))


def grain_uv(mesh):
    """The wood sheet is a trim atlas: keep to its plank band, with the grain along the longest side."""
    uv = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
    spans = [max(v.co[i] for v in mesh.vertices) - min(v.co[i] for v in mesh.vertices) for i in range(3)]
    long = spans.index(max(spans))
    start = rng.random()
    for p in mesh.polygons:
        n = p.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        along, across = [i for i in range(3) if i != axis]
        if across == long:
            along, across = across, along
        for li in p.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            low = min(v.co[across] for v in mesh.vertices)
            t = (co[across] - low) / max(spans[across], 1e-4)
            uv.data[li].uv = (start + co[along] / 2.0, 0.49 + 0.22 * t * min(1.0, spans[across] / 0.3))


def flip(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()


def mesh_object(bm, material, smooth=False, uv=2.0, shift=None, colour=(1, 1, 1), name='part'):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat(material))
    for p in mesh.polygons:
        p.use_smooth = smooth
    if smooth:
        mesh.set_sharp_from_angle(angle=math.radians(42))
    mesh.update()
    if material == 'rune_panel':
        panel_uv(mesh, mesh.polygons)
    elif material == 'wood':
        grain_uv(mesh)
    else:
        box_uv(mesh, uv, shift or (rng.random(), rng.random()))
    set_colour(mesh, colour)
    return link(mesh, name)


def place(ob, at, rot=(0, 0, 0), scale=(1, 1, 1)):
    """Bakes a transform into the mesh of the object, so later code works in world space."""
    matrix = Matrix.LocRotScale(Vector(at), Euler([math.radians(a) for a in rot]), Vector(scale))
    ob.data.transform(matrix)
    if matrix.determinant() < 0:
        flip(ob.data)
    ob.data.update()
    return ob


def shade(k, warm=0.0):
    return (min(1, k * (1 + warm)), min(1, k), min(1, k * (1 - warm)))


def vary(k=1.0, spread=0.12, warm=0.04):
    return shade(k * (1 - spread * rng.random()), warm * (rng.random() - 0.5) * 2)


# ---------------------------------------------------------------- modelled shapes

def block(size, at, material='block', rot=(0, 0, 0), bevel=0.04, rough=0.0, cuts=0, colour=None, uv=2.0,
          smooth=False, taper=(1, 1)):
    """A dressed stone or a beam: a box with bevelled edges, optionally worn by noise."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        top = v.co.z > 0
        v.co = Vector((v.co.x * size[0] * (taper[0] if top else 1), v.co.y * size[1] * (taper[1] if top else 1),
                       v.co.z * size[2]))
    if cuts:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    if bevel:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.5]
        bmesh.ops.bevel(bm, geom=sharp, offset=min(bevel, min(size) * 0.3), segments=1, affect='EDGES',
                        profile=0.5, clamp_overlap=True)
    if rough:
        seed = Vector((rng.random() * 50, rng.random() * 50, rng.random() * 50))
        for v in bm.verts:
            v.co += noise.noise_vector(v.co * 2.6 + seed) * rough
    ob = mesh_object(bm, material, smooth, uv, colour=colour or vary())
    return place(ob, at, rot)


def rock(size, at, material='block', detail=1, rough=0.22, rot=None, colour=None, smooth=False, flat=0.0):
    """An irregular field stone inside a size box."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=0.5)
    seed = Vector((rng.random() * 50, rng.random() * 50, rng.random() * 50))
    for v in bm.verts:
        d = v.co.normalized()
        # Pushed towards a box so that stones can be stacked.
        c = d / max(abs(d.x), abs(d.y), abs(d.z))
        v.co = v.co.lerp(c * 0.5, 0.55) * (1 + rough * 2 * noise.noise(d * 1.7 + seed))
        if flat and v.co.y < -flat:
            v.co.y = -flat
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = mesh_object(bm, material, smooth, 1.6, colour=colour or vary())
    if rot is None:
        rot = (rng.uniform(-8, 8), rng.uniform(-8, 8), rng.uniform(-12, 12))
    return place(ob, at, rot)


def lathe(profile, sides, at, material, rot=(0, 0, 0), colour=None, rough=0.0, smooth=True, uv=2.0, arc=360):
    """Turns a (radius, height) profile round the vertical. Ends with radius 0 close it."""
    bm = bmesh.new()
    full = arc >= 360
    count = sides if full else sides + 1
    seed = Vector((rng.random() * 50, rng.random() * 50, rng.random() * 50))
    rings = []
    for r, z in profile:
        if r <= 1e-4:
            rings.append([bm.verts.new((0, 0, z))] * count)
            continue
        ring = []
        for i in range(count):
            a = math.radians(arc * i / sides)
            p = Vector((math.cos(a) * r, math.sin(a) * r, z))
            if rough:
                p += noise.noise_vector(p * 2.2 + seed) * rough
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for low, high in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % count
            corners = []
            for v in (low[i], low[j], high[j], high[i]):
                if v not in corners:
                    corners.append(v)
            if len(corners) > 2:
                bm.faces.new(corners)
    ob = mesh_object(bm, material, smooth, uv, colour=colour or vary())
    return place(ob, at, rot)


def rod(a, b, radius, material='wood', sides=6, colour=None, end=None, smooth=True):
    """A round bar between two points."""
    a, b = Vector(a), Vector(b)
    length = (b - a).length
    ob = lathe([(0, 0), (radius, 0), (end or radius, length), (0, length)], sides, (0, 0, 0), material,
               colour=colour, smooth=smooth, uv=1.0)
    quat = (b - a).to_track_quat('Z', 'Y')
    ob.data.transform(Matrix.LocRotScale(a, quat, None))
    return ob


def beam(a, b, w, h, material='wood', colour=None, bevel=0.02, rough=0.008):
    """A square timber between two points."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = block((w, h, d.length), (0, 0, 0), material, bevel=bevel, rough=rough, colour=colour or vary(0.95))
    ob.data.transform(Matrix.LocRotScale((a + b) / 2, d.to_track_quat('Z', 'Y'), None))
    return ob


def sheet(points, material, colour=None, uv=2.0, thick=0.0, smooth=False):
    """A surface from rows of points (all rows the same length); `thick` gives it a back."""
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in row] for row in points]
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    if thick:
        bm.normal_update()
        out = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
        del out
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(bm, material, smooth, uv, colour=colour or vary())


# ---------------------------------------------------------------- pack pieces

def template(name):
    if name in templates:
        return templates[name]
    path = glob.glob(os.path.join(glob.escape(CACHE), 'quaternius-*', 'x', '**', name + '.gltf'), recursive=True)[0]
    before, images = set(bpy.data.objects), set(bpy.data.images)
    kept = set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    parts = []
    for o in [o for o in new if o.type == 'MESH']:
        mesh = o.data.copy()
        mesh.transform(o.matrix_world)
        source = mesh.color_attributes.active_color
        colours = None
        names = [m.name.split('.')[0] for m in mesh.materials]
        if source and any(n.endswith('_Vertex') for n in names):
            colours = [None] * len(mesh.loops)
            for i, loop in enumerate(mesh.loops):
                index = i if source.domain == 'CORNER' else loop.vertex_index
                colours[i] = list(source.data[index].color)
        for a in list(mesh.color_attributes):
            mesh.color_attributes.remove(a)
        set_colour(mesh, (1, 1, 1))
        if colours:
            layer = mesh.color_attributes['Col']
            for p in mesh.polygons:
                if names[p.material_index].endswith('_Vertex'):
                    for li in p.loop_indices:
                        layer.data[li].color = colours[li]
        if mesh.uv_layers:
            mesh.uv_layers[0].name = 'UVMap'
            while len(mesh.uv_layers) > 1:
                mesh.uv_layers.remove(mesh.uv_layers[1])
        else:
            box_uv(mesh)
        mine = [PACK[n] for n in names]
        slots = list(dict.fromkeys(mine))
        indices = [slots.index(mine[p.material_index]) for p in mesh.polygons]
        mesh.materials.clear()
        for s in slots:
            mesh.materials.append(mat(s))
        for p, i in zip(mesh.polygons, indices):
            p.material_index = i
        for n, s in zip(names, mine):
            if s == 'paint':
                tint = (0.23, 0.045, 0.035) if n == 'MI_Banner' else (0.2, 0.15, 0.09)
                layer = mesh.color_attributes['Col']
                for p in mesh.polygons:
                    if slots[p.material_index] == 'paint':
                        for li in p.loop_indices:
                            layer.data[li].color = (*tint, 1)
        parts.append(mesh)
    for o in new:
        bpy.data.objects.remove(o)
    for m in [m for m in bpy.data.materials if m not in kept and m.name.split('.')[0] in PACK]:
        bpy.data.materials.remove(m)
    for i in [i for i in bpy.data.images if i not in images and not i.filepath.startswith(OUT)]:
        if not os.path.normpath(bpy.path.abspath(i.filepath)).startswith(os.path.normpath(OUT)):
            bpy.data.images.remove(i)
    templates[name] = parts
    return parts


def put(name, at, turn=0, scale=(1, 1, 1), tilt=(0, 0), deform=None, material=None, colour=None, ratio=1.0,
        skip=()):
    """Places a pack piece. `deform(co)` bends it, `material` renames slots, `ratio` thins it out."""
    made = []
    for source in template(name):
        mesh = source.copy()
        ob = link(mesh, name)
        if skip:
            bm = bmesh.new()
            bm.from_mesh(mesh)
            names = [m.name for m in mesh.materials]
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] in skip], context='FACES')
            bm.to_mesh(mesh)
            bm.free()
        if ratio < 1:
            thin = ob.modifiers.new('d', 'DECIMATE')
            thin.ratio = ratio
            graph = bpy.context.evaluated_depsgraph_get()
            mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(graph))
            ob.modifiers.clear()
            ob.data = mesh
        place(ob, at, (tilt[0], tilt[1], turn), scale)
        if deform:
            for v in mesh.vertices:
                v.co = deform(v.co.copy())
        if material:
            for i, m in enumerate(mesh.materials):
                if m.name in material:
                    mesh.materials[i] = mat(material[m.name])
        if colour:
            layer = mesh.color_attributes['Col']
            for d in layer.data:
                d.color = (d.color[0] * colour[0], d.color[1] * colour[1], d.color[2] * colour[2], 1)
        made.append(ob)
    return made


def vine(name, at, turn=0, scale=1.0):
    return put(name, at, turn, (scale, scale, scale), colour=vary(1.0, 0.25))


# ---------------------------------------------------------------- collisions

def col_box(x, y, w, d, top, turn=0):
    """Blender footprint (x, y) with size w along x and d along y, turned `turn` degrees."""
    boxes.append({'x': round(x, 3), 'z': round(-y, 3), 'w': round(w, 3), 'd': round(d, 3),
                  'turn': round(math.radians(turn), 4), 'top': round(top, 2)})


def col_circle(x, y, r, top):
    circles.append({'x': round(x, 3), 'z': round(-y, 3), 'r': round(r, 3), 'top': round(top, 2)})


# ---------------------------------------------------------------- wear and export

MASONRY = {'stone', 'ashlar', 'rocktrim', 'block', 'plaster'}


def weather(ob, damp=1.0, moss=1.0, floor=0.0):
    """Paints into the vertex colours the damp of the base, the moss on top and uneven ageing."""
    mesh = ob.data
    layer = mesh.color_attributes['Col']
    names = [m.name for m in mesh.materials]
    for p in mesh.polygons:
        name = names[p.material_index]
        if name in ('window_glow', 'rune_panel', 'vine'):
            continue
        for li in p.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            k = 0.9 + 0.2 * noise.noise(co * 0.55) + 0.08 * noise.noise(co * 2.1)
            low = max(0.0, min(1.0, 1 - (co.z - floor) / 1.1))
            k *= 1 - 0.3 * low * damp
            tint = [k, k, k]
            patch = noise.noise(co * 0.8 + Vector((7, 3, 1)))
            green = 0.0
            if name in MASONRY:
                green = max(0.0, patch + 0.15) * low * 1.6
                if p.normal.z > 0.6 and name != 'plaster':
                    green = max(green, max(0.0, patch) * 1.4)
            elif name in ('roof', 'roof_moss'):
                green = max(0.0, patch) * 0.8
            green = min(1.0, green * moss)
            tint = [tint[0] * (1 - 0.3 * green), tint[1] * (1 - 0.06 * green), tint[2] * (1 - 0.45 * green)]
            c = layer.data[li].color
            layer.data[li].color = (min(1, c[0] * tint[0]), min(1, c[1] * tint[1]), min(1, c[2] * tint[2]), 1)


def export(asset, part=None, texture=1024, damp=1.0, moss=1.0, floor=0.0, collide=True):
    """Joins everything in the scene (or the objects of `part`) into one GLB."""
    objects = part if part is not None else [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = asset
    bpy.ops.object.material_slot_remove_unused()
    weather(ob, damp, moss, floor)
    for m in ob.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image.size[0] > texture:
                n.image.scale(texture, texture)
    os.makedirs(os.path.join(OUT, 'parts'), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, asset + '.glb'), export_format='GLB', use_selection=True,
                              export_image_format='WEBP', export_image_quality=78, export_yup=True,
                              export_vertex_color='MATERIAL', export_animations=False)
    ob.data.calc_loop_triangles()
    triangles = len(ob.data.loop_triangles)
    xs, ys, zs = zip(*[v.co for v in ob.data.vertices])
    size = [round(max(a) - min(a), 2) for a in (xs, ys, zs)]
    info = {'boxes': boxes[:] if collide else [], 'circles': circles[:] if collide else [], 'triangles': triangles}
    with open(os.path.join(OUT, 'parts', asset + '.json'), 'w') as f:
        json.dump(info, f)
    print('BUILT', asset, triangles, 'tris', size, 'z', round(min(zs), 2), round(max(zs), 2),
          [m.name for m in ob.data.materials])
    return ob
