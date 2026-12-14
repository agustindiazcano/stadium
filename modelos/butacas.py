"""Build the three seat meshes for the Monumental viewer in Blender 5.

Run with Blender --background --factory-startup --python butacas.py.
All profiles are specified in millimetres in the viewer's Y-up coordinates.
The stage origin is at the centre of a tread, facing towards negative Z.
"""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
GLB_PATH = ROOT / "public" / "butacas.glb"
BLEND_PATH = ROOT / "modelos" / "butacas.blend"

POLYMER = (0.022, 0.026, 0.031)
STEEL = (0.32, 0.36, 0.41)
ALUMINIUM = (0.56, 0.59, 0.61)
GRAPHITE = (0.104, 0.115, 0.132)


def material(name, color, roughness, metallic=0.0, double_sided=False):
    """Use a tintable shell. Vertex colors store mould shading and hardware colors."""
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_backface_culling = not double_sided
    nodes = result.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    vertex_color = nodes.new("ShaderNodeVertexColor")
    vertex_color.layer_name = "Color"
    vertex_color.location = (-300, 100)
    tint = nodes.new("ShaderNodeMix")
    tint.data_type = 'RGBA'
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[7].default_value = (*color, 1)
    tint.location = (-100, 100)
    result.node_tree.links.new(vertex_color.outputs[0], tint.inputs[6])
    result.node_tree.links.new(tint.outputs[2], bsdf.inputs["Base Color"])
    return result


class Part:
    """Accumulate disconnected pieces of the same draw call in one Blender mesh."""

    def __init__(self):
        self.points = []
        self.colors = []
        self.faces = []
        self.smooth = []

    def point(self, xyz, color):
        x, y, z = xyz
        self.points.append((x / 1000, -z / 1000, y / 1000))
        if isinstance(color, (float, int)):
            color = (color, color, color)
        self.colors.append((*color, 1))
        return len(self.points) - 1

    def face(self, indices, smooth=False):
        self.faces.append(tuple(indices))
        self.smooth.append(smooth)

    def bridge(self, first, second, smooth=True):
        for i in range(len(first)):
            j = (i + 1) % len(first)
            self.face((first[i], first[j], second[j], second[i]), smooth)

    def finish(self, name, surface, collection):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        for face, smooth in zip(mesh.polygons, self.smooth):
            face.use_smooth = smooth
        color = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        color.data.foreach_set("color", [channel for rgba in self.colors for channel in rgba])
        mesh.materials.append(surface)
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        mesh.calc_loop_triangles()
        print(f"{name} • {len(mesh.loop_triangles)} triangles")
        return obj

    def extrusion(self, start, end, outline, color, rounded=False):
        axis = (Vector(end) - Vector(start)).normalized()
        ref = Vector((0, 0, 1)) if abs(axis.z) < .98 else Vector((0, 1, 0))
        horizontal = axis.cross(ref).normalized()
        vertical = axis.cross(horizontal)

        def ring(center):
            return [self.point(Vector(center) + x * horizontal + y * vertical, color)
                    for x, y in outline]

        lower, upper = ring(start), ring(end)
        self.bridge(lower, upper, rounded)
        self.face(reversed(lower))
        self.face(upper)

    def beam(self, start, end, width, depth, color, chamfer=0):
        w, d = width / 2, depth / 2
        if chamfer:
            c = min(chamfer, w * .9, d * .9)
            outline = [(w, d - c), (w - c, d), (-w + c, d), (-w, d - c),
                       (-w, c - d), (c - w, -d), (w - c, -d), (w, c - d)]
        else:
            outline = [(w, d), (-w, d), (-w, -d), (w, -d)]
        self.extrusion(start, end, outline, color)

    def cylinder(self, start, end, radius, color, sides=12):
        angles = [i * 2 * pi / sides for i in range(sides)]
        outline = [(cos(a) * radius, sin(a) * radius) for a in angles]
        self.extrusion(start, end, outline, color, sides > 6)


# The moulds have wide flat centres, a slightly arched top and radiused corners.
QUADRANT = [
    (1, 0), (.994, .51), (.974, .76), (.922, .877),
    (.839, .943), (.69, .973), (.38, .995), (0, 1),
]
TOP = QUADRANT + [(-x, y) for x, y in reversed(QUADRANT[:-1])]
OUTLINE = TOP + [(x, -y) for x, y in reversed(TOP[1:-1])]


def back(u, v):
    x = 216 * u * (1 - .075 * max(0, -v) ** 2)
    y = 643 + 188 * v
    z = 128 + 36 * v + 6 * v * v - 36 * u * u
    return x, y, z


def folded(u, v):
    x = 197 * u * (1 - .14 * max(0, -v) ** 1.5 + .025 * v)
    y = 550 + 176 * v
    z = 27 - 33 * v - 14 * u * u
    return x, y, z


def mould(part, profile, layers):
    def vertex(u, v, depth, tint):
        x, y, z = profile(u, v)
        occlusion = .83 + .17 * v
        if profile == back and depth < 0:
            occlusion *= .63 + .37 * max(0, min(1, (y - 640) / 112))
        return part.point((x, y, z + depth), tint * occlusion)

    first, last = layers[0], layers[-1]
    front = vertex(0, 0, first[1], first[2])
    rear = vertex(0, 0, last[1], last[2])
    previous = []
    for scale, offset, tint in layers:
        ring = [vertex(u * scale, v * scale, offset, tint) for u, v in OUTLINE]
        if previous:
            part.bridge(previous, ring)
        else:
            for i, index in enumerate(ring):
                part.face((index, front, ring[(i + 1) % len(ring)]), True)
        previous = ring
    for i, index in enumerate(previous):
        part.face((index, previous[(i + 1) % len(previous)], rear), True)


def shells():
    part = Part()
    # Points go from the inner face, around the rolled perimeter, to the back.
    mould(part, back, [
        (.32, -10, 1), (.65, -11, 1), (.836, -11, .98), (.85, -10, .77),
        (.87, -13, .97), (.933, -16, 1), (.98, -14, 1), (.996, -10, 1),
        (1, 1, .92), (.991, 9, 1), (.975, 13, 1), (.932, 14, 1),
        (.895, 13, .96), (.879, 11, .79), (.861, 11, .96),
        (.63, 12, 1), (.32, 12, 1),
    ])
    # The pan's raised edge is visible when empty. The cavity shades into the lip.
    mould(part, folded, [
        (.31, -3, 1), (.63, -3, 1), (.818, -5, .91), (.862, -6, .67),
        (.886, -11, .76), (.895, -25, .94), (.91, -29, 1), (.967, -29, 1),
        (.99, -26, 1), (1, -19, 1), (1, 0, .95), (.97, 12, 1),
        (.845, 18, 1), (.59, 21, .96), (.32, 20, .9),
    ])
    return part


def rail():
    part = Part()
    # Only the rail length changes with the seat pitch.
    part.beam((-245, 274, 58), (245, 274, 58), 62, 35, ALUMINIUM, 3)
    part.beam((-245, 299, 39), (245, 299, 39), 3, 2, STEEL)
    return part


def frame():
    part = Part()
    part.beam((0, 1, 58), (0, 9, 58), 103, 150, STEEL, 7)
    part.beam((0, 9, 58), (0, 251, 58), 45, 62, STEEL, 4)
    part.beam((0, 223, 58), (0, 310, 58), 39, 52, STEEL, 3)
    part.cylinder((0, 237, 24), (0, 237, 94), 8, ALUMINIUM, 6)
    for sign in (-1, 1):
        for side in (-1, 1):
            x, z = 34 * sign, 58 + side * 52
            part.cylinder((x, 9, z), (x, 12, z), 9, ALUMINIUM, 8)
            part.cylinder((x, 12, z), (x, 18, z), 7, STEEL, 6)

        x = 210 * sign
        part.beam((x, 261, 58), (x, 384, 55), 30, 57, POLYMER, 6)
        part.beam((x, 373, 63), (x, 451, 92), 25, 45, POLYMER, 6)
        part.beam((x, 451, 92), (205 * sign, 588, 91), 23, 35, POLYMER, 4)
        part.cylinder((x, 277, 25), (x, 277, 30), 7, (.08, .09, .1), 6)
        part.cylinder((153 * sign, 378, 58), (225 * sign, 378, 58), 39, POLYMER, 14)
        part.cylinder((225 * sign, 378, 58), (228 * sign, 378, 58), 31, (.038, .042, .047), 12)
        part.cylinder((228 * sign, 378, 58), (230 * sign, 378, 58), 26, POLYMER, 12)
        part.beam((171 * sign, 381, 58), (170 * sign, 432, 44), 29, 47, POLYMER, 6)
    return part


def armrest():
    part = Part()
    # One side per place. The armrests are shared by neighbouring seats.
    part.beam((243, 270, 58), (243, 395, 58), 23, 57, POLYMER, 4)
    part.beam((243, 375, 58), (243, 533, 33), 22, 47, POLYMER, 5)
    part.beam((243, 526, 33), (243, 598, -7), 24, 55, POLYMER, 6)
    part.beam((243, 570, 3), (243, 601, -57), 24, 39, POLYMER, 6)
    part.beam((243, 600, -166), (243, 600, 12), 50, 24, POLYMER, 6)
    part.beam((243, 612, -164), (243, 612, 10), 46, 5, (.038, .043, .047), 2)
    return part


def simplified(medium):
    part = Part()

    def band(profile, columns, rows):
        previous = []
        for v, offset, tint in rows:
            current = []
            for u in columns:
                x, y, z = profile(u, v)
                current.append(part.point((x, y - 12 * u**4 * v, z + offset), tint))
            for i in range(1, len(previous)):
                part.face([previous[i - 1], current[i - 1], current[i], previous[i]], True)
            previous = current

    if medium:
        band(back, [-1, -.72, 0, .72, 1],
             [(-1, 4, .40), (.20, 4, .83), (.96, 9, 1), (1, -12, 1)])
        band(folded, [-1, -.86, 0, .86, 1],
             [(-1, -15, .52), (.78, -13, .87), (.96, -28, 1), (1, 12, 1)])
    else:
        band(back, [-1, 1], [(-1, 4, .46), (1, 4, 1)])
        band(folded, [-1, 1], [(-1, -16, .45), (.96, -15, .92), (1, 18, 1)])
    return part


def simplified_frame():
    part = Part()
    for x, low, high, width, z, tint in [
        (0, 245, 302, 245, 50, ALUMINIUM),
        (0, 0, 245, 24, 58, STEEL),
        (-190, 302, 466, 21, 72, POLYMER),
        (190, 302, 466, 21, 72, POLYMER),
    ]:
        part.face([part.point((x + dx, y, z), tint)
                   for dx, y in [(-width, low), (-width, high), (width, high), (width, low)]])
    return part


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    near = bpy.data.collections.new("Butaca rebatible")
    lod = bpy.data.collections.new("Vista de tribuna")
    scene.collection.children.link(near)
    scene.collection.children.link(lod)
    shell = material("Grafito", GRAPHITE, .48)
    metal = material("Riel y anclajes", (1, 1, 1), .52, .2)
    reduced = material("Grafito simplificado", GRAPHITE, .55, double_sided=True)
    seat = shells().finish("Carcasa", shell, near)
    frame().finish("Estructura", metal, near)
    rail().finish("Riel", metal, near)
    armrest().finish("Apoyabrazos", metal, near)
    simplified(True).finish("Media", reduced, lod)
    simplified_frame().finish("Soporte", material("Riel simplificado", (1, 1, 1), .55, double_sided=True), lod)
    simplified(False).finish("Lejana", reduced, lod)
    GLB_PATH.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_PATH), export_format='GLB', export_yup=True,
        export_vertex_color='ACTIVE', export_normals=True, export_texcoords=False,
    )
    lod.hide_viewport = True
    lod.hide_render = True
    bpy.context.view_layer.objects.active = seat
    seat.select_set(True)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.region_3d.view_location = (0, 0, .4)
            view.region_3d.view_distance = 1.5
            view.region_3d.view_rotation = Vector((.72, 1.5, .52)).to_track_quat('Z', 'Y')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))


if __name__ == "__main__":
    build()
