import unittest
from dataclasses import replace, FrozenInstanceError
from cast import Cast, Character


class Continuity(unittest.TestCase):
    def test_identity(self):
        cast = Cast()
        first = cast.register("seller", Character("CC8052", "D66234", "301F2B"))
        self.assertIs(first, cast.register(" Seller ", replace(first)))
        with self.assertRaises(FrozenInstanceError):
            first.skin = "FFFFFF"
        for change in [dict(hair="111111"), dict(head_scale=(1., .9, 1.))]:
            with self.assertRaisesRegex(ValueError, 'Conflicting'):
                cast.register("seller", replace(first, **change))
