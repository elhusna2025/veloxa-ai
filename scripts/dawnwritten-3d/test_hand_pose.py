import unittest

import numpy as np

from hand_pose import finger_joints, finger_surface, nail_normal


class HandPoseTest(unittest.TestCase):
    def test_bending_preserves_lengths_and_nail_orientation(self):
        for curl in (0, .12, .53, .9, 1.33, 1.6):
            path = finger_joints(.26, curl, -.08)
            bones = np.diff(path, axis=0)
            np.testing.assert_allclose(np.linalg.norm(bones, axis=1), [.1196, .0793, .0611])
            mesh, nail, shades = finger_surface(path, .041, nail_normal(curl, -.08))
            self.assertEqual(len(mesh), len(shades))
            self.assertTrue(np.isfinite(mesh).all())
            np.testing.assert_allclose(mesh[:, 0], mesh[:, -1], atol=1e-10)
            rot = nail[:3, :3]
            np.testing.assert_allclose(rot.T @ rot, np.eye(3), atol=1e-10)
            self.assertAlmostEqual(np.linalg.det(rot), 1.)
            np.testing.assert_allclose(rot[:, 1], bones[-1] / .0611, atol=1e-10)

    def test_nail_stays_on_back_of_bending_finger(self):
        previous = None
        for curl in np.linspace(0, 1.55, 65):
            joints = finger_joints(.24, curl, .2)
            normal = nail_normal(curl, .2)
            _, frame, _ = finger_surface(joints, .04, normal)
            np.testing.assert_allclose(frame[:3, 2], normal, atol=1e-10)
            if previous is not None:
                self.assertGreater(np.dot(previous, normal), .99)
            previous = normal

    def test_rejects_invalid_geometry(self):
        with self.assertRaises(ValueError):
            finger_joints(-.1, 0)
        for path in (np.zeros((4, 3)), finger_joints(1, 0)[:, [0, 2, 1]]):
            with self.assertRaises(ValueError):
                finger_surface(path, .04)


if __name__ == "__main__":
    unittest.main()
