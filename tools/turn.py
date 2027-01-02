"""Черга до Wikimedia Commons: кілька запусків одночасно не надсилають запити паралельно, інакше сайт відповідає 429."""
import contextlib,pathlib
K=pathlib.Path(__file__).resolve().parent.parent/'.work'
@contextlib.contextmanager
def turn():
    try:import fcntl
    except ImportError:yield;return   # Windows: там міста обробляємо по одному
    K.mkdir(exist_ok=True)
    with open(K/'commons.lock','w') as f:
        fcntl.flock(f,fcntl.LOCK_EX)
        yield
