"""Script-first editorial review, before rendering or recording. Runs offline."""
from pathlib import Path
import json
import re
import sys


def review(blocks, cues):
    lines = [(b['chapter'], line) for b in blocks for line in b['scenes']]
    if not lines or len(lines) != len(cues):
        raise ValueError('Expected one direction per narration')
    report = ['# Dawnwritten · Read-through', '',
              'Listen once without looking at the shots. What question makes us stay?',
              'Where does a choice change the outcome? How does the ending answer the opening?', '']
    previous = None
    seen = {}
    flags = []
    for i, ((chapter, text), cue) in enumerate(zip(lines, cues), 1):
        if not text.strip() or not all(cue.get(k, '').strip() for k in ('action', 'beat', 'delivery')):
            raise ValueError(f'Incomplete script or direction at scene {i}')
        if chapter != previous:
            report.extend(['## ' + chapter, ''])
        previous = chapter
        report.extend([f"**{i}. {cue['beat']}**", '', text, '',
                       f"Voice · {cue['delivery']}", f"Action · {cue['action']}", ''])
        for sentence in re.split(r'(?<=[.!?])\s+', text.strip()):
            words = re.findall(r"\w+", sentence.casefold())
            key = ' '.join(words)
            if len(words) >= 6 and key in seen:
                flags.append(f'Check repeated sentence in {seen[key]} and {i}: {sentence}')
            seen[key] = i
            if len(words) > 32:
                flags.append(f'Check breath in {i} ({len(words)} words): {sentence}')
    report.extend(['## Manual review', '',
                   'Verify names, dates, claims and sources. Check each visual against the spoken idea.',
                   'Listen for unintended changes of voice and confirm recurring characters keep their identity.', ''])
    return '\n'.join(report + flags), flags


if __name__ == '__main__':
    root = Path(sys.argv[1])
    report, flags = review(*(json.loads((root / name).read_text())
                             for name in ('scenes.json', 'direction.json')))
    (root / 'readthrough.md').write_text(report)
    print(len(flags), 'editorial notes in readthrough.md')
