"""Reuse one immutable design per fictional role within a storyboard."""
from dataclasses import dataclass
from typing import Optional, Tuple


@dataclass(frozen=True)
class Character:
    skin: str
    shirt: str
    hair: str
    bun: Optional[str] = None
    apron: Optional[str] = None
    head_scale: Tuple[float, float, float] = (1., 1., 1.)


class Cast:
    def __init__(self):
        self._roles = {}

    def register(self, role: str, design: Character) -> Character:
        key = role.strip().casefold()
        if not key:
            raise ValueError("Missing role")
        current = self._roles.setdefault(key, design)
        if current != design:
            raise ValueError(f"Conflicting character design for {role}")
        return current
