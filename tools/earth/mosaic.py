"""The relief of the other land (region.py AWAY) from the squares of the MDT5 (Instituto Geografico Nacional, CC BY 4.0 scne.es), as the other
scripts want it: pueblos/relief.npy, int16 metres, 5 m a cell, row 0 the northernmost. Run: LAND=away python tools/earth/mosaic.py <data folder>"""
import struct, sys
import numpy as np
D = sys.argv[1] if len(sys.argv) > 1 else ""
def tif(f, w, h):   # (plain int16 strips, one after the other, at the end of the file)
    b = open(f, 'rb').read(); return np.frombuffer(b, '<i2', w * h, len(b) - 2 * w * h).reshape(h, w)
if __name__ == "__main__":
    A = np.vstack([tif(D + '/relieve/b5.tif', 4000, 2800), tif(D + '/relieve/a5.tif', 4000, 2800)]); np.save(D + '/pueblos/relief.npy', A)
    j = 2800; print(A.shape, A.min(), A.max(), 'seam', np.abs(A[j].astype(int) - A[j - 1]).mean(), 'inside', np.abs(A[j - 1].astype(int) - A[j - 2]).mean())
