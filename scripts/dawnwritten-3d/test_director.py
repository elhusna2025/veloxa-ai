import unittest
import numpy as np
from director import compare, motion
from audit import repeats


class Checks(unittest.TestCase):
    def moving(self, shift=0, speed=1):
        return motion([[[[1]*12+[shift+speed*u,0,0,1,1,1,1]]] for u in range(11)])

    def test_static(self):
        with self.assertRaisesRegex(ValueError, "No 3D action"):
            self.moving(speed=0)

    def test_repeated(self):
        with self.assertRaisesRegex(ValueError, "1 and 3"):
            compare(["lift", "turn", "slide"], [self.moving(), self.moving(speed=2), self.moving(5)])
        with self.assertRaisesRegex(ValueError, "1 and 2"):
            compare(["lift", "lift"], [self.moving(), self.moving(speed=2)])

    def test_visual(self):
        a = np.eye(11, 576)
        b = np.roll(a, 40, axis=1)
        b[0] = a[0]
        self.assertEqual(repeats([a,b,a[::-1]]), [(1,3)])


if __name__ == '__main__':
    unittest.main()
