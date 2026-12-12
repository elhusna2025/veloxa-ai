import unittest
from readthrough import review


class Readthrough(unittest.TestCase):
    def test_repeat_and_breath(self):
        text = 'The door was open all night.'
        blocks = [dict(chapter='Night', scenes=[text + ' Why?']),
                  dict(chapter='Night', scenes=[text.upper() + ' ' + 'long ' * 33])]
        cue = dict(action='wait', beat='risk', delivery='quiet')
        report, flags = review(blocks, [cue, cue])
        self.assertEqual(report.count('## Night'), 1)
        self.assertEqual(len(flags), 2)
        self.assertIn('1 and 2', flags[0])
        self.assertIn('33 words', flags[1])
        with self.assertRaises(ValueError):
            review(blocks, [cue])
        with self.assertRaises(ValueError):
            review(blocks, [cue, dict(cue, beat='')])
