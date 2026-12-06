"""When the wanted port is taken (on a Mac, AirPlay holds 5000) the app moves to the next free one instead of failing to start."""
import socket
import app as stellura


def test_free_port_skips_a_busy_port():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    busy = s.getsockname()[1]
    try:
        got = stellura._free_port("127.0.0.1", busy)
        assert got is not None and got != busy and busy < got < busy + 40
    finally:
        s.close()


def test_free_port_keeps_a_free_port():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    free = s.getsockname()[1]
    s.close()
    assert stellura._free_port("127.0.0.1", free) == free
