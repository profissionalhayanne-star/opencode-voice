"""Captura contínua do microfone padrão (PCM16 mono 16 kHz) para o stdout.

Usado pelo ditado ao vivo no servidor: o plugin lê os blocos (~200 ms) e
alimenta o reconhecedor streaming conforme o usuário fala. Nada é gravado
em arquivo nem sai da máquina.
"""
import sys
import time


def main() -> int:
    try:
        import sounddevice as sd
    except Exception as error:  # noqa: BLE001
        print(f"sounddevice indisponível: {error}", file=sys.stderr, flush=True)
        return 2
    try:
        with sd.InputStream(
            samplerate=16000,
            blocksize=3200,
            device=None,
            dtype="int16",
            channels=1,
        ) as input_stream:
            while True:
                data, overflowed = input_stream.read(3200)
                sys.stdout.buffer.write(data.tobytes())
                sys.stdout.buffer.flush()
    except KeyboardInterrupt:
        return 0
    except BrokenPipeError:
        return 0
    except Exception as error:  # noqa: BLE001
        print(f"falha na captura: {error}", file=sys.stderr, flush=True)
        return 3
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
