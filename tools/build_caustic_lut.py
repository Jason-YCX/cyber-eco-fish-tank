"""Bake a periodic refracted-light tile for both HTTP and local-file playback."""
import base64
import struct
import zlib
from pathlib import Path

import numpy as np

SIZE = 256
OUT = Path(__file__).resolve().parents[1] / 'assets' / 'water'


def illuminate():
    # Integer frequencies give a seamless height field. The two bands represent
    # broad waves and shorter ripples on a 1/2.15 metre patch of water.
    count = SIZE * 4
    k = np.fft.fftfreq(count) * count
    radius = np.hypot(k[:, None], k)
    spectrum = np.exp(-0.5 * ((radius - 4.5) / 1.6) ** 2)
    spectrum += 0.18 * np.exp(-0.5 * ((radius - 9.5) / 2.0) ** 2)
    noise = np.random.default_rng(147).standard_normal((count, count))
    height = np.fft.ifft2(np.fft.fft2(noise) * spectrum).real
    height *= 0.00065 / height.std()

    # Small-slope Snell approximation. Splat rays from a supersampled surface
    # into the receiving plane, wrapping before accumulation at tile edges.
    scale = 0.50 * (1 - 1 / 1.333) * (2.15 * SIZE) * (2.15 * count)
    def landing(axis):
        slope = (np.roll(height, -1, axis) - np.roll(height, 1, axis)) / 2
        origin = np.arange(count) * (SIZE / count)
        if axis == 0:
            origin = origin[:, None]
        return np.floor(origin + scale * slope).astype(int) % SIZE

    cells = landing(0) * SIZE + landing(1)
    density = np.bincount(cells.ravel(), minlength=SIZE * SIZE).reshape(SIZE, SIZE)
    # Give the source finite width while preserving continuity at every border.
    flux = density / (count / SIZE) ** 2
    for axis in (0, 1):
        flux = (np.roll(flux, 1, axis) + 2 * flux + np.roll(flux, -1, axis)) / 4
    level = np.clip((flux - .65) / 1.95, 0, 1)
    return (24 + 7 * np.rint(level * 31)).astype(np.uint8)


def encode_png(tile):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    header = struct.pack('>IIBBBBB', SIZE, SIZE, 8, 0, 0, 0, 0)
    rows = b''.join(b'\0' + row.tobytes() for row in tile)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


if __name__ == '__main__':
    png = encode_png(illuminate())
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'caustic-lut.png').write_bytes(png)
    data = base64.b64encode(png).decode('ascii')
    (OUT / 'caustic-lut.js').write_text(
        f"window.AQUARIUM_CAUSTIC_LUT = 'data:image/png;base64,{data}';\n", encoding='ascii')
