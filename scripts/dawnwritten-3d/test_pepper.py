import unittest
import numpy as np

from pepper import leaf, pepper


class PepperTest(unittest.TestCase):
    def test_stem_anchor_and_closed_seam(self):
        for curve in [-.3, 0, .35]:
            fruit = pepper(curve)
            np.testing.assert_allclose(fruit[0], 0)
            np.testing.assert_allclose(fruit[:, 0], fruit[:, -1], atol=1e-12)
            self.assertTrue((np.diff(fruit[:, 0, 1]) < 0).all())
            self.assertAlmostEqual(fruit[-1, 0, 0], curve)

    def test_leaf_midrib(self):
        points = leaf(rows=7)
        np.testing.assert_allclose(points[0], 0)
        self.assertGreater(points[3, 2, 1], points[3, 0, 1])
        self.assertLess(points[-1, 2, 1], 0)

    def test_bad_inputs(self):
        for kwargs in (dict(sides=1), dict(curve=np.nan), dict(rings=2)):
            with self.assertRaises(ValueError):
                pepper(**kwargs)
        with self.assertRaises(ValueError):
            leaf(width=-1)
