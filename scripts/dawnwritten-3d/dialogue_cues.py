"""Align subtitle phrases and mouth controls to individual recorded lines."""
import re
import textwrap
import numpy as np
from scipy.ndimage import gaussian_filter1d


def analyse(samples, rate=24000):
    """Return 100 Hz columns for jaw opening, rounded lips and energy."""
    if rate < 100 or rate % 100 or not len(samples) or np.ndim(samples) != 1:
        raise ValueError("Expected a mono clip and an integer number of samples per 10 ms")
    stride = rate // 100
    frames = np.pad(np.asarray(samples, float), (0, -len(samples) % stride)).reshape(-1, stride)
    energy = np.sqrt(np.mean(frames ** 2, axis=1))
    # A high concentration in the lower formants suggests more rounded lips.
    spectrum = abs(np.fft.rfft(frames * np.hanning(stride))) ** 2
    low = spectrum[:, 2:10].sum(axis=1) / (spectrum.sum(axis=1) + 1e-10)
    ref = max(.006, np.percentile(energy, 90))
    opening = gaussian_filter1d(np.clip((energy / ref) ** .75 - .045, 0, 1), 1.6)
    rounding = gaussian_filter1d(np.clip((low - .56) * 2.3, 0, 1), 2.4)
    return np.column_stack((opening, rounding * opening, energy))


def phrases(text, energy, width=39):
    """Return contiguous 10 ms cue ranges, preferring breaths near punctuation."""
    if width < 1:
        raise ValueError("Expected a positive subtitle width")
    words = text.split()
    n = len(energy)
    if not n or not words:
        return []
    smooth = gaussian_filter1d(np.asarray(energy, float), 2)
    smooth /= max(1e-8, smooth.max())
    # Estimate speaking time from vowel groups. Give punctuation a pause.
    cumulative = [0.]
    for word in words:
        syllables = len(re.findall('[aeiou]', word.lower()))
        cumulative.append(cumulative[-1] + max(1, syllables) + .92 * (word[-1] in '.,?!…'))
    estimates = np.rint(np.array(cumulative) * n / cumulative[-1]).astype(int)
    result = []
    pos = start = 0
    while pos < len(words):
        candidates = []
        for stop in range(pos + 1, len(words) + 1):
            rows = textwrap.wrap(' '.join(words[pos:stop]), width,
                                 break_long_words=False, break_on_hyphens=False)
            if len(rows) > 2:
                break
            at = int(estimates[stop])
            if stop == len(words):
                if n - start <= 540 or len(candidates) == 0:
                    candidates.append((-1, n, stop, rows))
                break
            if n - at < 78 or at - start < 90:
                continue
            interval = np.arange(max(start + 68, at - 41), min(n - 55, at + 42))
            scores = smooth[interval] + ((interval - at) / 59) ** 2
            best = int(np.argmin(scores))
            penalty = abs(at - start - 324) / 224 + scores[best]
            if words[stop - 1][-1] in '.,!?…':
                penalty -= .48
            candidates.append((penalty, int(interval[best]), stop, rows))
        if not candidates:
            # Very dense or sub-second dialogue cannot always satisfy both limits.
            rows = textwrap.wrap(' '.join(words[pos:]), width,
                                 break_long_words=False, break_on_hyphens=False)
            result.append((start, n, '\n'.join(rows)))
            break
        _, end, pos, rows = min(candidates)
        result.append((start, end, '\n'.join(rows)))
        start = end
    return result
