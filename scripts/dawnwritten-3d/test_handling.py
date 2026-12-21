import unittest
import numpy as np
from handling import carry, free_drop, release_response, rim_fingers, pinch_fingers
from hand_pose import finger_surface


class HandlingTest(unittest.TestCase):
    def test_release_starts_at_rest_and_settles(self):
        self.assertEqual(release_response(-1), 1)
        self.assertAlmostEqual(release_response(1e-6), 1, places=8)
        self.assertLess(release_response(.17), 0)
        self.assertAlmostEqual(release_response(4), 0, places=7)

    def test_landing(self):
        self.assertEqual([free_drop(t, 1., 8.) for t in (-1, 0, .25, .5, 2)],
                         [0, 0, .25, 1, 1])

    def test_load_period_and_symmetry(self):
        a, b, c = (carry(t, 3.) for t in (.21, .71, 1.21))
        np.testing.assert_allclose(a.offset, c.offset)
        self.assertAlmostEqual(a.roll, -b.roll)
        self.assertAlmostEqual(a.offset[1], b.offset[1])
        self.assertGreater(a.lean, carry(.21, 3., 0).lean)

    def test_grip(self):
        r, w = 1.044, .055
        opened = rim_fingers(r, w, 0)
        closed = rim_fingers(r, w, 1)
        np.testing.assert_allclose(opened[:, 0], closed[:, 0])
        self.assertTrue((closed[:, -1, 1] < opened[:, -1, 1]).all())
        self.assertTrue((np.linalg.norm(closed[:, -1, [0, 2]], axis=-1) < r-w).all())
        for c in np.linspace(0, 1, 20):
            fingers = rim_fingers(r, w, c)
            for u in np.linspace(0, 1, 10):
                p = (1-u)*fingers[:, :-1]+u*fingers[:, 1:]
                dr = np.linalg.norm(p[:, :, [0, 2]], axis=-1)-r
                self.assertGreater(np.hypot(dr, p[:, :, 1]).min(), w)

    def test_pinch(self):
        previous = np.inf
        for u in np.linspace(0, 1, 23):
            hand = pinch_fingers(u)
            self.assertEqual(len(hand), 5)
            gap = hand[-1][0][-1, 2] - hand[0][0][-1, 2]
            self.assertLess(gap, previous)
            self.assertGreater(gap, hand[-1][1] + hand[0][1])
            previous = gap
            for path, radius, normal in hand:
                mesh, frame, _ = finger_surface(path, radius, normal)
                self.assertTrue(np.isfinite(mesh).all() and np.isfinite(frame).all())

    def test_reject_invalid_inputs(self):
        for fn, args in [(pinch_fingers, (-1,)), (carry, (0, 1, 2)), (free_drop, (1, 1, 0)),
                         (release_response, (float('nan'),)), (rim_fingers, (1, .1, -1))]:
            with self.assertRaises(ValueError):
                fn(*args)
