import unittest
import numpy as np
from dialogue_cues import analyse, phrases


class TestDialogue(unittest.TestCase):
    def test_silence_and_partial_frame(self):
        out = analyse(np.zeros(241))
        self.assertEqual(out.shape, (2, 3))
        self.assertFalse(out.any())

    def test_mouth_follows_sound(self):
        t = np.arange(24000) / 24000
        env = analyse(np.sin(2 * np.pi * 350 * t) * (t > .5))
        self.assertLess(env[15, 0], .01)
        self.assertGreater(env[80, 0], .85)
        self.assertGreater(env[80, 1], .7)

    def test_pause(self):
        line = 'Kita harus jalan sekarang. Jangan sampai terlambat.'
        e = np.ones(650)
        e[289:311] = 0
        cues = phrases(line, e)
        self.assertEqual(len(cues), 2)
        self.assertLess(abs(cues[0][1] - 300), 13)
        self.assertEqual(cues[0][1], cues[1][0])
        self.assertEqual(' '.join(' '.join(x[2] for x in cues).split()), line)
        self.assertEqual((cues[0][0], cues[-1][1]), (0, len(e)))

    def test_repeated_words_and_empty_input(self):
        self.assertEqual(phrases('', [0, 0]), [])
        self.assertEqual(phrases('Ada?', []), [])
        text = 'Coba lagi. ' * 9
        cues = phrases(text, np.zeros(1370), 20)
        self.assertTrue(all(a < b and len(t.splitlines()) <= 2 for a, b, t in cues))
        self.assertEqual(sum(len(t.split()) for _, _, t in cues), 18)
        with self.assertRaises(ValueError):
            analyse(np.zeros((1, 2)))
