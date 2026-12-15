"""Headless Blender renderer. The job file contains JSON data only."""

import sys, json, math
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
from mathutils import Matrix, Vector
import coffee_mesh as geo
import coffee_cast as cast
import coffee_story as story

scene = bpy.context.scene


def new_obj(name, data):
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    return ob


def surface():
    mat = bpy.data.materials.new("Kopi • painted porcelain and cloth")
    mat.use_nodes = True
    mat.cycles.emission_sampling = "NONE"
    nt = mat.node_tree
    nt.nodes.clear()

    def node(t, x, y):
        v = nt.nodes.new("ShaderNode" + t)
        v.location = (x, y)
        return v

    albedo = node("Attribute", -580, -80)
    albedo.attribute_name = "Paint"
    light = node("Attribute", -580, 170)
    light.attribute_name = "Bounce"
    glow = node("Emission", -230, 170)
    diffuse = node("BsdfDiffuse", -230, -80)
    add = node("AddShader", 40, 60)
    output = node("OutputMaterial", 270, 60)
    for a, b, i in [
        (albedo, diffuse, 0),
        (light, glow, 0),
        (diffuse, add, 0),
        (glow, add, 1),
        (add, output, 0),
    ]:
        nt.links.new(a.outputs[0], b.inputs[i])
    return mat


def setup(w, samples):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    scene.render.engine = "CYCLES"
    scene.render.fps = 60
    scene.cycles.samples = samples
    scene.cycles.use_light_tree = False
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 0
    scene.render.use_persistent_data = True
    scene.render.resolution_x = w
    scene.render.resolution_y = w * 16 // 9
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.compression = 5
    scene.view_settings.view_transform = "Standard"
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = 0
    scene.camera = new_obj("Portrait", bpy.data.cameras.new("Portrait"))
    scene.camera.data.sensor_fit = "HORIZONTAL"
    scene.camera.data.sensor_width = 36
    sun = new_obj("Late afternoon", bpy.data.lights.new("Apricot", "SUN"))
    sun.data.energy = 0.945
    sun.data.color = (1, 0.752, 0.492)
    sun.data.angle = 0.025
    return sun, surface()


def camera(pos, target, width):
    cam = scene.camera
    cam.location = pos
    delta = Vector(target) - Vector(pos)
    z = -delta.normalized()
    x = Vector((0, 1, 0)).cross(z).normalized()
    y = z.cross(x)
    cam.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
    cam.data.lens = 36 * delta.length / width


def floats(v):
    return np.ascontiguousarray(v, dtype="f").ravel()


def paint(v, side):
    # Vertex-local bounce, hair sheen and warm edge light. Direct shadows are
    # traced by Cycles. Eyes retain the painted catchlights under the visor.
    x, y, z = v[:, 3:6].T
    a = v[:, 6:9].copy()
    k = v[:, 9]
    wood = k == 6
    if wood.any():
        u, h, w = v[wood, :3].T
        g = w * 3 + h * 4 + 0.19 * np.sin(u * 1.4 + h * 8 + w * 2) + 0.032 * np.sin(w * 29 + u * 3)
        a[wood] *= (0.93 + 0.053 * np.sin(g * 14) + 0.024 * np.sin(g * 37))[:, None]
    face = k == 1
    cloth = k == 4
    gloss = k == 2
    hair = k == 3
    eye = k == 7
    lit = k == 5
    base = np.maximum(a, 0) ** 2.2
    ambient = np.array([0.245, 0.148, 0.13], dtype="f") + (y[:, None] + 1) * np.array(
        [0.084, 0.152, 0.216], dtype="f"
    )
    front = np.maximum(z, 0)
    ambient += 0.137 * front[:, None] + 0.355 * np.maximum(
        0, side * 0.635 * x + 0.558 * y + 0.535 * z + 0.12
    )[:, None] * np.array([1.0, 0.778, 0.508], dtype="f")
    floor = base * ambient
    floor[face] += np.array([0.097, 0.018, 0.011]) + np.maximum(0, 0.88 * z[face] + 0.415 * y[face])[
        :, None
    ] ** 9 * np.array([0.123, 0.088, 0.058])
    rim = np.maximum(0, -side * 0.769 * x + 0.512 * y - 0.381 * z)
    edge = (0.38 * rim**4 + 0.93 * rim**2 * (1 - front) ** 2) * (1 + 0.53 * hair)
    floor += edge[:, None] * np.array([1, 0.572, 0.178])
    spec = np.clip(side * 0.386 * x + 0.36 * y + 0.849 * z, 0, 1)
    floor += (
        (0.019 + 0.59 * gloss + 0.041 * face + 0.155 * hair) * spec ** (18 + 63 * gloss)
        + 0.046 * cloth * (1 - front) ** 2
    )[:, None] * np.array([1, 0.832, 0.708])
    # Occlusion around the neckline and a glancing warm kick behind the ears.
    height = v[:, 1]
    occ = 1 - 0.29 * np.exp(-(((height + 1.09) / 0.23) ** 2)) * (np.abs(v[:, 2]) < 0.37)
    floor *= occ[:, None]
    floor += np.maximum(0, -side * 0.865 * x + 0.435 * y - 0.244 * z)[:, None] ** 7 * np.array(
        [0.29, 0.118, 0.029]
    )
    floor[eye] = base[eye] * 0.955 + 0.126 * spec[eye, None] ** 38
    floor[lit] = base[lit] * 1.56
    base[eye | lit] = 0
    return base, floor


class BodyRig:
    """Drive independent world space channels for each section of the skeleton."""

    def __init__(self, model, joints, count):
        data = bpy.data.armatures.new(model.ob.name + " controls")
        self.ob = new_obj(data.name, data)
        bpy.context.view_layer.objects.active = self.ob
        bpy.ops.object.mode_set(mode="EDIT")
        items = list(joints.items())
        for name, (start, _) in items:
            bone = data.edit_bones.new(name)
            bone.head = (0, 0, 0)
            bone.tail = (0, 1, 0)
        bpy.ops.object.mode_set(mode="OBJECT")
        self.sections = []
        for i, (name, (start, _)) in enumerate(items):
            end = items[i + 1][1][0] if i + 1 < len(items) else count
            self.sections.append((name, slice(start, end)))
            group = model.ob.vertex_groups.new(name=name)
            group.add(list(range(start, end)), 1.0, "REPLACE")
        mod = model.ob.modifiers.new("Performance", "ARMATURE")
        mod.object = self.ob

    def solve(self, joints, v):
        for name, part in self.sections:
            start, m = joints[name]
            assert start == part.start
            self.ob.pose.bones[name].matrix_basis = Matrix(m.tolist())
            v[part, :3] = (v[part, :3] - m[:3, 3]) @ m[:3, :3]


class Model:
    def __init__(self, name, mat):
        self.mesh = bpy.data.meshes.new(name)
        self.ob = new_obj(name, self.mesh)
        self.mesh.materials.append(mat)
        self.ob.visible_diffuse = False
        self.ob.visible_glossy = False
        self.ob.visible_transmission = False

    def update(self, v, faces, side, rigged=False):
        mesh = self.mesh
        count = len(v)
        if not len(mesh.vertices):
            idx = faces.astype("i").ravel()
            mesh.vertices.add(count)
            mesh.loops.add(len(idx))
            mesh.polygons.add(len(idx) // 3)
            mesh.loops.foreach_set("vertex_index", idx)
            mesh.polygons.foreach_set("loop_start", np.arange(0, len(idx), 3, dtype="i"))
            mesh.polygons.foreach_set("use_smooth", np.ones(len(idx) // 3, dtype=bool))
            for slot in ("Paint", "Bounce"):
                mesh.attributes.new(slot, "FLOAT_VECTOR", "POINT")
        assert len(mesh.vertices) == count, (len(mesh.vertices), count)
        colors = paint(v, side)
        if rigged:
            if not hasattr(self, "rig"):
                self.rig = BodyRig(self, geo.joints, len(v))
            self.rig.solve(geo.joints, v)
        mesh.vertices.foreach_set("co", floats(v[:, :3]))
        for name, color in zip(("Paint", "Bounce"), colors):
            mesh.attributes[name].data.foreach_set("vector", floats(color))
        mesh.update()


def take(t):
    if t < 1.1:
        return "both"
    if t < 2.28:
        return "lead"
    if t < 3.78:
        return "partner"
    return "lead"


def counter():
    geo.box((0, -2.755, 1.866), (6, 0.193, 0.99), "ba6934", 6, e=0.061, d=24)
    for i in range(6):
        z = 0.91 + i * 0.37
        geo.rod((-5, -2.561, z), (5, -2.561, z), 0.003, "693b20")
    for i in range(-11, 12):
        geo.box(
            (i * 0.307, -3.86, 2.606),
            (0.143, 0.978, 0.118),
            ["854021", "8f4d29", "864728", "924d28"][i % 4],
            6,
            e=0.14,
        )
    for side in [-1, 1]:
        with geo.group((side * 2.34, -2.55, 1.79)):
            if side == 1:
                for j in range(2):
                    with geo.group((0.51 * j - 0.24, 0.01, 0.027 * j)):
                        geo.lathe(
                            (0, 0, 0),
                            [
                                (0.01, 0),
                                (0.2, 0.02),
                                (0.237, 0.14),
                                (0.218, 0.56),
                                (0.14, 0.64),
                                (0.01, 0.65),
                            ],
                            "125b57" if j == 0 else "aa4b2c",
                            2,
                            d=20,
                            h=15,
                        )
                        geo.box((0, 0.65, 0), (0.22, 0.05, 0.221), "ecae57", 2, e=0.38)
                        geo.ball((0, 0.31, 0.232), (0.109, 0.109, 0.017), "ffcc73", 4)
                        geo.ball((0, 0.31, 0.252), (0.057, 0.077, 0.017), "6a3122", 3, geo.rz(0.53))
            else:
                geo.ball((0, 0.15, 0), (0.25, 0.202, 0.253), "c7633b", e=0.46)
                for j in range(18):
                    a = j * 2.401
                    r = 0.24 + 0.15 * math.sin(j * 0.91)
                    f = np.array([math.cos(a) * r, 0.34 + 0.223 * math.sin(1.79 * j), math.sin(a) * r])
                    geo.ball(
                        f * 0.87 + [0, 0.32, 0],
                        (0.099, 0.29, 0.052),
                        ["476d2a", "768e29", "104d39", "487345"][j % 4],
                        0,
                        geo.along(f),
                        d=9,
                    )
    geo.box((0, -2.948, 2.818), (5, 0.018, 0.036), "ffc76a", 2)


def render(job, root):
    sun, mat = setup(job["width"], job["samples"])
    automatic = "shot" in job
    cast.voices = None if automatic else np.array(job["mouth"])
    if automatic:
        shot = job["shot"]
        prop = Model("Prop", mat)
        if job["style"] == "blue":
            sun.data.color = (0.535, 0.759, 1)
        elif job["style"] == "rain":
            sun.data.color = (0.35, 0.46, 0.82)

    players = [Model("Tari", mat), Model("Agus", mat)]
    if not automatic or shot["place"] in ("kitchen", "shop"):
        geo.reset()
        with geo.group((0, -0.653 if automatic else 0, 0)):
            counter()
        table = Model("Walnut", mat)
        table.update(*geo.pack(), 1)
    for j, frame in enumerate(job["frames"]):
        t = frame / 60
        scene.frame_set(frame + 1)
        mode = shot["actor"] if automatic else take(t)
        pair = mode == "both"
        side = 1 if mode != "lead" else -1
        sun.rotation_euler = Vector([-side * 1.09, -0.905, -0.51]).to_track_quat("-Z", "Y").to_euler()
        if automatic:
            poses = job["poses"][j]
            obj = poses[0]["prop"]
            camera(*story.camera_params(shot, frame, obj))
            geo.reset()
            story.prop(shot["prop"], obj)
            prop.update(*geo.pack(), side)
        elif pair:
            u = cast.ease(-0.39, 1.64, t)
            camera(
                (0.316 - 0.683 * u, 0.016 + 0.34 * u, 10.07),
                (0.02 - 0.106 * u, -0.423 - 0.202 * u, 0),
                5.919 - 0.512 * u,
            )
        elif mode == "partner":
            u = cast.ease(2.16, 3.881, t)
            camera((-0.89 + 0.246 * u, 0.147 + 0.135 * u, 7.18), (0.13, -0.372, 0.05), 3.16 - 0.42 * u)
        elif t < 2.28:
            u = cast.ease(0.93, 2.417, t)
            camera((0.56 + 0.43 * u, 0.168 + 0.133 * u, 7.28), (-0.028, -0.201, 0.05), 2.92 - 0.31 * u)
        else:
            u = cast.ease(4.084, 5.093, t)
            camera(
                (-0.58 + 0.43 * u, 0.137 + 0.079 * u, 7.28),
                (-0.048, -0.318 - 0.091 * u, 0.05),
                2.745 + 0.614 * u,
            )
        for i, model in enumerate(players):
            model.ob.hide_render = not pair and i != int(mode == "partner")
            if model.ob.hide_render:
                continue
            geo.reset()
            if automatic:
                pose = poses[i if pair else 0]
                identity = job["cast"][i]
                cast.voices = np.array([[[pose["jaw"], 0.61 * pose["surprise"], 0.05]]] * 2)
                story.actor(identity, pose, t, i == 1 and pair)
            else:
                with geo.group(
                    ((i * 2 - 1) * 1.455, 0.052 if i else -0.119, 0) if pair else (0, 0, 0),
                    geo.ry((1 - 2 * i) * 0.583) if pair else geo.eye,
                ):
                    cast.body(i, t, pair)
            model.update(*geo.pack(), side, True)
        scene.render.filepath = str(root / f"{frame:04}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    path = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    render(json.loads(path.read_text()), path.parent)
