import unittest

import numpy as np

from locomotion import Cadence, joint, walk


class WalkTest(unittest.TestCase):
    def test_leg_length_and_stance(self):
        for length, stride in [(1, .15), (3.14, 2.997), (1, 1.3)]:
            previous = walk(-.01, leg_length=length, stride=stride)
            for i in range(201):
                pose = walk(i / 100, leg_length=length, stride=stride)
                self.assertTrue(any(leg.planted for leg in pose.legs))
                for leg, last in zip(pose.legs, previous.legs):
                    for a, b in [(leg.hip, leg.knee), (leg.knee, leg.ankle)]:
                        self.assertAlmostEqual(np.linalg.norm(a - b), length / 2)
                    self.assertGreaterEqual(leg.ankle[1], 0)
                    if last.planted and leg.planted:
                        np.testing.assert_allclose(leg.ankle, last.ankle, atol=1e-10)
                previous = pose

    def test_cycle_boundary_and_travel(self):
        for t in (-.49, 0, .56, .98):
            for leg, other in zip(walk(t).legs, walk(t + 1).legs):
                np.testing.assert_allclose(other.ankle - leg.ankle, [0, 0, 1], atol=1e-10)
                np.testing.assert_allclose(other.knee - leg.knee, [0, 0, 1], atol=1e-10)
        for t in (0, .5, .56):
            for a, b in zip(walk(t - 1e-6).legs, walk(t + 1e-6).legs):
                self.assertLess(np.linalg.norm(a.knee - b.knee), 1e-5)

    def test_cadence_and_contacts(self):
        pace = Cadence(((0, 1), (1, 0), (3, 0), (4, 1)))
        self.assertAlmostEqual(pace.cycles(.5), .375)
        self.assertEqual(pace.cycles(2), .5)
        self.assertEqual(pace.cycles(5), 2)
        times, legs = zip(*pace.contacts(5))
        np.testing.assert_allclose(times, [1, 4, 4.5, 5], atol=1e-7)
        self.assertEqual(legs, (1, 0, 1, 0))
        shifted = Cadence(((0, .7), (2, .25), (3, .86)), .31)
        for t, j in shifted.contacts(6):
            self.assertFalse(walk(shifted.cycles(t - .001)).legs[j].planted)
            self.assertTrue(walk(shifted.cycles(t + .001)).legs[j].planted)

    def test_invalid_cadence(self):
        with self.assertRaises(ValueError):
            Cadence(((0, 1),), float("nan"))
        for keys in [(), ((1, 1),), ((0, -.1),), ((0, 1), (0, 1))]:
            with self.assertRaises(ValueError):
                Cadence(keys)

    def test_invalid_pose(self):
        with self.assertRaises(ValueError):
            walk(.2, stride=2)
        with self.assertRaises(ValueError):
            joint([0, 0, 0], [0, 4, 0], 1, [0, 0, 1])
        with self.assertRaises(ValueError):
            joint([0, 0, 0], [0, 1, 0], 1, [0, 1, 0])


if __name__ == "__main__":
    unittest.main()
