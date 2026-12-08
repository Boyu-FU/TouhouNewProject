"""把 assets/audio/*.opus 转成 Godot 4 可导入的 MP3。
soundfile 的 Vorbis 编码器处理大文件会卡住，故改用 MP3（Godot 4 原生支持）。
"""
from pathlib import Path
import soundfile as sf

AUDIO_DIR = Path(__file__).resolve().parent.parent / "assets" / "audio"

for name in ["menu", "stage1", "stage3boss"]:
    src = AUDIO_DIR / f"{name}.opus"
    dst = AUDIO_DIR / f"{name}.mp3"
    data, sr = sf.read(str(src), dtype="float32")
    sf.write(str(dst), data, sr, format="MP3")
    print(f"{name}: {len(data)} frames @ {sr}Hz -> {dst.stat().st_size} bytes")
