# Street trees of Núñez for the stadium viewer: a tipa, a London plane and a
# palm, low-poly with vertex colours so thousands can be instanced cheaply.
# Run: blender -b -P modelos/arboles.py -- public/arboles.glb modelos/arboles.blend
# Units are metres; each tree stands on the origin with its trunk along +Z.
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out_glb = argv[0] if argv else 'arboles.glb'
out_blend = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
BARK = (0.32, 0.26, 0.2, 1)


def new_mesh(name):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj, bmesh.new()


def paint(bm, faces, colour, layer):
    for f in faces:
        for loop in f.loops:
            loop[layer] = colour


def branch(bm, layer, a, b, r0, r1, sides=5, colour=BARK):
    """A tapered prism from a to b."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.orthogonal().normalized()
    other = axis.cross(side)
    rings = []
    for centre, r in ((a, r0), (b, r1)):
        ring = []
        for i in range(sides):
            t = 2 * math.pi * i / sides
            ring.append(bm.verts.new(centre + (side * math.cos(t) + other * math.sin(t)) * r))
        rings.append(ring)
    faces = []
    for i in range(sides):
        j = (i + 1) % sides
        faces.append(bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i])))
    faces.append(bm.faces.new(list(reversed(rings[1]))[::-1]))
    paint(bm, faces, colour, layer)


def blob(bm, layer, centre, radius, squash, colour, rng, rough=0.28, subdiv=1):
    """A lumpy leaf mass: a displaced icosphere, shaded darker underneath."""
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1)
    verts = made['verts']
    seed = Vector((rng.random() * 50, rng.random() * 50, rng.random() * 50))
    for v in verts:
        n = v.co.normalized()
        bump = 1 + rough * noise.noise(n * 1.7 + seed)
        v.co = Vector((n.x * radius, n.y * radius, n.z * radius * squash)) * bump + Vector(centre)
    faces = {f for v in verts for f in v.link_faces}
    for f in faces:
        f.smooth = True  # soft foliage; trunks and fronds stay faceted
        c = f.calc_center_median()
        k = (c.z - centre[2]) / (radius * squash)  # -1 bottom … 1 top
        shade = 0.72 + 0.28 * max(-1, min(1, k)) * 0.5 + 0.14
        jitter = 0.94 + rng.random() * 0.12
        col = tuple(min(1, ch * shade * jitter) for ch in colour[:3]) + (1,)
        for loop in f.loops:
            loop[layer] = col


def finish(obj, bm):
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    # Make the painted layer the one that renders and exports.
    attrs = obj.data.color_attributes
    attrs.active_color = attrs['Col']
    attrs.render_color_index = attrs.active_color_index
    mat = bpy.data.materials.get('Vegetación') or bpy.data.materials.new('Vegetación')
    obj.data.materials.append(mat)


def tipa(rng):
    # Tipuana tipu: short trunk, wide umbrella crown, fine light-green leaves.
    obj, bm = new_mesh('Tipa')
    layer = bm.loops.layers.color.new('Col')
    branch(bm, layer, (0, 0, 0), (0.2, 0.1, 3.2), 0.38, 0.3, 6)
    for i in range(4):
        t = i * math.pi / 2 + rng.random() * 0.6
        tip = (math.cos(t) * 3.6, math.sin(t) * 3.6, 6.2 + rng.random())
        branch(bm, layer, (0.2, 0.1, 3.0), tip, 0.24, 0.12, 5)
    green = (0.33, 0.47, 0.2)
    blob(bm, layer, (0, 0, 7.6), 6.4, 0.42, green, rng, 0.3, 2)
    for i in range(5):
        t = i * 2 * math.pi / 5 + rng.random() * 0.5
        blob(bm, layer, (math.cos(t) * 4.6, math.sin(t) * 4.6, 6.6 + rng.random() * 1.4),
             2.6 + rng.random(), 0.6, green, rng, 0.35, 2)
    finish(obj, bm)
    return obj


def platano(rng):
    # Platanus × acerifolia: tall straight trunk, mottled pale bark, an oval
    # crown of large dark-green clumps.
    obj, bm = new_mesh('Plátano')
    layer = bm.loops.layers.color.new('Col')
    branch(bm, layer, (0, 0, 0), (0, 0, 5.5), 0.36, 0.28, 6, (0.58, 0.55, 0.45, 1))
    for i in range(3):
        t = i * 2.1 + rng.random() * 0.5
        branch(bm, layer, (0, 0, 5), (math.cos(t) * 2.4, math.sin(t) * 2.4, 9.5), 0.2, 0.1, 5, (0.55, 0.52, 0.43, 1))
    green = (0.25, 0.4, 0.18)
    blob(bm, layer, (0, 0, 10.5), 4.6, 1.15, green, rng, 0.3, 2)
    for i in range(5):
        t = i * 2 * math.pi / 5 + rng.random() * 0.4
        r = 3.2 + rng.random() * 0.8
        blob(bm, layer, (math.cos(t) * r, math.sin(t) * r, 8.5 + rng.random() * 4.5),
             2.3 + rng.random() * 0.8, 0.85, green, rng, 0.35, 2)
    finish(obj, bm)
    return obj


def palmera(rng):
    # Phoenix canariensis, as on the avenues by the river: thick ringed trunk
    # and a ball of long arching fronds.
    obj, bm = new_mesh('Palmera')
    layer = bm.loops.layers.color.new('Col')
    top = Vector((0.3, 0.1, 9.5))
    rings = 8
    for i in range(rings):
        a = top * (i / rings)
        b = top * ((i + 1) / rings)
        shade = 0.85 + 0.15 * (i % 2)
        branch(bm, layer, a, b, 0.55 - i * 0.015, 0.53 - i * 0.015, 7, (0.45 * shade, 0.38 * shade, 0.28 * shade, 1))
    frond_green = (0.3, 0.42, 0.18, 1)
    fronds = 24
    for i in range(fronds):
        t = 2 * math.pi * i / fronds + rng.random() * 0.2
        lift = 0.75 - (i % 3) * 0.45  # three tiers: up, level, drooping
        d = Vector((math.cos(t), math.sin(t), 0))
        width = d.cross(Vector((0, 0, 1))).normalized()
        pts = []
        for k in range(5):
            s = k / 4
            p = top + d * (5.2 * s) + Vector((0, 0, 1)) * (lift * 3.2 * s - 3.0 * s * s)
            w = 0.9 * math.sin(math.pi * min(1, s * 1.15 + 0.05))
            pts.append((p - width * w + Vector((0, 0, -0.15 * w)), p + width * w + Vector((0, 0, -0.15 * w))))
        verts = [(bm.verts.new(l), bm.verts.new(r)) for l, r in pts]
        faces = []
        for k in range(4):
            # Single-sided: the viewer draws vegetation double-sided.
            faces.append(bm.faces.new((verts[k][0], verts[k][1], verts[k + 1][1], verts[k + 1][0])))
        jitter = 0.9 + rng.random() * 0.2
        paint(bm, faces, tuple(c * jitter for c in frond_green[:3]) + (1,), layer)
    blob(bm, layer, top + Vector((0, 0, -0.2)), 0.9, 0.9, (0.42, 0.36, 0.22), rng, 0.2)
    finish(obj, bm)
    return obj


rng = random.Random(1901)
trees = [tipa(rng), platano(rng), palmera(rng)]
for i, obj in enumerate(trees):
    obj.location.x = i * 20
    print(obj.name, len(obj.data.polygons), 'faces')

if out_blend:
    bpy.ops.wm.save_as_mainfile(filepath=out_blend)
for obj in trees:
    obj.location.x = 0
bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', export_apply=True,
                          export_vertex_color='ACTIVE', export_materials='PLACEHOLDER',
                          export_yup=True, export_normals=True)
print('exported', out_glb)
