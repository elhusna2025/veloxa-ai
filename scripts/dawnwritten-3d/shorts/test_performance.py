import math
import unittest
from dataclasses import astuple, replace

from performance import cast, daughter, mother, pose, push
from underscore import intensity


class Performance(unittest.TestCase):
    def test_keep_the_same_face_across_cuts(self):
        self.assertIs(cast.register(" Daughter ", replace(daughter)), daughter)
        for change in (dict(pin=False), dict(eye_height=.06), dict(eye_spacing=.11)):
            with self.assertRaises(ValueError):
                cast.register("daughter", replace(daughter, **change))
        self.assertTrue(mother.glasses)
        self.assertNotEqual(daughter.head_scale, mother.head_scale)

    def test_photograph_is_frozen(self):
        for actor in (daughter, mother):
            self.assertEqual(pose(0, actor, True), pose(23, actor, True))

    def test_each_frame_reproducible_and_bounded(self):
        for i in range(59*24):
            t = i/24
            p = pose(t, daughter)
            self.assertTrue(all(math.isfinite(v) for v in astuple(p)))
            self.assertTrue(0 <= p.shut <= 1 and 0 <= p.hug <= 1)
            self.assertEqual(p, pose(t, daughter))
            self.assertTrue(.25 <= intensity(t) <= 1.3)

    def test_eyes_lead_head_and_shoulders(self):
        self.assertGreater(pose(7.15, daughter).gaze, .8)
        self.assertAlmostEqual(pose(7.15, daughter).yaw, -.04)
        self.assertAlmostEqual(pose(7.6, daughter).turn, 0)
        self.assertLess(pose(8.7, daughter).turn, -.05)
        self.assertNotEqual(pose(21.65, mother).shut, pose(21.65, daughter).shut)

    def test_recovery_precedes_the_smile(self):
        self.assertGreater(pose(38, daughter).shut, .99)
        self.assertLess(pose(42, daughter).smile, 0)
        self.assertGreater(pose(46.8, daughter).smile, .55)
        self.assertEqual(push(49), 0)
        self.assertEqual(push(53), 1)

    def test_music_gives_space_to_empty_chair(self):
        self.assertLess(intensity(12), intensity(6)/2)
        self.assertGreater(intensity(24), intensity(12)*2)
        self.assertGreater(intensity(36), intensity(30))
